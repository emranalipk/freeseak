"use client";

/**
 * FreeSeak Image Studio — the history panel (v1.14.0).
 *
 * Document-level history (section 8.6 / 14): every accepted command is
 * one labelled entry; undo/redo restores the exact document state. The
 * entries mirror the shared ValueHistory stack — lightweight snapshots
 * that hold instructions, never pixels. The current state is
 * highlighted; jump-to-state steps the stack.
 */

import { Redo2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStudioDoc } from "@/image-studio/document/document-store";

export function HistoryPanel() {
  const labels = useStudioDoc((s) => s.historyLabels);
  const historyDepth = useStudioDoc((s) => s.historyDepth);
  const draftsPending = useStudioDoc((s) => s.draftsPending);
  const draftRedo = useStudioDoc((s) => s.draftRedo);
  const undo = useStudioDoc((s) => s.undo);
  const redo = useStudioDoc((s) => s.redo);
  const historyStep = useStudioDoc((s) => s.historyStep);
  const present = historyDepth.past; /* the current state's index in the chain */

  /* a jump moves through the DOCUMENT states only (the header's Undo
     would first revert an unapplied adjustment — one step short here) */
  const jump = (index: number) => {
    if (index < present) {
      for (let i = 0; i < present - index; i += 1) historyStep("undo");
    } else {
      for (let i = 0; i < index - present; i += 1) historyStep("redo");
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-2 px-2 pb-3" data-testid="studio-history-list">
      <div className="flex gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={undo}
          disabled={!(historyDepth.past > 0 || draftsPending)}
        >
          <Undo2 className="size-3.5" aria-hidden />
          Undo
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="flex-1"
          onClick={redo}
          disabled={!(historyDepth.future > 0 || draftRedo)}
        >
          <Redo2 className="size-3.5" aria-hidden />
          Redo
        </Button>
      </div>
      {labels.length === 1 && (
        <p className="px-1 py-2 text-[12px] leading-relaxed text-muted-foreground">
          Document changes land here — add, edit, hide, reorder or delete
          layers and every step stays reversible.
        </p>
      )}
      <ol className="flex flex-col gap-1">
        {labels.map((label, index) => (
          <li key={`${index}-${label}`}>
            <button
              type="button"
              onClick={() => jump(index)}
              aria-current={index === present ? "step" : undefined}
              className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[12px] transition ${
                index === present
                  ? "border-primary bg-secondary/60 font-semibold"
                  : "border-border bg-card hover:border-primary/40"
              }`}
            >
              <span className="min-w-0 flex-1 truncate">{label}</span>
              <span className="font-mono text-[10px] text-muted-foreground">{index === present ? "now" : `#${index}`}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
