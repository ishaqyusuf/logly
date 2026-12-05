"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ComponentProps } from "react";

// React 19 warns about the theme script when it renders on the client. The
// script only needs to run from the server HTML, so the client copy is marked
// as inert data.
const scriptProps =
  typeof window === "undefined" ? undefined : { type: "application/json" };

export function ThemeProvider(
  props: ComponentProps<typeof NextThemesProvider>,
) {
  return <NextThemesProvider scriptProps={scriptProps} {...props} />;
}
