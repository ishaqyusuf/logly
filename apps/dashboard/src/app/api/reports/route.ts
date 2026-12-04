import { auth } from "@logly/auth";
import { updateReportSchedule } from "@logly/db/queries";
import {
  handleGetReportSettings,
  handleUpdateReportSettings,
} from "@/lib/report-route";
import {
  loadReportSchedule,
  loadReportSettings,
  toReportSchedule,
} from "@/lib/report-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const sessionUser = async (request: Request) =>
  (await auth.api.getSession({ headers: request.headers }))?.user ?? null;

/** Admin: the portfolio report schedule, operators and sending status. */
export async function GET(request: Request) {
  return handleGetReportSettings({
    getUser: () => sessionUser(request),
    load: (user) => loadReportSettings(user),
  });
}

/** Admin, same-origin: update the schedule (partial). */
export async function PUT(request: Request) {
  return handleUpdateReportSettings(request, {
    getUser: () => sessionUser(request),
    save: async (changes, user) => {
      const schedule = await loadReportSchedule(user);
      const result = await updateReportSchedule(schedule.id, changes);
      return result.status === "saved"
        ? { status: "saved", schedule: toReportSchedule(result.schedule) }
        : result;
    },
  });
}
