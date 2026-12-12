"use client";

/**
 * FreeSeak Image Studio — the compare toggle (v1.14.0).
 *
 * Before/after comparison that never mutates the document (section
 * 7.2): on, the render engine bypasses every layer and shows the
 * original. A toggle, not a hold — accessible and touch-friendly.
 */

import { useStudioDoc } from "@/image-studio/document/document-store";

export function CompareToggle() {
  const compare = useStudioDoc((s) => s.compare);
  const setCompare = useStudioDoc((s) => s.setCompare);
  const layers = useStudioDoc((s) => s.document?.layers.length ?? 0);

  return (
    <button
      type="button"
      aria-pressed={compare}
      disabled={layers === 0}
      onClick={() => setCompare(!compare)}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-semibold transition disabled:opacity-50 ${
        compare
          ? "border-primary bg-secondary text-secondary-foreground"
          : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground"
      }`}
      data-testid="studio-compare-toggle"
    >
      Compare original
    </button>
  );
}
