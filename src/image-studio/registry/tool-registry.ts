/**
 * FreeSeak Image Studio — the tool registry (v1.14.0, foundation phase).
 *
 * The directive's section 10: the workspace discovers tools through
 * this registry — navigation, panels and the document engine never
 * hard-code the six names. A future tool (Background Remover, Text,
 * Watermark, an AI tool behind a provider seam…) registers a definition
 * here and, if it renders a panel, one component line in the UI map
 * (src/components/image-studio/workspace/tool-settings-host.tsx). No
 * workspace rewrite.
 *
 * Three capability classes (the directive's section 12 — mandatory):
 *   A. "layer"      — visual editing operations → typed document layers.
 *   B. "output"     — export configuration → document.exportSettings.
 *   C. "generator"  — additional deliverables → outputs beside the
 *                     document, never replacing or re-rendering it.
 * Keep tool METADATA here, engine implementation in the engines and the
 * platform pipeline — this file must stay importable without React.
 */

import type { LayerType } from "@/image-studio/document/document-types";
import type { StudioTabId } from "@/image-studio/registry/studio-tabs";

export type ToolCategory =
  | "adjust"
  | "transform"
  | "optimize"
  | "privacy"
  | "generate";

export type ToolOutputKind = "layer" | "output" | "generator";

export interface ToolCapabilities {
  /** the tool reads the current document (all six do) */
  acceptsDocument: boolean;
  /** committing creates or edits a typed layer */
  createsLayer: boolean;
  /** committing changes document state (layers or export settings) */
  modifiesDocument: boolean;
  /** the tool produces file outputs (compress/convert/favicon) */
  producesOutput: boolean;
  /** the tool renders a live preview while its settings move */
  supportsLivePreview: boolean;
}

export interface ImageToolDefinition {
  id: string;
  name: string;
  description: string;
  /** the catalogue icon name (ToolIcon renders it) */
  icon: string;
  category: ToolCategory;
  /** navigation order */
  order: number;
  /** the nav group label this tool renders under (v1.15.02) */
  group: string;
  capabilities: ToolCapabilities;
  outputKind: ToolOutputKind;
  /** the layer type a "layer" tool commits to */
  layerType?: LayerType;
  /**
   * the TOP TAB this tool lives under (v1.16.01, the interface
   * specification): the tab strip navigates functional areas, the left
   * panel lists the tools of the active tab, the right panel shows the
   * selected tool's settings.
   */
  tab: StudioTabId;
  /** the left-panel category label this tool renders under */
  panel: string;
}

const layerCaps = (live: boolean): ToolCapabilities => ({
  acceptsDocument: true,
  createsLayer: true,
  modifiesDocument: true,
  producesOutput: false,
  supportsLivePreview: live,
});

