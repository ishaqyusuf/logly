"use client";

import type { AppVersionRow } from "@logly/utils";
import { getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { VirtualTable } from "@/components/tables/core";
import { ColumnsMenu } from "@/components/tables/core/columns-menu";
import { useTableSettings } from "@/hooks/use-table-settings";
import { getColumnIds, type TableSettings } from "@/utils/table-settings";
import { columns } from "./columns";

const COLUMN_IDS = getColumnIds(columns);

export function VersionsDataTable({
  versions,
  initialSettings,
}: {
  versions: AppVersionRow[];
  initialSettings?: Partial<TableSettings>;
}) {
  const {
    columnVisibility,
    setColumnVisibility,
    columnSizing,
    setColumnSizing,
    columnOrder,
    setColumnOrder,
  } = useTableSettings({
    tableId: "versions",
    initialSettings,
    columnIds: COLUMN_IDS,
  });
  const table = useReactTable({
    data: versions,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.key,
    enableColumnResizing: true,
    columnResizeMode: "onChange",
    onColumnVisibilityChange: setColumnVisibility,
    onColumnSizingChange: setColumnSizing,
    onColumnOrderChange: setColumnOrder,
    state: { columnVisibility, columnSizing, columnOrder },
  });

  return (
    <section>
      <div className="flex items-center justify-between gap-3 border border-b-0 border-border px-4 py-3">
        <div>
          <h3 className="text-sm font-medium">Versions</h3>
          <p className="text-xs text-muted-foreground">
            Newest first · times in UTC
          </p>
        </div>
        <ColumnsMenu table={table} />
      </div>
      {versions.length ? (
        <VirtualTable tableId="versions" table={table} className="border-t" />
      ) : (
        <p className="border border-border px-4 py-6 text-center text-xs text-muted-foreground">
          No mobile events in this range.
        </p>
      )}
    </section>
  );
}
