import type { ReportScheduleChanges } from "@logly/db/queries";
import type { RenderedEmail, ReportUnsubscribeClaim } from "@logly/email";
import {
  isReportCadence,
  type PortfolioReport,
  parseReportSections,
  REPORT_MAX_EXCLUDED_PROJECTS,
  REPORT_MAX_RECIPIENTS,
  REPORT_SECTION_KEYS,
  type ReportCadence,
  type ReportDelivery,
  type ReportSchedule,
  type ReportSections,
  type ReportSettingsResponse,
} from "@logly/utils";
import { isTrustedSameOrigin } from "./request-origin";

/**
 * Request handling for portfolio reports, with dependencies injected so the
 * auth, validation and response rules are testable without a database or
 * provider. Reads need an admin session; writes are also same-origin.
 */

type SessionUser = { id: string; role?: string | null; email: string };

function reply(body: unknown, status: number) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

async function requireAdmin(
  getUser: () => Promise<SessionUser | null>,
): Promise<SessionUser | Response> {
  const user = await getUser();
  if (user?.role !== "admin") return reply({ error: "Unauthorized" }, 401);
  return user;
}

async function readJson(request: Request, limit = 8_000) {
  const text = await request.text().catch(() => "");
  if (text.length > limit) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;

function isValidTimeZone(value: string) {
  if (!value || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export type ParsedReportUpdate =
  | { ok: true; changes: ReportScheduleChanges }
  | { ok: false; error: string };

/** Validate a partial schedule update; unknown fields are rejected. */
export function parseReportUpdate(body: unknown): ParsedReportUpdate {
  if (!body || typeof body !== "object" || Array.isArray(body))
    return { ok: false, error: "Expected a JSON object" };
  const value = body as Record<string, unknown>;
  const allowed = new Set([
    "enabled",
    "cadence",
    "dayOfWeek",
    "sendHour",
    "timezone",
    "organizationSlug",
    "recipientUserIds",
    "sections",
    "excludedProjectSlugs",
  ]);
  const unknown = Object.keys(value).filter((key) => !allowed.has(key));
  if (unknown.length)
    return { ok: false, error: `Unknown field: ${unknown[0]}` };
  const changes: ReportScheduleChanges = {};
  if ("enabled" in value) {
    if (typeof value.enabled !== "boolean")
      return { ok: false, error: "enabled must be a boolean" };
    changes.enabled = value.enabled;
  }
  if ("cadence" in value) {
    if (!isReportCadence(value.cadence))
      return { ok: false, error: "cadence must be daily, weekly or monthly" };
    changes.cadence = value.cadence;
  }
  if ("dayOfWeek" in value) {
    if (
      !Number.isInteger(value.dayOfWeek) ||
      (value.dayOfWeek as number) < 1 ||
      (value.dayOfWeek as number) > 7
    )
      return { ok: false, error: "dayOfWeek must be 1 (Monday) to 7 (Sunday)" };
    changes.dayOfWeek = value.dayOfWeek as number;
  }
  if ("sendHour" in value) {
    if (
      !Number.isInteger(value.sendHour) ||
      (value.sendHour as number) < 0 ||
      (value.sendHour as number) > 23
    )
      return { ok: false, error: "sendHour must be 0 to 23" };
    changes.sendHour = value.sendHour as number;
  }
  if ("timezone" in value) {
    if (typeof value.timezone !== "string" || !isValidTimeZone(value.timezone))
      return { ok: false, error: "timezone must be an IANA time zone" };
    changes.timezone = value.timezone;
  }
  if ("organizationSlug" in value) {
    if (
      value.organizationSlug !== null &&
      (typeof value.organizationSlug !== "string" ||
        !SLUG.test(value.organizationSlug))
    )
      return { ok: false, error: "organizationSlug must be a slug or null" };
    changes.organizationSlug = value.organizationSlug as string | null;
  }
  if ("recipientUserIds" in value) {
    const ids = value.recipientUserIds;
    if (
      !Array.isArray(ids) ||
      ids.length > REPORT_MAX_RECIPIENTS ||
      !ids.every((id) => typeof id === "string" && id && id.length <= 200)
    )
      return {
        ok: false,
        error: `recipientUserIds must be up to ${REPORT_MAX_RECIPIENTS} operator ids`,
      };
    changes.recipientUserIds = ids as string[];
  }
  if ("sections" in value) {
    const sections = value.sections;
    if (
      !sections ||
      typeof sections !== "object" ||
      Array.isArray(sections) ||
      !REPORT_SECTION_KEYS.every(
        (key) =>
          typeof (sections as Record<string, unknown>)[key] === "boolean",
      ) ||
      Object.keys(sections).length !== REPORT_SECTION_KEYS.length
    )
      return {
        ok: false,
        error: `sections must set ${REPORT_SECTION_KEYS.join(", ")} as booleans`,
      };
    changes.sections = sections as ReportSections;
  }
  if ("excludedProjectSlugs" in value) {
    const slugs = value.excludedProjectSlugs;
    if (
      !Array.isArray(slugs) ||
      slugs.length > REPORT_MAX_EXCLUDED_PROJECTS ||
      !slugs.every((slug) => typeof slug === "string" && SLUG.test(slug))
    )
      return {
        ok: false,
        error: `excludedProjectSlugs must be up to ${REPORT_MAX_EXCLUDED_PROJECTS} project slugs`,
      };
    changes.excludedProjectSlugs = slugs as string[];
  }
  return { ok: true, changes };
}

// --- Settings ----------------------------------------------------------------

export type ReportSettingsDependencies = {
  getUser: () => Promise<SessionUser | null>;
  load: (user: SessionUser) => Promise<ReportSettingsResponse>;
};

export async function handleGetReportSettings(
  dependencies: ReportSettingsDependencies,
) {
  const user = await requireAdmin(dependencies.getUser);
  if (user instanceof Response) return user;
  try {
    return reply(await dependencies.load(user), 200);
  } catch (error) {
    console.error("Report settings failed to load", error);
    return reply({ error: "Could not load report settings" }, 500);
  }
}

export type UpdateReportOutcome =
  | { status: "saved"; schedule: ReportSchedule }
  | { status: "not_found" }
  | { status: "organization_not_found" }
  | { status: "recipient_not_found"; userIds: string[] }
  | { status: "project_not_found"; slugs: string[] };

export type UpdateReportDependencies = {
  getUser: () => Promise<SessionUser | null>;
  save: (
    changes: ReportScheduleChanges,
    user: SessionUser,
  ) => Promise<UpdateReportOutcome>;
};

export async function handleUpdateReportSettings(
  request: Request,
  dependencies: UpdateReportDependencies,
) {
  if (!isTrustedSameOrigin(request))
    return reply({ error: "Invalid request origin" }, 403);
  const user = await requireAdmin(dependencies.getUser);
  if (user instanceof Response) return user;
  const body = await readJson(request);
  if (body === undefined) return reply({ error: "Body too large" }, 413);
  const parsed = parseReportUpdate(body);
  if (!parsed.ok) return reply({ error: parsed.error }, 400);
  try {
    const result = await dependencies.save(parsed.changes, user);
    switch (result.status) {
      case "saved":
        return reply(result.schedule, 200);
      case "not_found":
        return reply({ error: "Report schedule not found" }, 404);
      case "organization_not_found":
        return reply({ error: "Organization not found" }, 400);
      case "recipient_not_found":
        return reply(
          { error: "Unknown or banned operator", userIds: result.userIds },
          400,
        );
      case "project_not_found":
        return reply({ error: "Unknown project", slugs: result.slugs }, 400);
    }
  } catch (error) {
    console.error("Report settings failed to save", error);
    return reply({ error: "Could not save report settings" }, 500);
  }
}

// --- Portfolio, preview and history -----------------------------------------

export type ReportScopeQuery = {
  cadence?: ReportCadence;
  /** undefined = schedule's scope; null = all projects. */
  organizationSlug?: string | null;
  sections?: ReportSections;
};

/** `?cadence=&organization=&sections=`; `organization=all` means every project. */
export function parseReportScopeQuery(
  params: URLSearchParams,
): { ok: true; query: ReportScopeQuery } | { ok: false; error: string } {
  const query: ReportScopeQuery = {};
  const cadence = params.get("cadence");
  if (cadence !== null) {
    if (!isReportCadence(cadence))
      return { ok: false, error: "cadence must be daily, weekly or monthly" };
    query.cadence = cadence;
  }
  const organization = params.get("organization");
  if (organization !== null) {
    if (organization === "" || organization === "all")
      query.organizationSlug = null;
    else if (SLUG.test(organization)) query.organizationSlug = organization;
    else return { ok: false, error: "organization must be a slug or all" };
  }
  const sections = params.get("sections");
  if (sections !== null) {
    if (sections.length > 100)
      return { ok: false, error: "sections is too long" };
    query.sections = parseReportSections(sections);
  }
  return { ok: true, query };
}

export type PortfolioDependencies = {
  getUser: () => Promise<SessionUser | null>;
  load: (query: ReportScopeQuery) => Promise<PortfolioReport | null>;
};

export async function handlePortfolioReport(
  request: Request,
  dependencies: PortfolioDependencies,
) {
  const user = await requireAdmin(dependencies.getUser);
  if (user instanceof Response) return user;
  const parsed = parseReportScopeQuery(new URL(request.url).searchParams);
  if (!parsed.ok) return reply({ error: parsed.error }, 400);
  try {
    const report = await dependencies.load(parsed.query);
    if (!report) return reply({ error: "Organization not found" }, 404);
    return reply(report, 200);
  } catch (error) {
    console.error("Portfolio report failed", error);
    return reply({ error: "Could not load the portfolio report" }, 500);
  }
}

export type PreviewDependencies = {
  getUser: () => Promise<SessionUser | null>;
  render: (query: ReportScopeQuery) => Promise<RenderedEmail | null>;
};

export async function handleReportPreview(
  request: Request,
  dependencies: PreviewDependencies,
) {
  const user = await requireAdmin(dependencies.getUser);
  if (user instanceof Response) return user;
  const params = new URL(request.url).searchParams;
  const parsed = parseReportScopeQuery(params);
  if (!parsed.ok) return reply({ error: parsed.error }, 400);
  try {
    const email = await dependencies.render(parsed.query);
    if (!email) return reply({ error: "Organization not found" }, 404);
    if (params.get("format") === "text")
      return new Response(`Subject: ${email.subject}\n\n${email.text}`, {
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    return new Response(email.html, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Report-Subject": encodeURIComponent(email.subject),
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; img-src https: data:; frame-ancestors 'self'",
      },
    });
  } catch (error) {
    console.error("Report preview failed", error);
    return reply({ error: "Could not render the report" }, 500);
  }
}

export type TestReportDependencies = {
  getUser: () => Promise<SessionUser | null>;
  transportEnabled: boolean;
  transportReason?: string;
  send: (to: string) => Promise<"sent" | "failed">;
};

/** Sends the saved report to the signed-in admin; not recorded. */
export async function handleTestReport(
  request: Request,
  dependencies: TestReportDependencies,
) {
  if (!isTrustedSameOrigin(request))
    return reply({ error: "Invalid request origin" }, 403);
  const user = await requireAdmin(dependencies.getUser);
  if (user instanceof Response) return user;
  if (!dependencies.transportEnabled)
    return reply(
      {
        error: `${dependencies.transportReason ?? "Email is disabled"}. Use the preview instead.`,
        reason: dependencies.transportReason ?? "Email is disabled",
      },
      409,
    );
  try {
    const result = await dependencies.send(user.email);
    if (result === "failed")
      return reply({ error: "The provider rejected the message" }, 502);
    return reply({ sent: true }, 200);
  } catch (error) {
    console.error("Test report failed", error);
    return reply({ error: "Could not send the test report" }, 500);
  }
}

export type HistoryDependencies = {
  getUser: () => Promise<SessionUser | null>;
  load: () => Promise<ReportDelivery[]>;
};

export async function handleReportHistory(dependencies: HistoryDependencies) {
  const user = await requireAdmin(dependencies.getUser);
  if (user instanceof Response) return user;
  try {
    return reply(await dependencies.load(), 200);
  } catch (error) {
    console.error("Report history failed", error);
    return reply({ error: "Could not load report history" }, 500);
  }
}

// --- Unsubscribe (public, signed token) -------------------------------------

export type ReportUnsubscribeDependencies = {
  verify: (token: string | null) => ReportUnsubscribeClaim | null;
  remove: (claim: ReportUnsubscribeClaim) => Promise<boolean>;
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function page(title: string, body: string, status = 200) {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;background:#f7f7f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#121212;">
<main style="max-width:420px;margin:64px auto;padding:24px;background:#fff;border:1px solid #e6e6e6;">
<p style="margin:0;font-size:13px;font-weight:600;">Logly</p>
<h1 style="margin:12px 0 0;font-size:20px;font-weight:600;">${escapeHtml(title)}</h1>
${body}
</main></body></html>`,
    {
      status,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex",
      },
    },
  );
}

const PARAGRAPH = 'style="font-size:14px;line-height:22px;color:#4d4d4d;"';

/**
 * GET shows a confirmation and changes nothing (mail scanners prefetch
 * links); POST, including RFC 8058 one-click, removes the recipient.
 */
export async function handleReportUnsubscribe(
  request: Request,
  dependencies: ReportUnsubscribeDependencies,
) {
  const url = new URL(request.url);
  const claim = dependencies.verify(url.searchParams.get("token"));
  if (!claim)
    return page(
      "Link not valid",
      `<p ${PARAGRAPH}>This unsubscribe link is invalid or has expired. Ask a Logly admin to change the report recipients.</p>`,
      400,
    );
  if (request.method === "GET")
    return page(
      "Stop receiving portfolio reports?",
      `<form method="post" action="${escapeHtml(`${url.pathname}?${url.searchParams}`)}">
<button type="submit" style="margin-top:16px;background:#121212;color:#fff;border:0;padding:10px 16px;font-size:14px;font-weight:500;cursor:pointer;">Unsubscribe</button>
</form>`,
    );
  try {
    const removed = await dependencies.remove(claim);
    return page(
      removed ? "Unsubscribed" : "Already unsubscribed",
      `<p ${PARAGRAPH}>You won't receive Logly portfolio reports. An admin can add you back on the Reports page.</p>`,
    );
  } catch {
    return page(
      "Something went wrong",
      `<p ${PARAGRAPH}>Please try the link again later.</p>`,
      500,
    );
  }
}
