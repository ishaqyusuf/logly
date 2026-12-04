"use client";

import type { ReportDelivery } from "@logly/utils";
import { getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { useMemo } from "react";
import { VirtualTable } from "@/components/tables/core";
import { useTableSettings } from "@/hooks/use-table-settings";
import { getColumnIds, type TableSettings } from "@/utils/table-settings";
import { createColumns } from "./columns";

export function ReportHistoryDataTable({
  deliveries,
  timezone,
  initialSettings,
}: {
  deliveries: ReportDelivery[];
  timezone: string;
  initialSettings?: Partial<TableSettings>;
}) {
  const columns = useMemo(() => createColumns(timezone), [timezone]);
  const columnIds = useMemo(() => getColumnIds(columns), [columns]);
  const {
    columnVisibility,
    setColumnVisibility,
    columnSizing,
    setColumnSizing,
    columnOrder,
    setColumnOrder,
  } = useTableSettings({
    tableId: "report-history",
    initialSettings,
    columnIds,
  });
  const table = useReactTable({
    data: deliveries,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.periodKey,
    enableColumnResizing: true,
    columnResizeMode: "onChange",
    onColumnVisibilityChange: setColumnVisibility,
    onColumnSizingChange: setColumnSizing,
    onColumnOrderChange: setColumnOrder,
    state: { columnVisibility, columnSizing, columnOrder },
  });

  return (
    <section>
      <div className="border border-b-0 border-border px-4 py-3">
        <h2 className="text-sm font-medium">Delivery history</h2>
        <p className="text-xs text-muted-foreground">
          The last 20 reports sent. Test sends are not recorded.
        </p>
      </div>
      {deliveries.length ? (
        <VirtualTable
          tableId="report-history"
          table={table}
          className="border-t"
        />
      ) : (
        <p className="border border-border px-4 py-6 text-center text-xs text-muted-foreground">
          No reports sent yet. Turn the report on and it will appear here after
          the first delivery.
        </p>
      )}
    </section>
  );
}
