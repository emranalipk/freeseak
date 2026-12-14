"use client";

/**
 * FreeSeak Image Studio — the left contextual settings panel (v1.14.0).
 *
 * Renders the SELECTED tool's settings component through the registry
 * host (section 6.4): one consistent shell — tool name, description,
 * then the tool's controls. The panel never contains tool logic; it
 * hosts. Every tool's settings component lives in ./tools/.
 */

import { imageToolById } from "@/image-studio/registry/tool-registry";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { ToolSettingsHost } from "./tool-settings-host";

export function SettingsPanel() {
  const selectedToolId = useStudioDoc((s) => s.selectedToolId);
  const tool = imageToolById(selectedToolId);
  if (!tool) return null;

  return (
    <aside
      aria-label={`${tool.name} settings`}
      className="flex h-full flex-col overflow-y-auto px-5 pb-6 pt-5"
      data-testid="studio-settings-panel"
    >
      <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-primary">
        {tool.category === "generate" ? "Produce" : tool.category === "privacy" ? "Protect" : tool.category}
      </p>
      <h3 className="mt-1.5 font-serif text-[24px] font-semibold leading-[1.1] tracking-[-0.01em] text-foreground">
        {tool.name.includes(" ") ? (
          <>
            {tool.name.split(" ")[0]}{" "}
            <em className="text-primary">{tool.name.split(" ").slice(1).join(" ")}</em>
          </>
        ) : (
          tool.name
        )}
      </h3>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">{tool.description}</p>
      <div className="mt-3.5 flex-1">
        <ToolSettingsHost toolId={tool.id} />
      </div>
    </aside>
  );
}
