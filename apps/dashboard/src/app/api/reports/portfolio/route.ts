import { auth } from "@logly/auth";
import { handlePortfolioReport } from "@/lib/report-route";
import { loadScopedReport } from "@/lib/report-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Admin: the portfolio report for the last complete period. */
export async function GET(request: Request) {
  const user =
    (await auth.api.getSession({ headers: request.headers }))?.user ?? null;
  return handlePortfolioReport(request, {
    getUser: async () => user,
    load: async (query) =>
      user ? (await loadScopedReport(user, query)).report : null,
  });
}
