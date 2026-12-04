"use client";

import { Badge } from "@logly/ui/badge";
import type { ReportDelivery } from "@logly/utils";
import type { ColumnDef } from "@tanstack/react-table";
import {
  cadenceLabels,
  formatDateTime,
} from "@/components/reports/report-format";

export function createColumns(timezone: string): ColumnDef<ReportDelivery>[] {
  return [
    {
      id: "period",
      size: 200,
      minSize: 160,
      enableHiding: false,
      meta: { sticky: true, headerLabel: "Period" },
      cell: ({ row }) => (
        <span className="text-[13px]">{row.original.periodLabel}</span>
      ),
    },
    {
      id: "cadence",
      size: 110,
      minSize: 90,
      meta: { headerLabel: "Cadence" },
      cell: ({ row }) => cadenceLabels[row.original.cadence],
    },
    {
      id: "sentAt",
      size: 210,
      minSize: 160,
      meta: { headerLabel: "Sent" },
      cell: ({ row }) => (
        <span className="tabular-nums text-muted-foreground">
          {formatDateTime(row.original.sentAt, timezone)}
        </span>
      ),
    },
    {
      id: "recipients",
      size: 110,
      minSize: 90,
      meta: { headerLabel: "Recipients", className: "justify-end text-right" },
      cell: ({ row }) => (
        <span className="tabular-nums">{row.original.recipients}</span>
      ),
    },
    {
      id: "status",
      size: 150,
      minSize: 120,
      meta: { headerLabel: "Status" },
      cell: ({ row }) => {
        const { delivered, failed, recipients } = row.original;
        if (failed === 0 && delivered === recipients)
          return <Badge variant="success">Delivered</Badge>;
        if (delivered === 0 && failed > 0)
          return <Badge variant="danger">Failed</Badge>;
        return (
          <Badge variant="warning">
            {delivered}/{recipients} delivered
          </Badge>
        );
      },
    },
  ];
}
