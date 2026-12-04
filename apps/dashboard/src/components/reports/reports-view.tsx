"use client";

import { Badge } from "@logly/ui/badge";
import { Button } from "@logly/ui/button";
import { Checkbox } from "@logly/ui/checkbox";
import { cn } from "@logly/ui/cn";
import { NativeSelect } from "@logly/ui/native-select";
import { Switch } from "@logly/ui/switch";
import type {
  AnalyticsOrganizationSummary,
  PortfolioReport,
  ReportCadence,
  ReportDelivery,
  ReportSchedule,
  ReportScheduleUpdate,
  ReportSections,
  ReportSettingsResponse,
} from "@logly/utils";
import { formatReportSections, REPORT_CADENCES } from "@logly/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Eye, Send } from "lucide-react";
import { useMemo, useState } from "react";
import {
  PercentChange,
  percentChange,
} from "@/components/overview/percent-change";
import { PortfolioDataTable } from "@/components/tables/portfolio/data-table";
import { ReportHistoryDataTable } from "@/components/tables/report-history/data-table";
import type { TableSettings } from "@/utils/table-settings";
import {
  cadenceLabels,
  formatDateTime,
  formatHour,
  weekdays,
} from "./report-format";
import { ReportPreviewSheet } from "./report-preview-sheet";

const sectionLabels: Record<keyof ReportSections, string> = {
  attention: "Needs attention",
  movers: "Biggest movers",
  releases: "Releases",
  pages: "Top pages",
};

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

function timeZones(current: string) {
  const supported =
    typeof Intl.supportedValuesOf === "function"
      ? Intl.supportedValuesOf("timeZone")
      : [];
  const zones = new Set(["UTC", ...supported]);
  zones.add(current);
  return [...zones];
}

function portfolioQuery(schedule: ReportSchedule) {
  const params = new URLSearchParams({
    cadence: schedule.cadence,
    organization: schedule.organizationSlug ?? "all",
  });
  return params.toString();
}

function Stat({
  label,
  value,
  extra,
}: {
  label: string;
  value: string;
  extra?: React.ReactNode;
}) {
  return (
    <div className="min-w-0 border-t border-border px-4 py-3.5 first:border-t-0 sm:border-l sm:border-t-0 sm:first:border-l-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1.5 flex flex-wrap items-baseline gap-2 text-[22px] font-medium tracking-[-0.02em] tabular-nums">
        {value}
        {extra}
      </p>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 pt-3.5", className)}>
      {htmlFor ? (
        <label
          htmlFor={htmlFor}
          className="mb-1.5 block text-xs font-medium text-secondary-foreground"
        >
          {label}
        </label>
      ) : (
        <span className="mb-1.5 block text-xs font-medium text-secondary-foreground">
          {label}
        </span>
      )}
      {children}
    </div>
  );
}

