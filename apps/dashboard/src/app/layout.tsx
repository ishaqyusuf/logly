import type { Metadata } from "next";
import type { ReactNode } from "react";
import { LoglyAnalyticsProvider } from "@/components/analytics-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Logly", template: "%s · Logly" },
  description: "Small, first-party analytics for your products.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <LoglyAnalyticsProvider>{children}</LoglyAnalyticsProvider>
      </body>
    </html>
  );
}
