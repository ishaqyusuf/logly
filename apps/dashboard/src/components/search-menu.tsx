"use client";

import { cn } from "@logly/ui/cn";
import { Dialog, DialogContent, DialogTitle } from "@logly/ui/dialog";
import type {
  AnalyticsOrganizationSummary,
  AnalyticsProjectSummary,
} from "@logly/utils";
import { FolderKanban, Search } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { type KeyboardEvent, useMemo, useState } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { useWorkspaceHref } from "@/hooks/use-workspace-href";
import { navigationItems } from "@/lib/navigation";

type Result = {
  id: string;
  label: string;
  detail: string;
  href: Route;
  kind: "Page" | "Project";
};

/** "Find anything…" (Midday open-search-button): jump to a page or project. */
export function SearchMenu({
  organizations,
  projects,
}: {
  organizations: AnalyticsOrganizationSummary[];
  projects: AnalyticsProjectSummary[];
}) {
  const router = useRouter();
  const workspaceHref = useWorkspaceHref();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  useHotkeys("mod+k", () => setOpen((value) => !value), {
    preventDefault: true,
    enableOnFormTags: true,
  });

  const results = useMemo<Result[]>(() => {
    const term = query.trim().toLowerCase();
    const pages = navigationItems.map((item) => ({
      id: `page:${item.href}`,
      label: item.label,
      detail: item.description,
      href: workspaceHref(item.href),
      kind: "Page" as const,
    }));
    const projectResults = projects.map((project) => ({
      id: `project:${project.id}`,
      label: project.name,
      detail:
        organizations.find((item) => item.id === project.organizationId)
          ?.name ?? project.organizationSlug,
      href: `/overview?${new URLSearchParams({
        organization: project.organizationSlug,
        project: project.slug,
      })}` as Route,
      kind: "Project" as const,
    }));
    const all = [...pages, ...projectResults];
    return term
      ? all.filter((item) =>
          `${item.label} ${item.detail}`.toLowerCase().includes(term),
        )
      : all;
  }, [organizations, projects, query, workspaceHref]);

  function go(result: Result | undefined) {
    if (!result) return;
    setOpen(false);
    setQuery("");
    router.push(result.href);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      go(results[active]);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Find anything"
        className="flex h-9 w-9 shrink-0 items-center justify-center gap-2.5 text-left text-[13px] text-muted-foreground transition-colors hover:text-foreground sm:w-auto sm:min-w-0 sm:flex-1 sm:shrink sm:justify-start sm:px-1 md:max-w-[420px]"
      >
        <Search className="h-4 w-4 shrink-0" />
        <span className="hidden truncate sm:inline">Find anything…</span>
        <kbd className="ml-auto hidden border border-border px-1.5 font-mono text-[11px] sm:inline">
          ⌘K
        </kbd>
      </button>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          setOpen(value);
          if (!value) setQuery("");
        }}
      >
        <DialogContent aria-describedby={undefined} className="p-0">
          <DialogTitle className="sr-only">Find anything</DialogTitle>
          <div className="flex h-12 items-center gap-2.5 border-b border-border px-4">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              autoFocus
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder="Search pages and projects…"
              aria-label="Search pages and projects"
              role="combobox"
              aria-expanded
              aria-controls="search-menu-results"
              aria-activedescendant={results[active]?.id}
              className="h-full flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div
            id="search-menu-results"
            role="listbox"
            aria-label="Results"
            className="max-h-[min(420px,60vh)] overflow-y-auto p-1"
          >
            {results.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                No pages or projects match “{query}”.
              </p>
            ) : (
              results.map((result, index) => (
                <button
                  key={result.id}
                  id={result.id}
                  type="button"
                  role="option"
                  aria-selected={index === active}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => go(result)}
                  className={cn(
                    "flex w-full items-center gap-3 px-3 py-2 text-left",
                    index === active && "bg-accent",
                  )}
                >
                  {result.kind === "Project" ? (
                    <FolderKanban className="h-4 w-4 shrink-0 text-muted-foreground" />
                  ) : (
                    <span className="h-4 w-4 shrink-0" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">
                      {result.label}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {result.detail}
                    </span>
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {result.kind}
                  </span>
                </button>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
