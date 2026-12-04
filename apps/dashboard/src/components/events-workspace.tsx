"use client";

import type {
  AnalyticsEventFilterOptions,
  AnalyticsEventPage,
  AnalyticsEventSummary,
} from "@logly/utils";
import { EventAnalytics } from "./event-analytics";
import { DeprecatedEventsProvider } from "./event-catalog/deprecated-events";
import { EventContextFilter } from "./event-context-filter";
import type { TableSettings } from "@/utils/table-settings";
import { DataTable } from "./tables/events/data-table";

export function EventsWorkspace({
  initialPage,
  options,
  scope,
  initialSummary,
  projectName,
  initialSettings,
}: {
  initialPage: AnalyticsEventPage;
  options: AnalyticsEventFilterOptions;
  scope: { organization?: string; project: string };
  initialSummary: AnalyticsEventSummary;
  projectName: string;
  initialSettings?: Partial<TableSettings>;
}) {
  return (
    <DeprecatedEventsProvider names={options.deprecated}>
      <div className="space-y-6">
        <EventContextFilter project={scope.project} />
        <EventAnalytics
          initialSummary={initialSummary}
          scope={scope}
          projectName={projectName}
        />
        <DataTable
          initialPage={initialPage}
          options={options}
          scope={scope}
          initialSettings={initialSettings}
        />
      </div>
    </DeprecatedEventsProvider>
  );
}
