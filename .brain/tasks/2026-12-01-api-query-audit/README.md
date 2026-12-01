# API database query audit, 1 December 2026

The portfolio project list used to calculate an entire dashboard and discard everything except the project summaries. The dedicated list now reads today's counts and the most recent event through the existing project/time index, plus alert state in one query for all selected projects. Overview shares the same list. Empty projects, UTC day boundaries, disabled projects, name ordering, demo data and organization/project filters keep their existing behavior.

## HTTP measurements

PostgreSQL 16.14, Bun collector over loopback HTTP, single database connection per server, warm caches. Two fixture databases contained the same 132,001 synthetic events across two organizations and 12 projects, including an empty project. Eleven projects had 12,000 events spread over about 21 days, with repeated names, nullable visitors, mobile and browser sources. One had an additional server event. The UTC clock was fixed at noon on December 1. Local source baseline was `b434c74`. Its only difference from production source `ecac9fb` was documentation.

Each pair used the same URL, key and data, alternated request order, discarded four warm-up pairs, then timed 24 pairs including response-body download. Values are nearest-rank median and p95 in milliseconds. SQL counts come from separate instrumented HTTP calls with PostgreSQL auto_explain, including middleware and alert writes. The comparison used the global operator read key. A project credential still incurs a lookup. Host load varied, particularly during the portfolio run. These timings exclude Vercel, Neon network latency, cold starts and the dashboard's HTTP proxy.

| Collector GET under /v1/dashboard | SQL before → after | Median before → after | p95 before → after |
| --- | ---: | ---: | ---: |
| projects, portfolio | 8 → 2 | 492.28 → 4.79 | 929.70 → 16.39 |
| projects, one project | 9 → 2 | 44.05 → 1.71 | 46.36 → 2.09 |
| event-options, one project | 3 → 2 | 12.74 → 6.99 | 14.52 → 8.07 |
| event-summary, dated project | 11 → 9 | 31.46 → 30.01 | 36.52 → 35.15 |
| tracking-alerts, 1 stale project | 9 → 7 | 6.02 → 4.89 | 10.87 → 7.55 |
| tracking-alerts, 12 stale projects | 23 → 7 | 12.16 → 5.03 | 20.64 → 7.33 |
| overview, scoped 7d, fresh alert claim | 13 → 12 | 49.59 → 30.74 | 57.37 → 35.67 |

All 196 response pairs agreed after ignoring only newly generated history UUIDs. Seventeen additional comparisons covered old receipts, clock skew, empty and missing projects, organization scope, first and second cursor pages, and expired, revoked, wrong-scope, missing and cross-project credentials. The SQL alert fixture checks a stopped alert becoming a drop before resolving, with the original opening time and baseline.

## Query plans and index cost

