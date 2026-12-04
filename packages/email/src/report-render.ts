import type {
  PortfolioProjectRow,
  PortfolioReport,
  ReportSections,
} from "@logly/utils";
import { formatChange, type RenderedEmail } from "./render";

/** Pages for one of the largest projects, for the optional Top pages section. */
export type ReportTopPages = {
  project: { name: string; slug: string };
  view: "page_view" | "screen_view";
  rows: Array<{ route: string | null; views: number; previousViews: number }>;
};

export type PortfolioEmailData = {
  report: PortfolioReport;
  sections: ReportSections;
  topPages: ReportTopPages[];
};

export type PortfolioEmailLinks = {
  /** Dashboard Reports page. */
  manageUrl: string;
  unsubscribeUrl: string | null;
};

/** Growth needs this many visitors in one of the two periods, to skip noise. */
export const REPORT_GROWTH_MIN_VISITORS = 20;
export const REPORT_GROWTH_LIMIT = 3;
export const REPORT_TOP_PAGES_PROJECTS = 3;
export const REPORT_TOP_PAGES_ROWS = 3;
const REPORT_PROJECT_ROWS = 50;

const TEXT = "#121212";
const MUTED = "#878787";
const BORDER = "#e6e6e6";
const POSITIVE = "#17784a";
const NEGATIVE = "#c93c3c";
const FONT =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const number = (value: number) => new Intl.NumberFormat("en-US").format(value);

const cadenceTitle = (cadence: PortfolioReport["cadence"]) =>
  cadence === "daily" ? "Daily" : cadence === "weekly" ? "Weekly" : "Monthly";

const comparison = (cadence: PortfolioReport["cadence"]) =>
  cadence === "daily"
    ? "vs the day before"
    : cadence === "weekly"
      ? "vs the week before"
      : "vs the month before";

function changeColor(current: number, previous: number) {
  if (previous === 0 || current === previous) return MUTED;
  return current > previous ? POSITIVE : NEGATIVE;
}

function change(current: number, previous: number) {
  return `<span style="color:${changeColor(current, previous)};">${escapeHtml(formatChange(current, previous))}</span>`;
}

/** Projects with the largest visitor growth, above the noise floor. */
export function pickGrowth(rows: PortfolioProjectRow[]) {
  return rows
    .filter(
      (row) =>
        row.visitors > row.previousVisitors &&
        Math.max(row.visitors, row.previousVisitors) >=
          REPORT_GROWTH_MIN_VISITORS,
    )
    .map((row) => ({
      row,
      ratio:
        row.previousVisitors === 0
          ? Number.POSITIVE_INFINITY
          : (row.visitors - row.previousVisitors) / row.previousVisitors,
    }))
    .sort((a, b) => b.ratio - a.ratio || a.row.name.localeCompare(b.row.name))
    .slice(0, REPORT_GROWTH_LIMIT)
    .map(({ row }) => row);
}

const healthLabel: Record<PortfolioProjectRow["health"], string> = {
  collecting: "Collecting",
  quiet: "Quiet",
  stopped: "Stopped",
  idle: "No recent events",
};

const alertLabel = (row: PortfolioProjectRow) =>
  row.alert?.kind === "stopped" ? "Tracking stopped" : "Tracking dropped";

function section(heading: string, content: string) {
  return `<tr><td style="padding:20px 24px 0 24px;font-family:${FONT};">
<h2 style="margin:0 0 8px 0;font-size:12px;line-height:18px;color:${MUTED};font-weight:600;letter-spacing:.06em;text-transform:uppercase;">${escapeHtml(heading)}</h2>
${content}
</td></tr>`;
}

function list(rows: Array<[string, string, string?]>) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-family:${FONT};font-size:13px;line-height:20px;color:${TEXT};">
${rows
  .map(
    ([label, value, note]) => `<tr>
<td style="padding:6px 0;border-bottom:1px solid ${BORDER};">${label}</td>
<td align="right" style="padding:6px 0 6px 12px;border-bottom:1px solid ${BORDER};white-space:nowrap;">${value}</td>
<td align="right" width="64" style="padding:6px 0 6px 12px;border-bottom:1px solid ${BORDER};white-space:nowrap;">${note ?? ""}</td>
</tr>`,
  )
  .join("\n")}
