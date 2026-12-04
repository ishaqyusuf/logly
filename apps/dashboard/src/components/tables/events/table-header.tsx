"use client";

import type { AnalyticsEventRow } from "@logly/utils";
import type { Table } from "@tanstack/react-table";
import { useMemo } from "react";
import {
  DataTableHeader as CoreTableHeader,
  type DataTableSort,
  type TableScrollState,
} from "@/components/tables/core";
import { useEventFilterParams } from "@/hooks/use-event-filter-params";

/** URL-owned sort (`sort=field:direction`) for the server-sorted events table. */
export function useEventTableSort(): DataTableSort {
  const { filter, setFilter } = useEventFilterParams();
  return useMemo(
    () => ({
      direction: (field) =>
        filter.sort === `${field}:asc`
          ? "asc"
          : filter.sort === `${field}:desc`
            ? "desc"
            : undefined,
      onSort: (field) => {
        void setFilter({
          sort:
            filter.sort === `${field}:desc` ? `${field}:asc` : `${field}:desc`,
        });
      },
    }),
    [filter.sort, setFilter],
  );
}

export function DataTableHeader({
  table,
  loading,
  tableScroll,
}: {
  table?: Table<AnalyticsEventRow>;
  loading?: boolean;
  tableScroll?: TableScrollState;
}) {
  const sort = useEventTableSort();
  return (
    <CoreTableHeader
      tableId="events"
      table={table}
      loading={loading}
      tableScroll={tableScroll}
      sort={sort}
      selectAllLabel="Select all events"
    />
  );
}
