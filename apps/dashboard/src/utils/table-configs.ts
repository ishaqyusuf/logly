import type { StickyColumnConfig, TableConfig } from "@/components/tables/core";
import type { TableId } from "./table-settings";

/** Sticky column configurations for each table. */
export const STICKY_COLUMNS: Record<TableId, StickyColumnConfig[]> = {
  events: [
    { id: "select", width: 50 },
    { id: "event", width: 260 },
  ],
  pages: [{ id: "route", width: 280 }],
  versions: [{ id: "version", width: 200 }],
  catalog: [{ id: "name", width: 260 }],
  portfolio: [
    { id: "select", width: 50 },
    { id: "project", width: 240 },
  ],
  "report-history": [{ id: "period", width: 200 }],
};

/** Columns that can be sorted, mapped to the row field they sort by. */
export const SORT_FIELD_MAPS: Record<TableId, Record<string, string>> = {
  events: {
    event: "event_name",
    project: "project",
    source: "source",
    time: "occurred_at",
  },
  pages: {
    route: "route",
    views: "views",
    viewsChange: "viewsChange",
    visitors: "visitors",
    visitorsChange: "visitorsChange",
    previousViews: "previousViews",
    previousVisitors: "previousVisitors",
  },
  versions: {},
  catalog: {
    name: "name",
    count: "count",
    change: "change",
    firstSeen: "firstSeen",
    lastSeen: "lastSeen",
  },
  portfolio: {
    project: "name",
    visitors: "visitors",
    visitorsChange: "visitorsChange",
    events: "events",
    eventsChange: "eventsChange",
    health: "healthRank",
  },
  "report-history": {},
};

/** Non-reorderable columns for each table (sticky + actions). */
export const NON_REORDERABLE_COLUMNS: Record<TableId, Set<string>> = {
  events: new Set(["select", "event", "actions"]),
  pages: new Set(["route"]),
  versions: new Set(["version"]),
  catalog: new Set(["name", "actions"]),
  portfolio: new Set(["select", "project", "actions"]),
  "report-history": new Set(["period"]),
};

/** Row heights for each table. */
export const ROW_HEIGHTS: Record<TableId, number> = {
  events: 57,
  pages: 45,
  versions: 45,
  catalog: 57,
  portfolio: 57,
  "report-history": 45,
};

export const TABLE_CONFIGS: Record<TableId, TableConfig> = Object.fromEntries(
  (Object.keys(STICKY_COLUMNS) as TableId[]).map((tableId) => [
    tableId,
    {
      tableId,
      stickyColumns: STICKY_COLUMNS[tableId],
      sortFieldMap: SORT_FIELD_MAPS[tableId],
      nonReorderableColumns: NON_REORDERABLE_COLUMNS[tableId],
      rowHeight: ROW_HEIGHTS[tableId],
    },
  ]),
) as Record<TableId, TableConfig>;
