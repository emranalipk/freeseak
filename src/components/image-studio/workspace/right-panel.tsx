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

import { RotateCcw, X } from "lucide-react";
import { useStudioDoc } from "@/image-studio/document/document-store";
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
  const toggleRight = useStudioDoc((s) => s.toggleRight);
  const resetToolDraft = useStudioDoc((s) => s.resetToolDraft);
  const draftsPending = useStudioDoc((s) => s.draftsPending);

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="studio-settings-panel-root">
      {/* A. the tool header: name, short description, Reset, Close */}
      <div className="flex-none border-b border-border px-4 pb-2.5 pt-3.5" data-testid="studio-tool-header">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-mono text-[12px] uppercase tracking-[0.22em] text-primary">{eyebrow}</p>
            <h3 className="mt-1 font-serif text-[21px] font-semibold leading-[1.1] tracking-[-0.01em] text-foreground">
              {name}
            </h3>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={resetToolDraft}
              disabled={!draftsPending}
              title="Discard this tool's uncommitted adjustments (the document itself is untouched)"
              aria-label="Reset this tool's adjustments"
              data-testid="studio-tool-reset"
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary px-2 py-1.5 text-[12px] font-semibold text-foreground/80 transition hover:border-primary/40 hover:text-foreground disabled:opacity-40"
            >
              <RotateCcw className="size-3" aria-hidden />
              Reset
            </button>
            <button
              type="button"
              onClick={toggleRight}
              title="Collapse the settings panel"
              aria-label="Collapse the settings panel"
              data-testid="studio-tool-close"
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary px-2 py-1.5 text-[12px] font-semibold text-foreground/80 transition hover:border-primary/40 hover:text-foreground"
            >
              <X className="size-3" aria-hidden />
              Close
            </button>
          </div>
        </div>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">{description}</p>
      </div>

      {/* B/C. the tool's own controls (its Apply/Reset row lives inside),
          then the contextual Help & explanation section below them —
          opening help never resets the tool or its settings (§6.4) */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-3">
        <ToolSettingsHost toolId={toolId} />
        <ToolHelpSection toolId={toolId} />
      </div>
    </div>
  );
}
