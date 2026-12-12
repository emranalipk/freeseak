"use client";

/**
 * FreeSeak Image Studio — the workspace header (v1.14.0).
 *
 * One header for the whole studio, consistent regardless of the
 * selected tool (section 6.2): identity, document filename (editable),
 * the unsaved-changes dot, undo/redo, export, exit. No tool ever
 * renders a second header.
 */

import { useState } from "react";
import { Download, Loader2, Redo2, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStudioDoc, studioRenderer } from "@/image-studio/document/document-store";
import { exportDocument } from "@/image-studio/export/export-manager";
import { renameDocument } from "@/image-studio/document/commands";

export function StudioHeader() {
  const document = useStudioDoc((s) => s.document);
  const historyDepth = useStudioDoc((s) => s.historyDepth);
  const undo = useStudioDoc((s) => s.undo);
  const redo = useStudioDoc((s) => s.redo);
  const requestClose = useStudioDoc((s) => s.requestClose);
  const runCommand = useStudioDoc((s) => s.runCommand);
  const asset = useStudioDoc((s) => s.asset);
  const setExportNotice = useStudioDoc((s) => s.setExportNotice);
  const [exporting, setExporting] = useState(false);

  if (!document) return null;
  const edited = document.layers.length > 0;

  const doExport = async () => {
    if (!asset || exporting) return;
    setExporting(true);
    setExportNotice(null);
    try {
      const result = await exportDocument(document, studioRenderer(), asset.img);
      toast.success("Export ready", {
        description: `${result.fileName} · ${(result.bytes / 1024).toFixed(0)} KB${result.hitTarget ? "" : " — closest possible to your target"}.`,
      });
      setExportNotice(result.notes.join(" "));
    } catch {
      toast.error("Couldn't export", { description: "Try a different format or a smaller selection." });
    } finally {
      setExporting(false);
    }
  };

  return (
    <header className="flex flex-wrap items-center gap-2 px-4 py-2.5" data-testid="studio-header">
      <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-primary">
        FreeSeak Image Studio
      </p>
      <span className="mx-1 hidden h-4 w-px bg-border sm:block" aria-hidden />
      <label className="flex min-w-0 items-center gap-1.5">
        <span className="sr-only">Document name</span>
        <Input
          value={document.name}
          onChange={(e) => runCommand((doc) => renameDocument(doc, e.target.value), `Rename document to “${e.target.value.trim()}”`)}
          onBlur={(e) => {
            if (!e.target.value.trim()) runCommand((doc) => renameDocument(doc, document.name), "Restore document name");
          }}
          className="h-7 w-40 text-[12.5px] font-semibold sm:w-56"
          aria-label="Document name"
        />
        {edited && (
          <span
            aria-label="Document has edits"
            title="This document has edits not saved to a file yet"
            className="size-2 shrink-0 rounded-full bg-amber-500"
          />
        )}
      </label>

      <div className="ml-auto flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={undo}
          disabled={historyDepth.past === 0}
          aria-label="Undo"
          title="Undo"
        >
          <Undo2 className="size-3.5" aria-hidden />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={redo}
          disabled={historyDepth.future === 0}
          aria-label="Redo"
          title="Redo"
        >
          <Redo2 className="size-3.5" aria-hidden />
        </Button>
        <Button type="button" size="sm" onClick={doExport} disabled={exporting} data-testid="studio-export">
          {exporting ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
          ) : (
            <Download className="size-3.5" aria-hidden />
          )}
          Export
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={requestClose}
          aria-label="Close the document"
          title="Close the document"
          className="text-muted-foreground"
        >
          <X className="size-3.5" aria-hidden />
        </Button>
      </div>
    </header>
  );
}
