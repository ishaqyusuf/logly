"use client";

import { Button } from "@logly/ui/button";
import { LogOut } from "lucide-react";
import { useState } from "react";

function prefetchAuthClient() {
  void import("@/lib/auth-client").catch(() => {});
}

export function SignOutButton({ label }: { label: string }) {
  const [isPending, setIsPending] = useState(false);

  async function handleSignOut() {
    setIsPending(true);
    try {
      const { signOut } = await import("@/lib/auth-client");
      const result = await signOut();
      if (result.error) {
        setIsPending(false);
        return;
      }
      window.location.href = "/sign-in";
    } catch {
      setIsPending(false);
    }
  }

  return (
    <Button
      aria-label={`Sign out ${label}`}
      className="h-9 w-9 rounded-full border bg-background p-0 text-xs font-semibold text-muted-foreground"
      disabled={isPending}
      onFocus={prefetchAuthClient}
      onMouseEnter={prefetchAuthClient}
      onClick={handleSignOut}
      title={`Sign out ${label}`}
      type="button"
      variant="outline"
    >
      {isPending ? "…" : <LogOut className="h-4 w-4" />}
    </Button>
  );
}
