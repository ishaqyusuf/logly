import type { SelectHTMLAttributes } from "react";
import { cn } from "./cn";

export function NativeSelect({
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "flex h-9 w-full min-w-0 border border-border bg-background px-3 text-sm text-foreground disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
