"use client";

import { Badge } from "@logly/ui/badge";
import { Checkbox } from "@logly/ui/checkbox";
import type { PortfolioProjectRow } from "@logly/utils";
import type { ColumnDef } from "@tanstack/react-table";
import { Globe, Layers, Smartphone } from "lucide-react";
import { CatalogSparkline } from "@/components/event-catalog/catalog-sparkline";
import {
  PercentChange,
  percentChange,
} from "@/components/overview/percent-change";
import {
  healthLabels,
  healthVariants,
} from "@/components/reports/report-format";

const surfaceIcons = {
  web: Globe,
  mobile: Smartphone,
  mixed: Layers,
  none: Globe,
} as const;

function Change({ current, previous }: { current: number; previous: number }) {
  if (previous === 0)
    return current > 0 ? (
      <span className="text-[11px] font-medium text-muted-foreground">New</span>
    ) : (
      <span className="text-muted-foreground">—</span>
    );
  return <PercentChange value={percentChange(current, previous)} />;
}

export const columns: ColumnDef<PortfolioProjectRow>[] = [
  {
    id: "select",
    size: 50,
    enableHiding: false,
    enableResizing: false,
    meta: { sticky: true, skeleton: { type: "checkbox" } },
    cell: ({ row }) => (
      <Checkbox
        checked={row.getIsSelected()}
        onCheckedChange={(value) => row.toggleSelected(Boolean(value))}
        aria-label={`Select ${row.original.name}`}
      />
    ),
  },
  {
    id: "project",
    size: 240,
    minSize: 200,
    enableHiding: false,
    meta: {
      sticky: true,
      headerLabel: "Project",
      skeleton: { type: "icon-text", width: "w-32" },
    },
    cell: ({ row }) => {
      const project = row.original;
      const Icon = surfaceIcons[project.surface];
      return (
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-7 shrink-0 place-items-center border border-border text-muted-foreground">
            <Icon className="size-3.5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p
              className={
                project.excluded
                  ? "truncate text-[13px] font-medium text-muted-foreground line-through"
                  : "truncate text-[13px] font-medium"
              }
            >
              {project.name}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {project.organizationName}
              {project.excluded ? " · excluded" : ""}
            </p>
          </div>
        </div>
      );
    },
  },
  {
    id: "visitors",
    size: 190,
    minSize: 150,
    meta: { headerLabel: "Visitors" },
    cell: ({ row }) => (
      <span className="flex items-center gap-3">
        <span className="w-14 text-right font-medium tabular-nums">
          {row.original.visitors.toLocaleString()}
        </span>
        <CatalogSparkline
          values={row.original.dailyVisitors}
          label={`${row.original.name} daily visitors`}
        />
      </span>
    ),
  },
  {
    id: "visitorsChange",
    size: 120,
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
    id: "events",
    size: 110,
    minSize: 90,
    meta: { headerLabel: "Events", className: "justify-end text-right" },
    cell: ({ row }) => (
      <span className="tabular-nums">
        {row.original.events.toLocaleString()}
      </span>
    ),
  },
  {
    id: "eventsChange",
    size: 120,
    minSize: 90,
    meta: { headerLabel: "Events Δ", className: "justify-end text-right" },
    cell: ({ row }) => (
      <Change
        current={row.original.events}
        previous={row.original.previousEvents}
      />
    ),
  },
  {
    id: "health",
    size: 130,
    minSize: 110,
    meta: { headerLabel: "Health" },
    cell: ({ row }) => (
      <Badge variant={healthVariants[row.original.health]}>
        {healthLabels[row.original.health]}
      </Badge>
    ),
  },
  {
    id: "topMover",
    size: 210,
    minSize: 150,
    meta: { headerLabel: "Top mover" },
    cell: ({ row }) => {
      const mover = row.original.topMover;
      if (!mover) return <span className="text-muted-foreground">—</span>;
      return (
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-mono text-[12px]" title={mover.name}>
            {mover.name}
          </span>
          <Change current={mover.current} previous={mover.previous} />
        </span>
      );
    },
  },
  {
    id: "release",
    size: 150,
    minSize: 110,
    meta: { headerLabel: "Release" },
    cell: ({ row }) =>
      row.original.latestRelease ? (
        <span
          className="font-mono text-[12px]"
          title={row.original.latestRelease.deployedAt}
        >
          {row.original.latestRelease.version}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
];
