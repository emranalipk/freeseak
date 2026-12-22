"use client";

/**
 * FreeSeak Image Studio — the compare control (v1.15.02).
 *
 * Before/after comparison that never mutates the document (section
 * 7.2): on, the render engine bypasses every layer and shows the
 * original. A toggle, not a hold — accessible and touch-friendly —
 * rendered in the stage pill's dark style.
 */

import { useStudioDoc } from "@/image-studio/document/document-store";

export function CompareToggle({ dark = false }: { dark?: boolean }) {
  const compare = useStudioDoc((s) => s.compare);
  const setCompare = useStudioDoc((s) => s.setCompare);
  const layers = useStudioDoc((s) => s.document?.layers.length ?? 0);

  if (dark) {
    return (
      <button
        type="button"
        aria-pressed={compare}
        disabled={layers === 0}
        onClick={() => setCompare(!compare)}
        className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-[7px] text-[12px] font-semibold transition disabled:opacity-40 ${
          compare ? "bg-primary text-white" : "text-slate-300 hover:bg-white/10 hover:text-white"
        }`}
        data-testid="studio-compare-toggle"
      >
        Compare
      </button>
    );
  }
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
