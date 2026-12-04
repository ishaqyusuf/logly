import type {
  PortfolioProjectRow,
  PortfolioReport,
  ReportCadence,
  ReportHealth,
  ReportSections,
} from "@logly/utils";
import { REPORT_DEFAULT_SECTIONS } from "@logly/utils";
import { type SQL, sql } from "drizzle-orm";
import { type Database, getDatabase } from "../client";
import { getDashboardPages } from "./pages";

/**
 * Portfolio reports: the schedule, its recipients, the cross-project report
 * read model, and the per-send idempotency claim. Metrics for every project
 * in scope come from a fixed number of set-based statements (never a query
 * per project). Addresses are read at send time and never copied.
 */

export const PORTFOLIO_SCHEDULE_KEY = "portfolio";
/** Failed sends are retried until this many attempts (as the digest). */
export const REPORT_SEND_MAX_ATTEMPTS = 3;
/** A claim left in `sending` this long is treated as crashed and retried. */
export const REPORT_SEND_STALE_MINUTES = 15;
/** Most projects one report covers. */
export const REPORT_PROJECT_LIMIT = 200;
const OPERATOR_LIMIT = 100;
/** A project with an event this recent (and no open alert) is collecting. */
const COLLECTING_WITHIN_HOURS = 24;
/** Automatic events; visitors and pages already report them. */
const AUTOMATIC_EVENTS = [
  "page_view",
  "screen_view",
  "site_visit",
  "app_session",
];
const MOVER_MIN_EVENTS = 10;

const required = (db: Database | null) => {
  if (!db) throw new Error("Reports require the analytics database");
  return db;
};
const iso = (value: Date | string) => new Date(value).toISOString();
const uuidList = (ids: string[]) =>
  sql.join(
    ids.map((id) => sql`${id}::uuid`),
    sql`, `,
  );
const uuidArray = (ids: string[]): SQL =>
  ids.length ? sql`array[${uuidList(ids)}]::uuid[]` : sql`'{}'::uuid[]`;

export type ReportScheduleRow = {
  id: string;
  enabled: boolean;
  cadence: ReportCadence;
  dayOfWeek: number;
  sendHour: number;
  timezone: string;
  organizationId: string | null;
  organizationSlug: string | null;
  organizationName: string | null;
  sections: ReportSections;
  excludedProjectIds: string[];
  excludedProjectSlugs: string[];
  recipientUserIds: string[];
  updatedAt: string;
};

type ScheduleQueryRow = {
  id: string;
  enabled: boolean;
  cadence: ReportCadence;
  day_of_week: number;
  send_hour: number;
  timezone: string;
  organization_id: string | null;
  organization_slug: string | null;
  organization_name: string | null;
  sections: Partial<ReportSections> | null;
  excluded_project_ids: string[] | null;
  excluded_project_slugs: string[] | null;
  recipient_user_ids: string[] | null;
  updated_at: Date | string;
};

const scheduleSelect = sql`
  select s.id, s.enabled, s.cadence, s.day_of_week, s.send_hour, s.timezone,
    s.organization_id, o.slug as organization_slug, o.name as organization_name,
    s.sections, s.excluded_project_ids,
    coalesce((select array_agg(p.slug order by p.slug) from analytics_projects p
      where p.id = any(s.excluded_project_ids)), '{}') as excluded_project_slugs,
    coalesce((select array_agg(r.user_id order by r.created_at, r.user_id)
      from analytics_report_recipients r join "user" u on u.id = r.user_id
      where r.schedule_id = s.id and not u.banned), '{}') as recipient_user_ids,
    s.updated_at
  from analytics_report_schedules s
  left join analytics_organizations o on o.id = s.organization_id`;

const toSchedule = (row: ScheduleQueryRow): ReportScheduleRow => ({
  id: row.id,
  enabled: row.enabled,
  cadence: row.cadence,
  dayOfWeek: row.day_of_week,
  sendHour: row.send_hour,
  timezone: row.timezone,
  organizationId: row.organization_id,
  organizationSlug: row.organization_slug,
  organizationName: row.organization_name,
  sections: { ...REPORT_DEFAULT_SECTIONS, ...(row.sections ?? {}) },
  excludedProjectIds: row.excluded_project_ids ?? [],
  excludedProjectSlugs: row.excluded_project_slugs ?? [],
  recipientUserIds: row.recipient_user_ids ?? [],
  updatedAt: iso(row.updated_at),
});

