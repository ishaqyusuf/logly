import type {
  ColumnDef,
  ColumnOrderState,
  ColumnSizingState,
  VisibilityState,
} from "@tanstack/react-table";

/** Table identifiers for every Midday-core table in the dashboard. */
export type TableId =
  | "events"
  | "pages"
  | "versions"
  | "catalog"
  | "portfolio"
  | "report-history";

/** Settings for a single table. */
export interface TableSettings {
  columns: VisibilityState;
  sizing: ColumnSizingState;
  order: ColumnOrderState;
}

/** Settings for all tables, stored in one cookie (Midday's unified cookie). */
export type AllTableSettings = {
  [K in TableId]?: Partial<TableSettings>;
};

/** Cookie key for unified table settings. Read on the server for first paint. */
export const TABLE_SETTINGS_COOKIE = "logly-table-settings";

/** Columns hidden until the operator turns them on. */
export const defaultHiddenColumns: Record<TableId, string[]> = {
  events: [],
  pages: ["previousViews", "previousVisitors"],
  versions: [],
  catalog: [],
  portfolio: [],
  "report-history": [],
};

export function getDefaultColumnVisibility(tableId: TableId): VisibilityState {
  return Object.fromEntries(
    defaultHiddenColumns[tableId].map((column) => [column, false]),
  );
}

export function getDefaultTableSettings(tableId: TableId): TableSettings {
  return {
    columns: getDefaultColumnVisibility(tableId),
    sizing: {},
    order: [],
  };
}

/** Merge saved settings with defaults, ensuring all required fields exist. */
export function mergeWithDefaults(
  saved: Partial<TableSettings> | undefined,
  tableId: TableId,
): TableSettings {
  const defaults = getDefaultTableSettings(tableId);
  return {
    columns: saved?.columns ?? defaults.columns,
    sizing: saved?.sizing ?? defaults.sizing,
    order: saved?.order ?? defaults.order,
  };
}

/** Extract column IDs from column definitions in definition order. */
export function getColumnIds<TData>(columns: ColumnDef<TData>[]): string[] {
  return columns
    .map(
      (column) =>
        column.id ??
        (column as ColumnDef<TData> & { accessorKey?: string }).accessorKey ??
        "",
    )
    .filter(Boolean);
}

/**
 * Normalize a saved column order against the current column definitions:
 * drop removed columns, insert new ones before "actions", keep "actions" last.
 */
export function normalizeColumnOrder(
  savedOrder: ColumnOrderState,
  allColumnIds: string[],
): ColumnOrderState {
  if (savedOrder.length === 0) return savedOrder;
  const definedIds = new Set(allColumnIds);
  const savedIds = new Set(savedOrder);
  const result = [
    ...savedOrder.filter((id) => id !== "actions" && definedIds.has(id)),
    ...allColumnIds.filter((id) => id !== "actions" && !savedIds.has(id)),
  ];
  if (definedIds.has("actions")) result.push("actions");
  return result;
}

/** Parse the unified cookie value; invalid JSON yields no saved settings. */
export function parseTableSettingsCookie(
  value: string | undefined,
): AllTableSettings {
  if (!value) return {};
  try {
    const parsed = JSON.parse(decodeURIComponent(value)) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as AllTableSettings)
      : {};
  } catch {
    return {};
  }
}
