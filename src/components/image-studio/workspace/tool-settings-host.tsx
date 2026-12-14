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
const SETTINGS_COMPONENTS: Record<string, ComponentType<{ toolId?: string }>> = {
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

export function ToolSettingsHost({ toolId }: { toolId: string }) {
  const Component = SETTINGS_COMPONENTS[toolId];
  if (!Component) {
    return (
      <p className="text-[12px] text-muted-foreground">
        This tool's controls are not registered yet.
      </p>
    );
  }
  return <Component toolId={toolId} />;
}