</table>`;
}

const mono = (value: string) =>
  `<span style="font-family:${MONO};font-size:12px;">${escapeHtml(value)}</span>`;

function projectTable(rows: PortfolioProjectRow[]) {
  const head = (label: string, align: "left" | "right") =>
    `<th align="${align}" style="padding:0 0 6px ${align === "right" ? "10px" : "0"};font-size:11px;line-height:16px;color:${MUTED};font-weight:500;border-bottom:1px solid ${BORDER};">${label}</th>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-family:${FONT};font-size:13px;line-height:20px;color:${TEXT};">
<tr>${head("Project", "left")}${head("Visitors", "right")}${head("Events", "right")}${head("Health", "right")}</tr>
${rows
  .map(
    (row) => `<tr>
<td style="padding:7px 0;border-bottom:1px solid ${BORDER};"><strong style="font-weight:600;">${escapeHtml(row.name)}</strong><br><span style="font-size:11.5px;color:${MUTED};">${escapeHtml(row.organizationName)}</span></td>
<td align="right" style="padding:7px 0 7px 10px;border-bottom:1px solid ${BORDER};white-space:nowrap;">${number(row.visitors)}<br><span style="font-size:11.5px;">${change(row.visitors, row.previousVisitors)}</span></td>
<td align="right" style="padding:7px 0 7px 10px;border-bottom:1px solid ${BORDER};white-space:nowrap;">${number(row.events)}<br><span style="font-size:11.5px;">${change(row.events, row.previousEvents)}</span></td>
<td align="right" style="padding:7px 0 7px 10px;border-bottom:1px solid ${BORDER};white-space:nowrap;font-size:12px;color:${row.health === "collecting" ? POSITIVE : row.health === "idle" ? MUTED : NEGATIVE};">${healthLabel[row.health]}</td>
</tr>`,
  )
  .join("\n")}
</table>`;
}

const routeLabel = (route: string | null) => route ?? "(no route)";

export function portfolioReportSubject(report: PortfolioReport) {
  return `Logly ${report.cadence} report · ${report.scope.name} · ${report.period.label}`;
}

export function renderPortfolioReportEmail(
  data: PortfolioEmailData,
  links: PortfolioEmailLinks,
): RenderedEmail {
  const { report, sections } = data;
  const rows = report.projects
    .filter((row) => !row.excluded)
    .slice(0, REPORT_PROJECT_ROWS);
  const attention = rows.filter((row) => row.alert);
  const growth = pickGrowth(rows);
  const movers = rows.filter((row) => row.topMover);
  const releases = rows.filter((row) => row.latestRelease);
  const topPages = data.topPages.slice(0, REPORT_TOP_PAGES_PROJECTS);
  const totals = report.totals;
  const subject = portfolioReportSubject(report);
  const title = `${cadenceTitle(report.cadence)} report`;
  const subtitle = `${report.period.label} · ${report.scope.name} · ${report.timezone}`;
  const zone = report.timezone;
  const shortDate = (iso: string) =>
    new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      month: "short",
      day: "numeric",
    }).format(new Date(iso));

  const kpi = (label: string, current: number, previous: number) =>
    `<td width="50%" valign="top" style="padding:14px 16px;border:1px solid ${BORDER};font-family:${FONT};">
<div style="font-size:12px;line-height:16px;color:${MUTED};">${label}</div>
<div style="font-size:24px;line-height:32px;color:${TEXT};font-weight:500;letter-spacing:-.02em;">${number(current)}</div>
<div style="font-size:12px;line-height:16px;">${change(current, previous)} <span style="color:${MUTED};">${comparison(report.cadence)}</span></div>
</td>`;

  const body = [
    `<tr><td style="padding:20px 24px 0 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;"><tr>
