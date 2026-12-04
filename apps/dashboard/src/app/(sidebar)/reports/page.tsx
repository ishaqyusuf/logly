import { auth } from "@logly/auth";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { ReportsView } from "@/components/reports/reports-view";
import { ScrollableContent } from "@/components/scrollable-content";
import { getDashboardData } from "@/lib/dashboard-data";
import {
  loadReportHistory,
  loadReportSettings,
  loadScopedReport,
} from "@/lib/report-service";
import { getInitialTableSettings } from "@/utils/columns";

export const metadata: Metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

function Notice({ title, children }: { title: string; children: string }) {
  return (
    <ScrollableContent>
      <div className="max-w-xl border border-border p-6">
        <h1 className="text-lg font-semibold tracking-[-0.02em]">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{children}</p>
      </div>
    </ScrollableContent>
  );
}

export default async function ReportsPage() {
  const [session, data] = await Promise.all([
    auth.api.getSession({ headers: await headers() }),
    getDashboardData(),
  ]);
  const user = session?.user;
  if (!user || user.role !== "admin")
    return (
      <Notice title="Reports">
        Only admins can manage portfolio reports. Ask an admin to add you as a
        recipient.
      </Notice>
    );
  if (data.mode !== "database")
    return (
      <Notice title="Reports">
        Portfolio reports need the Logly database. They are not available in
        demo mode.
      </Notice>
    );

  // The schedule is created on first read, so load it before the reads that
  // depend on it run in parallel.
  const settings = await loadReportSettings(user);
  const [scoped, history, portfolioSettings, historySettings] =
    await Promise.all([
      loadScopedReport(user, {}),
      loadReportHistory(user),
      getInitialTableSettings("portfolio"),
      getInitialTableSettings("report-history"),
    ]);

  return (
    <ScrollableContent>
      <ReportsView
        settings={settings}
        initialReport={scoped.report}
        history={history}
        organizations={data.organizations}
        tableSettings={{
          portfolio: portfolioSettings,
          history: historySettings,
        }}
      />
    </ScrollableContent>
  );
}
