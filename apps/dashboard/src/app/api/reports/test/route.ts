import { auth } from "@logly/auth";
import { emailTransport } from "@/lib/email-service";
import { handleTestReport } from "@/lib/report-route";
import { renderScopedReport } from "@/lib/report-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * "Send test to me": the saved report, sent only to the signed-in admin and
 * not recorded, so it never blocks a scheduled send. Refused outside
 * production (the transport is disabled there).
 */
export async function POST(request: Request) {
  const transport = emailTransport();
  const user =
    (await auth.api.getSession({ headers: request.headers }))?.user ?? null;
  return handleTestReport(request, {
    getUser: async () => user,
    transportEnabled: transport.enabled,
    transportReason: transport.reason,
    send: async (to) => {
      if (!user) return "failed";
      const email = await renderScopedReport(
        user,
        {},
        new URL(request.url).origin,
      );
      if (!email) return "failed";
      const result = await transport.send({
        to,
        ...email,
        subject: `[Test] ${email.subject}`,
      });
      return result.status === "sent" ? "sent" : "failed";
    },
  });
}
