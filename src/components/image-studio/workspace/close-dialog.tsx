"use client";

/**
 * FreeSeak Image Studio — the close confirmation (v1.14.0).
 *
 * Section 15: never silently discard edits. Closing a document with
 * layers asks first; a fresh document closes without ceremony.
 */

import { Button } from "@/components/ui/button";
import { useStudioDoc } from "@/image-studio/document/document-store";

export function CloseDialog() {
  const closePrompt = useStudioDoc((s) => s.closePrompt);
  const confirmClose = useStudioDoc((s) => s.confirmClose);
  const cancelClose = useStudioDoc((s) => s.cancelClose);
  const layerCount = useStudioDoc((s) => s.document?.layers.length ?? 0);
  if (!closePrompt) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="false"
      aria-label="Close the document?"
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
      data-testid="studio-close-dialog"
    >
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-5">
        <h2 className="text-[14px] font-bold">Close the document?</h2>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">
          This document has {layerCount} layer{layerCount === 1 ? "" : "s"} that
          only exist in this tab. Closing drops them — export first if you
          want to keep the result.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={cancelClose}>
            Keep editing
          </Button>
          <Button type="button" variant="destructive" size="sm" onClick={confirmClose}>
            Close anyway
          </Button>
        </div>
      </div>
    </div>
  );
}