${kpi("Visitors", totals.visitors, totals.previousVisitors)}
${kpi("Events", totals.events, totals.previousEvents)}
</tr></table>
<p style="margin:8px 0 0 0;font-family:${FONT};font-size:12px;line-height:18px;color:${MUTED};">${totals.projects} project${totals.projects === 1 ? "" : "s"}${totals.attention ? ` · ${totals.attention} need${totals.attention === 1 ? "s" : ""} attention` : ""}${totals.releases ? ` · ${totals.releases} release${totals.releases === 1 ? "" : "s"}` : ""}</p>
</td></tr>`,
    sections.attention && attention.length
      ? section(
          "Needs attention",
          list(
            attention.map((row) => [
              `<strong style="font-weight:600;">${escapeHtml(row.name)}</strong>`,
              `<span style="color:${NEGATIVE};">${escapeHtml(alertLabel(row))}</span>`,
              escapeHtml(
                row.alert ? `since ${shortDate(row.alert.openedAt)}` : "",
              ),
            ]),
          ),
        )
      : "",
    sections.movers && growth.length
      ? section(
          "Biggest growth",
          list(
            growth.map((row) => [
              escapeHtml(row.name),
              `${number(row.previousVisitors)} → ${number(row.visitors)}`,
              change(row.visitors, row.previousVisitors),
            ]),
          ),
        )
      : "",
    sections.movers && movers.length
      ? section(
          "Top event movers",
          list(
            movers.map((row) => {
              const mover = row.topMover as NonNullable<
                PortfolioProjectRow["topMover"]
              >;
              return [
                `${mono(mover.name)}<br><span style="font-size:11.5px;color:${MUTED};">${escapeHtml(row.name)}</span>`,
                `${number(mover.previous)} → ${number(mover.current)}`,
                change(mover.current, mover.previous),
              ];
            }),
          ),
        )
      : "",
    sections.releases && releases.length
      ? section(
          "Releases",
          list(
            releases.map((row) => {
              const release = row.latestRelease as NonNullable<
                PortfolioProjectRow["latestRelease"]
              >;
              return [
                escapeHtml(row.name),
                mono(release.version),
                escapeHtml(shortDate(release.deployedAt)),
              ];
            }),
          ),
        )
      : "",
    sections.pages && topPages.length
      ? topPages
          .map((pages) =>
            section(
              `${pages.view === "screen_view" ? "Top screens" : "Top pages"} · ${pages.project.name}`,
              pages.rows.length
                ? list(
                    pages.rows
                      .slice(0, REPORT_TOP_PAGES_ROWS)
                      .map((row) => [
                        mono(routeLabel(row.route)),
                        number(row.views),
                        change(row.views, row.previousViews),
                      ]),
                  )
                : `<p style="margin:0;font-size:13px;color:${MUTED};">No ${pages.view} events.</p>`,
            ),
          )
          .join("\n")
      : "",
    section(
      "All projects",
      rows.length
        ? projectTable(rows)
        : `<p style="margin:0;font-size:13px;color:${MUTED};">No projects in this report.</p>`,
    ),
    `<tr><td style="padding:24px 24px 24px 24px;font-family:${FONT};">
