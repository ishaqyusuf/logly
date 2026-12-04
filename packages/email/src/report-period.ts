import type { ReportCadence } from "@logly/utils";
import { isValidTimeZone, localMidnight, localParts } from "./week";

/**
 * Portfolio report periods and send times. Periods are local calendar spans
 * in the schedule's time zone (daily: one day; weekly: Monday–Sunday;
 * monthly: one calendar month). Day arithmetic happens on UTC-encoded
 * calendar days and is converted to instants only at the edges, so DST days
 * are 23 or 25 hours long.
 */

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** A period is sent at most this long after its send time (then skipped). */
export const REPORT_SEND_WINDOW_HOURS = 48;

export type ReportPeriod = {
  cadence: ReportCadence;
  timeZone: string;
  /** Idempotency key, e.g. `weekly:2026-11-23`, `monthly:2026-11`. */
  key: string;
  start: Date;
  end: Date;
  previousStart: Date;
  label: string;
  previousLabel: string;
};

export type ReportTiming = {
  cadence: ReportCadence;
  /** 1 = Monday … 7 = Sunday (weekly only). */
  dayOfWeek: number;
  /** 0–23 local hour. */
  sendHour: number;
  timezone: string;
};

/** When the scheduled email job runs: hourly, or daily at one UTC hour. */
export type ReportCron = { hourly: true } | { hourly: false; utcHour: number };

const zoneOf = (timeZone: string) =>
  isValidTimeZone(timeZone) ? timeZone : "UTC";

/** UTC-encoded local calendar day containing `instant`. */
function localDay(instant: Date, timeZone: string) {
  const local = localParts(instant, timeZone);
  return {
    day: Date.UTC(local.year, local.month - 1, local.day),
    weekday: Math.max(local.weekday, 0),
  };
}

function addMonths(day: number, months: number) {
  const date = new Date(day);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1);
}

/** Exclusive end (a calendar day) of the last complete period before `today`. */
function lastCompleteEnd(
  cadence: ReportCadence,
  today: number,
  weekday: number,
) {
  if (cadence === "daily") return today;
  if (cadence === "weekly") return today - weekday * DAY_MS;
  const date = new Date(today);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
}

function stepEnd(cadence: ReportCadence, end: number, steps: number) {
  if (cadence === "daily") return end + steps * DAY_MS;
  if (cadence === "weekly") return end + steps * 7 * DAY_MS;
  return addMonths(end, steps);
}

const startOf = (cadence: ReportCadence, end: number) =>
  stepEnd(cadence, end, -1);

const iso = (day: number) => new Date(day).toISOString().slice(0, 10);