Application SQL and bind values were captured before editing. The same request shapes were captured after editing. Statements were replayed using PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)` on disposable data. All write replays ended with rollback. The attached plans contain execution times, loops, index choices, actual rows and buffer counts. [Before and after plans](plans.txt)

- The old portfolio project aggregate joined 132,001 historical events and sorted for distinct visitors. The new query probes today's range per project, counts 2,881 events, and makes one backward index probe per project for its all-time latest timestamp. These probes run inside a single statement. The standalone route also drops six unused overview statements. The two statements return the full registry, as required by the API.
- Scoped receipt health read 12,000 event rows and touched 2,927 shared buffers. Migration 0014 adds a btree on `(project_id, received_at)`. An index range reads the 480 recent receipts, and a backward probe preserves the all-time latest receipt for quiet projects. The captured query touched 130 buffers. The earlier occurrence-time index cannot delimit delivery times when an SDK flushes late.
- The new index occupied 5,390,336 bytes on the fixture. Twenty alternating 25-event insert samples per version used `EXPLAIN (ANALYZE, BUFFERS, WAL)` in rollback transactions after four warm-ups. Median executor time was 0.796 → 0.907 ms and WAL was 26,747 → 28,676 bytes per batch. Existing indexes and the deduplication contract remain in use. A fresh insert maintains one more btree entry. The generated transactional migration has a one-second lock timeout and a five-second statement timeout to bound the impact on ingest.
- Event options still need all-time discovery of names, sources and platforms. SQL now sends 64 distinct tuples for 12,000 scoped events. The scan and hashing cost stays in PostgreSQL, while driver transfer and JS allocations shrink. The existing catalog flags lookup preserves sorted output, hidden names and deprecated badges. A name-only skip scan cannot supply the rest of the option dimensions.
- The summary's unbounded-by-name grouping already counts every matching row using exactly the same predicates. Its sum supplies total events. The separate count and its scan are gone. Remaining facets have distinct predicates or grouping semantics.
- Tracking alerts previously wrote one state per project plus one statement per transition. One atomic statement now applies a batch of decisions and updates history only for state rows still owned by the evaluation timestamp. Opening keeps the partial unique constraint, and changes or recoveries only touch the matching unresolved alert. The 12-project run included opening, severity change, resolution and no-action decisions. The eight indexed time-window probes per project still run in one count statement.

## Route coverage

All 19 collector method/path registrations in `packages/collector/src/index.ts` serve both `apps/api` and the dashboard's collector mount. All 19 Next.js route files under `apps/dashboard/src/app` were traced, including the two collector mounts and Better Auth's generated paths. The table describes the successful database path. An invalid request may stop earlier.

| Collector route | Database calls, bounds and access paths |
| --- | --- |
| GET /health | Static service response, zero SQL. |
| POST /v1/events | In-memory rate and payload validation. Client key lookup joins project keys to project slug, checks scope, hash, expiry and revocation, then reads the origin policy. Server branch validates global or project key and body signature. Ingest rechecks enabled project, hashes identifiers in memory, and issues one multi-row insert with conflict handling on project/event ID. No per-event SQL. |
| POST /v1/releases | Rate/size/signature and writer checks. Insert-select from enabled project, then a lookup by unique project/environment/version only on conflict. |
| GET /v1/dashboard/projects | Optional project and organization slug predicates, project statistics, then bulk state/open-alert join. Zero projects skips the state query. |
| GET /v1/dashboard/overview | Claim stale projects, conditionally evaluate alerts, at most 200 detail rows, receipt health, complete current and optional previous totals/trend/name rankings, registry statistics, alert state, organization counts. The complete selected time span and independent receipt window each contribute to the response. |
| GET /v1/dashboard/events | One event/project/organization join with all scope and context predicates. Project/time, project/name/time and project/actor/time btrees plus groups and properties GIN support selective filters. Fetches one extra row, page size 10–100, orders by selected column then event ID. Deep offsets, alternative sorts and substring search can cost more than the returned page size. |
| GET /v1/dashboard/events/:eventId | Project slug join and unique project/event UUID, limit one. |
| GET /v1/dashboard/event-options | Distinct scoped tuples plus project flags if applicable. Complete historical discovery retained. |
| GET /v1/dashboard/event-summary | Complete filtered window grouped by date/name/source/route, acquisition, geography and mobile dimensions. Previous names only with a comparison range. Project, organization, actor and typed JSON filters stay conjunctive. |
| GET /v1/dashboard/groups | Per-project JSON expansion, latest label per (type,key) by receipt and ID, then substring matching, ordered top 51. Latest-label semantics require historical candidates. GIN containment cannot supply arbitrary group labels or latest ordering. |
| GET /v1/dashboard/pages | Surface availability, totals, grouped routes and visitor-day first/last windows. Project/name/time and bounded date predicates. Top 25 routes and top 10 entry/exit rows need exact scoped aggregates. |
| GET /v1/dashboard/releases | Project slug join, optional environment/date bounds, project/deployed-time index, limit up to 200. |
| GET /v1/dashboard/app-versions | Three bounded mobile reads for latest version per visitor, window statistics and bucketed adoption. Project/time scope and in-query sorting for latest attribution. |
| GET /v1/dashboard/retention | Surface existence probes then one bounded cohort/returning-activity CTE. Project/name/time and project/time serve entry and activity. Counting distinct visitors across cohorts requires the full qualifying window. |
| GET /v1/dashboard/tracking-alerts | Shared claim/evaluator, slug lookup, stored state/open-alert join and history ordered by project/open-time, limit 20. A fresh claim needs no evaluation reads or writes after the claim. |
| GET /v1/dashboard/funnel | Timeout transaction, one ordered multi-stage SQL query with 2–8 steps, bounded dates and entrant cap. Stages and cohort comparisons are SQL joins, independent of HTTP query count. |
| GET /v1/dashboard/funnels | Saved rows by project, recent top 200 names, flags, top 100 routes, one lateral sample query for up to 100 events per selected name. Sample probes use project/name/time. |
| GET /v1/dashboard/event-catalog | Timeout transaction, scoped project, capped recursive distinct-name index walk, per-name min/max probes, bounded volume buckets, batched latest samples and metadata via composite primary key. |
| GET /v1/dashboard/breakdown | Single scoped aggregate with grouping sets, optional property equality via containment, optional distinct identities and duration percentiles. Full qualifying rows are needed for the requested exact metrics. |

The collector's shared dashboard middleware validates the global operator key first. A different bearer with a project still takes the existing project/scope/hash/revocation/expiry query. Global requests with a project previously performed that lookup even after authenticating. Security headers and context parsing have zero SQL. Small active-key sets use the project-key index. Candidate hash indexes would need key cardinality or traffic evidence to justify another write path.

| Next.js route | Middleware, helper and terminal database work |
| --- | --- |
| /health and /v1/[...path] | Delegate to the collector above. Catch-all GET/POST/OPTIONS forwards the same request. Unmatched methods have no independent repository query. |
| POST /api/analytics | Next SDK proxy forwards a signed or origin-checked batch to /v1/events. No local SQL. |
| GET /api/dashboard/events, /api/dashboard/events/[eventId], /api/dashboard/event-summary, /api/dashboard/groups | Server-validated operator session, then dashboard-data/admin client with server bearer to the corresponding collector route above. |
| POST /api/organizations | Same origin, admin session, one organization insert, unique slug. |
| POST /api/projects | Same origin, admin session, one transaction inserts project and four keys as a batch. |
| POST /api/project-keys | Same origin, admin session, scoped enabled-project/organization lookup, then one key insert in a transaction. |
| GET/POST/DELETE /api/releases | GET validates session and calls the collector list. Same-origin admin writes use recordRelease or deleteRelease directly, scoped by slug and release ID. |
| POST/PATCH/DELETE /api/funnels | Same-origin admin. Create checks enabled project plus saved count then inserts with uniqueness handling. Update/delete scope the primary key by project. Up to 50 saved rows per project. |
| PUT /api/event-catalog | Same-origin admin. Project lookup includes count/existence checks, then upsert by project/name. 1,000 metadata rows per project. |
| GET /api/email/preview and POST /api/email/test | Admin session, plus origin check on POST. Project/organization lookup, two week comparisons for totals and name movers, the four Pages reads, release and alert lists. Test send invokes the transport once. |
| PUT /api/email/subscriptions | Same-origin admin, scoped project lookup, operator lookup, delete or upsert using partial unique indexes for project/organization subscriptions. |
| GET/POST /api/email/unsubscribe | Signed token outside session proxy, subscription/organization/project lookup by primary key, scoped update and cleanup of empty subscriptions. |
| GET /api/cron/email | Constant-time cron bearer check, alert evaluation, recent alert transitions (100), enabled digest projects with recipients, distinct eligible recipients by project/kind. Claims and outcomes use unique send key and primary key per delivery. Digest metrics load lazily once per project/week after a successful claim. Recipient discovery still grows with eligible projects, cached across transitions per project. Preloading all recipients could move unbounded work ahead of the 45-second send budget. Delivery acknowledgements and duplicate suppression require recipient-level writes. No emails were sent by this audit. |
| GET/POST /api/auth/[...all] | Better Auth 1.7.2, Drizzle, admin and passkey plugins. See generated route groups below. |

The Next.js proxy reads cookie presence with zero SQL. Protected handlers validate the actual session server-side. Better Auth's internal adapter loads the session by unique token and its user relation by primary key and can refresh or expire it. Routes with plugin middleware add role, session freshness or ownership guards. Verified the runtime route registrations and the installed core, admin, passkey and Drizzle adapter implementations. These auth paths received source review. The benchmark exercised Logly queries.

| Registered auth path under /api/auth | Storage and configuration path |
| --- | --- |
| /ok, /error | No analytics or auth-table reads. |
| /sign-up/email, /sign-in/email, /verify-password, /change-password, /reset-password, /request-password-reset, /reset-password/:token | User by unique email/ID, credentials via account's user index, verification records by identifier where required, session creation/revocation on relevant branches. Public sign-up disabled. Reset-email delivery depends on configuration. |
| /verify-email, /send-verification-email, /change-email, /update-user, /delete-user, /delete-user/callback | Session/user and verification flows according to configuration. User updates by primary key, dependent records linked by user ID. |
| /sign-in/social, /callback/:id, /link-social, /unlink-account, /list-accounts, /refresh-token, /get-access-token, /account-info | Provider configuration gates OAuth. Account lookups use issuer/account ID or user ID, optionally related user, verification/challenge storage and sessions. No social provider configured here. |
| /get-session, /update-session, /sign-out, /list-sessions, /revoke-session, /revoke-sessions, /revoke-other-sessions | Session token/user indexes, user relation, refresh/update/delete. The library lists sessions then deletes each other live token in revoke-other-sessions. This is a dependency-owned N+1 on an explicit revocation path. |
| /admin/get-user, /admin/list-users, /admin/create-user, /admin/update-user, /admin/set-role, /admin/set-user-password, /admin/remove-user, /admin/ban-user, /admin/unban-user, /admin/has-permission | Session and permission gates. User PK/email, bounded or paginated user list/count, account password write, session invalidation as appropriate. Filters and counts can scan the operator directory. |
| /admin/list-user-sessions, /admin/revoke-user-session, /admin/revoke-user-sessions, /admin/impersonate-user, /admin/stop-impersonating | User/session lookups, user-scoped list or delete, session creation or restoration. |
| /passkey/generate-register-options, /passkey/generate-authenticate-options, /passkey/verify-registration, /passkey/verify-authentication, /passkey/list-user-passkeys, /passkey/update-passkey, /passkey/delete-passkey | User passkeys by indexed user ID, challenge via verification identifier, credential by unique credential ID, counter/credential writes, session creation and resource ownership checks where required. |

Sequential scans on the two organizations, twelve projects and small state/configuration tables read a handful of buffers. Exact unscoped historical summaries still need the matching event population. Sorting an alternate event-page order or grouping arbitrary JSON values cannot generally use a single fixed btree. No additional search, JSON expression or per-group-label indexes were justified by this workload.

## Production baseline

Vercel's production metrics for November 30 UTC grouped the collector under the route template `/v1/[...path]`: 481 invocations, 12,755 ms function CPU (26.5 CPU seconds per 1,000 calls), 1,154 ms p95 function duration, zero 5xx. The daily email cron recorded one invocation, 280 ms CPU, 1,284 ms duration and zero 5xx. This baseline aggregates ingestion and reads. A newly deployed revision has no matching full-day traffic window at release time. The pre-release read-only PostgreSQL check found all 13 existing journal hashes and estimated 26,091 events.

## Production verification

Local implementation `957957b` and release `934ea4e` have identical application, migration, and audit files. The release was committed directly against GitHub's existing main tip with an expected-parent check to exclude the previously committed local edit to the consumer upgrade guide. A full tree comparison found only that guide differed. The untracked local directory was outside both commits. [Production commit](https://github.com/ishaqyusuf/logly/commit/934ea4e76cb51473bf733d105000398e21b4364f)

Vercel built main at `934ea4e` and logged migration success at 19:34:20 UTC on December 1. GitHub recorded successful production deployment 8206417664. The canonical alias resolved to Ready deployment `dpl_2xDpCggEavYJFaYcwYY6ePWpxj4U`. A read-only production database transaction matched all 14 journal entries to their committed timestamps and SQL hashes and verified the receipt index was ready and valid. [Vercel deployment](https://vercel.com/ishaqyusufs-projects/logly/2xDpCggEavYJFaYcwYY6ePWpxj4U)

After promotion, the canonical health route returned 200 with the collector service payload. An anonymous project-list request returned 401. An existing signed-in browser session loaded a scoped seven-day Overview with stored event data and arrival health, then the Events page with its name summary and filter control. Authenticated production smoke used the dashboard session. The direct bearer-key cases were validated against the disposable fixture. [Production health](https://logly-chi.vercel.app/health)

Workspace typecheck, lint, tests and production dashboard build passed. The separate disposable-database run passed all 86 database tests (363 assertions), and migration replay succeeded twice on a fresh database. The dashboard build reported its static routes and dynamic API routes; production traffic routing and scheduling were unchanged.
