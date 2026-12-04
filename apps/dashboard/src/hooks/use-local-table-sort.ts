"use client";

import { useMemo, useState } from "react";
import type {
  DataTableSort,
  SortDirection,
} from "@/components/tables/core/data-table-header";

export interface LocalSortState {
  field: string;
  direction: SortDirection;
}

/**
 * Client-side sort for small, fully loaded tables (pages, versions, catalog,
 * portfolio). Clicking a sorted column flips it; a new column starts
 * descending, which is what numeric analytics columns want.
 */
export function useLocalTableSort<TData>(
  rows: TData[],
  accessors: Record<string, (row: TData) => string | number | null>,
  initial: LocalSortState,
) {
  const [state, setState] = useState<LocalSortState>(initial);

  const sort = useMemo<DataTableSort>(
    () => ({
      direction: (field) =>
        state.field === field ? state.direction : undefined,
      onSort: (field) =>
        setState((current) =>
          current.field === field
            ? { field, direction: current.direction === "asc" ? "desc" : "asc" }
            : { field, direction: "desc" },
        ),
    }),
    [state],
  );

  const sorted = useMemo(() => {
    const accessor = accessors[state.field];
    if (!accessor) return rows;
    const factor = state.direction === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const left = accessor(a);
      const right = accessor(b);
      if (left === right) return 0;
      if (left === null) return 1;
      if (right === null) return -1;
      if (typeof left === "number" && typeof right === "number")
        return (left - right) * factor;
      return String(left).localeCompare(String(right)) * factor;
    });
  }, [rows, accessors, state]);

  return { sort, sorted, state };
}