export async function getReportSchedule(
  key = PORTFOLIO_SCHEDULE_KEY,
  db: Database | null = getDatabase(),
) {
  const rows = await required(db).execute<ScheduleQueryRow>(sql`
    ${scheduleSelect} where s.key = ${key} limit 1
  `);
  return rows[0] ? toSchedule(rows[0]) : null;
}

/**
 * Return the schedule, creating it (off, with the creator as the only
 * recipient) on first use. Concurrent first reads create exactly one row.
 */
export async function ensureReportSchedule(
  input: {
    creatorUserId: string;
    defaults: {
      cadence: ReportCadence;
      dayOfWeek: number;
      sendHour: number;
      timezone: string;
    };
    key?: string;
  },
  db: Database | null = getDatabase(),
) {
  const database = required(db);
  const key = input.key ?? PORTFOLIO_SCHEDULE_KEY;
  const existing = await getReportSchedule(key, database);
  if (existing) return existing;
  await database.execute(sql`
    with created as (
      insert into analytics_report_schedules
        (key, cadence, day_of_week, send_hour, timezone, created_by)
      values (${key}, ${input.defaults.cadence}, ${input.defaults.dayOfWeek},
        ${input.defaults.sendHour}, ${input.defaults.timezone},
        (select id from "user" where id = ${input.creatorUserId}))
      on conflict (key) do nothing
      returning id
    )
    insert into analytics_report_recipients (schedule_id, user_id)
    select created.id, u.id from created
    join "user" u on u.id = ${input.creatorUserId} and not u.banned
    on conflict do nothing
  `);
  const schedule = await getReportSchedule(key, database);
  if (!schedule) throw new Error("Report schedule could not be created");
  return schedule;
}

export type ReportOperatorRow = { id: string; name: string; role: string };

/** Operators who can receive reports (no addresses). */
export async function listReportOperators(db: Database | null = getDatabase()) {
  const rows = await required(db).execute<{
    id: string;
    name: string;
    role: string | null;
  }>(sql`
    select id, name, role from "user"
    where not banned
    order by created_at, id
    limit ${OPERATOR_LIMIT}
  `);
  return rows.map(
    (row): ReportOperatorRow => ({
      id: row.id,
      name: row.name,
      role: row.role ?? "user",
    }),
  );
}

export type ReportScheduleChanges = {
  enabled?: boolean;
  cadence?: ReportCadence;
  dayOfWeek?: number;
  sendHour?: number;
  timezone?: string;
  /** Organization slug, or null for every project. */
  organizationSlug?: string | null;
  recipientUserIds?: string[];
  sections?: ReportSections;
  excludedProjectSlugs?: string[];
};

export type UpdateReportScheduleResult =
  | { status: "saved"; schedule: ReportScheduleRow }
  | { status: "not_found" }
  | { status: "organization_not_found" }
  | { status: "recipient_not_found"; userIds: string[] }
  | { status: "project_not_found"; slugs: string[] };

/**
 * Apply validated changes in one transaction. Slugs are resolved to ids;
 * unknown organizations, projects or operators reject the whole update.
 */
