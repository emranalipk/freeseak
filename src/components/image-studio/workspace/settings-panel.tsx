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
      className="flex h-full flex-col overflow-y-auto p-4"
      data-testid="studio-settings-panel"
    >
      <h3 className="text-[13px] font-bold text-foreground">{tool.name}</h3>
      <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">{tool.description}</p>
      <div className="mt-3 flex-1">
        <ToolSettingsHost toolId={tool.id} />
      </div>
    </aside>
  );
}
