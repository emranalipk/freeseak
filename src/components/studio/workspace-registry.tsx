"use client";

import type { ComponentType } from "react";
import nextDynamic from "next/dynamic";
import type { WorkspaceToolProps } from "@/lib/studio";

/**
 * v1.11.0 (Image Studio R2) — the workspace registry: one line per tool
 * that opens inside the Studio workspace.
 *
 * Every contract with status "studio" (src/lib/studio.ts) MUST have an
 * entry here — the platform test suite fails the build otherwise. This
 * is the second half of the expansion contract: adding a workspace tool
 * is one contract status flip + one line here + the WorkspaceToolProps
 * on the tool component. No foundation changes.
 *
 * Bodies load via next/dynamic (the tool-registry pattern): the landing
 * page's static HTML carries the workspace shell; hydration pulls the
 * tool's own engine chunk on demand.
 */

function workspaceTool(
  load: () => Promise<{ default: ComponentType<WorkspaceToolProps> }>,
): ComponentType<WorkspaceToolProps> {
  return nextDynamic(load, { loading: () => null, ssr: false });
}

export const WORKSPACE_TOOL_COMPONENTS: Record<string, ComponentType<WorkspaceToolProps>> = {
  "enhance-image": workspaceTool(() =>
    import("@/components/tools/enhance-image/enhance-tool").then((m) => ({ default: m.EnhanceTool })),
  ),
  "compress-image": workspaceTool(() =>
    import("@/components/tools/image-compressor").then((m) => ({ default: m.ImageCompressor })),
  ),
  "resize-image": workspaceTool(() =>
    import("@/components/tools/image-resizer").then((m) => ({ default: m.ImageResizer })),
  ),
  "convert-image": workspaceTool(() =>
    import("@/components/tools/convert-image").then((m) => ({ default: m.ImageConverter })),
  ),
  "crop-image": workspaceTool(() =>
    import("@/components/tools/crop-image").then((m) => ({ default: m.ImageCropper })),
  ),
};
