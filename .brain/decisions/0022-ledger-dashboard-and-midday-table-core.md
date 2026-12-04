# 0022. Ledger dashboard shell and the full Midday table core

Accepted 2026-12-04.

## Context

The owner asked for a more professional, mobile-friendly dashboard and for
every table to use Midday's core table. The workshop at
`https://workshop.localhost/logly/dashboard/shell-redesign` offered three
directions; the owner picked **02 Ledger**. Logly's `components/tables/core`
was a trimmed Midday copy without sticky columns, horizontal column paging,
drag-to-reorder or resizable headers. Pages, Versions and Catalog rendered
hand-built tables.

## Decision

- **Ledger theme:** monochrome tokens in `app/globals.css` (HSL variables,
  light and `.dark`), `--radius: 0.25rem`, hairline borders. Green is kept for
  the brand tile, positive deltas and chart lines; red and amber mean
  negative and warning. `next-themes` provides Light / Dark / System from the
  user menu. Primitives in `packages/ui` are restyled in place; `Dialog` and
  `Switch` are new exports.
- **Shell:** a 70px icon rail that expands to 240px on hover or focus, with
  grouped navigation (Analyze, Product, Workspace) from `lib/navigation.ts`.
  A sticky 70px header (60px on mobile) holds the workspace selector, a ⌘K
  search over pages and projects, and the user menu. Mobile uses a hamburger
  sheet instead of the old bottom bar. Pages own their headings.
- **Table core:** Midday's sticky columns, `useTableScroll` column paging,
  DnD reorder, resize handles, virtual rows and bottom bar are ported
  verbatim. Two generic pieces keep domain tables thin: `DataTableHeader`
  and `VirtualTable` (one scroll container: virtualizer, column paging, DnD,
  sticky header). Per-table configuration (sticky columns, sort fields, row
  height) lives in `utils/table-configs.ts`. Every table has a `TableId`.
- **Settings cookie written in the browser:** column visibility, sizing and
  order persist in one `logly-table-settings` cookie that the server reads
  for first paint (`getInitialTableSettings`). Midday writes it with a server
  action; Logly writes it from the client with a 300 ms debounce, so resizing
  or reordering never costs a function invocation.
- **Small tables sort on the client:** Pages (top 25), Versions, Catalog
  (≤ 500 names), Portfolio and report history are fully loaded, so
  `useLocalTableSort` sorts in memory. Events keeps server sort and cursor
  pagination.
- **Not on the core:** Retention's cohort heatmap, the Funnel breakdown
  (columns vary per funnel) and the Settings → Email subscription matrix
  (grouped headers with toggles) are matrices, not row lists. They keep
  plain tables restyled with Ledger tokens.

## Consequences

- New tables follow `components/tables/<domain>/{columns,data-table}.tsx` and
  register a `TableId` with defaults in `utils/table-settings.ts` and
  `utils/table-configs.ts`.
- The cookie grows with each table's sizing state (a few hundred bytes per
  table) and is sent with every dashboard request.
- No route changed rendering mode: authenticated pages were already dynamic,
  and the settings read is a cookie read in the existing `Promise.all`.
