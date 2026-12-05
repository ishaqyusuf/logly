"use client";

import {
  horizontalListSortingStrategy,
  SortableContext,
} from "@dnd-kit/sortable";
import { Button } from "@logly/ui/button";
import { Checkbox } from "@logly/ui/checkbox";
import { TableHead, TableHeader, TableRow } from "@logly/ui/table";
import type { Header, Table } from "@tanstack/react-table";
import { ArrowDown, ArrowUp } from "lucide-react";
import { type CSSProperties, useMemo } from "react";
import { HorizontalPagination } from "@/components/horizontal-pagination";
import { DraggableHeader } from "@/components/tables/draggable-header";
import { ResizeHandle } from "@/components/tables/resize-handle";
import { useStickyColumns } from "@/hooks/use-sticky-columns";
import { TABLE_CONFIGS } from "@/utils/table-configs";
import type { TableId } from "@/utils/table-settings";
import {
  ACTIONS_FULL_WIDTH_HEADER_CLASS,
  ACTIONS_STICKY_HEADER_CLASS,
  type TableColumnMeta,
  type TableScrollState,
} from "./types";

export type SortDirection = "asc" | "desc";

export interface DataTableSort {
  /** Current direction for a sort field, or undefined when not sorted by it. */
  direction: (sortField: string) => SortDirection | undefined;
  onSort: (sortField: string) => void;
}

interface Props<TData> {
  tableId: TableId;
  table?: Table<TData>;
  loading?: boolean;
  tableScroll?: TableScrollState;
  sort?: DataTableSort;
  /** Column that hosts the horizontal-pagination buttons (last sticky column). */
  paginationColumnId?: string;
  selectAllLabel?: string;
}

/**
 * Midday table header (tables/<domain>/table-header.tsx), generalised over
 * Logly's table registry: sticky columns, drag-to-reorder, resize handles,
 * sort buttons and horizontal pagination.
 */
export function DataTableHeader<TData>({
  tableId,
  table,
  loading,
  tableScroll,
  sort,
  paginationColumnId,
  selectAllLabel = "Select all rows",
}: Props<TData>) {
  const config = TABLE_CONFIGS[tableId];
  const { getStickyStyle, getStickyClassName, isVisible } = useStickyColumns({
    table,
    loading,
    stickyColumns: config.stickyColumns,
  });
  const lastStickyId =
    paginationColumnId ?? config.stickyColumns.at(-1)?.id ?? undefined;

  const sortableColumnIds = useMemo(() => {
    if (!table) return [];
    return table
      .getAllLeafColumns()
      .filter((column) => !config.nonReorderableColumns.has(column.id))
      .map((column) => column.id);
  }, [table, config.nonReorderableColumns]);

  if (!table) return null;

  return (
    <TableHeader className="sticky top-0 z-20 block w-full border-0 bg-background">
      {table.getHeaderGroups().map((headerGroup) => (
        <TableRow
          key={headerGroup.id}
          className="flex h-[45px] min-w-full items-center !border-b-0 hover:bg-transparent"
        >
          <SortableContext
            items={sortableColumnIds}
            strategy={horizontalListSortingStrategy}
          >
            {headerGroup.headers.map((header, headerIndex, headers) => {
              const columnId = header.column.id;
              const meta = header.column.columnDef.meta as
                | TableColumnMeta
                | undefined;
              const isSticky = meta?.sticky;
              const canReorder = !config.nonReorderableColumns.has(columnId);
              const isActions = columnId === "actions";

              if (!isVisible(columnId)) return null;

              const hasNonStickyVisible = headers.some((other) => {
                if (other.column.id === "actions") return false;
                if (!isVisible(other.column.id)) return false;
                const otherMeta = other.column.columnDef.meta as
                  | TableColumnMeta
                  | undefined;
                return !otherMeta?.sticky;
              });
              const actionsFullWidth = isActions && !hasNonStickyVisible;
              const isLastBeforeActions =
                headerIndex === headers.length - 2 &&
                headers[headers.length - 1]?.column.id === "actions";
              const shouldFlex =
                (isLastBeforeActions && !isSticky) || actionsFullWidth;

              const headerStyle: CSSProperties = {
                width: actionsFullWidth ? undefined : header.getSize(),
                minWidth: actionsFullWidth
                  ? undefined
                  : isSticky
                    ? header.getSize()
                    : header.column.columnDef.minSize,
                maxWidth: actionsFullWidth
                  ? undefined
                  : isSticky
                    ? header.getSize()
                    : undefined,
                ...(!actionsFullWidth && getStickyStyle(columnId)),
                ...(shouldFlex && { flex: 1 }),
              };

              const content = (
                <HeaderContent
                  header={header}
                  table={table}
                  sortField={config.sortFieldMap[columnId]}
                  sort={sort}
                  showPagination={columnId === lastStickyId}
                  tableScroll={tableScroll}
                  selectAllLabel={selectAllLabel}
                />
              );

              if (!canReorder) {
                const stickyClass = getStickyClassName(
                  columnId,
                  "group/header relative flex h-full items-center border-t border-border px-4",
                );
                const className = isActions
                  ? actionsFullWidth
                    ? ACTIONS_FULL_WIDTH_HEADER_CLASS
                    : ACTIONS_STICKY_HEADER_CLASS
                  : `${stickyClass} z-10 bg-background`;
                return (
                  <TableHead
                    key={header.id}
                    className={className}
                    style={headerStyle}
                  >
                    {content}
                    {header.column.getCanResize() && (
                      <ResizeHandle header={header} />
                    )}
                  </TableHead>
                );
              }

              return (
                <DraggableHeader
                  key={header.id}
                  id={columnId}
                  style={headerStyle}
                >
                  <div className="flex min-w-0 flex-1 items-center overflow-hidden">
                    {content}
                  </div>
                  {header.column.getCanResize() && (
                    <ResizeHandle header={header} />
                  )}
                </DraggableHeader>
              );
            })}
          </SortableContext>
          {headerGroup.headers.filter((h) => isVisible(h.column.id)).at(-1)
            ?.column.id !== "actions" && (
            // Without an actions column, an empty cell carries the header
            // border to the right edge of the card.
            <TableHead
              aria-hidden
              className="h-full flex-1 border-t border-border p-0"
            />
          )}
        </TableRow>
      ))}
    </TableHeader>
  );
}