export function ReportsView({
  settings,
  initialReport,
  history,
  organizations,
  tableSettings,
}: {
  settings: ReportSettingsResponse;
  initialReport: PortfolioReport | null;
  history: ReportDelivery[];
  organizations: AnalyticsOrganizationSummary[];
  tableSettings: {
    portfolio?: Partial<TableSettings>;
    history?: Partial<TableSettings>;
  };
}) {
  const queryClient = useQueryClient();
  const [schedule, setSchedule] = useState(settings.schedule);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const zones = useMemo(
    () => timeZones(schedule.timezone),
    [schedule.timezone],
  );
  const initialQuery = useMemo(
    () => portfolioQuery(settings.schedule),
    [settings.schedule],
  );
  const query = portfolioQuery(schedule);
  const portfolio = useQuery({
    queryKey: ["portfolio-report", query, schedule.excludedProjectSlugs],
    queryFn: async () => {
      const response = await fetch(`/api/reports/portfolio?${query}`);
      if (!response.ok) throw new Error("Could not load the portfolio report");
      return (await response.json()) as PortfolioReport;
    },
    initialData:
      query === initialQuery &&
      schedule.excludedProjectSlugs === settings.schedule.excludedProjectSlugs
        ? (initialReport ?? undefined)
        : undefined,
    placeholderData: (previous) => previous,
    staleTime: 60_000,
  });
  const report = portfolio.data ?? null;
  const off = !schedule.enabled;
  const recipientNames = settings.operators
    .filter((operator) => schedule.recipientUserIds.includes(operator.id))
    .map((operator) =>
      operator.isSelf ? `${operator.name} (you)` : operator.name,
    )
    .join(", ");

  async function save(changes: ReportScheduleUpdate) {
    const previous = schedule;
    setSchedule({ ...schedule, ...changes });
    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch("/api/reports", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(changes),
      });
      const body = (await response.json().catch(() => null)) as
        | (ReportSchedule & { error?: string })
        | null;
      if (!response.ok || !body || body.error) {
        setSchedule(previous);
        setNotice({
          tone: "error",
          text: body?.error ?? "Could not save report settings",
        });
        return false;
      }
      setSchedule(body);
      void queryClient.invalidateQueries({ queryKey: ["report-preview"] });
      return true;
    } catch {
      setSchedule(previous);
      setNotice({ tone: "error", text: "Could not save report settings" });
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function sendTest() {
    setTesting(true);
    setNotice(null);
    try {
      const response = await fetch("/api/reports/test", { method: "POST" });
      const body = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      setNotice(
        response.ok
          ? { tone: "ok", text: "Test report sent to your email address." }
          : { tone: "error", text: body?.error ?? "Could not send the test" },
      );
    } finally {
      setTesting(false);
    }
  }

  const previewQuery = `${query}&sections=${formatReportSections(schedule.sections)}`;
  const scopeName =
    report?.scope.name ??
    organizations.find((org) => org.slug === schedule.organizationSlug)?.name ??
    "All projects";
  const nextLabel = off
    ? "Reports are off"
    : !schedule.recipientUserIds.length
      ? "No recipients yet"
      : schedule.nextRunAt
        ? `Next report · ${formatDateTime(schedule.nextRunAt, schedule.timezone)}`
        : "Next report time unavailable";
  const totals = report?.totals;
  const cadenceWord = cadenceLabels[schedule.cadence].toLowerCase();

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-semibold tracking-[-0.02em]">
            Reports <Badge variant="muted">New</Badge>
          </h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            A scheduled email with how every project is doing: visitors, events,
            tracking health and what changed.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setPreviewOpen(true)}>
            <Eye className="size-3.5" />
            Preview email
          </Button>
          <Button
            onClick={sendTest}
            disabled={testing || !settings.sending.enabled}
            title={settings.sending.reason ?? undefined}
          >
            <Send className="size-3.5" />
            {testing ? "Sending…" : "Send test to me"}
          </Button>
        </div>
      </div>

      {notice ? (
        <p
          role="status"
          className={cn(
            "border px-4 py-2.5 text-xs",
            notice.tone === "ok"
              ? "border-positive/30 bg-positive/10 text-positive"
              : "border-negative/30 bg-negative/10 text-negative",
          )}
        >
          {notice.text}
        </p>
      ) : null}
      {!settings.sending.enabled ? (
        <p className="border border-warning/30 bg-warning/10 px-4 py-2.5 text-xs text-warning">
          Email sending is off
          {settings.sending.reason ? `: ${settings.sending.reason}` : ""}. You
          can still preview the report.
        </p>
      ) : null}

      <section aria-label="Report schedule" className="border border-border">
        <div className="flex flex-col justify-between gap-3 border-b border-border bg-card px-4 py-3.5 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-center gap-3.5">
            <Switch
              checked={schedule.enabled}
              onCheckedChange={(enabled) => void save({ enabled })}
              disabled={saving}
              aria-label="Send portfolio report"
            />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold">Portfolio report</h2>
              <p className="truncate text-xs text-muted-foreground">
                {off
                  ? "Reports are off"
                  : `${cadenceLabels[schedule.cadence]} · ${scopeName} · ${
                      schedule.recipientUserIds.length
                    } recipient${schedule.recipientUserIds.length === 1 ? "" : "s"}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-start border border-border bg-background px-2.5 py-1.5 text-xs text-secondary-foreground sm:self-auto">
            <CalendarClock className="size-3.5 text-muted-foreground" />
            {nextLabel}
          </div>
        </div>
        <fieldset
          disabled={off}
          className={cn(
            "min-w-0 px-4 pb-4 pt-0.5 transition-opacity",
            off && "opacity-50",
          )}
        >
          <legend className="sr-only">Schedule</legend>
          <div className="grid gap-x-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.3fr_1.3fr]">
            <Field label="Frequency">
              <fieldset className="grid min-w-0 grid-cols-3 border border-border">
                <legend className="sr-only">Frequency</legend>
                {REPORT_CADENCES.map((cadence: ReportCadence) => (
                  <button
                    key={cadence}
                    type="button"
                    aria-pressed={schedule.cadence === cadence}
                    onClick={() => void save({ cadence })}
                    className={cn(
                      "h-[34px] border-l border-border text-xs font-medium first:border-l-0",
                      schedule.cadence === cadence
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {cadenceLabels[cadence]}
                  </button>
                ))}
              </fieldset>
            </Field>
            <Field
              label="Day"
              htmlFor={schedule.cadence === "weekly" ? "report-day" : undefined}
            >
              {schedule.cadence === "weekly" ? (
                <NativeSelect
                  id="report-day"
                  value={schedule.dayOfWeek}
                  onChange={(event) =>
                    void save({ dayOfWeek: Number(event.target.value) })
                  }
                >
                  {weekdays.map((day, index) => (
                    <option key={day} value={index + 1}>
                      {day}
                    </option>
                  ))}
                </NativeSelect>
              ) : (
                <div className="flex h-9 items-center border border-dashed border-border px-2.5 text-xs text-muted-foreground">
                  {schedule.cadence === "monthly"
                    ? "1st of the month"
                    : "Every day"}
                </div>
              )}
            </Field>
            <Field label="Time" htmlFor="report-hour">
              <NativeSelect
                id="report-hour"
                value={schedule.sendHour}
                onChange={(event) =>
                  void save({ sendHour: Number(event.target.value) })
                }
              >
                {HOURS.map((hour) => (
                  <option key={hour} value={hour}>
                    {formatHour(hour)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Time zone" htmlFor="report-timezone">
              <NativeSelect
                id="report-timezone"
                value={schedule.timezone}
                onChange={(event) =>
                  void save({ timezone: event.target.value })
                }
              >
                {zones.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone.replaceAll("_", " ")}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Projects" htmlFor="report-scope">
              <NativeSelect
                id="report-scope"
                value={schedule.organizationSlug ?? "all"}
                onChange={(event) =>
                  void save({
                    organizationSlug:
                      event.target.value === "all" ? null : event.target.value,
                  })
                }
              >
                <option value="all">
                  All projects (
                  {organizations.reduce(
                    (sum, org) => sum + org.projectCount,
                    0,
                  )}
                  )
                </option>
                {organizations.map((org) => (
                  <option key={org.slug} value={org.slug}>
                    {org.name} ({org.projectCount})
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <div className="grid gap-x-3 md:grid-cols-2">
            <Field label="Recipients">
              <div className="flex flex-wrap gap-x-5 gap-y-1">
                {settings.operators.map((operator) => {
                  const checked = schedule.recipientUserIds.includes(
                    operator.id,
                  );
                  return (
                    <div
                      key={operator.id}
                      className="flex items-center gap-2 py-1.5 text-[13px]"
                    >
                      <Checkbox
                        id={`report-recipient-${operator.id}`}
                        checked={checked}
                        onCheckedChange={(value) =>
                          void save({
                            recipientUserIds: value
                              ? [...schedule.recipientUserIds, operator.id]
                              : schedule.recipientUserIds.filter(
                                  (id) => id !== operator.id,
                                ),
                          })
                        }
                      />
                      <label
                        htmlFor={`report-recipient-${operator.id}`}
                        className="flex items-center gap-2"
                      >
                        {operator.name}
                        {operator.isSelf ? (
                          <span className="text-[11px] text-muted-foreground">
                            you
                          </span>
                        ) : null}
                        <span className="text-[11px] text-muted-foreground">
                          {operator.role}
                        </span>
                      </label>
                    </div>
                  );
                })}
              </div>
              {!schedule.recipientUserIds.length ? (
                <p className="mt-1.5 text-xs text-warning">
                  Add at least one recipient. Nothing is sent without one.
                </p>
              ) : null}
            </Field>
            <Field label="Sections">
              <div className="flex flex-wrap gap-x-5 gap-y-1">
                {(
                  Object.keys(sectionLabels) as Array<keyof ReportSections>
                ).map((key) => (
                  <div
                    key={key}
                    className="flex items-center gap-2 py-1.5 text-[13px]"
                  >
                    <Checkbox
                      id={`report-section-${key}`}
                      checked={schedule.sections[key]}
                      onCheckedChange={(value) =>
                        void save({
                          sections: { ...schedule.sections, [key]: !!value },
                        })
                      }
                    />
                    <label htmlFor={`report-section-${key}`}>
                      {sectionLabels[key]}
                    </label>
                  </div>
                ))}
              </div>
            </Field>
          </div>
          {!settings.cron.hourly ? (
            <p className="mt-3 text-[11px] text-muted-foreground">
              Reports go out with the daily email run ({settings.cron.schedule}{" "}
              UTC), so a later send hour arrives the next morning. The next
              report time above already accounts for this.
            </p>
          ) : null}
        </fieldset>
      </section>

      <div className="grid border border-border sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label={`Visitors · ${cadenceWord}`}
          value={totals ? totals.visitors.toLocaleString() : "—"}
          extra={
            totals?.previousVisitors ? (
              <PercentChange
                value={percentChange(totals.visitors, totals.previousVisitors)}
              />
            ) : null
          }
        />
        <Stat
          label={`Events · ${cadenceWord}`}
          value={totals ? totals.events.toLocaleString() : "—"}
          extra={
            totals?.previousEvents ? (
              <PercentChange
                value={percentChange(totals.events, totals.previousEvents)}
              />
            ) : null
          }
        />
        <Stat
          label="Need attention"
          value={totals ? String(totals.attention) : "—"}
          extra={
            totals ? (
              <Badge variant={totals.attention ? "danger" : "success"}>
                {totals.attention ? "Tracking alerts" : "All clear"}
              </Badge>
            ) : null
          }
        />
        <Stat label="Releases" value={totals ? String(totals.releases) : "—"} />
      </div>

      {portfolio.isError && !report ? (
        <p className="border border-border px-4 py-6 text-center text-xs text-negative">
          Could not load the portfolio. Refresh to try again.
        </p>
      ) : (
        <PortfolioDataTable
          projects={report?.projects ?? []}
          title={`Portfolio · ${scopeName}`}
          footer={
            report
              ? `${cadenceLabels[report.cadence]} numbers · ${report.period.label} vs ${report.previousPeriod.label}`
              : "Loading…"
          }
          initialSettings={tableSettings.portfolio}
          pending={saving}
          onSetExcluded={(slugs, excluded) => {
            const current = new Set(schedule.excludedProjectSlugs);
            for (const slug of slugs) {
              if (excluded) current.add(slug);
              else current.delete(slug);
            }
            return save({ excludedProjectSlugs: [...current] });
          }}
        />
      )}

      <ReportHistoryDataTable
        deliveries={history}
        timezone={schedule.timezone}
        initialSettings={tableSettings.history}
      />

      <ReportPreviewSheet
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        query={previewQuery}
        recipients={recipientNames}
        onSendTest={sendTest}
        sendDisabled={testing || !settings.sending.enabled}
      />
    </div>
  );
}
