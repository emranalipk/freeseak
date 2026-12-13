"use client";

/**
 * FreeSeak Image Studio — the close confirmation (v1.14.0).
 *
 * Section 15: never silently discard work. The store asks only when the
 * document holds changes that are in no exported file (committed layers
 * since the last export, or adjustments not applied yet) — a photo with
 * no such change closes without ceremony.
 *
 * v1.16.0 (reliability plan, task 4): the question follows the
 * exported state, not the layer count. Layers that were already
 * exported do not trigger it; an unapplied slider does.
 */

import { Button } from "@/components/ui/button";
import { useStudioDoc } from "@/image-studio/document/document-store";

export function CloseDialog() {
  const closePrompt = useStudioDoc((s) => s.closePrompt);
  const confirmClose = useStudioDoc((s) => s.confirmClose);
  const cancelClose = useStudioDoc((s) => s.cancelClose);
  const layerCount = useStudioDoc((s) => s.document?.layers.length ?? 0);
  const draftsPending = useStudioDoc((s) => s.draftsPending);
  /* committed layers that no export has seen yet (layers that were
     already exported are not a reason to warn) */
  const layersUnexported = useStudioDoc((s) => Boolean(s.dirty && s.document && s.document.revision !== s.exportedRevision));
  if (!closePrompt) return null;

  const layers = `${layerCount} layer${layerCount === 1 ? "" : "s"}`;
  const subject =
    layersUnexported && draftsPending
      ? `${layers} and adjustments not applied yet`
      : layersUnexported
        ? layers
        : "Adjustments not applied yet";
  const verb = layersUnexported && !draftsPending && layerCount === 1 ? "only exists" : "only exist";

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label="Close the document?"
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
      data-testid="studio-close-dialog"
      onKeyDown={(e) => {
        if (e.key === "Escape") cancelClose();
      }}
    >
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-5">
        <h2 className="text-[14px] font-bold">Close the document?</h2>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">
          This document has {subject} that {verb} in this tab. Closing drops them — export first if
          you want to keep the result.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={cancelClose} autoFocus>
            Keep editing
          </Button>
          <Button type="button" variant="destructive" size="sm" onClick={confirmClose} data-testid="studio-close-confirm">
            Close anyway
          </Button>
        </div>
      </div>
    </div>
  );
}