export const IMAGE_TOOL_DEFINITIONS: ImageToolDefinition[] = [
  /* ---- v1.16.05: the Selection System (the Improved Plan's Phase 1) ----
   * One shared engine, five entry tools. A selection never modifies
   * pixels — it scopes the pixel stages (tone, retouch, privacy) that
   * the user applies afterwards. Modes and commands are NOT tools:
   * they live in the settings panel and the status chip. */
  {
    id: "selection-rectangle",
    name: "Rectangle Select",
    description:
      "Drag a rectangular selection with numeric position and size fields — the start of scoping any edit to an area. Selection never changes pixels; the next tone, retouch or privacy operation does.",
    icon: "selection-rectangle",
    category: "adjust",
    order: 0.5,
    group: "Selection",
    capabilities: {'acceptsDocument': true, 'createsLayer': false, 'modifiesDocument': false, 'producesOutput': false, 'supportsLivePreview': false},
    outputKind: "generator",
    tab: "edit",
    panel: "Selection",
  },
  {
    id: "selection-ellipse",
    name: "Ellipse Select",
    description:
      "Drag an elliptical selection — the natural shape for faces, plates and products. Selection never changes pixels; the next operation you apply respects the boundary.",
    icon: "selection-ellipse",
    category: "adjust",
    order: 0.6,
    group: "Selection",
    capabilities: {'acceptsDocument': true, 'createsLayer': false, 'modifiesDocument': false, 'producesOutput': false, 'supportsLivePreview': false},
    outputKind: "generator",
    tab: "edit",
    panel: "Selection",
  },
  {
    id: "selection-lasso",
    name: "Freehand Lasso",
    description:
      "Draw an irregular selection by hand; it closes automatically and smooths your shake. Selection never changes pixels; the next operation you apply respects the boundary.",
    icon: "selection-lasso",
    category: "adjust",
    order: 0.7,
    group: "Selection",
    capabilities: {'acceptsDocument': true, 'createsLayer': false, 'modifiesDocument': false, 'producesOutput': false, 'supportsLivePreview': false},
    outputKind: "generator",
    tab: "edit",
    panel: "Selection",
  },
  {
    id: "selection-wand",
    name: "Magic Wand",
    description:
      "Click a colour to select similar pixels — plain backgrounds, sky, product cut-outs. Tolerance and contiguity are yours to set; everything runs locally on the preview you see.",
    icon: "selection-wand",
    category: "adjust",
    order: 0.8,
    group: "Selection",
    capabilities: {'acceptsDocument': true, 'createsLayer': false, 'modifiesDocument': false, 'producesOutput': false, 'supportsLivePreview': false},
    outputKind: "generator",
    tab: "edit",
    panel: "Selection",
  },
  {
    id: "selection-brush",
    name: "Selection Brush",
    description:
      "Paint a selection in (or erase it out) with a soft brush — the first-class correction tool for phone-sized screens. Selection never changes pixels; the next operation respects the paint.",
    icon: "selection-brush",
    category: "adjust",
    order: 0.9,
    group: "Selection",
    capabilities: {'acceptsDocument': true, 'createsLayer': false, 'modifiesDocument': false, 'producesOutput': false, 'supportsLivePreview': false},
    outputKind: "generator",
    tab: "edit",
    panel: "Selection",
  },

  {
    id: "enhance-image",
    name: "Auto Tune & Enhance",
    description:
      "Auto Tune analyses the photo and applies a balanced correction in one click, with a master Intensity slider, per-effect control and manual brightness, contrast, clarity and white balance — committed as a reversible Enhance layer. Automatic adjustments, not AI.",
    icon: "sparkles",
    category: "adjust",
    order: 1,
    group: "Enhance",
    capabilities: layerCaps(true),
    outputKind: "layer",
    layerType: "enhance",
    tab: "enhance",
    panel: "Automatic Enhancement",
  },
  {
    id: "tone-image",
    name: "Curves & Levels",
    description:
      "The histogram-driven tonal map: black and white points, gamma and a per-channel curve editor — committed as a reversible Tone layer.",
    icon: "activity",
    category: "adjust",
    order: 2,
    group: "Enhance",
    capabilities: layerCaps(true),
    outputKind: "layer",
    layerType: "tone",
    tab: "edit",
    panel: "Light and Tone",
  },
  {
    id: "crop-image",
    name: "Crop",
    description:
      "Straighten, flip, rotate and drag a crop box in document space — composition changes become reversible Crop and Transform layers.",
    icon: "crop",
    category: "transform",
    order: 3,
    group: "Frame",
    capabilities: layerCaps(true),
    outputKind: "layer",
    layerType: "crop",
    tab: "transform",
    panel: "Crop",
  },
  {
    id: "retouch-image",
    name: "Retouch",
    description:
      "Brush away flaws: blur, sharpen, desaturate or clone along a stroke — a marquee selection can scope every brush move.",
    icon: "brush",
    category: "adjust",
    order: 4,
    group: "Retouch",
    capabilities: layerCaps(true),
    outputKind: "layer",
    layerType: "retouch",
    tab: "retouch",
    panel: "Object Removal",
  },
  {
    id: "privacy-guard",
    name: "Privacy Guard",
    description:
      "Inspect the metadata a photo reveals, then blur, pixelate or blackout faces, plates and documents — redaction baked into the export pixels.",
    icon: "shield",
    category: "privacy",
    order: 5,
    group: "Protect",
    capabilities: layerCaps(true),
    outputKind: "layer",
    layerType: "privacy",
    tab: "retouch",
    panel: "Object Removal",
  },
  {
    id: "resize-image",
    name: "Resize",
    description:
      "Percentage, exact size, one-side, fit-within and social-platform presets — the single output-dimension layer, powered by the shared resize engine.",
    icon: "scaling",
    category: "transform",
    order: 6,
    group: "Frame",
    capabilities: layerCaps(false),
    outputKind: "layer",
    layerType: "resize",
    tab: "transform",
    panel: "Resize",
  },
  {
    id: "compress-image",
    name: "Compress",
    description:
      "Quality and exact-KB targets with honest size estimates — an export configuration, never a visual layer.",
    icon: "image-down",
    category: "optimize",
    order: 7,
    group: "Optimize",
    capabilities: {
      acceptsDocument: true,
      createsLayer: false,
      modifiesDocument: true,
      producesOutput: true,
      supportsLivePreview: false,
    },
    outputKind: "output",
    tab: "deliver",
    panel: "Output",
  },
  {
    id: "convert-image",
    name: "Convert",
    description:
      "JPG, PNG, WebP and AVIF output with transparency handling — the shared encode pipeline through export settings.",
    icon: "repeat",
    category: "optimize",
    order: 8,
    group: "Optimize",
    capabilities: {
      acceptsDocument: true,
      createsLayer: false,
      modifiesDocument: true,
      producesOutput: true,
      supportsLivePreview: false,
    },
    outputKind: "output",
    tab: "deliver",
    panel: "Output",
  },
  {
    id: "favicon-generator",
    name: "Favicon",
    description:
      "The complete favicon pack from the current document — a generator that adds deliverables without touching the editing document.",
    icon: "globe",
    category: "generate",
    order: 9,
    group: "Produce",
    capabilities: {
      acceptsDocument: true,
      createsLayer: false,
      modifiesDocument: false,
      producesOutput: true,
      supportsLivePreview: false,
    },
    outputKind: "generator",
    tab: "deliver",
    panel: "Deliverables",
  },
  {
    id: "passport-photo",
    name: "Passport Photo",
    description:
      "Official photo sizes with a print sheet: crop to the spec at 300 DPI and lay out copies on a 4 × 6 sheet — composed on your device.",
    icon: "contact",
    category: "generate",
    order: 10,
    group: "Produce",
    capabilities: {
      acceptsDocument: true,
      createsLayer: false,
      modifiesDocument: false,
      producesOutput: true,
      supportsLivePreview: false,
    },
    outputKind: "generator",
    tab: "deliver",
    panel: "Deliverables",
  },
  {
    id: "batch-image",
    name: "Batch",
    description:
      "Drop a folder of photos and apply one recipe — size, format, quality — to every file, downloaded as a single zip. Progress is a real job.",
    icon: "package",
    category: "optimize",
    order: 11,
    group: "Produce",
    capabilities: {
      acceptsDocument: false,
      createsLayer: false,
      modifiesDocument: false,
      producesOutput: true,
      supportsLivePreview: false,
    },
    outputKind: "generator",
    tab: "deliver",
    panel: "Batch",
  },
];

/** the eleven catalogue tool ids the registry hosts (v1.16.12: the
 *  standalone pages and the deep-link mapper read this list — one
 *  source of truth, never a copied array) */
export const IMAGE_TOOL_IDS: string[] = IMAGE_TOOL_DEFINITIONS
  .map((t) => t.id)
  .filter((id) => !id.startsWith("selection-"));

export function imageToolById(id: string): ImageToolDefinition | undefined {
  return IMAGE_TOOL_DEFINITIONS.find((t) => t.id === id);
}

/** navigation order = definition order */
export function imageToolsInNavOrder(): ImageToolDefinition[] {
  return [...IMAGE_TOOL_DEFINITIONS].sort((a, b) => a.order - b.order);
}

/** the real tools of one top tab, in registry order — the left panel's list */
export function imageToolsForTab(tab: StudioTabId): ImageToolDefinition[] {
  return [...IMAGE_TOOL_DEFINITIONS].sort((a, b) => a.order - b.order).filter((t) => t.tab === tab);
}
