"use client";

import { cn } from "@logly/ui/cn";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWorkspaceHref } from "@/hooks/use-workspace-href";
import { navigationGroups } from "@/lib/navigation";

/**
 * Grouped navigation shared by the desktop rail and the mobile menu sheet.
 * Collapsed, the rail shows icons only; group labels and item labels fade in
 * when expanded (Midday main-menu behaviour).
 */
export function MainMenu({
  isExpanded,
  onSelect,
}: {
  isExpanded: boolean;
  onSelect?: () => void;
}) {
  const pathname = usePathname();
  const workspaceHref = useWorkspaceHref();

  return (
    <nav aria-label="Main" className="flex flex-col">
      {navigationGroups.map((group, index) => (
        <div
          key={group.label}
          className={cn(
            "px-[15px]",
            index > 0 && "mt-2 border-t border-border pt-2",
          )}
        >
          <p
            className={cn(
              "overflow-hidden whitespace-nowrap pl-[9px] text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted-foreground transition-all duration-200",
              isExpanded
                ? "h-[22px] leading-[22px] opacity-100"
                : "h-0 opacity-0",
            )}
          >
            {group.label}
          </p>
          {group.items.map((item) => {
            const active = pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={workspaceHref(item.href)}
                onClick={onSelect}
                aria-current={active ? "page" : undefined}
                aria-label={isExpanded ? undefined : item.label}
                title={isExpanded ? undefined : item.label}
                className={cn(
                  "my-0.5 flex h-10 items-center gap-3 whitespace-nowrap border border-transparent pl-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
                  active && "border-border bg-secondary text-foreground",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span
                  className={cn(
                    "text-[13px] font-medium transition-opacity duration-150",
                    isExpanded ? "opacity-100" : "opacity-0",
                  )}
                >
                  {item.label}
                </span>
                {item.badge ? (
                  <span
                    className={cn(
                      "ml-auto mr-2.5 border border-input px-1.5 text-[10px] font-semibold text-secondary-foreground transition-opacity",
                      isExpanded ? "opacity-100" : "opacity-0",
                    )}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