export async function updateReportSchedule(
  id: string,
  changes: ReportScheduleChanges,
  db: Database | null = getDatabase(),
): Promise<UpdateReportScheduleResult> {
  return required(db).transaction(async (tx) => {
    const database = tx as unknown as Database;
    const [current] = await database.execute<{ id: string }>(sql`
      select id from analytics_report_schedules where id = ${id}::uuid for update
    `);
    if (!current) return { status: "not_found" as const };

    const sets: SQL[] = [];
    if (changes.enabled !== undefined)
      sets.push(sql`enabled = ${changes.enabled}`);
    if (changes.cadence !== undefined)
      sets.push(sql`cadence = ${changes.cadence}`);
    if (changes.dayOfWeek !== undefined)
      sets.push(sql`day_of_week = ${changes.dayOfWeek}`);
    if (changes.sendHour !== undefined)
      sets.push(sql`send_hour = ${changes.sendHour}`);
    if (changes.timezone !== undefined)
      sets.push(sql`timezone = ${changes.timezone}`);
    if (changes.sections !== undefined)
      sets.push(sql`sections = ${JSON.stringify(changes.sections)}::jsonb`);
    if (changes.organizationSlug !== undefined) {
      if (changes.organizationSlug === null) {
        sets.push(sql`organization_id = null`);
      } else {
        const [organization] = await database.execute<{ id: string }>(sql`
          select id from analytics_organizations where slug = ${changes.organizationSlug}
        `);
        if (!organization) return { status: "organization_not_found" as const };
        sets.push(sql`organization_id = ${organization.id}::uuid`);
      }
    }
    if (changes.excludedProjectSlugs !== undefined) {
      const slugs = [...new Set(changes.excludedProjectSlugs)];
      const found = slugs.length
        ? await database.execute<{ id: string; slug: string }>(sql`
            select id, slug from analytics_projects
            where slug in (${sql.join(
              slugs.map((slug) => sql`${slug}`),
              sql`, `,
            )})
          `)
        : [];
      const missing = slugs.filter(
        (slug) => !found.some((row) => row.slug === slug),
      );
      if (missing.length)
        return { status: "project_not_found" as const, slugs: missing };
      sets.push(
        sql`excluded_project_ids = ${uuidArray(found.map((row) => row.id))}`,
      );
    }
    if (changes.recipientUserIds !== undefined) {
      const userIds = [...new Set(changes.recipientUserIds)];
      const found = userIds.length
        ? await database.execute<{ id: string }>(sql`
            select id from "user" where not banned and id in (${sql.join(
              userIds.map((userId) => sql`${userId}`),
              sql`, `,
            )})
          `)
        : [];
      const missing = userIds.filter(
        (userId) => !found.some((row) => row.id === userId),
      );
      if (missing.length)
        return { status: "recipient_not_found" as const, userIds: missing };
      await database.execute(sql`
        delete from analytics_report_recipients where schedule_id = ${id}::uuid
          ${
            userIds.length
              ? sql`and user_id not in (${sql.join(
                  userIds.map((userId) => sql`${userId}`),
                  sql`, `,
                )})`
              : sql``
          }
      `);
      if (userIds.length)
        await database.execute(sql`
          insert into analytics_report_recipients (schedule_id, user_id)
          values ${sql.join(
            userIds.map((userId) => sql`(${id}::uuid, ${userId})`),
            sql`, `,
          )}
          on conflict do nothing
        `);
    }
    sets.push(sql`updated_at = now()`);
    await database.execute(sql`
      update analytics_report_schedules set ${sql.join(sets, sql`, `)}
      where id = ${id}::uuid
    `);
    const [row] = await database.execute<ScheduleQueryRow>(sql`
      ${scheduleSelect} where s.id = ${id}::uuid
    `);
    if (!row) return { status: "not_found" as const };
    return { status: "saved" as const, schedule: toSchedule(row) };
  });
}

/** Remove one recipient (signed unsubscribe link). */
export async function removeReportRecipient(
  input: { scheduleId: string; userId: string },
  db: Database | null = getDatabase(),
) {
  const rows = await required(db).execute<{ user_id: string }>(sql`
    delete from analytics_report_recipients
    where schedule_id = ${input.scheduleId}::uuid and user_id = ${input.userId}
    returning user_id
  `);
  return rows.length > 0;
}

/** Enabled schedules that have at least one active recipient. */
export async function listEnabledReportSchedules(
  db: Database | null = getDatabase(),
) {
  const rows = await required(db).execute<ScheduleQueryRow>(sql`
    ${scheduleSelect}
    where s.enabled and exists (
      select 1 from analytics_report_recipients r join "user" u on u.id = r.user_id
      where r.schedule_id = s.id and not u.banned
    )
    order by s.key
  `);
  return rows.map(toSchedule);
}

export type ReportRecipientRow = { userId: string; email: string };

/** Active recipients with addresses, read at send time only. */
export async function listReportRecipients(
  scheduleId: string,
  db: Database | null = getDatabase(),
): Promise<ReportRecipientRow[]> {
  const rows = await required(db).execute<{ id: string; email: string }>(sql`
    select u.id, u.email from analytics_report_recipients r
    join "user" u on u.id = r.user_id
    where r.schedule_id = ${scheduleId}::uuid and not u.banned
    order by r.created_at, u.id
  `);
  return rows.map((row) => ({ userId: row.id, email: row.email }));
}

