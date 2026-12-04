import { auth } from "@logly/auth";
import { handleReportHistory } from "@/lib/report-route";
import { loadReportHistory } from "@/lib/report-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Admin: the latest 20 report periods sent, newest first. */
export async function GET(request: Request) {
  const user =
    (await auth.api.getSession({ headers: request.headers }))?.user ?? null;
  return handleReportHistory({
    getUser: async () => user,
    load: async () => (user ? loadReportHistory(user) : []),
  });
}