<a href="${escapeHtml(links.manageUrl)}" style="display:inline-block;background:${TEXT};color:#ffffff;text-decoration:none;font-size:13px;font-weight:500;padding:10px 16px;">Open reports</a>
</td></tr>`,
  ].join("\n");

  const unsubscribe = links.unsubscribeUrl
    ? ` · <a href="${escapeHtml(links.unsubscribeUrl)}" style="color:${MUTED};">Unsubscribe</a>`
    : "";
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f7f7f7;">
<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(`${number(totals.visitors)} visitors (${formatChange(totals.visitors, totals.previousVisitors)}), ${number(totals.events)} events across ${totals.projects} projects`)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f7f7f7;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border:1px solid ${BORDER};">
<tr><td style="padding:24px 24px 0 24px;font-family:${FONT};">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="24" height="24" align="center" style="background:#104e32;color:#ffffff;font-weight:700;font-size:13px;line-height:24px;font-family:${FONT};">L</td>
<td style="padding-left:8px;font-size:13px;font-weight:600;color:${TEXT};font-family:${FONT};">Logly</td>
</tr></table>
<h1 style="margin:16px 0 0 0;font-size:20px;line-height:28px;color:${TEXT};font-weight:600;letter-spacing:-.01em;">${escapeHtml(title)}</h1>
<p style="margin:2px 0 0 0;font-size:13px;line-height:20px;color:${MUTED};">${escapeHtml(subtitle)}</p>
</td></tr>
${body}
<tr><td style="padding:16px 24px 24px 24px;font-family:${FONT};font-size:12px;line-height:18px;color:${MUTED};border-top:1px solid ${BORDER};">You get this because a Logly admin added you to the ${escapeHtml(report.cadence)} portfolio report. <a href="${escapeHtml(links.manageUrl)}" style="color:${MUTED};">Manage reports</a>${unsubscribe}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const textChange = (current: number, previous: number) =>
    formatChange(current, previous);
  const text = [
    `Logly ${title.toLowerCase()}`,
    subtitle,
    "",
    `Visitors: ${number(totals.visitors)} (${textChange(totals.visitors, totals.previousVisitors)} ${comparison(report.cadence)})`,
    `Events: ${number(totals.events)} (${textChange(totals.events, totals.previousEvents)})`,
    `Projects: ${totals.projects}${totals.attention ? `, ${totals.attention} need attention` : ""}`,
    ...(sections.attention && attention.length
      ? [
          "",
          "Needs attention:",
          ...attention.map(
            (row) =>
              `- ${row.name}: ${alertLabel(row)}${row.alert ? ` since ${shortDate(row.alert.openedAt)}` : ""}`,
          ),
        ]
      : []),
    ...(sections.movers && growth.length
      ? [
          "",
          "Biggest growth:",
          ...growth.map(
            (row) =>
              `- ${row.name}: ${number(row.previousVisitors)} -> ${number(row.visitors)} (${textChange(row.visitors, row.previousVisitors)})`,
          ),
        ]
      : []),
    ...(sections.movers && movers.length
      ? [
          "",
          "Top event movers:",
          ...movers.map((row) => {
            const mover = row.topMover as NonNullable<
              PortfolioProjectRow["topMover"]
            >;
            return `- ${row.name} · ${mover.name}: ${number(mover.previous)} -> ${number(mover.current)} (${textChange(mover.current, mover.previous)})`;
          }),
        ]
      : []),
    ...(sections.releases && releases.length
      ? [
          "",
          "Releases:",
          ...releases.map(
            (row) =>
              `- ${row.name}: ${row.latestRelease?.version} (${shortDate(row.latestRelease?.deployedAt ?? "")})`,
          ),
        ]
      : []),
    ...(sections.pages && topPages.length
      ? topPages.flatMap((pages) => [
          "",
          `${pages.view === "screen_view" ? "Top screens" : "Top pages"} · ${pages.project.name}:`,
          ...pages.rows
            .slice(0, REPORT_TOP_PAGES_ROWS)
            .map(
              (row) =>
                `- ${routeLabel(row.route)}: ${number(row.views)} (${textChange(row.views, row.previousViews)})`,
            ),
        ])
      : []),
    "",
    "All projects:",
    ...(rows.length
      ? rows.map(
          (row) =>
            `- ${row.name} (${row.organizationName}): ${number(row.visitors)} visitors (${textChange(row.visitors, row.previousVisitors)}), ${number(row.events)} events (${textChange(row.events, row.previousEvents)}), ${healthLabel[row.health]}`,
        )
      : ["- No projects in this report."]),
    "",
    `Open reports: ${links.manageUrl}`,
    links.unsubscribeUrl ? `Unsubscribe: ${links.unsubscribeUrl}` : "",
  ]
    .join("\n")
    .trimEnd();

  return { subject, html, text };
}
