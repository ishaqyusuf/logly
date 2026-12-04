"use client";

import { Button } from "@logly/ui/button";
import type { PortfolioProjectRow } from "@logly/utils";
import {
  getCoreRowModel,
  type RowSelectionState,
  useReactTable,
} from "@tanstack/react-table";
import { AnimatePresence } from "framer-motion";
import { useMemo, useState } from "react";
import { percentChange } from "@/components/overview/percent-change";
import { healthRank } from "@/components/reports/report-format";
import { BottomBar, VirtualTable } from "@/components/tables/core";
import { ColumnsMenu } from "@/components/tables/core/columns-menu";
import { useLocalTableSort } from "@/hooks/use-local-table-sort";
import { useTableSettings } from "@/hooks/use-table-settings";
import { getColumnIds, type TableSettings } from "@/utils/table-settings";
import { columns } from "./columns";

const COLUMN_IDS = getColumnIds(columns);

const SORT_ACCESSORS: Record<
  string,
  (row: PortfolioProjectRow) => string | number | null
> = {
  name: (row) => row.name,
  visitors: (row) => row.visitors,
  visitorsChange: (row) => percentChange(row.visitors, row.previousVisitors),
  events: (row) => row.events,
  eventsChange: (row) => percentChange(row.events, row.previousEvents),
  healthRank: (row) => healthRank[row.health],
};

export function PortfolioDataTable({
  projects,
  title,
  footer,
  initialSettings,
  onSetExcluded,
  pending,
}: {
  projects: PortfolioProjectRow[];
  title: string;
  footer: string;
  initialSettings?: Partial<TableSettings>;
  onSetExcluded: (slugs: string[], excluded: boolean) => Promise<boolean>;
  pending: boolean;
}) {
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const { sort, sorted } = useLocalTableSort(projects, SORT_ACCESSORS, {
    field: "visitors",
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
    tableId: "portfolio",
    initialSettings,
    columnIds: COLUMN_IDS,
  });
  const table = useReactTable({
    data: sorted,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.slug,
    enableRowSelection: true,
    enableColumnResizing: true,
    columnResizeMode: "onChange",
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange: setColumnVisibility,
    onColumnSizingChange: setColumnSizing,
    onColumnOrderChange: setColumnOrder,
    state: { rowSelection, columnVisibility, columnSizing, columnOrder },
  });
  const selected = useMemo(
    () => projects.filter((project) => rowSelection[project.slug]),
    [projects, rowSelection],
  );
  const allExcluded = selected.length > 0 && selected.every((p) => p.excluded);
  const excludedCount = projects.filter((project) => project.excluded).length;

  return (
    <section>
      <div className="flex items-center justify-between gap-3 border border-b-0 border-border px-4 py-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-medium">{title}</h2>
          <p className="text-xs text-muted-foreground">
            Select projects to leave them out of the email.
          </p>
        </div>
        <ColumnsMenu table={table} />
      </div>
      {sorted.length ? (
        <VirtualTable
          tableId="portfolio"
          table={table}
          sort={sort}
          className="border-t"
          selectAllLabel="Select all projects"
          onRowClick={(rowId) =>
            setRowSelection((current) => ({
              ...current,
              [rowId]: !current[rowId],
            }))
          }
        />
      ) : (
        <p className="border border-border px-4 py-6 text-center text-xs text-muted-foreground">
          No projects in this scope yet.
        </p>
      )}
      <div className="flex flex-wrap justify-between gap-2 border border-t-0 border-border px-4 py-2.5 text-[11px] text-muted-foreground">
        <span>{footer}</span>
        <span>
          {excludedCount
            ? `${excludedCount} excluded from the report`
            : "All projects included"}
        </span>
      </div>
      <AnimatePresence>
        {selected.length ? (
          <BottomBar
            selectedCount={selected.length}
            onDeselect={() => setRowSelection({})}
          >
            <Button
              disabled={pending}
              onClick={async () => {
                const ok = await onSetExcluded(
                  selected.map((project) => project.slug),
                  !allExcluded,
                );
                if (ok) setRowSelection({});
              }}
            >
              {allExcluded ? "Include in report" : "Exclude from report"}
            </Button>
          </BottomBar>
        ) : null}
      </AnimatePresence>
    </section>
  );
}
