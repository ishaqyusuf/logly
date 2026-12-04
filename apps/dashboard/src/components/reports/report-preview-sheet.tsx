"use client";

import { Button } from "@logly/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@logly/ui/sheet";
import { useQuery } from "@tanstack/react-query";
import { Send } from "lucide-react";

export function ReportPreviewSheet({
  open,
  onOpenChange,
  query,
  recipients,
  onSendTest,
  sendDisabled,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** cadence, organization and sections, as the preview endpoint reads them. */
  query: string;
  recipients: string;
  onSendTest: () => void;
  sendDisabled: boolean;
}) {
  const preview = useQuery({
    queryKey: ["report-preview", query],
    enabled: open,
    staleTime: 60_000,
    queryFn: async () => {
      const response = await fetch(`/api/reports/preview?${query}`);
      if (!response.ok) throw new Error("Could not render the report");
      const subject = response.headers.get("X-Report-Subject");
      return {
        html: await response.text(),
        subject: subject ? decodeURIComponent(subject) : "",
      };
    },
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-[660px]">
        <div className="border-b border-border px-6 pb-4 pr-14 pt-5">
          <div>
            <SheetTitle className="text-base font-semibold">
              Email preview
            </SheetTitle>
            <SheetDescription className="mt-1 text-xs text-muted-foreground">
              Rendered from the last complete period with your current settings.
            </SheetDescription>
          </div>
        </div>
        <dl className="grid grid-cols-[64px_minmax(0,1fr)] gap-y-1.5 border-b border-border px-6 py-3 text-xs">
          <dt className="text-muted-foreground">Subject</dt>
          <dd className="truncate font-medium">
            {preview.data?.subject || "…"}
          </dd>
          <dt className="text-muted-foreground">To</dt>
          <dd className="truncate">{recipients || "No recipients"}</dd>
          <dt className="text-muted-foreground">From</dt>
          <dd>Logly reports</dd>
        </dl>
        <div className="min-h-0 flex-1 bg-accent p-3 sm:p-6">
          {preview.isError ? (
            <p className="p-6 text-center text-xs text-negative">
              Could not render the report. Try again in a moment.
            </p>
          ) : preview.data ? (
            <iframe
              title="Report email preview"
              sandbox=""
              srcDoc={preview.data.html}
              className="h-full w-full border border-border bg-white"
            />
          ) : (
            <div className="h-full animate-pulse border border-border bg-background" />
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-border px-6 py-3">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button onClick={onSendTest} disabled={sendDisabled}>
            <Send className="size-3.5" />
            Send test to me
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
