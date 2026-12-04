"use client";

import type { AppVersionRow } from "@logly/utils";
import type { ColumnDef } from "@tanstack/react-table";
import { versionColor } from "@/components/versions/version-colors";
import { formatSeen, formatShare } from "@/components/versions/versions-format";

const BUILDS_SHOWN = 2;

function VersionLabel({ row }: { row: AppVersionRow }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span
        className="size-2 shrink-0"
        style={{ background: versionColor(row) }}
        aria-hidden
      />
      {row.kind === "version" ? (
        <span className="truncate font-mono text-[13px]" title={row.label}>
          {row.label}
        </span>
      ) : (
        <span className="truncate italic text-muted-foreground">
          {row.kind === "other"
            ? `Other (${row.versionCount} versions)`
            : "Unknown (no appVersion)"}
        </span>
      )}
      {row.latest ? (
        <span className="shrink-0 border border-positive/30 px-1.5 text-[10px] font-medium text-positive">
          Latest
        </span>
      ) : null}
    </span>
  );
}

function ShareBar({
  users,
  share,
  color,
}: {
  users: number;
  share: number;
  color: string;
}) {
  return (
    <span className="flex w-full items-center gap-2">
      <span className="w-10 shrink-0 text-right tabular-nums">
        {users.toLocaleString()}
      </span>
      <span className="h-1 flex-1 bg-accent">
        <span
          className="block h-full"
          style={{
            width: `${Math.max(share * 100, users ? 2 : 0)}%`,
            background: color,
          }}
        />
      </span>
      <span className="w-10 shrink-0 text-right tabular-nums text-muted-foreground">
        {formatShare(share)}
      </span>
    </span>
  );
}

export const columns: ColumnDef<AppVersionRow>[] = [
  {
    id: "version",
    size: 200,
    minSize: 160,
    enableHiding: false,
    meta: {
      sticky: true,
      headerLabel: "Version",
      skeleton: { type: "text", width: "w-24" },
    },
    cell: ({ row }) => <VersionLabel row={row.original} />,
  },
  {
    id: "activeUsers",
    size: 210,
    minSize: 160,
    meta: { headerLabel: "Active users · share" },
    cell: ({ row }) =>
      row.original.activeUsers === null || row.original.activeShare === null ? (
        <span
          className="text-muted-foreground"
          title="Users of grouped versions can't be de-duplicated"
        >
          —
        </span>
      ) : (
        <ShareBar
          users={row.original.activeUsers}
          share={row.original.activeShare}
          color={versionColor(row.original)}
        />
      ),
  },
  {
    id: "currentUsers",
    size: 210,
    minSize: 160,
    meta: { headerLabel: "Still on it" },
    cell: ({ row }) => (
      <ShareBar
        users={row.original.currentUsers}
        share={row.original.currentShare}
        color={versionColor(row.original)}
      />
    ),
  },
  {
    id: "platforms",
    size: 130,
    minSize: 110,
    meta: { headerLabel: "iOS · Android", className: "justify-end text-right" },
    cell: ({ row }) => (
      <span className="tabular-nums text-muted-foreground">
        {row.original.platforms.ios.toLocaleString()} ·{" "}
        {row.original.platforms.android.toLocaleString()}
      </span>
    ),
  },
  {
    id: "builds",
    size: 220,
    minSize: 140,
    meta: { headerLabel: "Builds" },
    cell: ({ row }) => {
      const builds = row.original.builds;
      if (!builds.length)
        return <span className="text-muted-foreground">—</span>;
      return (
        <span className="flex items-center gap-1 overflow-hidden">
          {builds.slice(0, BUILDS_SHOWN).map((build) => (
            <span
              key={build.build ?? "none"}
              className="shrink-0 border border-border px-1.5 font-mono text-[11px]"
              title={`${build.users.toLocaleString()} users`}
            >
              {build.build ?? "no build"}{" "}
              <span className="text-muted-foreground">{build.users}</span>
            </span>
          ))}
          {builds.length > BUILDS_SHOWN ? (
            <span className="shrink-0 text-[11px] text-muted-foreground">
              +{builds.length - BUILDS_SHOWN}
            </span>
          ) : null}
        </span>
      );
    },
  },
  {
    id: "firstSeen",
    size: 150,
    minSize: 120,
    meta: { headerLabel: "First seen" },
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        {formatSeen(row.original.firstSeen)}
      </span>
    ),
  },
  {
    id: "lastSeen",
    size: 150,
    minSize: 120,
    meta: { headerLabel: "Last seen" },
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        {formatSeen(row.original.lastSeen)}
      </span>
    ),
  },
];