function label(cadence: ReportCadence, start: number, end: number) {
  const format = (day: number, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(
      new Date(day),
    );
  if (cadence === "daily")
    return format(start, { weekday: "short", month: "short", day: "numeric" });
  if (cadence === "monthly")
    return format(start, { month: "long", year: "numeric" });
  return `${format(start, { month: "short", day: "numeric" })} – ${format(
    end - DAY_MS,
    { month: "short", day: "numeric", year: "numeric" },
  )}`;
}

function periodEndingAt(
  cadence: ReportCadence,
  end: number,
  timeZone: string,
): ReportPeriod {
  const start = startOf(cadence, end);
  const previousStart = startOf(cadence, start);
  return {
    cadence,
    timeZone,
    key: `${cadence}:${cadence === "monthly" ? iso(start).slice(0, 7) : iso(start)}`,
    start: localMidnight(start, timeZone),
    end: localMidnight(end, timeZone),
    previousStart: localMidnight(previousStart, timeZone),
    label: label(cadence, start, end),
    previousLabel: label(cadence, previousStart, start),
  };
}

/** The last complete period of `cadence` at `now` in `timeZone`. */
export function reportPeriod(
  cadence: ReportCadence,
  now: Date,
  timeZone = "UTC",
): ReportPeriod {
  const zone = zoneOf(timeZone);
  const { day, weekday } = localDay(now, zone);
  return periodEndingAt(cadence, lastCompleteEnd(cadence, day, weekday), zone);
}

/** Local send time for the period ending at calendar day `end`. */
function sendAtFor(timing: ReportTiming, end: number, timeZone: string) {
  const dayOffset =
    timing.cadence === "weekly"
      ? (Math.min(Math.max(timing.dayOfWeek, 1), 7) - 1) * DAY_MS
      : 0;
  const hour = Math.min(Math.max(Math.trunc(timing.sendHour), 0), 23);
  return localMidnight(end + dayOffset + hour * HOUR_MS, timeZone);
}

/** First cron run at or after `instant`. */
export function nextCronRun(instant: Date, cron: ReportCron) {
  const time = instant.getTime();
  if (cron.hourly) return new Date(Math.ceil(time / HOUR_MS) * HOUR_MS);
  const day = Math.floor(time / DAY_MS) * DAY_MS;
  const run = day + cron.utcHour * HOUR_MS;
  return new Date(run >= time ? run : run + DAY_MS);
}

type Candidate = { period: ReportPeriod; sendAt: Date };

function candidates(timing: ReportTiming, now: Date, from: number, to: number) {
  const zone = zoneOf(timing.timezone);
  const { day, weekday } = localDay(now, zone);
  const last = lastCompleteEnd(timing.cadence, day, weekday);
  const list: Candidate[] = [];
  for (let step = from; step <= to; step++) {
    const end = stepEnd(timing.cadence, last, step);
    list.push({
      period: periodEndingAt(timing.cadence, end, zone),
      sendAt: sendAtFor(timing, end, zone),
    });
  }
  return list;
}

/**
 * The period to send at `now`, if any: the most recent one whose send time
 * has passed within the send window. Older missed periods are skipped, so a
 * schedule never sends a backlog. Works for daily and hourly cron runs.
 */
export function dueReportPeriod(
  timing: ReportTiming,
  now: Date,
): ReportPeriod | null {
  const windowMs = REPORT_SEND_WINDOW_HOURS * HOUR_MS;
  const due = candidates(timing, now, -2, 0)
    .filter(
      (candidate) =>
        candidate.sendAt.getTime() <= now.getTime() &&
        now.getTime() - candidate.sendAt.getTime() < windowMs,
    )
    .sort((a, b) => b.sendAt.getTime() - a.sendAt.getTime());
  return due[0]?.period ?? null;
}

/**
 * When the next report should actually go out: the first cron run after
 * `now` at which some period is due. Null when none is due within the next
 * few periods (never expected for a valid timing).
 */
export function nextReportRun(
  timing: ReportTiming,
  now: Date,
  cron: ReportCron,
): Date | null {
  const windowMs = REPORT_SEND_WINDOW_HOURS * HOUR_MS;
  const runs = candidates(timing, now, -2, 3)
    .map((candidate) => {
      const run = nextCronRun(candidate.sendAt, cron);
      return run.getTime() - candidate.sendAt.getTime() < windowMs ? run : null;
    })
    .filter((run): run is Date => run !== null && run.getTime() > now.getTime())
    .sort((a, b) => a.getTime() - b.getTime());
  return runs[0] ?? null;
}

/** Parse a 5-field cron expression into a `ReportCron` when it is hourly or daily. */
export function parseReportCron(expression: string): ReportCron | null {
  const fields = expression.trim().split(/\s+/);
  if (fields.length !== 5) return null;
  const [minute, hour, dayOfMonth, month, dayOfWeek] = fields;
  if (
    minute !== "0" ||
    dayOfMonth !== "*" ||
    month !== "*" ||
    dayOfWeek !== "*"
  )
    return null;
  if (hour === "*") return { hourly: true };
  const utcHour = Number(hour);
  return Number.isInteger(utcHour) && utcHour >= 0 && utcHour <= 23
    ? { hourly: false, utcHour }
    : null;
}

/**
 * Sparkline window: the `days` local calendar days ending with the period
 * (`YYYY-MM-DD`, oldest first) and the instant the first one starts.
 */
export function reportSparkWindow(period: ReportPeriod, days = 14) {
  const lastDay = new Date(period.end.getTime() - 1);
  const local = localParts(lastDay, period.timeZone);
  const last = Date.UTC(local.year, local.month - 1, local.day);
  const first = last - (days - 1) * DAY_MS;
  return {
    start: localMidnight(first, period.timeZone),
    days: Array.from({ length: days }, (_, index) =>
      iso(first + index * DAY_MS),
    ),
  };
}
