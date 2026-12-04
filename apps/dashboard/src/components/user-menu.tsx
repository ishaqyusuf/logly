"use client";

import { cn } from "@logly/ui/cn";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@logly/ui/dropdown-menu";
import { LogOut, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useState } from "react";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    (parts[0]?.[0] ?? "L") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")
  ).toUpperCase();
}

function prefetchAuthClient() {
  void import("@/lib/auth-client").catch(() => {});
}

const themes = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

/** Operator avatar menu: identity, theme and sign-out (Midday user-menu). */
export function UserMenu({
  user,
  className,
}: {
  user: { email: string; name: string };
  className?: string;
}) {
  const { theme, setTheme } = useTheme();
  const [signingOut, setSigningOut] = useState(false);
  const label = user.name || user.email;

  async function signOut() {
    setSigningOut(true);
    try {
      const { signOut } = await import("@/lib/auth-client");
      const result = await signOut();
      if (result.error) {
        setSigningOut(false);
        return;
      }
      window.location.href = "/sign-in";
    } catch {
      setSigningOut(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account menu for ${label}`}
        onPointerEnter={prefetchAuthClient}
        onFocus={prefetchAuthClient}
        className={cn(
          "grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border bg-secondary text-[11px] font-semibold text-secondary-foreground transition-colors hover:bg-accent",
          className,
        )}
      >
        {initials(user.name || "Logly")}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top" className="w-60">
        <DropdownMenuLabel className="normal-case tracking-normal">
          <span className="block truncate text-[13px] font-semibold text-foreground">
            {user.name || "Logly operator"}
          </span>
          <span className="block truncate text-xs font-normal text-muted-foreground">
            {user.email}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <fieldset className="grid min-w-0 grid-cols-3 gap-px border border-border bg-border">
          <legend className="sr-only">Theme</legend>
          {themes.map((option) => {
            const Icon = option.icon;
            const active = theme === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => setTheme(option.value)}
                className={cn(
                  "flex h-8 items-center justify-center gap-1.5 bg-popover text-xs text-muted-foreground hover:text-foreground",
                  active && "bg-secondary font-medium text-foreground",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {option.label}
              </button>
            );
          })}
        </fieldset>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={signingOut}
          onSelect={(event) => {
            event.preventDefault();
            void signOut();
          }}
        >
          <LogOut className="mr-2 h-4 w-4" />
          {signingOut ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
