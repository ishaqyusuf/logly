import type { ReportCadence, ReportSections } from "@logly/utils";
import { unsubscribeHeaders } from "./job";
import { dueReportPeriod, type ReportPeriod } from "./report-period";
import {
  type PortfolioEmailData,
  renderPortfolioReportEmail,
} from "./report-render";
import type { EmailSendResult, EmailTransport } from "./sender";
import { createReportUnsubscribeToken } from "./unsubscribe";

/** A schedule as the job needs it; the dashboard maps database rows to this. */
export type ReportJobSchedule = {
  id: string;
  cadence: ReportCadence;
  dayOfWeek: number;
  sendHour: number;
  timezone: string;
  sections: ReportSections;
  /** null = every project. */
  organizationSlug: string | null;
  excludedProjectIds: string[];
};

export type ReportRecipient = { userId: string; email: string };

/** Persistence the report job needs; the dashboard wires it to `@logly/db`. */
export type ReportJobStore = {
  /** Enabled schedules with at least one recipient. */
  listSchedules(): Promise<ReportJobSchedule[]>;
  listRecipients(scheduleId: string): Promise<ReportRecipient[]>;
  loadReport(
    schedule: ReportJobSchedule,
    period: ReportPeriod,
  ): Promise<PortfolioEmailData>;
  /** Same claim rules as the digest: new, retryable failure, or stale claim. */
  claimSend(input: {
    scheduleId: string;
    periodKey: string;
    cadence: ReportCadence;
    periodLabel: string;
    userId: string;
    now: Date;
  }): Promise<string | null>;
  finishSend(id: string, result: EmailSendResult, now: Date): Promise<void>;
};

export type ReportJobSummary = {
  status: "ok" | "disabled";
  reason?: string;
  sent: number;
  failed: number;
  schedules: number;
  truncated: boolean;
};

export type ReportJobInput = {
  now?: Date;
  store: ReportJobStore;
  transport: EmailTransport;
  baseUrl: string;
  unsubscribeKey: Buffer;
  /** Stop claiming once `clock()` reaches this. */
  deadline: number;
  maxSends: number;
  spacingMs?: number;
  clock?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

export function reportUnsubscribeUrl(
  baseUrl: string,
  key: Buffer,
  claim: { scheduleId: string; userId: string },
) {
  const url = new URL("/api/reports/unsubscribe", baseUrl);
  url.searchParams.set("token", createReportUnsubscribeToken(key, claim));
  return url.toString();
}

export const reportsManageUrl = (baseUrl: string) =>
  new URL("/reports", baseUrl).toString();

/**
 * Send each enabled schedule's due period (if any) to its recipients. Every
 * send is claimed first in `analytics_report_sends`, so overlapping or
 * repeated runs never email an operator twice for one schedule and period.
 * The report is loaded once per schedule, and only after a claim succeeds.
 */
export async function runReportJob(
  input: ReportJobInput,
): Promise<ReportJobSummary> {
  const now = input.now ?? new Date();
  const clock = input.clock ?? Date.now;
  const spacing = input.spacingMs ?? 550;
  const sleep =
    input.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const summary: ReportJobSummary = {
    status: "ok",
    sent: 0,
    failed: 0,
    schedules: 0,
    truncated: false,
  };
  if (!input.transport.enabled)
    return { ...summary, status: "disabled", reason: input.transport.reason };

  let attempted = 0;
  const canSend = () => {
    if (attempted >= input.maxSends || clock() >= input.deadline) {
      summary.truncated = true;
      return false;
    }
    return true;
  };

  for (const schedule of await input.store.listSchedules()) {
    const period = dueReportPeriod(schedule, now);
    if (!period) continue;
    const recipients = await input.store.listRecipients(schedule.id);
    if (!recipients.length) continue;
    summary.schedules += 1;
    let data: Promise<PortfolioEmailData> | null = null;
    const load = () => {
      data ??= input.store.loadReport(schedule, period);
      return data;
    };
    for (const recipient of recipients) {
      if (!canSend()) return summary;
      const id = await input.store.claimSend({
        scheduleId: schedule.id,
        periodKey: period.key,
        cadence: schedule.cadence,
        periodLabel: period.label,
        userId: recipient.userId,
        now,
      });
      if (!id) continue;
      if (attempted > 0 && spacing > 0) await sleep(spacing);
      attempted += 1;
      const unsubscribe = reportUnsubscribeUrl(
        input.baseUrl,
        input.unsubscribeKey,
        { scheduleId: schedule.id, userId: recipient.userId },
      );
      let result: EmailSendResult;
      try {
        const email = renderPortfolioReportEmail(await load(), {
          manageUrl: reportsManageUrl(input.baseUrl),
          unsubscribeUrl: unsubscribe,
        });
        result = await input.transport.send({
          to: recipient.email,
          ...email,
          headers: unsubscribeHeaders(unsubscribe),
          idempotencyKey: `logly-report-${id}`,
        });
      } catch (error) {
        result = {
          status: "failed",
          error: String(error instanceof Error ? error.message : error).slice(
            0,
            300,
          ),
          retryable: true,
        };
      }
      await input.store.finishSend(id, result, now);
      if (result.status === "sent") summary.sent += 1;
      else summary.failed += 1;
    }
  }
  return summary;
}
