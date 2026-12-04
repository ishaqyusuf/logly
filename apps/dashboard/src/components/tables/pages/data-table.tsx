"use client";

import { Button } from "@logly/ui/button";
import { Input } from "@logly/ui/input";
import type { AnalyticsPageRow } from "@logly/utils";
import { getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { Download, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { percentChange } from "@/components/overview/percent-change";
import { VirtualTable } from "@/components/tables/core";
import { ColumnsMenu } from "@/components/tables/core/columns-menu";
import { useLocalTableSort } from "@/hooks/use-local-table-sort";
import { useTableSettings } from "@/hooks/use-table-settings";
import { downloadCsv } from "@/utils/export-csv";
import { getColumnIds, type TableSettings } from "@/utils/table-settings";
import { columns, type PageTableRow } from "./columns";

const COLUMN_IDS = getColumnIds(columns);

const SORT_ACCESSORS: Record<
  string,
  (row: PageTableRow) => string | number | null
> = {
  route: (row) => row.route,
  views: (row) => row.views,
  viewsChange: (row) => percentChange(row.views, row.previousViews),
  visitors: (row) => row.visitors,
  visitorsChange: (row) => percentChange(row.visitors, row.previousVisitors),
  previousViews: (row) => row.previousViews,
  previousVisitors: (row) => row.previousVisitors,
};

export function PagesDataTable({
  pages,
  noun,
  previousLabel,
  initialSettings,
}: {
  pages: AnalyticsPageRow[];
  noun: "page" | "screen";
  previousLabel: string;
  initialSettings?: Partial<TableSettings>;
}) {
  const [query, setQuery] = useState("");
  const rows = useMemo<PageTableRow[]>(() => {
    const max = Math.max(0, ...pages.map((page) => page.views));
    const needle = query.trim().toLowerCase();
    return pages
      .filter((page) =>
        needle
          ? (page.route ?? "(no route)").toLowerCase().includes(needle)
          : true,
      )
      .map((page) => ({
        ...page,
        id: page.route ?? "(no route)",
        share: max ? page.views / max : 0,
      }));
  }, [pages, query]);
  const { sort, sorted } = useLocalTableSort(rows, SORT_ACCESSORS, {
    field: "views",
    direction: "desc",
  });
  const {
    columnVisibility,
    setColumnVisibility,
    columnSizing,
    setColumnSizing,
    columnOrder,
    setColumnOrder,
  } = useTableSettings({
    tableId: "pages",
    initialSettings,
    columnIds: COLUMN_IDS,
  });
  const table = useReactTable({
    data: sorted,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
    enableColumnResizing: true,
    columnResizeMode: "onChange",
    onColumnVisibilityChange: setColumnVisibility,
    onColumnSizingChange: setColumnSizing,
    onColumnOrderChange: setColumnOrder,
    state: { columnVisibility, columnSizing, columnOrder },
  });

  const exportRows = () =>
    downloadCsv(
      `logly-${noun}s-${new Date().toISOString().slice(0, 10)}.csv`,
      ["route", "views", "visitors", "previous_views", "previous_visitors"],
      sorted.map((row) => [
        row.route ?? "",
        row.views,
        row.visitors,
        row.previousViews,
        row.previousVisitors,
      ]),
    );

  return (
    <section>
      <div className="flex flex-col justify-between gap-3 border border-b-0 border-border px-4 py-3 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-sm font-medium">Top {noun}s</h3>
          <p className="text-xs text-muted-foreground">
            Change vs {previousLabel}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-56 sm:flex-none">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`Filter ${noun}s`}
              aria-label={`Filter ${noun}s by route`}
              className="h-9 pl-8"
            />
          </div>
          <ColumnsMenu table={table} />
          <Button
            variant="outline"
            className="bg-background"
            disabled={!sorted.length}
            data-logly-event="export_clicked"
            data-logly-prop-format="csv"
            onClick={exportRows}
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Export</span>
          </Button>
        </div>
      </div>
      {sorted.length ? (
        <VirtualTable
          tableId="pages"
          table={table}
          sort={sort}
          className="border-t"
        />
      ) : (
        <p className="border border-border px-4 py-6 text-xs text-muted-foreground">
          {pages.length
            ? `No ${noun}s match “${query}”.`
            : `No ${noun} views in this window. ${
                noun === "page" ? "Pageviews" : "Screen views"
              } are recorded when the SDK's ${
                noun === "page" ? "pageview tracking" : "trackScreenView"
              } is enabled.`}
        </p>
      )}
    </section>
  );
}
