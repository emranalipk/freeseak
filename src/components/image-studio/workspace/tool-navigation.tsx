"use client";

/**
 * FreeSeak Image Studio — the tool navigation (v1.14.0).
 *
 * Built from the TOOL REGISTRY, never hard-coded (section 6.3): a
 * future tool joins the navigation by registering a definition. Each
 * entry carries icon, label, selected state and an accessible name;
 * the buttons are real <button>s, so keyboard access comes free.
 * Selecting a tool changes the contextual panel only — the document,
 * layers, canvas and history are untouched (section 6.3's contract).
 *
 * The initial release shows the six tools flat; the registry's
 * categories are the seam for a future More menu / tool browser when
 * the collection grows. Empty future categories are never rendered.
 */

import { ImageToolIcon } from "./tool-icon-map";
import { imageToolsInNavOrder } from "@/image-studio/registry/tool-registry";
import { useStudioDoc } from "@/image-studio/document/document-store";

export function ToolNavigation() {
  const selectedToolId = useStudioDoc((s) => s.selectedToolId);
  const selectTool = useStudioDoc((s) => s.selectTool);
  const tools = imageToolsInNavOrder();

  return (
    <nav
      aria-label="Studio tools"
      className="flex flex-wrap items-center gap-1.5 px-4 py-2"
      data-testid="studio-tool-nav"
    >
      {tools.map((tool) => {
        const selected = tool.id === selectedToolId;
        return (
          <button
            key={tool.id}
            type="button"
            aria-pressed={selected}
            onClick={() => selectTool(tool.id)}
            title={tool.description}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition ${
              selected
                ? "border-primary bg-secondary text-secondary-foreground"
                : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground"
            }`}
          >
            <ImageToolIcon toolId={tool.id} className="size-3.5" aria-hidden />
            {tool.name}
          </button>
        );
      })}
    </nav>
  );
}
