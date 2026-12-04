"use client";

import type { Route } from "next";
import { useSearchParams } from "next/navigation";
import { useCallback } from "react";

/** Builds dashboard links that keep the selected organization/project scope. */
export function useWorkspaceHref() {
  const searchParams = useSearchParams();
  const organization = searchParams.get("organization");
  const project = searchParams.get("project");

  return useCallback(
    (href: string) => {
      const params = new URLSearchParams();
      if (organization) params.set("organization", organization);
      if (project) params.set("project", project);
      const query = params.toString();
      return (query ? `${href}?${query}` : href) as Route;
    },
    [organization, project],
  );
}
