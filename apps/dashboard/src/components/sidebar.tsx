"use client";

import { BrandMark, BrandWordmark } from "@logly/ui/brand";
import { cn } from "@logly/ui/cn";
import Link from "next/link";
import { useState } from "react";
import { MainMenu } from "@/components/main-menu";
import { UserMenu } from "@/components/user-menu";
import { useWorkspaceHref } from "@/hooks/use-workspace-href";

/** Midday-style 70px icon rail that expands to 240px on hover or focus. */
export function Sidebar({ user }: { user: { email: string; name: string } }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const isExpanded = hovered || focused;
  const workspaceHref = useWorkspaceHref();

  return (
    <aside
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setFocused(false);
      }}
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden flex-col overflow-hidden border-r border-border bg-background transition-[width] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] md:flex",
        isExpanded ? "w-[240px]" : "w-[70px]",
      )}
    >
      <div className="flex h-[70px] shrink-0 items-center gap-3 border-b border-border pl-[19px]">
        <Link
          href={workspaceHref("/overview")}
          aria-label="Logly home"
          className="grid h-8 w-8 shrink-0 place-items-center bg-brand text-white"
        >
          <BrandMark size={20} />
        </Link>
        <BrandWordmark
          className={cn(
            "whitespace-nowrap text-[19px] transition-opacity duration-150",
            isExpanded ? "opacity-100" : "opacity-0",
          )}
        />
      </div>
      <div className="scrollbar-hide min-h-0 flex-1 overflow-y-auto overflow-x-hidden py-3">
        <MainMenu isExpanded={isExpanded} />
      </div>
      <div className="flex shrink-0 items-center gap-2.5 border-t border-border py-3.5 pl-[19px]">
        <UserMenu user={user} />
        <div
          className={cn(
            "min-w-0 pr-3 leading-tight transition-opacity duration-150",
            isExpanded ? "opacity-100" : "opacity-0",
          )}
        >
          <p className="truncate text-[12.5px] font-semibold">
            {user.name || "Logly operator"}
          </p>
          <p className="truncate text-[11.5px] text-muted-foreground">
            Operator
          </p>
        </div>
      </div>
    </aside>
  );
}
