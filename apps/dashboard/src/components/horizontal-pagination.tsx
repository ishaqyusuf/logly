"use client";

import { Button } from "@logly/ui/button";
import { cn } from "@logly/ui/cn";
import { ArrowLeft, ArrowRight } from "lucide-react";

interface HorizontalPaginationProps {
  canScrollLeft: boolean;
  canScrollRight: boolean;
  onScrollLeft: () => void;
  onScrollRight: () => void;
  className?: string;
}

export function HorizontalPagination({
  canScrollLeft,
  canScrollRight,
  onScrollLeft,
  onScrollRight,
  className,
}: HorizontalPaginationProps) {
  return (
    <div className={cn("flex items-center space-x-2", className)}>
      <Button
        variant="outline"
        size="sm"
        disabled={!canScrollLeft}
        aria-label="Scroll columns left"
        className="size-6 p-0"
        onClick={onScrollLeft}
      >
        <ArrowLeft
          className={cn("size-3.5", canScrollLeft && "text-primary")}
        />
      </Button>
      <Button
        variant="outline"
        size="sm"
        disabled={!canScrollRight}
        aria-label="Scroll columns right"
        className="size-6 p-0"
        onClick={onScrollRight}
      >
        <ArrowRight
          className={cn("size-3.5", canScrollRight && "text-primary")}
        />
      </Button>
    </div>
  );
}
