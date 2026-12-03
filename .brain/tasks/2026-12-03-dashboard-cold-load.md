# Dashboard cold-load JavaScript

## Current checkout

Baseline commit `5521b87` and the optimized dashboard used Next.js 16.5.0 with the project’s Webpack production build. Events with the default seven-day filter had no recent rows in the fixture. The populated run fixed the start at 1 November 2026. All protected routes used the same signed-in `retention-qa` project.

| Route | Before KiB | After KiB | JS change | Before LCP (ms) | After LCP (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| /events | 471.8 | 406.3 | -13.9% | 164 | 128 |
| /events (populated) | 471.8 | 406.3 | -13.9% | 192 | 136 |
| /overview | 368.2 | 331.8 | -9.9% | 152 | 132 |
| /versions | 358.5 | 316.5 | -11.7% | 116 | 116 |
| /retention | 357.7 | 315.7 | -11.7% | 156 | 128 |
| /insights | 298.5 | 250.7 | -16.0% | 200 | 136 |
| /catalog | 258.4 | 221.8 | -14.2% | 172 | 136 |
| /settings | 256.8 | 236.3 | -8.0% | 132 | 124 |
| /funnels | 253.7 | 205.9 | -18.8% | 188 | 112 |
| /live | 250.9 | 209.9 | -16.4% | 124 | 100 |
| /pages | 248.4 | 199.5 | -19.7% | 140 | 112 |
| /sign-in | 201.8 | 189.8 | -5.9% | 36 | 36 |

## Production dependency set

The production parent `934ea4e` and the release candidate both used the production Bun lockfile and Next.js 16.3.3. Both were built from source archives using a frozen install. The release excluded the local framework upgrade and unrelated pre-existing documentation commits. Events used the populated date filter. These measurements were taken on localhost.

| Route | Before KiB | After KiB | JS change | Before LCP (ms) | After LCP (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| /events | 468.8 | 403.4 | -14.0% | 140 | 136 |
| /overview | 365.3 | 328.9 | -10.0% | 120 | 120 |
| /sign-in | 198.8 | 186.8 | -6.0% | 36 | 36 |

## Measurement method

- Ran `bun run build:dashboard --force` followed by `next start`. The dashboard is the only browser app. The standalone collector serves an HTTP API.
- Used headless Chromium 156.0.8078.4, a 1440 × 900 desktop viewport, DPR 1, and loopback networking without CPU or network throttling. Each build used a dedicated Chromium profile. Each navigation used a fresh browser context with an empty cache and a copy of a local login cookie for protected routes.
- Warmed the server and resolved the canonical URL with one discarded navigation per route. Recorded five fresh loads of that canonical URL with no input, through 1.2 seconds after the load event. Checkout runs used port 4721 and production-lockfile runs used port 4722. Both revisions used the same disposable copy of local PostgreSQL data with all committed migrations. Collector reads went over loopback HTTP to the dashboard’s collector route handler. Browser analytics submissions were intercepted locally.
- Initial JS is the sum of the unique external Next.js `.js` resource paths observed by the browser in that window, including hydration and any automatic background loads. Each corresponding production file was gzipped independently at level 9. KiB = 1,024 bytes. The sum was identical across all five samples in every row. HTML, inline Flight data, CSS, source maps and HTTP headers are outside that metric.
- LCP is the median of the browser’s last buffered `largest-contentful-paint` observation in each load window. The shared machine, small sample, unthrottled loopback, and warm server limit timing conclusions. Production CDN compression and field LCP can differ.

## Shipped dependencies and loading changes

The largest baseline Events asset was the Recharts charting chunk with Redux and chart utilities (102.6 KiB gzip). The next mixed chunk included Framer Motion, dnd-kit and TanStack Table/Virtual (94.2 KiB). Shared Next.js/React chunks contributed 67.4 and 62.7 KiB, and a Zod chunk contributed 23.3 KiB. These are whole shipped chunks with module signatures, so individual package sizes cannot be added independently.

On Next.js 16.5.0 the optimized Framer Motion chunk measured 39.7 KiB and loaded with the selection toolbar. The eager table vendor chunk containing dnd-kit measured 56.6 KiB. The visible charts and table still load on entry. The selection toolbar and Framer Motion load when a selection is made or a selection control receives hover or focus. The empty-state component imports its own module so the table barrel cannot pull animation code back into the initial bundle. The global event and project sheets load on intent or a sheet URL, and stay mounted after first use for closing transitions. The shell loads the authentication client on sign-out intent or activation. The public sign-in route no longer mounts the dashboard query and URL-state providers. The analytics provider stays at the root.

## Verification

- Browser checks covered direct activation without prior hover or focus, mouse hover, and keyboard focus followed by activation. The selection toolbar copied selected rows as JSON and cleared them. Event detail loaded stored data, supported a fresh deep link and removed its URL state on Escape. The project create sheet opened from a fresh URL and from the keyboard in the workspace selector.
- Sign-out returned HTTP 200 and subsequent protected navigation redirected to sign-in. The browser recorded no uncaught JavaScript errors in those interaction runs. Resource observations confirmed that the relevant modules downloaded on intent and that the prefetched selection and event-detail actions opened without another JavaScript download.
- Workspace typecheck, lint, tests and forced dashboard builds passed. The separate local SQL suite ran 86 tests with database fixtures enabled. All 36 build route classifications matched before and after on both framework versions.
