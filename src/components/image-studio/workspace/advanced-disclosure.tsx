"use client";

/**
 * FreeSeak Image Studio — the Advanced disclosure (v1.16.04, the
 * master plan's W2 views rule: "Advanced controls collapsed on mobile,
 * open on desktop (same capability, different presentation)").
 *
 * NOTHING is ever removed between the shells: a disclosure holds the
 * lesser-used controls, starts collapsed when the mobile shell is
 * active and open otherwise, and the person can always flip it. It is
 * a plain <details>-shaped button + region with the motion tokens —
 * transform/opacity only, reduced-motion safe.
 */

import { useState, type ReactNode } from "react";
import { useCapability } from "@/image-studio/ui/capability";
import { ChevronDown } from "lucide-react";

export function AdvancedDisclosure({ title, children, collapsedByDefault = false }: { title: string; children: ReactNode; collapsedByDefault?: boolean }) {
  const cap = useCapability();
  const [open, setOpen] = useState(collapsedByDefault ? false : !cap.mobileShell);

  return (
    <div className="mt-1.5 rounded-[12px] border border-border bg-secondary/40">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-3 py-2 text-[12px] font-semibold text-foreground/90"
        data-testid="studio-advanced-toggle"
      >
        {title}
        <ChevronDown
          className="size-4 text-muted-foreground"
          aria-hidden
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)", transition: "transform var(--motion-base) var(--motion-ease)" }}
        />
      </button>
      {open && <div className="flex flex-col gap-2 px-3 pb-3">{children}</div>}
    </div>
  );
}
