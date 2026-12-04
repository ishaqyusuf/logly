"use client";

import { BrandMark } from "@logly/ui/brand";
import type {
  AnalyticsOrganizationSummary,
  AnalyticsProjectSummary,
} from "@logly/utils";
import { MobileMenu } from "@/components/mobile-menu";
import { SearchMenu } from "@/components/search-menu";
import { UserMenu } from "@/components/user-menu";
import { WorkspaceSelector } from "@/components/workspace-selector";

/** Midday-style 70px header: mobile menu, workspace switcher, search, account. */
export function Header({
  mode,
  organizations,
  projects,
  user,
}: {
  mode: "demo" | "database";
  organizations: AnalyticsOrganizationSummary[];
  projects: AnalyticsProjectSummary[];
  user: { email: string; name: string };
}) {
  return (
    <header className="sticky top-0 z-30 flex h-[60px] items-center gap-2 border-b border-border bg-background/80 px-4 backdrop-blur-xl md:h-[70px] md:gap-4 md:bg-background md:px-6 md:backdrop-blur-none">
      <MobileMenu />
      <span
        className="grid h-7 w-7 shrink-0 place-items-center bg-brand text-white md:hidden"
        role="img"
        aria-label="Logly"
      >
        <BrandMark size={16} />
      </span>
      <WorkspaceSelector organizations={organizations} projects={projects} />
      <SearchMenu organizations={organizations} projects={projects} />
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {mode === "demo" ? (
          <span className="hidden border border-warning/40 px-2 py-0.5 text-[11px] font-medium text-warning sm:inline">
            Demo data
          </span>
        ) : null}
        <UserMenu user={user} className="md:hidden" />
      </div>
    </header>
  );
}
