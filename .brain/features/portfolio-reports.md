# Portfolio reports

Implemented locally 2026-12-04 (unreleased): backend, API and the `/reports`
page (Ledger redesign, [ADR 0022](../decisions/0022-ledger-dashboard-and-midday-table-core.md)). See
[ADR 0021](../decisions/0021-portfolio-reports-scheduled-cross-project-email.md).
Builds on the [email digest](email-digest.md) channel.

One scheduled email, plus a dashboard read, covering every project in scope
for the last complete day, week or month. It answers "how are my projects
doing?" without opening each one. It holds counts only, never identities or
addresses.

## What a report contains

`getPortfolioReport` (`packages/db/src/queries/reports.ts`) builds a
`PortfolioReport` (`packages/utils/src/reports.ts`) for one period:

- Totals: visitors, events, the previous period's values, the number of
  projects, projects needing attention, and releases in the period. Excluded
  projects are left out.
- One row per project (at most 200):
  - visitors, events and the previous period's values
  - a 14-day distinct-visitor sparkline, in local days
  - surface (`web` | `mobile` | `mixed` | `none`, from `site_visit` and
    `app_session`)
  - health
  - last event time
  - open tracking alert
  - top event mover
  - latest release deployed during the period
  - `excluded` flag
- Health:
  - `stopped`: an open `stopped` alert
  - `quiet`: an open `dropped` alert
  - `collecting`: an event in the last 24 h
  - `idle`: none of the above
- Top mover: the event name with the largest absolute change, with at least
  10 events in one of the two periods. Automatic events (`page_view`,
  `screen_view`, `site_visit`, `app_session`) are left out.

## Email

`renderPortfolioReportEmail` (`packages/email/src/report-render.ts`)
produces monochrome, table-based HTML (560 px, inline styles, no images or
scripts) and a plain-text version with the same facts.

- Subject: `Logly <cadence> report · <scope> · <period label>`.
- Body, in order:
  1. KPI cells.
  2. Needs attention (`attention`).
  3. Biggest growth (up to 3 projects, at least 20 visitors) and top event
     movers (`movers`).
  4. Releases (`releases`).
  5. Top pages or screens for the 3 largest projects (`pages`, off by
     default; reuses `getDashboardPages`).
  6. All projects.
- Footer: "Manage reports" (`/reports`) and an unsubscribe link.
- Every scheduled email carries `List-Unsubscribe` and `List-Unsubscribe-Post`.

## Settings (one workspace schedule, admin only)

- `analytics_report_schedules` has one row, `key = 'portfolio'`.
- It is created switched off on first read, with these defaults:
  - weekly, Monday at 08:00 UTC
  - sections: attention, movers and releases
  - the creating admin as the only recipient
- Admins can change:
  - enabled
  - cadence
  - day of week (weekly only)
  - local send hour
  - IANA time zone
  - organization scope (null means every project)
  - recipients (non-banned operators, at most 50)
  - sections
  - excluded projects (at most 50)
- The page can preview the email (HTML or text), send a test to the
  signed-in admin (production only, marked `[Test]`, not recorded) and list
  the last 20 deliveries.

## Periods

`packages/email/src/report-period.ts` handles periods. A period is the last
complete local day, Monday–Sunday week or calendar month in the schedule's
time zone, compared with the one before it. Boundaries come from local
midnights, so DST weeks are 167 or 169 hours long.

Period keys:

- `daily:2026-12-03`
- `weekly:2026-11-23`
- `monthly:2026-11`

The report is due at:

- daily and monthly: the period end plus `sendHour` local
- weekly: the period end (a Monday) plus `dayOfWeek − 1` days, at `sendHour`
  local

## Schedule (trigger, frequency, timeout, overlap, idempotency)

- **Trigger:** the existing Vercel cron `0 7 * * *` (07:00 UTC daily) calls
  `GET /api/cron/email` with the `CRON_SECRET` bearer. The report job runs
  after the digest job, in the same invocation. There is no new cron and no
  `vercel.json` change. `REPORT_CRON_SCHEDULE` in
  `apps/dashboard/src/lib/report-service.ts` must match `vercel.json`, and a
  test checks it. The owner is the dashboard deployment.
