"use client";

import { closestCenter, DndContext } from "@dnd-kit/core";
import { cn } from "@logly/ui/cn";
import { Table, TableBody } from "@logly/ui/table";
import type { Table as TanstackTable } from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  type CSSProperties,
  type MutableRefObject,
  type ReactNode,
  useRef,
} from "react";
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll";
import { useStickyColumns } from "@/hooks/use-sticky-columns";
import { useTableDnd } from "@/hooks/use-table-dnd";
import { useTableScroll } from "@/hooks/use-table-scroll";
import { TABLE_CONFIGS } from "@/utils/table-configs";
import type { TableId } from "@/utils/table-settings";
import { DataTableHeader, type DataTableSort } from "./data-table-header";
import { VirtualRow } from "./virtual-row";

const DEFAULT_NON_CLICKABLE = new Set(["select", "actions"]);

interface VirtualTableProps<TData> {
  tableId: TableId;
  table: TanstackTable<TData>;
  sort?: DataTableSort;
  onRowClick?: (rowId: string, columnId: string) => void;
  nonClickableColumns?: Set<string>;
  /** Scroll container height. Omit to grow with content (short tables). */
  height?: CSSProperties["height"];
  className?: string;
  selectAllLabel?: string;
  infinite?: {
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
    fetchNextPage: () => void;
  };
  footer?: ReactNode;
  onBodyPointerEnter?: () => void;
}

/**
 * Midday data-table body: a single scroll container (vertical virtualisation
 * plus horizontal column paging), sticky header, sticky columns and
 * drag-to-reorder. Domain tables own their data, columns and toolbars.
 */
export function VirtualTable<TData>({
  tableId,
  table,
  sort,
  onRowClick,
  nonClickableColumns = DEFAULT_NON_CLICKABLE,
  height,
  className,
  selectAllLabel,
  infinite,
  footer,
  onBodyPointerEnter,
}: VirtualTableProps<TData>) {
  const config = TABLE_CONFIGS[tableId];
  const parentRef = useRef<HTMLDivElement | null>(null);
  const { columnSizing, columnOrder, columnVisibility, rowSelection } =
    table.getState();

  const { sensors, handleDragEnd } = useTableDnd(table);
  const { getStickyStyle, getStickyClassName } = useStickyColumns({
    columnVisibility,
    table,
    stickyColumns: config.stickyColumns,
  });
  const tableScroll = useTableScroll({
    useColumnWidths: true,
    startFromColumn: config.stickyColumns.length,
  });

  const rows = table.getRowModel().rows;
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => config.rowHeight,
    overscan: 10,
  });

  useInfiniteScroll<HTMLDivElement>({
    scrollRef: parentRef,
    rowVirtualizer,
    rowCount: rows.length,
    hasNextPage: infinite?.hasNextPage ?? false,
    isFetchingNextPage: infinite?.isFetchingNextPage ?? false,
    fetchNextPage: infinite?.fetchNextPage ?? (() => {}),
  });

  return (
    <div
      ref={(element) => {
        parentRef.current = element;
        (
          tableScroll.containerRef as MutableRefObject<HTMLDivElement | null>
        ).current = element;
      }}
      className={cn(
        "scrollbar-hide relative overflow-auto overscroll-contain border border-t-0 border-border bg-background",
        className,
      )}
      style={{ height, maxHeight: height ? undefined : "none" }}
    >
      <DndContext
        id={`${tableId}-table-dnd`}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <Table className="w-full min-w-full">
          <DataTableHeader
            tableId={tableId}
            table={table}
            tableScroll={tableScroll}
            sort={sort}
            selectAllLabel={selectAllLabel}
          />
          <TableBody
            onPointerEnter={onBodyPointerEnter}
            className="relative block border-0"
            style={{ height: rowVirtualizer.getTotalSize() }}
          >
            {rowVirtualizer.getVirtualItems().map((item) => {
              const row = rows[item.index];
              if (!row) return null;
              return (
                <VirtualRow
                  key={row.id}
                  row={row}
                  virtualStart={item.start}
                  rowHeight={config.rowHeight}
                  getStickyStyle={getStickyStyle}
                  getStickyClassName={getStickyClassName}
                  nonClickableColumns={nonClickableColumns}
                  onCellClick={onRowClick}
                  columnSizing={columnSizing}
                  columnOrder={columnOrder}
                  columnVisibility={columnVisibility}
                  isSelected={rowSelection[row.id] ?? false}
                />
              );
            })}
          </TableBody>
        </Table>
      </DndContext>
      {footer}
    </div>
  );
}
