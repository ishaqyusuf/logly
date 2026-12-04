"use client";

import { Button } from "@logly/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@logly/ui/dropdown-menu";
import type { Table } from "@tanstack/react-table";
import { Columns3 } from "lucide-react";
import type { TableColumnMeta } from "./types";

/** Column visibility menu for a Midday-core table (hideable columns only). */
export function ColumnsMenu<TData>({ table }: { table: Table<TData> }) {
  const columns = table
    .getAllLeafColumns()
    .filter((column) => column.getCanHide());
  if (!columns.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="bg-background">
          <Columns3 className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Columns</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {columns.map((column) => {
          const meta = column.columnDef.meta as TableColumnMeta | undefined;
          return (
            <DropdownMenuCheckboxItem
              key={column.id}
              checked={column.getIsVisible()}
              onSelect={(event) => event.preventDefault()}
              onCheckedChange={(value) => column.toggleVisibility(!!value)}
            >
              {meta?.headerLabel ?? column.id}
            </DropdownMenuCheckboxItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
