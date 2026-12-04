import {
  EMAIL_JOB_BUDGET_MS,
  EMAIL_JOB_MAX_SENDS,
  runEmailJob,
  runReportJob,
} from "@logly/email";
import { handleEmailCron } from "@/lib/email-route";
import {
  emailBaseUrl,
  emailJobStore,
  emailTransport,
  emailUnsubscribeKey,
} from "@/lib/email-service";
import { reportJobStore } from "@/lib/report-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Both jobs share one budget: no new claims after 45s (EMAIL_JOB_BUDGET_MS).
export const maxDuration = 60;

/**
 * Daily Vercel cron (`vercel.json`, 07:00 UTC): evaluates tracking alerts,
 * emails alert transitions, sends last week's digests, then sends any
 * portfolio report that is due. Safe to overlap or repeat; every send is
 * claimed first (`analytics_email_sends`, `analytics_report_sends`).
 */
export async function GET(request: Request) {
  return handleEmailCron(request, {
    cronSecret: process.env.CRON_SECRET,
    run: async () => {
      const started = Date.now();
      const baseUrl = emailBaseUrl();
      const key = emailUnsubscribeKey();
      const transport = emailTransport();
      if (!baseUrl || !key)
        throw new Error(
          "NEXT_PUBLIC_DASHBOARD_URL/BETTER_AUTH_URL and BETTER_AUTH_SECRET are required",
        );
      const summary = await runEmailJob({
        store: emailJobStore,
        transport,
        baseUrl,
        unsubscribeKey: key,
      });
      const used =
        summary.alerts.sent +
        summary.alerts.failed +
        summary.digests.sent +
        summary.digests.failed;
      let reports: Awaited<ReturnType<typeof runReportJob>>;
      try {
        reports = await runReportJob({
          store: reportJobStore,
          transport,
          baseUrl,
          unsubscribeKey: key,
          deadline: started + EMAIL_JOB_BUDGET_MS,
          maxSends: Math.max(EMAIL_JOB_MAX_SENDS - used, 0),
        });
      } catch (error) {
        // Reports must never hide the digest outcome; the next run retries.
        console.error("Report job failed", error);
        reports = {
          status: "ok",
          reason: "Report job failed",
          sent: 0,
          failed: 0,
          schedules: 0,
          truncated: true,
        };
      }
      const result = { ...summary, reports };
      return result;
    },
  });
}