- **Due rule:** each run looks at the last three candidate periods. It sends
  only the latest one that is due and still within 48 hours of its send time,
  so a missed backlog is never sent.
- **Daily cron caveat (Hobby):** a report goes out on the first cron run at or
  after its send time. With the daily 07:00 UTC run, a send hour after 07:00
  UTC is delivered the next morning. `nextRunAt` reports that real time. An
  hourly cron (`0 * * * *`, Pro) needs no code change.
- **Timeout:** it shares the route's 60 s `maxDuration`, its 45 s claim
  budget and its 200-send cap with the digest. Reports get whatever budget is
  left, and each provider call times out after 10 s. Leftovers go out on the
  next run while the period is inside its window.
- **Overlap and idempotency:**
  - `analytics_report_sends` has one row per (schedule, period key,
    recipient).
  - Claiming is an atomic upsert. It succeeds only for a new row, a retryable
    failure under 3 attempts, or a `sending` claim older than 15 minutes.
  - The send id becomes Resend's `Idempotency-Key` (`logly-report-<id>`).
  - 4xx provider errors are recorded as `rejected` and not retried.
- **Failures:** a report-job exception is logged and returned as
  `reports.reason = "Report job failed"`. It never hides the digest result.
- **Cost:**
  - Each run makes one schedule read.
  - The report is read once per run and only after a claim succeeds: one
    scope query, then four parallel set-based statements over
    `(project_id, occurred_at)`, with no loop per project.
  - Top pages, when enabled, adds one Pages query for each of the 3 largest
    projects.

## Safety

- Sending uses the digest's transport. It sends only when
  `VERCEL_ENV=production` and `RESEND_API_KEY` and `EMAIL_FROM` are set.
- Addresses are read from `user` at send time and never stored in send rows.
  API responses never include addresses: operators come back as id, name,
  role and `isSelf`.
- Unsubscribe tokens are `r1.<schedule id>.<base64url(user id)>.<hmac>`,
  using the HMAC-SHA256 key derived from `BETTER_AUTH_SECRET`.
- `/api/reports/unsubscribe` is exempt from the proxy.
  - GET shows an inert confirmation form.
  - POST (form or RFC 8058 one-click) removes the recipient row.
- Every other `/api/reports*` route needs an admin session. Writes also need
  a trusted same origin.
- No analytics events are emitted.

## Follow-ups

- Run `reports.sql.test.ts`-style fixture coverage and `EXPLAIN` for the
  portfolio query on a large dataset. The local database was not running when
  this was built.
- A monthly scan over many busy projects reads a month of events per project.
  Watch its latency; a daily rollup would be the next step.
- Per-recipient schedules, if operators want different cadences.
- Retention for `analytics_report_sends`: about one row per recipient per
  period.

## Dashboard page

`/reports` (sidebar Workspace → Reports, badge "New"), admin and database
mode only; others see a short notice. The server loads the schedule,
operators, the report and history in process
(`app/(sidebar)/reports/page.tsx` → `lib/report-service.ts`); the client
(`components/reports/reports-view.tsx`) saves each change with
`PUT /api/reports` and refetches `GET /api/reports/portfolio` when cadence,
scope or exclusions change.

- Schedule panel: on/off switch, Daily / Weekly / Monthly, day (weekly),
  send hour, IANA time zone, scope (all projects or one organization),
  recipients (operators) and sections. Shows the next send time, a warning
  with no recipients, and a note when only the daily cron runs.
- Totals: visitors and events with change, projects needing attention,
  releases.
- Portfolio table (Midday core, `TableId` `portfolio`): project, visitors with
  a 14-day sparkline, change, events, change, health, top mover, release.
  Sortable; selecting rows opens the bottom bar to exclude or include
  projects (`excludedProjectSlugs`).
- Delivery history table (`report-history`).
- Preview sheet renders `GET /api/reports/preview` in a sandboxed iframe with
  subject, recipients and a "Send test to me" action (`POST
  /api/reports/test`), disabled when email sending is off.

Local check (2026-12-04, 19 projects, ~16k events): `getPortfolioReport`
took 54 ms daily, 17 ms weekly and 31 ms monthly. At this size Postgres
seq-scans; larger tables use `analytics_events_project_occurred_idx`.
