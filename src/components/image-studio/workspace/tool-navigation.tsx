"use client";

/**
 * FreeSeak Image Studio — the tool navigation (v1.15.02, the reference
 * interface): a horizontal strip of GROUPED pill buttons under the app
 * header, with mono group labels and dividers between groups. The
 * pills still come from the TOOL REGISTRY — never hard-coded names —
 * and the grouping below is presentation metadata over registry ids
 * (unknown ids still render, in a "More" group, so a future tool can
 * never silently vanish from the nav).
 */

import { ImageToolIcon } from "./tool-icon-map";
import { IMAGE_TOOL_DEFINITIONS, imageToolsInNavOrder } from "@/image-studio/registry/tool-registry";
import { useStudioDoc } from "@/image-studio/document/document-store";

export function ToolNavigation() {
  const selectedToolId = useStudioDoc((s) => s.selectedToolId);
  const selectTool = useStudioDoc((s) => s.selectTool);
  const tools = imageToolsInNavOrder();

  /* groups come FROM THE REGISTRY (`group` per definition) — the nav
     never hard-codes a tool id; first-appearance order decides the
     strip's group order */
  const groups: { label: string; tools: typeof IMAGE_TOOL_DEFINITIONS }[] = [];
  for (const tool of tools) {
    const existing = groups.find((g) => g.label === tool.group);
    if (existing) existing.tools.push(tool);
    else groups.push({ label: tool.group, tools: [tool] });
  }

  return (
    <nav
      aria-label="Studio tools"
      className="flex flex-none items-stretch gap-0.5 overflow-x-auto border-b border-border bg-card px-3 py-[7px] shadow-[0_1px_8px_rgba(32,41,56,0.04)] [scrollbar-width:none] sm:px-4 [&::-webkit-scrollbar]:hidden"
      data-testid="studio-tool-nav"
    >
      {groups.map((group, gi) => {
        if (group.tools.length === 0) return null;
        return (
          <div key={group.label} className={`flex items-center gap-0.5 ${gi > 0 ? "ml-3 border-l border-border pl-3" : ""}`}>
            <span className="mr-2 whitespace-nowrap font-mono text-[8.5px] uppercase tracking-[0.2em] text-muted-foreground">
              {group.label}
            </span>
            {group.tools.map((tool) => {
              const selected = tool.id === selectedToolId;
              return (
                <button
                  key={tool.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => selectTool(tool.id)}
                  title={tool.description}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-[12.5px] font-semibold transition ${
                    selected
                      ? "bg-accent text-foreground shadow-[inset_0_0_0_1px_rgba(34,106,229,0.45)] [&_svg]:text-primary"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  }`}
                >
                  <ImageToolIcon toolId={tool.id} className="size-4" aria-hidden />
                  {tool.name}
                </button>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
