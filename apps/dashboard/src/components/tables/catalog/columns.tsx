"use client";

import { Badge } from "@logly/ui/badge";
import { Button } from "@logly/ui/button";
import { cn } from "@logly/ui/cn";
import type {
  EventCatalogEntry,
  EventCatalogSimilarReason,
} from "@logly/utils";
import type { ColumnDef } from "@tanstack/react-table";
import { Pencil, TriangleAlert } from "lucide-react";
import { CatalogSparkline } from "@/components/event-catalog/catalog-sparkline";
import {
  PercentChange,
  percentChange,
} from "@/components/overview/percent-change";

const reasons: Record<EventCatalogSimilarReason, string> = {
  separators: "same letters",
  word_order: "same words",
  suffix: "differs by a suffix",
  typo: "one letter apart",
};

const dateFormat = new Intl.DateTimeFormat("en", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function ago(value: string | null, now: number) {
  if (!value) return "Never";
  const minutes = Math.max(0, (now - Date.parse(value)) / 60_000);
  if (minutes < 60) return `${Math.floor(minutes)}m ago`;
  if (minutes < 1_440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1_440)}d ago`;
}

export function EventStatusBadges({ event }: { event: EventCatalogEntry }) {
  return (
    <>
      {event.deprecated ? <Badge variant="warning">Deprecated</Badge> : null}
      {event.hidden ? <Badge variant="muted">Hidden</Badge> : null}
      {event.status === "stale" ? <Badge variant="outline">Stale</Badge> : null}
    </>
  );
}

function similarTitle(event: EventCatalogEntry) {
  return `Looks like ${event.similar
    .map((similar) => `${similar.name} (${reasons[similar.reason]})`)
    .join(", ")}`;
}

export function createColumns({
  now,
  canEdit,
  previousLabel,
  onEdit,
}: {
  now: number;
  canEdit: boolean;
  previousLabel: string;
  onEdit: (event: EventCatalogEntry) => void;
}): ColumnDef<EventCatalogEntry>[] {
  const columns: ColumnDef<EventCatalogEntry>[] = [
    {
      id: "name",
      size: 300,
      minSize: 220,
      enableHiding: false,
      meta: {
        sticky: true,
        headerLabel: "Event",
        skeleton: { type: "text", width: "w-40" },
      },
      cell: ({ row }) => {
        const event = row.original;
        return (
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className={cn(
                  "truncate font-mono text-[12px] font-medium",
                  event.deprecated && "text-muted-foreground",
                )}
                title={event.name}
              >
                {event.name}
              </span>
              {event.similar.length ? (
                <span
                  className="shrink-0 text-warning"
                  title={similarTitle(event)}
                >
                  <TriangleAlert className="size-3.5" aria-hidden />
                  <span className="sr-only">{similarTitle(event)}</span>
                </span>
              ) : null}
              <EventStatusBadges event={event} />
            </div>
            <p
              className="mt-0.5 truncate text-[11px] text-muted-foreground"
              title={event.notes || undefined}
            >
              {event.description ||
                (event.notes ? event.notes : "No description")}
            </p>
          </div>
        );
      },
    },
    {
      id: "count",
      size: 130,
      minSize: 110,
      meta: { headerLabel: "Volume", className: "justify-end text-right" },
      cell: ({ row }) => (
        <span className="font-medium tabular-nums">
          {row.original.count.toLocaleString()}
        </span>
      ),
    },
    {
      id: "change",
      size: 190,
      minSize: 150,
      meta: { headerLabel: `vs ${previousLabel}` },
      cell: ({ row }) => {
        const event = row.original;
        return (
          <div className="flex items-center gap-2">
            <CatalogSparkline
              values={event.trend}
              label={`${event.name} trend`}
            />
            {event.previousCount === 0 ? (
              event.count > 0 ? (
                <span className="text-[11px] font-medium text-muted-foreground">
                  New
                </span>
              ) : null
            ) : (
              <PercentChange
                value={percentChange(event.count, event.previousCount)}
              />
            )}
          </div>
        );
      },
    },
    {
      id: "sources",
      size: 170,
      minSize: 120,
      meta: { headerLabel: "Sources" },
      cell: ({ row }) => (
        <div className="flex items-center gap-1 overflow-hidden">
          {row.original.sources.map((source) => (
            <Badge key={source} variant="outline">
              {source}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      id: "properties",
      size: 220,
      minSize: 140,
      meta: { headerLabel: "Property keys" },
      cell: ({ row }) => {
        const properties = row.original.properties;
        return properties.length ? (
          <span
            className="truncate font-mono text-[11px] text-muted-foreground"
            title={properties.join(", ")}
          >
            {properties.slice(0, 5).join(", ")}
            {properties.length > 5 ? ` +${properties.length - 5}` : ""}
          </span>
        ) : (
          <span className="text-[11px] text-muted-foreground">None</span>
        );
      },
    },
    {
      id: "firstSeen",
      size: 130,
      minSize: 110,
      meta: { headerLabel: "First seen" },
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.original.firstSeen
            ? dateFormat.format(new Date(row.original.firstSeen))
            : "Never"}
        </span>
      ),
    },
    {
      id: "lastSeen",
      size: 120,
      minSize: 100,
      meta: { headerLabel: "Last seen" },
      cell: ({ row }) => (
        <span
          className={
            row.original.status === "stale"
              ? "text-warning"
              : "text-muted-foreground"
          }
          title={row.original.lastSeen ?? undefined}
        >
          {ago(row.original.lastSeen, now)}
        </span>
      ),
    },
  ];
  if (canEdit) {
    columns.push({
      id: "actions",
      size: 56,
      enableHiding: false,
      enableResizing: false,
      meta: { headerLabel: "Edit" },
      cell: ({ row }) => (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label={`Edit ${row.original.name}`}
          onClick={(event) => {
            event.stopPropagation();
            onEdit(row.original);
          }}
        >
          <Pencil className="size-3.5" aria-hidden />
        </Button>
      ),
    });
  }
  return columns;
}
