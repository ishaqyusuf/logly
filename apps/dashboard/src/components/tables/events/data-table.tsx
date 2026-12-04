"use client";

import type {
  AnalyticsEventFilterOptions,
  AnalyticsEventPage,
  AnalyticsEventQuery,
} from "@logly/utils";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  getCoreRowModel,
  type RowSelectionState,
  useReactTable,
} from "@tanstack/react-table";
import dynamic from "next/dynamic";
import { useCallback, useMemo, useRef, useState } from "react";
import { EventHeader } from "@/components/event-header";
import { prefetchGlobalSheets } from "@/components/sheets/global-sheets-provider";
import { VirtualTable } from "@/components/tables/core";
import { useEventFilterParams } from "@/hooks/use-event-filter-params";
import { useEventParams } from "@/hooks/use-event-params";
import { useTableSettings } from "@/hooks/use-table-settings";
import { getColumnIds, type TableSettings } from "@/utils/table-settings";

import { columns } from "./columns";
import { EmptyState, NoResults } from "./empty-states";
import { useEventTableSort } from "./table-header";

const BottomBar = dynamic(
  () => import("./bottom-bar").then((module) => module.BottomBar),
  { ssr: false },
);

const NON_CLICKABLE_COLUMNS = new Set(["select", "actions"]);
const COLUMN_IDS = getColumnIds(columns);

function makeSearchParams(query: AnalyticsEventQuery) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    params.set(key, Array.isArray(value) ? value.join(",") : String(value));
  }
  return params;
}

export function DataTable({
  initialPage,
  options,
  scope,
  initialSettings,
}: {
  initialPage: AnalyticsEventPage;
  options: AnalyticsEventFilterOptions;
  scope: { organization?: string; project?: string };
  initialSettings?: Partial<TableSettings>;
}) {
  const sort = useEventTableSort();
  const { filter, hasFilters } = useEventFilterParams();
  const { setParams } = useEventParams();
  const [selectionUsed, setSelectionUsed] = useState(false);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const {
    columnVisibility,
    setColumnVisibility,
    columnSizing,
    setColumnSizing,
    columnOrder,
    setColumnOrder,
  } = useTableSettings({
    tableId: "events",
    initialSettings,
    columnIds: COLUMN_IDS,
  });
  const sources = filter.sources?.filter(
    (source): source is "browser" | "server" | "mobile" =>
      source === "browser" || source === "server" || source === "mobile",
  );
  const platforms = filter.platforms?.filter(
    (platform): platform is "web" | "ios" | "android" =>
      platform === "web" || platform === "ios" || platform === "android",
  );
  const query = useMemo<AnalyticsEventQuery>(
    () => ({
      ...scope,
      names: filter.names ?? undefined,
      sources,
      platforms,
      groupType: filter.groupType ?? undefined,
      groupKey: filter.groupKey ?? undefined,
      actor: filter.actor ?? undefined,
      propertyKey: filter.propertyKey ?? undefined,
      propertyValue: filter.propertyValue ?? undefined,
      q: filter.q ?? undefined,
      start: filter.start ?? undefined,
      end: filter.end ?? undefined,
      sort: filter.sort as AnalyticsEventQuery["sort"],
      pageSize: 50,
    }),
    [
      filter.groupType,
      filter.groupKey,
      filter.actor,
      filter.propertyKey,
      filter.propertyValue,
      filter.end,
      filter.names,
      filter.q,
      filter.sort,
      filter.start,
      scope,
      sources,
      platforms,
    ],
  );
  const initialQuery = useRef(JSON.stringify(query)).current;
  const useInitialPage = initialQuery === JSON.stringify(query);

  const { data, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteQuery({
      queryKey: ["dashboard-events", query],
      queryFn: async ({ pageParam }) => {
        const response = await fetch(
          `/api/dashboard/events?${makeSearchParams({ ...query, cursor: pageParam })}`,
        );
        if (!response.ok) throw new Error("Could not load events");
        return response.json() as Promise<AnalyticsEventPage>;
      },
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (page) => page.meta.cursor ?? undefined,
      initialData: useInitialPage
        ? { pages: [initialPage], pageParams: [undefined] }
        : undefined,
    });
  const tableData = useMemo(
    () => data?.pages.flatMap((page) => page.data) ?? [],
    [data?.pages],
  );
  const table = useReactTable({
    data: tableData,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
    enableRowSelection: true,
    enableColumnResizing: true,
    columnResizeMode: "onChange",
    onRowSelectionChange: (update) => {
      setSelectionUsed(true);
      setRowSelection(update);
    },
    onColumnVisibilityChange: setColumnVisibility,
    onColumnSizingChange: setColumnSizing,
    onColumnOrderChange: setColumnOrder,
    state: { rowSelection, columnVisibility, columnSizing, columnOrder },
  });
  const handleCellClick = useCallback(
    (rowId: string) => {
      void setParams({ eventId: rowId, eventType: "details" });
    },
    [setParams],
  );
  const fetchMore = useCallback(() => {
    void fetchNextPage();
  }, [fetchNextPage]);
  const exportEvents = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(tableData, null, 2)], {
        type: "application/json",
      }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `logly-events-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <EventHeader
        eventNames={options.names}
        visible={columnVisibility}
        onToggle={(id) => table.getColumn(id)?.toggleVisibility()}
        onExport={exportEvents}
      />
      {hasFilters && !tableData.length ? (
        <NoResults />
      ) : !tableData.length ? (
        <EmptyState />
      ) : (
        <div className="relative">
          <VirtualTable
            tableId="events"
            table={table}
            sort={sort}
            onRowClick={handleCellClick}
            nonClickableColumns={NON_CLICKABLE_COLUMNS}
            selectAllLabel="Select all events"
            height="max(390px, calc(100vh - 290px))"
            className="border-t"
            onBodyPointerEnter={prefetchGlobalSheets}
            infinite={{
              hasNextPage,
              isFetchingNextPage,
              fetchNextPage: fetchMore,
            }}
            footer={
              isFetchingNextPage ? (
                <div className="sticky bottom-0 border-t bg-background/90 py-2 text-center text-xs text-muted-foreground backdrop-blur">
                  Loading more events…
                </div>
              ) : null
            }
          />
          {selectionUsed && (
            <BottomBar
              selected={table
                .getSelectedRowModel()
                .rows.map((row) => row.original)}
              onClear={() => setRowSelection({})}
            />
          )}
        </div>
      )}
    </div>
  );
}
