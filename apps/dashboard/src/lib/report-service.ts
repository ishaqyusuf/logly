import {
  claimReportSend,
  ensureReportSchedule,
  finishReportSend,
  getPortfolioReport,
  getReportOrganization,
  getReportTopPages,
  listEnabledReportSchedules,
  listReportDeliveries,
  listReportOperators,
  listReportRecipients,
  type ReportScheduleRow,
} from "@logly/db/queries";
import {
  nextReportRun,
  type PortfolioEmailData,
  parseReportCron,
  REPORT_TOP_PAGES_PROJECTS,
  type RenderedEmail,
  type ReportCron,
  type ReportJobStore,
  type ReportPeriod,
  renderPortfolioReportEmail,
  reportPeriod,
  reportSparkWindow,
  reportsManageUrl,
} from "@logly/email";
import {
  type PortfolioReport,
  REPORT_DEFAULTS,
  REPORT_SPARK_DAYS,
  type ReportCadence,
  type ReportDelivery,
  type ReportSchedule,
  type ReportSections,
  type ReportSettingsResponse,
} from "@logly/utils";
import { emailBaseUrl, emailTransport } from "./email-service";
import type { ReportScopeQuery } from "./report-route";

/**
 * Dashboard wiring for portfolio reports: the `@logly/email` period math,
 * renderer and job over `@logly/db` queries.
 */

/** Must match `vercel.json` (checked by a test). */
export const REPORT_CRON_SCHEDULE = "0 7 * * *";
export const reportCron: ReportCron = parseReportCron(REPORT_CRON_SCHEDULE) ?? {
  hourly: false,
  utcHour: 7,
};

export function toReportSchedule(
  row: ReportScheduleRow,
  now = new Date(),
): ReportSchedule {
  return {
    id: row.id,
    enabled: row.enabled,
    cadence: row.cadence,
    dayOfWeek: row.dayOfWeek,
    sendHour: row.sendHour,
    timezone: row.timezone,
    organizationSlug: row.organizationSlug,
    recipientUserIds: row.recipientUserIds,
    sections: row.sections,
    excludedProjectSlugs: row.excludedProjectSlugs,
    nextRunAt:
      row.enabled && row.recipientUserIds.length
        ? (nextReportRun(row, now, reportCron)?.toISOString() ?? null)
        : null,
    updatedAt: row.updatedAt,
  };
}

export type PortfolioReportInput = {
  cadence: ReportCadence;
  timezone: string;
  organizationSlug: string | null;
  excludedProjectIds: string[];
  now?: Date;
  /** Report a specific period instead of the last complete one. */
  period?: ReportPeriod;
};

/** Resolve scope, then read the report; null when the organization is unknown. */
export async function buildPortfolioReport(
  input: PortfolioReportInput,
): Promise<PortfolioReport | null> {
  const now = input.now ?? new Date();
  const organization = input.organizationSlug
    ? await getReportOrganization(input.organizationSlug)
    : null;
  if (input.organizationSlug && !organization) return null;
  const period =
    input.period ?? reportPeriod(input.cadence, now, input.timezone);
  return getPortfolioReport({
    cadence: input.cadence,
    timezone: period.timeZone,
    organization,
    excludedProjectIds: input.excludedProjectIds,
    period,
    spark: reportSparkWindow(period, REPORT_SPARK_DAYS),
    now,
  });
}

/** Report plus the optional Top pages for its largest included projects. */
export async function buildPortfolioEmailData(
  report: PortfolioReport,
  sections: ReportSections,
): Promise<PortfolioEmailData> {
  const largest = report.projects
    .filter((row) => !row.excluded && row.visitors > 0)
    .sort((a, b) => b.visitors - a.visitors)
    .slice(0, REPORT_TOP_PAGES_PROJECTS);
  const topPages = sections.pages
    ? await getReportTopPages(largest, {
        start: new Date(report.period.start),
        end: new Date(report.period.end),
        previousStart: new Date(report.previousPeriod.start),
      })
    : [];
  return { report, sections, topPages };
}

export const reportJobStore: ReportJobStore = {
  async listSchedules() {
    return (await listEnabledReportSchedules()).map((row) => ({
      id: row.id,
      cadence: row.cadence,
      dayOfWeek: row.dayOfWeek,
      sendHour: row.sendHour,
      timezone: row.timezone,
      sections: row.sections,
      organizationSlug: row.organizationSlug,
      excludedProjectIds: row.excludedProjectIds,
    }));
  },
  listRecipients: (scheduleId) => listReportRecipients(scheduleId),
  async loadReport(schedule, period) {
    const report = await buildPortfolioReport({
      cadence: schedule.cadence,
      timezone: schedule.timezone,
      organizationSlug: schedule.organizationSlug,
      excludedProjectIds: schedule.excludedProjectIds,
      period,
    });
    if (!report) throw new Error("Report organization no longer exists");
    return buildPortfolioEmailData(report, schedule.sections);
  },
  claimSend: (input) => claimReportSend(input),
  finishSend: (id, result, now) => finishReportSend(id, result, now),
};

/** The workspace schedule, created (off) on first use with the admin as recipient. */
export function loadReportSchedule(user: { id: string }) {
  return ensureReportSchedule({
    creatorUserId: user.id,
    defaults: {
      cadence: REPORT_DEFAULTS.cadence,
      dayOfWeek: REPORT_DEFAULTS.dayOfWeek,
      sendHour: REPORT_DEFAULTS.sendHour,
      timezone: REPORT_DEFAULTS.timezone,
    },
  });
}

export async function loadReportSettings(user: {
  id: string;
}): Promise<ReportSettingsResponse> {
  const [schedule, operators] = await Promise.all([
    loadReportSchedule(user),
    listReportOperators(),
  ]);
  const transport = emailTransport();
  return {
    schedule: toReportSchedule(schedule),
    operators: operators.map((operator) => ({
      ...operator,
      isSelf: operator.id === user.id,
    })),
    sending: {
      enabled: transport.enabled,
      reason: transport.enabled ? null : (transport.reason ?? null),
    },
    cron: { schedule: REPORT_CRON_SCHEDULE, hourly: reportCron.hourly },
  };
}

/** The report for the saved schedule, with optional overrides from the page. */
export async function loadScopedReport(
  user: { id: string },
  query: ReportScopeQuery,
) {
  const schedule = await loadReportSchedule(user);
  const report = await buildPortfolioReport({
    cadence: query.cadence ?? schedule.cadence,
    timezone: schedule.timezone,
    organizationSlug:
      query.organizationSlug === undefined
        ? schedule.organizationSlug
        : query.organizationSlug,
    excludedProjectIds: schedule.excludedProjectIds,
  });
  return { schedule, report };
}

/** Render the report email for the preview or a test send (no unsubscribe link). */
export async function renderScopedReport(
  user: { id: string },
  query: ReportScopeQuery,
  origin: string,
): Promise<RenderedEmail | null> {
  const { schedule, report } = await loadScopedReport(user, query);
  if (!report) return null;
  const data = await buildPortfolioEmailData(
    report,
    query.sections ?? schedule.sections,
  );
  return renderPortfolioReportEmail(data, {
    manageUrl: reportsManageUrl(emailBaseUrl() ?? origin),
    unsubscribeUrl: null,
  });
}

export async function loadReportHistory(user: {
  id: string;
}): Promise<ReportDelivery[]> {
  const schedule = await loadReportSchedule(user);
  return listReportDeliveries(schedule.id, 20);
}
