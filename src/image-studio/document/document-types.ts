/**
 * FreeSeak Image Studio — the document model (v1.14.0, foundation phase).
 *
 * The non-destructive editing contract (the directive's section 9): the
 * original uploaded image stays immutable for the whole session; the
 * document stores EDITING INSTRUCTIONS as a typed, ordered layer list;
 * the render engine evaluates the original asset against the current
 * document state. Nothing here holds pixels — pixel ownership lives in
 * the runtime asset manager, keyed by asset id, so history snapshots
 * stay lightweight (the directive's section 14).
 *
 * "Build the platform once. Expand it through tools." — a future tool
 * adds a layer type to the union + a LAYER_DEFINITIONS entry; it never
 * rewrites the workspace, the renderer or the document core.
 *
 * The document NEVER mixes concerns: document state (layers, export
 * settings) vs UI state (panel visibility, selection) vs interaction
 * state (pointer positions) are separate — see the store.
 */

import type { EnhanceSettings } from "@/lib/enhance-image";
import type { CropRect, Rotation } from "@/lib/crop-straighten";
import type { ToneSettings } from "@/lib/tone-engine";
import type { RetouchStroke } from "@/lib/retouch-engine";
import type { PrivacyRegion } from "@/lib/privacy-engine";

/** future document-structure changes bump this and add a migration step */
export const DOCUMENT_SCHEMA_VERSION = 1;

/** the immutable source: metadata only — pixels live in the asset manager */
export interface OriginalImageAsset {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  width: number;
  height: number;
}

/** output configuration — NOT a visual layer (the directive's section 12B) */
export interface ExportSettings {
  /** "keep" follows the original asset's format where the pipeline can encode it */
  format: "keep" | "jpeg" | "png" | "webp" | "avif";
  /** 40-100, lossy formats only; null = the tool default */
  qualityPct: number | null;
  /** exact-KB target for the Compress tool; null = quality-driven */
  targetKB: number | null;
}

interface BaseLayer {
  /** stable unique id — array positions are never identity (section 9.3) */
  id: string;
  name: string;
  enabled: boolean;
  visible: boolean;
  locked: boolean;
}

/**
 * Orientation change (90° steps + flips). Rank 0: always evaluated
 * first, so every later layer's coordinates live in the rotated frame.
 */
export interface TransformLayer extends BaseLayer {
  type: "transform";
  rotation: Rotation;
  flipH: boolean;
  flipV: boolean;
}

/**
 * Composition change. Rank 1. The rect is DOCUMENT-SPACE: it lives in
 * the working area AFTER transforms and any earlier crops — never in
 * screen pixels, never in preview pixels (section 11.3). straightenDeg
 * tilts the working area at this stage; the crop-straighten engine
 * keeps the result honest (inscribed rect — no empty corners).
 */
export interface CropLayer extends BaseLayer {
  type: "crop";
  rect: CropRect;
  straightenDeg: number;
}

/**
 * Appearance change. Rank 3. The settings are the REAL enhance engine's
 * settings type — the studio rides the existing worker pipeline, it
 * does not invent processing. `scale` multiplies the working resolution
 * (the engine's own 1×/2×/4×).
 */
export interface EnhanceLayer extends BaseLayer {
  type: "enhance";
  settings: EnhanceSettings;
}

/**
 * Tonal mapping (levels + curves). Rank 2: applied to the composed
 * image BEFORE the enhance polish, so the histogram the panel shows is
 * the picture the enhance stage starts from. Dimension-preserving.
 */
export interface ToneLayer extends BaseLayer {
  type: "tone";
  settings: ToneSettings;
}

/**
 * Brush retouch (blur / sharpen / desaturate / clone strokes). Rank 4:
 * local edits apply after the global appearance stages. Strokes are
 * normalized to the working frame (the retouch engine's coordinate
 * contract). Dimension-preserving.
 */
export interface RetouchLayer extends BaseLayer {
  type: "retouch";
  strokes: RetouchStroke[];
}

