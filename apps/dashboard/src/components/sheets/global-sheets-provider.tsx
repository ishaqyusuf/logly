"use client";

import type {
  AnalyticsOrganizationSummary,
  AnalyticsProjectSummary,
} from "@logly/utils";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

export function prefetchGlobalSheets() {
  void import("./global-sheets").catch(() => {});
}

const GlobalSheets = dynamic(
  () => import("./global-sheets").then((module) => module.GlobalSheets),
  { ssr: false },
);

export function GlobalSheetsProvider(props: {
  organizations: AnalyticsOrganizationSummary[];
  projects: AnalyticsProjectSummary[];
  mode: "demo" | "database";
}) {
  const params = useSearchParams();
  const projectType = params.get("projectType");
  const open =
    projectType === "create" ||
    projectType === "details" ||
    (params.get("eventType") === "details" &&
      Boolean(params.get("project") && params.get("eventId")));
  const [opened, setOpened] = useState(false);
  // Keep Radix mounted after first use so closing animations and focus restoration run.
  useEffect(() => {
    if (open) setOpened(true);
  }, [open]);
  return open || opened ? <GlobalSheets {...props} /> : null;
}
