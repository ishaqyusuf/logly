# 0021. Portfolio reports: one scheduled cross-project email

Accepted 2026-12-04.

## Context

The weekly digest ([ADR 0020](0020-email-channel-weekly-digest.md)) is per
project and per operator subscription. The user wanted one report they can
turn on, at a cadence they choose (daily, weekly or monthly), that covers how
all of their projects are doing. Logly is a single-workspace install run by a
few operators. The Vercel project is on Hobby, which allows one daily cron.

## Decision

- **One workspace schedule:** `analytics_report_schedules` with
  `key = 'portfolio'`. It holds the cadence, day of week, local send hour, IANA
  time zone, optional organization scope, sections and excluded projects.
  Recipients are rows in `analytics_report_recipients` (operators). Admins
  edit it; it is created switched off on first read. We did not build
  per-user schedules: they would multiply report reads per run, and one
  shared report matches how the dashboard is used.
- **Last complete period, in local time:** the period is a day, a
  Monday–Sunday week or a calendar month, compared with the one before it.
  Boundaries are local midnights, so DST is handled.
- **Ride the existing cron:** `/api/cron/email` runs the report job after the
  digest job, sharing its 45 s budget and 200-send cap. Each run sends only
  the latest due period within 48 hours of its send time. That works for the
  daily Hobby cron, where a send hour after 07:00 UTC arrives on the next run,
  and for a future hourly cron with no code change. A backlog is never sent.
- **Same idempotency model as the digest:** a claim row in
  `analytics_report_sends`, unique on (schedule, period key, user). There
  are 3 attempts, a 15-minute stale claim, and Resend `Idempotency-Key`.
  Rows hold no addresses.
- **Set-based read model:** one scope query and four statements for every
  project in scope:
  - window totals by conditional aggregation
  - a daily-visitor sparkline
  - the top mover via `distinct on`
  - status via a lateral join: a backward index probe for the latest event,
    the open alert and period releases

  All of these use the existing `(project_id, occurred_at)` index, so no new
  event index is needed.
- **Unsubscribe:** a separate token format (`r1.`), using the same derived
  HMAC key, and a proxy-exempt `/api/reports/unsubscribe` route. GET is
  inert; POST removes the recipient.

## Consequences

- Migration `0015_portfolio_reports` adds three new, empty tables. It takes no
  locks on `analytics_events` and needs no backfill.
- No new environment variables, no new cron and no `vercel.json` change.
- On Hobby, a report's delivery time is rounded up to the next 07:00 UTC run.
  `nextRunAt` shows the real time.
- Monthly reports over many busy projects scan a month of events per project.
  This is acceptable at the current scale; a daily rollup is the escape hatch.
- The report job's budget is whatever the digest leaves. On a heavy digest
  Monday, reports may roll to the next run while still inside their 48-hour
  window.
