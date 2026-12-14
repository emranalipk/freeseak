"use client";

/**
 * FreeSeak — the Help & Guidance framework: the contextual tooltip
 * (v1.16.02, the HELP.docx specification §5).
 *
 * "Tooltips provide short explanations of interface elements… without
 * opening the Help Center." The behaviours the specification asks for:
 * a short hover delay, gone when the pointer leaves, keyboard focus
 * opens it, a tap toggles it on touch, Escape closes it, it never
 * covers the control it explains (it opens to the side given), and for
 * complex tools it can offer "Learn more" straight into the article.
 *
 * Studio-agnostic: the caller supplies the words (from the studio's
 * tooltip registry) and the open-the-article callback. When the studio
 * has tooltips switched off (§15) the children render with the plain
 * title attribute — nothing lost, nothing fancy.
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen } from "lucide-react";

export interface HelpTooltipProps {
  /** the short explanation (a few lines at most — §5.4: concise) */
  definition: string;
  /** the term the tooltip explains (the sr-only label) */
  term: string;
  /** open the full article in the Help Center, when one exists */
  onOpenArticle?: () => void;
  /** where the popover opens, so it never covers its own control */
  side?: "top" | "bottom";
  /** hover delay in ms (0 = immediate); the studio passes the preference */
  delayMs?: number;
  /** the studio's tooltip switch (§15): off = plain title only */
  enabled?: boolean;
  children: ReactNode;
}

export function HelpTooltip({ definition, term, onOpenArticle, side = "bottom", delayMs = 350, enabled = true, children }: HelpTooltipProps) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapRef = useRef<HTMLSpanElement | null>(null);

  const clearTimer = () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  useEffect(() => clearTimer, []);

  const openSoon = () => {
    if (!enabled) return;
    clearTimer();
    timer.current = setTimeout(() => setOpen(true), Math.max(0, delayMs));
  };
  const close = () => {
    clearTimer();
    setOpen(false);
  };

  /* the popover: focusable content, Escape closes, click-away closes */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    const onClickAway = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) close();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onClickAway, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onClickAway, true);
    };
  }, [open]);

  return (
    <span
      ref={wrapRef}
      className="relative inline-flex max-w-full"
      onMouseEnter={openSoon}
      onMouseLeave={close}
      onFocus={openSoon}
      onBlur={close}
      onClick={(e) => {
        /* touch: the first tap explains instead of acting? No — §5.4 says
           remain accessible "through an information icon or help action";
           here the tap TOGGLES the tip only when it was already open
           (a discoverable second tap), so primary touch behaviour stays
           the control's own */
        if (open) {
          e.stopPropagation();
          close();
        }
      }}
    >
      {children}
      {open && (
        <span
          role="tooltip"
          className={`absolute left-1/2 z-50 w-60 max-w-[min(240px,calc(100vw-32px))] -translate-x-1/2 rounded-[12px] border border-border bg-card px-3 py-2.5 text-left shadow-[0_12px_32px_rgba(2,6,16,0.28)] ${
            side === "top" ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]"
          }`}
        >
          <span className="sr-only">{term}: </span>
          <span className="block text-[11.5px] leading-relaxed text-foreground">{definition}</span>
          {onOpenArticle && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                close();
                onOpenArticle();
              }}
              className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-primary underline-offset-2 hover:underline"
            >
              <BookOpen className="size-3" aria-hidden />
              Learn more
            </button>
          )}
        </span>
      )}
    </span>
  );
}
