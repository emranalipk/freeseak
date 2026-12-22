"use client";

/**
 * FreeSeak Image Studio — the RIGHT PANEL (v1.16.01, the interface
 * specification §5): properties and settings for the selected tool.
 *
 * "The Left Panel helps users choose what to do; the Right Panel allows
 * users to control how that operation is performed." The panel adapts
 * to the selection: a real tool gets its settings (the registry host —
 * one shell, the tool's controls inside), the Home tab gets the
 * document overview, the Layers tab gets the selected layer's property
 * sheet — never a fake settings form. Planned tools can no longer be
 * selected at all (v1.16.04, the master plan's W1: hide the wall).
 *
 * Structure (§5.1): tool header (name, short description, Reset, Close)
 * → main settings → the tool's own Apply/Cancel/Reset row (each tool
 * component carries its actions — the shell never duplicates them).
 */

import { Download, Loader2 } from "lucide-react";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { OpenInOtherTool } from "./open-in-other-tool";
import { imageToolById } from "@/image-studio/registry/tool-registry";
import { ToolSettingsHost } from "./tool-settings-host";
import { HomeOverview } from "./home-overview";
import { LayerPropertiesPanel } from "./layer-properties";
import { ToolHelpSection } from "./help/tool-help";

export function RightPanel() {
  const selectedToolId = useStudioDoc((s) => s.selectedToolId);
  const tool = imageToolById(selectedToolId);

  if (tool) {
    return <ToolSettingsPanel toolId={tool.id} name={tool.name} description={tool.description} eyebrow={tool.panel} />;
  }
  if (selectedToolId === "home") {
    return <HomeOverview />;
  }
  if (selectedToolId === "layer-properties") {
    return <LayerPropertiesPanel />;
  }
}

function ToolSettingsPanel({
  toolId,
  name,
  description,
  eyebrow,
}: {
  toolId: string;
  name: string;
  description: string;
  eyebrow: string;
}) {
  const document = useStudioDoc((s) => s.document);
  const exporting = useStudioDoc((s) => s.exporting);
  const cancelExport = useStudioDoc((s) => s.cancelExport);
  const exportDocument = useStudioDoc((s) => s.exportDocument);

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="studio-settings-panel-root">
      {/* A. the tool header: name + description (v1.16.13b: the corner
          Reset/Close went away — Undo/Redo and the image session live in
          the tool bar above, Download is pinned right below this header) */}
      <div className="flex-none border-b border-border px-4 pb-2.5 pt-3.5" data-testid="studio-tool-header">
        <p className="font-mono text-[12px] uppercase tracking-[0.22em] text-primary">{eyebrow}</p>
        <h3 className="mt-1 font-serif text-[21px] font-semibold leading-[1.1] tracking-[-0.01em] text-foreground">
          {name}
        </h3>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">{description}</p>
        {/* the pinned Download: visible without scrolling the panel */}
        <button
          type="button"
          onClick={() => void exportDocument()}
          disabled={!document || exporting}
          className="mt-2.5 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-[11px] bg-primary text-[12.5px] font-bold text-primary-foreground transition hover:opacity-90 disabled:opacity-40"
          data-testid="panel-download"
        >
          {exporting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden /> Working…
            </>
          ) : (
            <>
              <Download className="size-4" aria-hidden /> Download
            </>
          )}
        </button>
        {exporting && (
          <button
            type="button"
            onClick={cancelExport}
            className="mt-1 inline-flex h-8 w-full items-center justify-center rounded-[10px] border border-border text-[12px] font-semibold text-foreground/80 transition hover:border-primary/40"
            data-testid="panel-download-cancel"
          >
            Cancel
          </button>
        )}
      </div>

      {/* B/C. the tool's own controls, then the carry-over options and the
          contextual Help & explanation — opening help never resets anything */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-3">
        <ToolSettingsHost toolId={toolId} />
        {document && <div className="mt-3"><OpenInOtherTool currentToolId={toolId} /></div>}
        <ToolHelpSection toolId={toolId} />
      </div>
    </div>
  );
}
