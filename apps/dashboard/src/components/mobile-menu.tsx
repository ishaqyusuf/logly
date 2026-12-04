"use client";

import { BrandMark, BrandWordmark } from "@logly/ui/brand";
import { Sheet, SheetContent, SheetTitle } from "@logly/ui/sheet";
import { Menu } from "lucide-react";
import { useState } from "react";
import { MainMenu } from "@/components/main-menu";

/** Mobile navigation sheet (Midday mobile-menu): grouped menu, always expanded. */
export function MobileMenu() {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <button
        type="button"
        aria-label="Open navigation"
        onClick={() => setOpen(true)}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border md:hidden"
      >
        <Menu className="h-4 w-4" />
      </button>
      <SheetContent side="left" className="gap-6 px-0 pb-6 pt-5">
        <SheetTitle className="flex items-center gap-3 px-[19px] text-base">
          <span className="grid h-8 w-8 place-items-center bg-brand text-white">
            <BrandMark size={20} />
          </span>
          <BrandWordmark className="text-[19px]" />
        </SheetTitle>
        <div className="scrollbar-hide -mx-px min-h-0 flex-1 overflow-y-auto">
          <MainMenu isExpanded onSelect={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
