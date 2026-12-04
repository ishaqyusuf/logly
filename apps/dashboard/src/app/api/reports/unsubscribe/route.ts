import { removeReportRecipient } from "@logly/db/queries";
import { verifyReportUnsubscribeToken } from "@logly/email";
import { emailUnsubscribeKey } from "@/lib/email-service";
import { handleReportUnsubscribe } from "@/lib/report-route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Public: the signed token is the only credential. */
function handle(request: Request) {
  const key = emailUnsubscribeKey();
  return handleReportUnsubscribe(request, {
    verify: (token) => (key ? verifyReportUnsubscribeToken(key, token) : null),
    remove: (claim) => removeReportRecipient(claim),
  });
}

export const GET = handle;
export const POST = handle;