/** Claim one send; see `claimEmailSend` for the rules. */
export async function claimReportSend(
  input: {
    scheduleId: string;
    periodKey: string;
    cadence: ReportCadence;
    periodLabel: string;
    userId: string;
    now: Date;
  },
  db: Database | null = getDatabase(),
) {
  const now = input.now.toISOString();
  const rows = await required(db).execute<{ id: string }>(sql`
    insert into analytics_report_sends
      (schedule_id, period_key, cadence, period_label, user_id, status, attempts, claimed_at)
    values (${input.scheduleId}::uuid, ${input.periodKey}, ${input.cadence},
      ${input.periodLabel}, ${input.userId}, 'sending', 1, ${now}::timestamptz)
    on conflict (schedule_id, period_key, user_id) do update set
      status = 'sending',
      attempts = analytics_report_sends.attempts + 1,
      claimed_at = excluded.claimed_at,
      error = null
    where (analytics_report_sends.status = 'failed'
        and analytics_report_sends.attempts < ${REPORT_SEND_MAX_ATTEMPTS})
      or (analytics_report_sends.status = 'sending'
        and analytics_report_sends.claimed_at
          < excluded.claimed_at - make_interval(mins => ${REPORT_SEND_STALE_MINUTES}))
    returning id
  `);
  return rows[0]?.id ?? null;
}

/** Record the outcome: `sent`, `failed` (retryable) or `rejected`. */
export async function finishReportSend(
  id: string,
  result:
    | { status: "sent"; id: string | null }
    | { status: "failed"; error: string; retryable: boolean },
  now: Date,
  db: Database | null = getDatabase(),
) {
  const status =
    result.status === "sent"
      ? "sent"
      : result.retryable
        ? "failed"
        : "rejected";
  await required(db).execute(sql`
    update analytics_report_sends set
      status = ${status},
      provider_message_id = ${result.status === "sent" ? result.id : null},
      error = ${result.status === "failed" ? result.error.slice(0, 300) : null},
      sent_at = ${result.status === "sent" ? now.toISOString() : null}::timestamptz
    where id = ${id}::uuid
  `);
}

export type ReportDeliveryRow = {
  periodKey: string;
  periodLabel: string;
  cadence: ReportCadence;
  sentAt: string;
  recipients: number;
  delivered: number;
  failed: number;
};

/** Latest periods sent for a schedule, newest first. */
export async function listReportDeliveries(
  scheduleId: string,
  limit = 20,
  db: Database | null = getDatabase(),
): Promise<ReportDeliveryRow[]> {
  const rows = await required(db).execute<{
    period_key: string;
    period_label: string;
    cadence: ReportCadence;
    sent_at: Date | string;
    recipients: number;
    delivered: number;
    failed: number;
  }>(sql`
    select period_key, max(period_label) as period_label, max(cadence) as cadence,
      coalesce(max(sent_at), max(claimed_at)) as sent_at,
      count(*)::int as recipients,
      count(*) filter (where status = 'sent')::int as delivered,
      count(*) filter (where status in ('failed', 'rejected'))::int as failed
    from analytics_report_sends
    where schedule_id = ${scheduleId}::uuid
    group by period_key
    order by min(claimed_at) desc
    limit ${Math.min(Math.max(Math.trunc(limit), 1), 100)}
  `);
  return rows.map((row) => ({
    periodKey: row.period_key,
    periodLabel: row.period_label,
    cadence: row.cadence,
    sentAt: iso(row.sent_at),
    recipients: row.recipients,
    delivered: row.delivered,
    failed: row.failed,
  }));
}

// --- Portfolio read model ----------------------------------------------------

export type PortfolioReportQuery = {
  cadence: ReportCadence;
  timezone: string;
  /** null = every enabled project. */
  organization: { id: string; slug: string; name: string } | null;
  excludedProjectIds: string[];
  period: {
    start: Date;
    end: Date;
    previousStart: Date;
    label: string;
    previousLabel: string;
  };
  /** Local calendar days (`YYYY-MM-DD`, oldest first) for the sparkline. */
  spark: { start: Date; days: string[] };
  now: Date;
};

type ScopeRow = {
  id: string;
  slug: string;
  name: string;
  organization_slug: string;
  organization_name: string;
};

function healthOf(
  lastEventAt: string | null,
  alert: PortfolioProjectRow["alert"],
  now: Date,
): ReportHealth {
  if (alert?.kind === "stopped") return "stopped";
  if (alert) return "quiet";
  if (
    lastEventAt &&
    now.getTime() - new Date(lastEventAt).getTime() <=
      COLLECTING_WITHIN_HOURS * 3_600_000
  )
    return "collecting";
  return "idle";
}

/**
 * The portfolio report for one period. Five bounded statements cover every
 * project in scope: scope, window totals (current and previous by
 * conditional aggregation), daily visitors for the sparkline, per-project top
 * event mover, and status (latest event via a backward index probe, open
 * alert, period releases). All event reads use `(project_id, occurred_at)`.
 */
