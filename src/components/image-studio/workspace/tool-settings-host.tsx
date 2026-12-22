"use client";

/**
 * FreeSeak Image Studio — the tool settings host (v1.14.0).
 *
 * The registry's UI half: tool id → settings component. A future tool
 * registers its definition (pure metadata) and adds ONE line here —
 * the panel shell, navigation, canvas and document engine never change.
 * Settings components are self-sufficient: they read the document store
 * directly and commit through its commands/drafts.
 */

import type { ComponentType } from "react";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { EnhanceSettingsPanel } from "./tools/enhance-settings";
import { ToneSettingsPanel } from "./tools/tone-settings";
import { CropSettingsPanel } from "./tools/crop-settings";
import { RetouchSettingsPanel } from "./tools/retouch-settings";
import { PrivacySettingsPanel } from "./tools/privacy-settings";
import { ResizeSettingsPanel } from "./tools/resize-settings";
import { CompressSettingsPanel } from "./tools/compress-settings";
import { ConvertSettingsPanel } from "./tools/convert-settings";
import { FaviconSettingsPanel } from "./tools/favicon-settings";
import { PassportSettingsPanel } from "./tools/passport-settings";
import { BatchSettingsPanel } from "./tools/batch-settings";
import { SelectionSettingsPanel } from "./tools/selection-settings";

/* v1.16.05: panels may take the toolId (the selection panel serves five ids) */
export const SETTINGS_COMPONENTS: Record<string, ComponentType<{ toolId?: string }>> = {
  "selection-rectangle": SelectionSettingsPanel,
  "selection-ellipse": SelectionSettingsPanel,
  "selection-lasso": SelectionSettingsPanel,
  "selection-wand": SelectionSettingsPanel,
  "selection-brush": SelectionSettingsPanel,
  "enhance-image": EnhanceSettingsPanel,
  "tone-image": ToneSettingsPanel,
  "crop-image": CropSettingsPanel,
  "retouch-image": RetouchSettingsPanel,
  "privacy-guard": PrivacySettingsPanel,
  "resize-image": ResizeSettingsPanel,
  "compress-image": CompressSettingsPanel,
  "convert-image": ConvertSettingsPanel,
  "favicon-generator": FaviconSettingsPanel,
  "passport-photo": PassportSettingsPanel,
  "batch-image": BatchSettingsPanel,
};

/**
 * v1.16.12b — the intake guard (the standalone-pages crash fix).
 *
 * Six settings panels carry a `useStudioDoc((s) => s.document)!` contract
 * and dereference the document at render — they were only ever mounted
 * AFTER a photo was open, because the workspace's left panel disabled
 * those tools at intake. The standalone pages mount the panel immediately
 * with the tool pre-selected, so the deref threw
 * "Cannot read properties of null" and Next's bare error screen appeared
 * (compress/convert: `exportSettings`; resize/crop: `layers`;
 * passport: `width` — reproduced in the production build, 22 Dec 2026).
 *
 * The fix lives HERE, once, in the shared host: a tool whose panel has
 * that contract renders the shared intake state until a photo is open,
 * and the panel mounts fresh the moment the document registers (a fresh
 * mount, so hook order is never violated). Panels that already tolerate
 * a null document — and Batch, which runs its own multi-file intake —
 * are listed as safe and mount always, unchanged.
 */
const PANELS_SAFE_WITHOUT_DOCUMENT = new Set([
  "enhance-image",
  "favicon-generator",
  "tone-image",
  "retouch-image",
  "privacy-guard",
  "batch-image",
]);

export function ToolSettingsHost({ toolId }: { toolId: string }) {
  const hasDocument = useStudioDoc((s) => s.document !== null);
  const Component = SETTINGS_COMPONENTS[toolId];
  if (!Component) {
    return (
      <p className="text-[12px] text-muted-foreground">
        This tool's controls are not registered yet.
      </p>
    );
  }
  if (!hasDocument && !PANELS_SAFE_WITHOUT_DOCUMENT.has(toolId)) {
    return (
      <div
        className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-10 text-center"
        data-testid="studio-panel-intake"
      >
        <p className="text-[13px] font-semibold text-foreground">
          Drop a photo to start
        </p>
        <p className="max-w-[240px] text-[12px] leading-relaxed text-muted-foreground">
          These controls come alive the moment a photo is open — nothing is
          uploaded; everything runs on your device.
        </p>
      </div>
    );
  }
  return <Component toolId={toolId} />;
}
