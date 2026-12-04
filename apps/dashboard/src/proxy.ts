import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

// Cron and unsubscribe authenticate with CRON_SECRET or a signed token.
const PUBLIC_PATHS = [
  "/sign-in",
  "/api/auth",
  "/api/cron/",
  "/api/email/unsubscribe",
  "/api/reports/unsubscribe",
  "/_next",
  "/favicon",
];

function isPublicPath(pathname: string) {
  return (
    pathname === "/icon" ||
    pathname === "/apple-icon" ||
    PUBLIC_PATHS.some((path) => pathname.startsWith(path))
  );
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSession = Boolean(getSessionCookie(request));

  if (hasSession || isPublicPath(pathname)) return NextResponse.next();

  const signInUrl = new URL("/sign-in", request.url);
  signInUrl.searchParams.set("return_to", `${pathname}${search}`);
  return NextResponse.redirect(signInUrl);
}

export const config = {
  matcher: [
    "/((?!api/analytics|v1/|health$|_next/static|_next/image|favicon.ico).*)",
  ],
};