export async function getPortfolioReport(
  input: PortfolioReportQuery,
  db: Database | null = getDatabase(),
): Promise<PortfolioReport> {
  const database = required(db);
  const scope = await database.execute<ScopeRow>(sql`
    select p.id, p.slug, p.name, o.slug as organization_slug, o.name as organization_name
    from analytics_projects p
    join analytics_organizations o on o.id = p.organization_id
    where p.enabled
      ${input.organization ? sql`and p.organization_id = ${input.organization.id}::uuid` : sql``}
    order by o.name, o.slug, p.name, p.slug
    limit ${REPORT_PROJECT_LIMIT}
  `);
  const scopeName = input.organization?.name ?? "All projects";
  const base = {
    cadence: input.cadence,
    timezone: input.timezone,
    period: {
      start: input.period.start.toISOString(),
      end: input.period.end.toISOString(),
      label: input.period.label,
    },
    previousPeriod: {
      start: input.period.previousStart.toISOString(),
      end: input.period.start.toISOString(),
      label: input.period.previousLabel,
    },
    scope: {
      organizationSlug: input.organization?.slug ?? null,
      name: scopeName,
    },
  };
  if (!scope.length)
    return {
      ...base,
      totals: {
        visitors: 0,
        previousVisitors: 0,
        events: 0,
        previousEvents: 0,
        projects: 0,
        attention: 0,
        releases: 0,
      },
      projects: [],
    };

  const ids = uuidList(scope.map((row) => row.id));
  const start = input.period.start.toISOString();
  const end = input.period.end.toISOString();
  const previousStart = input.period.previousStart.toISOString();
  const sparkStart = input.spark.start.toISOString();
  const automatic = sql.join(
    AUTOMATIC_EVENTS.map((name) => sql`${name}`),
    sql`, `,
  );

  const [totals, spark, movers, status] = await Promise.all([
    database.execute<{
      project_id: string;
      visitors: number;
      previous_visitors: number;
      events: number;
      previous_events: number;
      web: boolean;
      mobile: boolean;
    }>(sql`
      select project_id,
        count(distinct visitor_key) filter (where occurred_at >= ${start}::timestamptz)::int as visitors,
        count(distinct visitor_key) filter (where occurred_at < ${start}::timestamptz)::int as previous_visitors,
        count(*) filter (where occurred_at >= ${start}::timestamptz)::int as events,
        count(*) filter (where occurred_at < ${start}::timestamptz)::int as previous_events,
        bool_or(source = 'browser') as web,
        bool_or(source = 'mobile') as mobile
      from analytics_events
      where project_id in (${ids})
        and occurred_at >= ${previousStart}::timestamptz and occurred_at < ${end}::timestamptz
      group by project_id
    `),
    database.execute<{ project_id: string; day: string; visitors: number }>(sql`
      select project_id,
        to_char((occurred_at at time zone ${input.timezone})::date, 'YYYY-MM-DD') as day,
        count(distinct visitor_key)::int as visitors
      from analytics_events
      where project_id in (${ids})
        and occurred_at >= ${sparkStart}::timestamptz and occurred_at < ${end}::timestamptz
      group by 1, 2
    `),
    database.execute<{
      project_id: string;
      name: string;
      current: number;
      previous: number;
    }>(sql`
      with counts as (
        select project_id, name,
          count(*) filter (where occurred_at >= ${start}::timestamptz)::int as current,
          count(*) filter (where occurred_at < ${start}::timestamptz)::int as previous
        from analytics_events
        where project_id in (${ids})
          and occurred_at >= ${previousStart}::timestamptz and occurred_at < ${end}::timestamptz
          and name not in (${automatic})
        group by project_id, name
      )
      select distinct on (project_id) project_id, name, current, previous
      from counts
      where current <> previous and greatest(current, previous) >= ${MOVER_MIN_EVENTS}
      order by project_id, abs(current - previous) desc, name
    `),
    database.execute<{
      id: string;
      last_event_at: Date | string | null;
      severity: string | null;
      opened_at: Date | string | null;
      version: string | null;
      deployed_at: Date | string | null;
      releases: number;
    }>(sql`
      select p.id,
        (select e.occurred_at from analytics_events e
          where e.project_id = p.id order by e.occurred_at desc limit 1) as last_event_at,
        a.severity, a.opened_at,
        r.version, r.deployed_at,
        (select count(*)::int from analytics_releases c
          where c.project_id = p.id and c.deployed_at >= ${start}::timestamptz
            and c.deployed_at < ${end}::timestamptz) as releases
      from analytics_projects p
      left join analytics_tracking_alerts a
        on a.project_id = p.id and a.resolved_at is null
      left join lateral (
        select version, deployed_at from analytics_releases r
        where r.project_id = p.id and r.deployed_at >= ${start}::timestamptz
          and r.deployed_at < ${end}::timestamptz
        order by r.deployed_at desc limit 1
      ) r on true
      where p.id in (${ids})
    `),
  ]);

  const excluded = new Set(input.excludedProjectIds);
  const totalsBy = new Map(totals.map((row) => [row.project_id, row]));
  const moverBy = new Map(movers.map((row) => [row.project_id, row]));
  const statusBy = new Map(status.map((row) => [row.id, row]));
  const sparkBy = new Map<string, Map<string, number>>();
  for (const row of spark) {
    let days = sparkBy.get(row.project_id);
    if (!days) {
      days = new Map();
      sparkBy.set(row.project_id, days);
    }
    days.set(row.day, row.visitors);
  }

  const projects = scope.map((project): PortfolioProjectRow => {
    const total = totalsBy.get(project.id);
    const mover = moverBy.get(project.id);
    const state = statusBy.get(project.id);
    const lastEventAt = state?.last_event_at ? iso(state.last_event_at) : null;
    const alert =
      state?.severity && state.opened_at
        ? {
            kind:
              state.severity === "stopped"
                ? ("stopped" as const)
                : ("dropped" as const),
            openedAt: iso(state.opened_at),
          }
        : null;
    const days = sparkBy.get(project.id);
    return {
      slug: project.slug,
      name: project.name,
      organizationSlug: project.organization_slug,
      organizationName: project.organization_name,
      surface:
        total?.web && total.mobile
          ? "mixed"
          : total?.mobile
            ? "mobile"
            : total?.web
              ? "web"
              : "none",
      visitors: total?.visitors ?? 0,
      previousVisitors: total?.previous_visitors ?? 0,
      events: total?.events ?? 0,
      previousEvents: total?.previous_events ?? 0,
      dailyVisitors: input.spark.days.map((day) => days?.get(day) ?? 0),
      health: healthOf(lastEventAt, alert, input.now),
      lastEventAt,
      alert,
      topMover: mover
        ? { name: mover.name, current: mover.current, previous: mover.previous }
        : null,
      latestRelease:
        state?.version && state.deployed_at
          ? { version: state.version, deployedAt: iso(state.deployed_at) }
          : null,
      excluded: excluded.has(project.id),
    };
  });

  const included = projects.filter((row) => !row.excluded);
  const releaseCount = scope
    .filter((row) => !excluded.has(row.id))
    .reduce((sum, row) => sum + (statusBy.get(row.id)?.releases ?? 0), 0);
  return {
    ...base,
    totals: {
      visitors: included.reduce((sum, row) => sum + row.visitors, 0),
      previousVisitors: included.reduce(
        (sum, row) => sum + row.previousVisitors,
        0,
      ),
      events: included.reduce((sum, row) => sum + row.events, 0),
      previousEvents: included.reduce(
        (sum, row) => sum + row.previousEvents,
        0,
      ),
      projects: included.length,
      attention: included.filter((row) => row.alert).length,
      releases: releaseCount,
    },
    projects,
  };
}

/** Organization by slug, for report scope. */
export async function getReportOrganization(
  slug: string,
  db: Database | null = getDatabase(),
) {
  const rows = await required(db).execute<{
    id: string;
    slug: string;
    name: string;
  }>(
    sql`select id, slug, name from analytics_organizations where slug = ${slug} limit 1`,
  );
  return rows[0] ?? null;
}

/** Top pages for a few projects, reusing the Pages report query. */
export async function getReportTopPages(
  projects: Array<{ slug: string; name: string }>,
  window: { start: Date; end: Date; previousStart: Date },
  limit = 3,
  db: Database | null = getDatabase(),
) {
  const database = required(db);
  return Promise.all(
    projects.map(async (project) => {
      const pages = await getDashboardPages(
        { project: project.slug, range: "7d", window },
        database,
      );
      return {
        project: { name: project.name, slug: project.slug },
        view: pages.view,
        rows: pages.pages.slice(0, limit).map((row) => ({
          route: row.route,
          views: row.views,
          previousViews: row.previousViews,
        })),
      };
    }),
  );
}
