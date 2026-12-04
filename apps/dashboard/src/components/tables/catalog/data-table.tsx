"use client";

import { cn } from "@logly/ui/cn";
import { Input } from "@logly/ui/input";
import type { AnalyticsEventCatalog, EventCatalogEntry } from "@logly/utils";
import { getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { Search } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { CatalogEditSheet } from "@/components/event-catalog/catalog-edit-sheet";
import { percentChange } from "@/components/overview/percent-change";
import { VirtualTable } from "@/components/tables/core";
import { ColumnsMenu } from "@/components/tables/core/columns-menu";
import { useLocalTableSort } from "@/hooks/use-local-table-sort";
import { useTableSettings } from "@/hooks/use-table-settings";
import { getColumnIds, type TableSettings } from "@/utils/table-settings";
import { createColumns } from "./columns";

type Filter = "all" | "active" | "stale" | "hints" | "deprecated" | "hidden";

const filters: Array<{ value: Filter; label: string }> = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "stale", label: "Stale" },
  { value: "hints", label: "Naming hints" },
  { value: "deprecated", label: "Deprecated" },
  { value: "hidden", label: "Hidden" },
];

function matches(event: EventCatalogEntry, filter: Filter) {
  switch (filter) {
    case "active":
      return event.status === "active";
    case "stale":
      return event.status === "stale";
    case "hints":
      return event.similar.length > 0;
    case "deprecated":
      return event.deprecated;
    case "hidden":
      return event.hidden;
    default:
      return true;
  }
}

const SORT_ACCESSORS: Record<
  string,
  (row: EventCatalogEntry) => string | number | null
> = {
  name: (row) => row.name,
  count: (row) => row.count,
  change: (row) => percentChange(row.count, row.previousCount),
  firstSeen: (row) => (row.firstSeen ? Date.parse(row.firstSeen) : null),
  lastSeen: (row) => (row.lastSeen ? Date.parse(row.lastSeen) : null),
};

/** The catalog list on the Midday table core: filters, search, edit sheet. */
export function CatalogDataTable({
  catalog,
  project,
  canEdit,
  previousLabel,
  initialSettings,
}: {
  catalog: AnalyticsEventCatalog;
  project: string;
  canEdit: boolean;
  previousLabel: string;
  initialSettings?: Partial<TableSettings>;
}) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<EventCatalogEntry | null>(null);
  const now = Date.parse(catalog.end);
  const columns = useMemo(
    () => createColumns({ now, canEdit, previousLabel, onEdit: setEditing }),
    [now, canEdit, previousLabel],
  );
  const columnIds = useMemo(() => getColumnIds(columns), [columns]);
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return catalog.events.filter(
      (event) =>
        matches(event, filter) &&
        (!needle ||
          event.name.includes(needle) ||
          event.description.toLowerCase().includes(needle) ||
          event.notes.toLowerCase().includes(needle)),
    );
  }, [catalog.events, filter, q]);
  const counts = useMemo(
    () =>
      Object.fromEntries(
        filters.map((option) => [
          option.value,
          catalog.events.filter((event) => matches(event, option.value)).length,
        ]),
      ) as Record<Filter, number>,
    [catalog.events],
  );
  const { sort, sorted } = useLocalTableSort(rows, SORT_ACCESSORS, {
    field: "count",
    direction: "desc",
  });
  const {
    columnVisibility,
    setColumnVisibility,
    columnSizing,
    setColumnSizing,
    columnOrder,
    setColumnOrder,
  } = useTableSettings({ tableId: "catalog", initialSettings, columnIds });
  const table = useReactTable({
    data: sorted,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.name,
    enableColumnResizing: true,
    columnResizeMode: "onChange",
    onColumnVisibilityChange: setColumnVisibility,
    onColumnSizingChange: setColumnSizing,
    onColumnOrderChange: setColumnOrder,
    state: { columnVisibility, columnSizing, columnOrder },
  });
  const handleRowClick = useCallback(
    (rowId: string) => {
      if (!canEdit) return;
      const event = catalog.events.find((entry) => entry.name === rowId);
      if (event) setEditing(event);
    },
    [canEdit, catalog.events],
  );

  return (
    <section>
      <div className="flex flex-col gap-3 border border-b-0 border-border px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Filter events"
          className="scrollbar-hide -mx-1 flex items-center gap-1 overflow-x-auto px-1"
        >
          {filters.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={filter === option.value}
              onClick={() => setFilter(option.value)}
              className={cn(
                "inline-flex h-8 shrink-0 items-center gap-1.5 border px-2.5 text-xs font-medium transition-colors",
                filter === option.value
                  ? "border-border bg-secondary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {option.label}
              <span className="tabular-nums text-muted-foreground">
                {counts[option.value]}
              </span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <div className="relative flex-1 lg:w-[240px] lg:flex-none">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Search names and notes"
              aria-label="Search events"
              className="h-9 pl-8"
            />
          </div>
          <ColumnsMenu table={table} />
        </div>
      </div>
      {catalog.truncated ? (
        <p className="border border-b-0 border-border bg-warning/10 px-4 py-2 text-[11px] text-warning">
          This project has more than 500 event names; the first 500 by name are
          listed.
        </p>
      ) : null}
      {sorted.length ? (
        <VirtualTable
          tableId="catalog"
          table={table}
          sort={sort}
          onRowClick={canEdit ? handleRowClick : undefined}
          className="border-t"
          height={
            sorted.length > 12 ? "max(420px, calc(100vh - 320px))" : undefined
          }
        />
      ) : (
        <p className="border border-border px-4 py-6 text-xs text-muted-foreground">
          {catalog.events.length
            ? "No events match this filter."
            : "No events recorded for this project yet."}
        </p>
      )}
      {!canEdit ? (
        <p className="border border-t-0 border-border px-4 py-2.5 text-[11px] text-muted-foreground">
          Admins can add descriptions and owners, and deprecate or hide names.
        </p>
      ) : null}
      <CatalogEditSheet
        project={project}
        event={editing}
        onClose={() => setEditing(null)}
      />
    </section>
  );
}