/**
 * Privacy redaction (blur / pixelate / blackout regions). Rank 5:
 * redaction always evaluates AFTER appearance and retouch — a region
 * can never be "un-blurred" by a later enhancement, and the export
 * bakes exactly these pixels. Dimension-preserving.
 */
export interface PrivacyLayer extends BaseLayer {
  type: "privacy";
  regions: PrivacyRegion[];
}

/**
 * Output-dimension change. Rank 6: always last, so resize maths sees
 * the final composition. Single-instance (the layer registry enforces
 * it) — resizing twice in sequence is one resize to the final size.
 */
export interface ResizeLayer extends BaseLayer {
  type: "resize";
  settings: ResizeSettings;
}

export type ResizeMode = "percentage" | "oneSide" | "exact" | "fit" | "preset";

export interface ResizeSettings {
  mode: ResizeMode;
  /** percentage mode, 1-1000 */
  percent: number;
  /** oneSide mode */
  side: "w" | "h";
  sidePx: number;
  /** exact mode */
  exactW: number;
  exactH: number;
  /** exact mode: centre-crop to the exact size instead of stretching */
  keepAspect: boolean;
  /** fit mode */
  fitW: number;
  fitH: number;
  /** preset mode — resolved social-preset dims (panel UI reserved) */
  presetW: number;
  presetH: number;
  allowEnlarging: boolean;
}

/**
 * Selection pixel edits (v1.16.07, the owner's request: "Delete, fill
 * color, fill gradient" + the Move tool). Rank 6: after redaction (a
 * redaction can never be undone or displaced back into view) and before
 * the output-size change. The region is the committed selection mask,
 * RLE-encoded; the engine is pure and pinned by the bun suites.
 */
export interface PixelEditLayer extends BaseLayer {
  type: "pixelEdit";
  op: "erase" | "fill" | "move";
  mask: { width: number; height: number; rle: string };
  fill?: {
    kind: "solid" | "gradient";
    /** "#rrggbb" */
    color: string;
    colorTo?: string;
    direction?: "h" | "v" | "diag" | "radial";
  };
  /** the move offset, output-frame pixels */
  dx?: number;
  dy?: number;
}

/**
 * The typed layer union. A future tool (text, watermark…) adds a
 * member here + a layer-registry entry with its rank, validation and
 * compatibility rules — the workspace, renderer loop and history are
 * generic over this union and never learn a tool by name.
 *
 * v1.16.07 evaluation order (the layer registry's ranks, one semantic
 * stage each):
 *   transform (orientation) → crop (composition) → tone (levels/curves)
 *   → enhance (appearance) → retouch (local brush edits) → privacy
 *   (redaction) → pixelEdit (selection actions: erase/fill/move) →
 *   resize (output dimensions).
 */
export type ImageLayer =
  | TransformLayer
  | CropLayer
  | ToneLayer
  | EnhanceLayer
  | RetouchLayer
  | PrivacyLayer
  | PixelEditLayer
  | ResizeLayer;

export type LayerType = ImageLayer["type"];

/** the document: instructions + references, never pixels (section 9) */
export interface ImageDocument {
  id: string;
  schemaVersion: number;
  name: string;
  /** monotonically increases with every accepted change — the render cache key */
  revision: number;
  asset: OriginalImageAsset;
  /** evaluation order: the renderer applies layers in list order */
  layers: ImageLayer[];
  exportSettings: ExportSettings;
  createdAt: number;
}

/** the accessible failure mode every command returns (no silent state) */
export type CommandResult =
  | { ok: true; document: ImageDocument }
  | { ok: false; reason: string };

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  format: "keep",
  qualityPct: null,
  targetKB: null,
};

/** stable unique ids — crypto.randomUUID with a monotonic fallback */
let idSeq = 0;
export function stableId(prefix: string): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") {
    return `${prefix}-${c.randomUUID()}`;
  }
  idSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${idSeq}`;
}