function HeaderContent<TData>({
  header,
  table,
  sortField,
  sort,
  showPagination,
  tableScroll,
  selectAllLabel,
}: {
  header: Header<TData, unknown>;
  table: Table<TData>;
  sortField?: string;
  sort?: DataTableSort;
  showPagination: boolean;
  tableScroll?: TableScrollState;
  selectAllLabel: string;
}) {
  const columnId = header.column.id;
  const meta = header.column.columnDef.meta as TableColumnMeta | undefined;
  const label = meta?.headerLabel ?? "";
  const alignRight = meta?.className?.includes("justify-end");

  if (columnId === "select") {
    return (
      <Checkbox
        aria-label={selectAllLabel}
        checked={
          table.getIsAllRowsSelected() ||
          (table.getIsSomeRowsSelected() && "indeterminate")
        }
        onCheckedChange={(value) => table.toggleAllRowsSelected(!!value)}
      />
    );
  }

  if (columnId === "actions") {
    return <span className="sr-only">Actions</span>;
  }

  const direction = sortField ? sort?.direction(sortField) : undefined;
  const title =
    sortField && sort ? (
      <Button
        variant="ghost"
        className="h-auto min-w-0 max-w-full gap-1.5 p-0 text-[13px] font-medium text-muted-foreground hover:bg-transparent hover:text-foreground"
        aria-label={`Sort by ${label}`}
        onClick={(event) => {
          event.stopPropagation();
          sort.onSort(sortField);
        }}
      >
        <span className="truncate">{label}</span>
        {direction === "asc" && <ArrowDown className="size-3.5 shrink-0" />}
        {direction === "desc" && <ArrowUp className="size-3.5 shrink-0" />}
      </Button>
    ) : (
      <span className="truncate">{label}</span>
    );

  if (showPagination && tableScroll?.isScrollable) {
    return (
      <div className="flex w-full items-center justify-between gap-2 overflow-hidden">
        <div className="min-w-0 overflow-hidden">{title}</div>
        <HorizontalPagination
          canScrollLeft={tableScroll.canScrollLeft}
          canScrollRight={tableScroll.canScrollRight}
          onScrollLeft={tableScroll.scrollLeft}
          onScrollRight={tableScroll.scrollRight}
          className="hidden flex-shrink-0 md:flex"
        />
      </div>
    );
  }

  return (
    <div
      className={
        alignRight
          ? "flex w-full justify-end overflow-hidden"
          : "w-full overflow-hidden"
      }
    >
      {title}
    </div>
  );
}
