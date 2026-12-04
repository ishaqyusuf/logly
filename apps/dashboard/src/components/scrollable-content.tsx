import type { ReactNode } from "react";

export function ScrollableContent({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto max-w-[1600px] px-4 pb-16 pt-5 md:px-6 md:pb-10 md:pt-6">
      {children}
    </main>
  );
}
