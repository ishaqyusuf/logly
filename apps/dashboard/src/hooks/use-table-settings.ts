"use client";

import type {
  ColumnOrderState,
  ColumnSizingState,
  VisibilityState,
} from "@tanstack/react-table";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  mergeWithDefaults,
  normalizeColumnOrder,
  parseTableSettingsCookie,
  TABLE_SETTINGS_COOKIE,
  type TableId,
  type TableSettings,
} from "@/utils/table-settings";

interface UseTableSettingsProps {
  tableId: TableId;
  initialSettings?: Partial<TableSettings>;
  columnIds?: string[];
}

interface UseTableSettingsReturn {
  columnVisibility: VisibilityState;
  setColumnVisibility: React.Dispatch<React.SetStateAction<VisibilityState>>;
  columnSizing: ColumnSizingState;
  setColumnSizing: React.Dispatch<React.SetStateAction<ColumnSizingState>>;
  columnOrder: ColumnOrderState;
  setColumnOrder: React.Dispatch<React.SetStateAction<ColumnOrderState>>;
}

const TEN_YEARS_SECONDS = 60 * 60 * 24 * 365 * 10;

/**
 * Midday's unified table settings hook: column visibility, sizing and order,
 * persisted to one cookie that the server reads for the first render.
 * Logly writes the cookie in the browser (debounced) instead of through a
 * server action, so resizing a column never costs a server invocation.
 */
export function useTableSettings({
  tableId,
  initialSettings,
  columnIds,
}: UseTableSettingsProps): UseTableSettingsReturn {
  const settings = mergeWithDefaults(initialSettings, tableId);

  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(
    settings.columns,
  );
  const [columnSizing, setColumnSizing] = useState<ColumnSizingState>(
    settings.sizing,
  );
  const [columnOrder, setColumnOrder] = useState<ColumnOrderState>(
    columnIds
      ? normalizeColumnOrder(settings.order, columnIds)
      : settings.order,
  );

  const isInitialMount = useRef(true);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persistSettings = useCallback(
    (
      visibility: VisibilityState,
      sizing: ColumnSizingState,
      order: ColumnOrderState,
    ) => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        const existing = document.cookie
          .split("; ")
          .find((row) => row.startsWith(`${TABLE_SETTINGS_COOKIE}=`))
          ?.slice(TABLE_SETTINGS_COOKIE.length + 1);
        const all = parseTableSettingsCookie(existing);
        all[tableId] = { columns: visibility, sizing, order };
        // biome-ignore lint/suspicious/noDocumentCookie: Midday's unified table-settings cookie, read on the server for first paint.
        document.cookie = `${TABLE_SETTINGS_COOKIE}=${encodeURIComponent(
          JSON.stringify(all),
        )}; Path=/; Max-Age=${TEN_YEARS_SECONDS}; SameSite=Lax`;
      }, 300);
    },
    [tableId],
  );

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    persistSettings(columnVisibility, columnSizing, columnOrder);
  }, [columnVisibility, columnSizing, columnOrder, persistSettings]);

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    [],
  );

  return {
    columnVisibility,
    setColumnVisibility,
    columnSizing,
    setColumnSizing,
    columnOrder,
    setColumnOrder,
  };
}
