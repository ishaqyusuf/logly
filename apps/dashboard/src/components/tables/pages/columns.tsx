"use client";

import type { AnalyticsPageRow } from "@logly/utils";
import type { ColumnDef } from "@tanstack/react-table";
import {
  PercentChange,
  percentChange,
} from "@/components/overview/percent-change";
import { RouteLabel } from "@/components/pages/route-label";

export type PageTableRow = AnalyticsPageRow & {
  id: string;
  /** Views as a share of the busiest route, 0–1, for the inline bar. */
  share: number;
};

function Change({ current, previous }: { current: number; previous: number }) {
  if (previous === 0) {
    return current > 0 ? (
      <span className="text-[11px] font-medium text-muted-foreground">New</span>
    ) : (
      <span className="text-muted-foreground">—</span>
    );
  }
  return <PercentChange value={percentChange(current, previous)} />;
}

const numberCell = (value: number) => (
  <span className="tabular-nums">{value.toLocaleString()}</span>
);

export const columns: ColumnDef<PageTableRow>[] = [
  {
    id: "route",
    accessorKey: "route",
    size: 280,
    minSize: 200,
    enableHiding: false,
    meta: {
      sticky: true,
      headerLabel: "Route",
      skeleton: { type: "text", width: "w-40" },
    },
    cell: ({ row }) => (
      <div className="min-w-0">
        <div className="truncate text-[13px]">
          <RouteLabel route={row.original.route} />
        </div>
        <div className="mt-1 h-[2px] bg-accent" aria-hidden>
          <div
            className="h-full bg-foreground/50"
            style={{ width: `${row.original.share * 100}%` }}
          />
        </div>
      </div>
    ),
  },
  {
    id: "views",
    accessorKey: "views",
    size: 120,
    minSize: 90,
    meta: { headerLabel: "Views", className: "justify-end text-right" },
    cell: ({ row }) => (
      <span className="font-medium">{numberCell(row.original.views)}</span>
    ),
  },
  {
    id: "viewsChange",
    size: 120,
    minSize: 90,
    meta: { headerLabel: "Views Δ", className: "justify-end text-right" },
    cell: ({ row }) => (
      <Change
        current={row.original.views}
        previous={row.original.previousViews}
      />
    ),
  },
  {
    id: "visitors",
    accessorKey: "visitors",
    size: 120,
    minSize: 90,
    meta: { headerLabel: "Visitors", className: "justify-end text-right" },
    cell: ({ row }) => numberCell(row.original.visitors),
  },
  {
    id: "visitorsChange",
    size: 130,
    minSize: 90,
    meta: { headerLabel: "Visitors Δ", className: "justify-end text-right" },
    cell: ({ row }) => (
      <Change
        current={row.original.visitors}
        previous={row.original.previousVisitors}
      />
    ),
  },
  {
    id: "previousViews",
    accessorKey: "previousViews",
    size: 140,
    minSize: 100,
    meta: { headerLabel: "Prior views", className: "justify-end text-right" },
    cell: ({ row }) => numberCell(row.original.previousViews),
  },
  {
    id: "previousVisitors",
    accessorKey: "previousVisitors",
    size: 150,
    minSize: 100,
    meta: {
      headerLabel: "Prior visitors",
      className: "justify-end text-right",
    },
    cell: ({ row }) => numberCell(row.original.previousVisitors),
  },
];
