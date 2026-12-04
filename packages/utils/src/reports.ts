/**
 * Portfolio reports: one scheduled email (and dashboard page) covering every
 * project in scope, for the last complete day, week or month. Counts only;
 * never identities or email addresses.
 */

export type ReportCadence = "daily" | "weekly" | "monthly";

export type ReportSections = {
  /** Projects with an open tracking alert. */
  attention: boolean;
  /** Biggest visitor growth and each project's top event mover. */
  movers: boolean;
  /** Releases recorded during the period. */
  releases: boolean;
  /** Top pages or screens for the largest projects. */
  pages: boolean;
};

export type ReportSchedule = {
  id: string;
  enabled: boolean;
  cadence: ReportCadence;
  /** 1 = Monday … 7 = Sunday; used when `cadence` is weekly. */
  dayOfWeek: number;
  /** 0–23, local hour in `timezone`. */
  sendHour: number;
  /** IANA time zone used for periods and the send time. */
  timezone: string;
  /** null = every project. */
  organizationSlug: string | null;
  recipientUserIds: string[];
  sections: ReportSections;
  excludedProjectSlugs: string[];
  /** When the next report is expected to go out (ISO), or null when off. */
  nextRunAt: string | null;
  updatedAt: string;
};

export type ReportScheduleUpdate = Partial<
  Pick<
    ReportSchedule,
    | "enabled"
    | "cadence"
    | "dayOfWeek"
    | "sendHour"
    | "timezone"
    | "organizationSlug"
    | "recipientUserIds"
    | "sections"
    | "excludedProjectSlugs"
  >
>;

/** An operator who can receive reports. Never carries an email address. */
export type ReportOperator = {
  id: string;
  name: string;
  role: string;
  isSelf: boolean;
};

export type ReportHealth = "collecting" | "quiet" | "stopped" | "idle";

export type PortfolioProjectRow = {
  slug: string;
  name: string;
  organizationSlug: string;
  organizationName: string;
  surface: "web" | "mobile" | "mixed" | "none";
  visitors: number;
  previousVisitors: number;
  events: number;
  previousEvents: number;
  /** Distinct visitors per local day for the 14 days ending with the period. */
  dailyVisitors: number[];
  health: ReportHealth;
  lastEventAt: string | null;
  alert: { kind: "stopped" | "dropped"; openedAt: string } | null;
  topMover: { name: string; current: number; previous: number } | null;
  /** Latest release deployed during the period. */
  latestRelease: { version: string; deployedAt: string } | null;
  /** Excluded from the email and totals; still listed so it can be re-added. */
  excluded: boolean;
};

export type ReportPeriodRange = { start: string; end: string; label: string };

export type PortfolioReport = {
  cadence: ReportCadence;
  timezone: string;
  period: ReportPeriodRange;
  previousPeriod: ReportPeriodRange;
  scope: { organizationSlug: string | null; name: string };
  totals: {
    visitors: number;
    previousVisitors: number;
    events: number;
    previousEvents: number;
    projects: number;
    attention: number;
    releases: number;
  };
  projects: PortfolioProjectRow[];
};

export type ReportDelivery = {
  periodKey: string;
  periodLabel: string;
  cadence: ReportCadence;
  sentAt: string;
  recipients: number;
  delivered: number;
  failed: number;
};

export type ReportSettingsResponse = {
  schedule: ReportSchedule;
  operators: ReportOperator[];
  sending: { enabled: boolean; reason: string | null };
  cron: { schedule: string; hourly: boolean };
};

export const REPORT_CADENCES: readonly ReportCadence[] = [
  "daily",
  "weekly",
  "monthly",
];

export const REPORT_SECTION_KEYS: readonly (keyof ReportSections)[] = [
  "attention",
  "movers",
  "releases",
  "pages",
];

export const REPORT_DEFAULT_SECTIONS: ReportSections = {
  attention: true,
  movers: true,
  releases: true,
  pages: false,
};

/** Defaults for a new schedule: off, weekly on Monday at 08:00 UTC. */
export const REPORT_DEFAULTS = {
  enabled: false,
  cadence: "weekly" as ReportCadence,
  dayOfWeek: 1,
  sendHour: 8,
  timezone: "UTC",
};

/** Bounds for one schedule. */
export const REPORT_MAX_RECIPIENTS = 50;
export const REPORT_MAX_EXCLUDED_PROJECTS = 50;
/** Days in each project's visitor sparkline. */
export const REPORT_SPARK_DAYS = 14;

export function isReportCadence(value: unknown): value is ReportCadence {
  return (
    typeof value === "string" &&
    (REPORT_CADENCES as readonly string[]).includes(value)
  );
}

/** "attention,movers" → sections; unknown keys are ignored. */
export function parseReportSections(
  value: string | null | undefined,
  fallback: ReportSections = REPORT_DEFAULT_SECTIONS,
): ReportSections {
  if (value === null || value === undefined) return { ...fallback };
  const keys = new Set(
    value
      .split(",")
      .map((key) => key.trim())
      .filter(Boolean),
  );
  return {
    attention: keys.has("attention"),
    movers: keys.has("movers"),
    releases: keys.has("releases"),
    pages: keys.has("pages"),
  };
}

export function formatReportSections(sections: ReportSections) {
  return REPORT_SECTION_KEYS.filter((key) => sections[key]).join(",");
}
