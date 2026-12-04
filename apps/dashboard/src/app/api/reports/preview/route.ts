import { auth } from "@logly/auth";
import { handleReportPreview } from "@/lib/report-route";
import { renderScopedReport } from "@/lib/report-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Admin preview of the report email (`?format=text` for the fallback).
 * `cadence`, `organization` and `sections` preview unsaved settings.
 */
export async function GET(request: Request) {
  const user =
    (await auth.api.getSession({ headers: request.headers }))?.user ?? null;
  return handleReportPreview(request, {
    getUser: async () => user,
    render: async (query) =>
      user
        ? renderScopedReport(user, query, new URL(request.url).origin)
        : null,
  });
}
