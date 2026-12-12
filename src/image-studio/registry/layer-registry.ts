/**
 * FreeSeak Image Studio — the layer registry (v1.14.0, foundation phase).
 *
 * Every layer type declares its semantics ONCE: where it sits in the
 * evaluation order (rank), whether it is single-instance, how its
 * settings validate, and how to describe it to people. The renderer,
 * the commands and the panels are generic — a future layer type joins
 * by adding an entry here and a member to the document union, never by
 * teaching the workspace its name (the directive's sections 10-11).
 *
 * Ordering semantics (section 11.3), fixed by rank:
 *   transform (orientation) → crop (composition) → enhance (appearance)
 *   → resize (output dimensions). New layers are inserted so this order
 *   always holds; reordering is only allowed between adjacent layers of
 *   the same type, and every refusal explains itself accessibly.
 */

import {
  type ImageDocument,
  type ImageLayer,
  type LayerType,
  type ResizeSettings,
} from "../document/document-types";
import type { EnhanceSettings } from "@/lib/enhance-image";
import { DEFAULT_TONE_SETTINGS, type ToneSettings } from "@/lib/tone-engine";
import type { RetouchStroke } from "@/lib/retouch-engine";
import type { PrivacyRegion } from "@/lib/privacy-engine";

export interface LayerDefinition {
  type: LayerType;
  /** evaluation rank — lower runs earlier; insertion keeps ranks ordered */
  rank: number;
  label: string;
  /** maximum instances in one document */
  maxInstances: number;
  /** short accessible explanation used when an operation is refused */
  orderingNote: string;
  defaultSettings: () => Partial<ImageLayer> & object;
  validate: (_layer: ImageLayer, _doc: ImageDocument) => string | null;
}

export const LAYER_DEFINITIONS: Record<LayerType, LayerDefinition> = {
  transform: {
    type: "transform",
    rank: 0,
    label: "Transform",
    maxInstances: 1,
    orderingNote:
      "Orientation always applies before composition and appearance — rotate and flip live in the single Transform layer.",
    defaultSettings: () => ({ rotation: 0, flipH: false, flipV: false }),
    validate: (l) =>
      l.type === "transform" &&
      ![0, 90, 180, 270].includes(l.rotation)
        ? "Rotation must be a 90° step."
        : null,
  },
  crop: {
    type: "crop",
    rank: 1,
    label: "Crop",
    maxInstances: 8,
    orderingNote:
      "A crop always applies before appearance and output-size changes — dragging it after Resize would change what the coordinates mean.",
    defaultSettings: () => ({ rect: { x: 0, y: 0, w: 0, h: 0 }, straightenDeg: 0 }),
    validate: (l) => {
      if (l.type !== "crop") return null;
      const r = l.rect;
      if (!(r.w >= 1 && r.h >= 1)) return "The crop selection is empty.";
      if (l.straightenDeg < -15 || l.straightenDeg > 15)
        return "Straighten is limited to ±15°.";
      if (r.x < 0 || r.y < 0) return "The crop selection starts outside the image.";
      /* rect must fit the working space this crop sees (post-transform,
         post-earlier-crops) — computed by the render plan */
      return null;
    },
  },
  tone: {
    type: "tone",
    rank: 2,
    label: "Tone",
    maxInstances: 4,
    orderingNote:
      "Tone mapping (levels and curves) applies to the composed image before the enhance polish — reordering it around crops would change the pixels it maps.",
    defaultSettings: () => ({
      settings: {
        mode: DEFAULT_TONE_SETTINGS.mode,
        levels: { ...DEFAULT_TONE_SETTINGS.levels },
        curve: {
          master: DEFAULT_TONE_SETTINGS.curve.master.map((p) => ({ ...p })),
          r: DEFAULT_TONE_SETTINGS.curve.r.map((p) => ({ ...p })),
          g: DEFAULT_TONE_SETTINGS.curve.g.map((p) => ({ ...p })),
          b: DEFAULT_TONE_SETTINGS.curve.b.map((p) => ({ ...p })),
        },
      } satisfies ToneSettings,
    }),
    validate: (l) => {
      if (l.type !== "tone") return null;
      const s: ToneSettings = l.settings;
      if (s.mode !== "levels" && s.mode !== "curve") return "Tone mode must be levels or curves.";
      const L = s.levels;
      const inRange = (v: number, min: number, max: number) =>
        Number.isFinite(v) && v >= min && v <= max;
      if (!inRange(L.inBlack, 0, 255) || !inRange(L.inWhite, 0, 255)) return "Levels endpoints must be between 0 and 255.";
      if (L.inBlack > L.inWhite) return "The black point must not exceed the white point.";
      if (!inRange(L.outBlack, 0, 255) || !inRange(L.outWhite, 0, 255)) return "Output endpoints must be between 0 and 255.";
      if (!inRange(L.inGamma, 0.1, 3)) return "Gamma must be between 0.1 and 3.";
      const pt = (p: { x: number; y: number }) => inRange(p.x, 0, 1) && inRange(p.y, 0, 1);
      for (const key of ["master", "r", "g", "b"] as const) {
        if (!s.curve[key].every(pt)) return "Curve points must stay inside the 0–1 square.";
      }
      return null;
    },
  },
  enhance: {
    type: "enhance",
    rank: 3,
    label: "Enhance",
    maxInstances: 4,
    orderingNote:
      "Enhancement applies to the composed image and before the output-size change — reordering it around crops would change the pixels it adjusts.",
    defaultSettings: () => ({
      settings: {
        scale: 1,
        denoise: 20,
        sharpen: 45,
        clarity: 10,
        brightness: 3,
        contrast: 10,
        saturation: 0,
        temperature: 0,
        tint: 0,
        autoLevels: true,
      } satisfies EnhanceSettings,
    }),
    validate: (l) => {
      if (l.type !== "enhance") return null;
      const s = l.settings;
      const range = (v: number, min: number, max: number) =>
        Number.isFinite(v) && v >= min && v <= max;
      if (![1, 2, 4].includes(s.scale)) return "Upscaling must be 1×, 2× or 4×.";
      if (!range(s.denoise, 0, 100)) return "Denoise must be between 0 and 100.";
      if (!range(s.sharpen, 0, 100)) return "Sharpen must be between 0 and 100.";
      if (!range(s.clarity, 0, 100)) return "Clarity must be between 0 and 100.";
      if (!range(s.brightness, -50, 50)) return "Brightness must be between -50 and 50.";
      if (!range(s.contrast, -50, 50)) return "Contrast must be between -50 and 50.";
      if (!range(s.saturation, -50, 50)) return "Saturation must be between -50 and 50.";
      if (!range(s.temperature, -50, 50)) return "Temperature must be between -50 and 50.";
      if (!range(s.tint, -50, 50)) return "Tint must be between -50 and 50.";
      return null;
    },
  },
  retouch: {
    type: "retouch",
    rank: 4,
    label: "Retouch",
    maxInstances: 4,
    orderingNote:
      "Brush retouch applies after the global appearance stages — a stroke always paints over the enhanced image, never under it.",
    defaultSettings: () => ({ strokes: [] }),
    validate: (l) => {
      if (l.type !== "retouch") return null;
      const strokes: RetouchStroke[] = l.strokes;
      if (!Array.isArray(strokes)) return "Retouch strokes are missing.";
      for (const s of strokes) {
        if (!["blur", "sharpen", "desaturate", "clone"].includes(s.mode))
          return "A stroke has an unknown brush mode.";
        if (!(s.size >= 0.002 && s.size <= 1)) return "Brush size must stay between 0.2% and 100% of the frame.";
        if (!(s.strength >= 1 && s.strength <= 100)) return "Brush strength must be between 1 and 100.";
        if (!s.points || s.points.length === 0) return "A stroke needs at least one point.";
        if (s.mode === "clone" && (!s.cloneOffset || !Number.isFinite(s.cloneOffset.x) || !Number.isFinite(s.cloneOffset.y)))
          return "A clone stroke needs a source offset.";
      }
      return null;
    },
  },
  privacy: {
    type: "privacy",
    rank: 5,
    label: "Privacy",
    maxInstances: 4,
    orderingNote:
      "Redaction always evaluates after appearance and retouch — a blurred or blacked-out region can never be sharpened back by a later layer, and the export bakes these pixels.",
    defaultSettings: () => ({ regions: [] }),
    validate: (l) => {
      if (l.type !== "privacy") return null;
      const regions: PrivacyRegion[] = l.regions;
      if (!Array.isArray(regions)) return "Privacy regions are missing.";
      for (const r of regions) {
        if (!["blur", "pixelate", "blackout"].includes(r.kind))
          return "A region has an unknown redaction kind.";
        for (const v of [r.x, r.y, r.w, r.h]) {
          if (!Number.isFinite(v) || v < 0 || v > 1) return "A region must stay inside the frame (0–1 coordinates).";
        }
        if (!(r.w > 0 && r.h > 0)) return "A region needs a positive width and height.";
        if (!(r.strength >= 1 && r.strength <= 100)) return "Redaction strength must be between 1 and 100.";
      }
      return null;
    },
  },
  resize: {
    type: "resize",
    rank: 6,
    label: "Resize",
    maxInstances: 1,
    orderingNote:
      "Resize is the final output-dimension operation — there is one Resize layer, and nothing reorders around it.",
    defaultSettings: () => ({
      settings: {
        mode: "percentage",
        percent: 100,
        side: "w",
        sidePx: 0,
        exactW: 0,
        exactH: 0,
        keepAspect: true,
        fitW: 0,
        fitH: 0,
        presetW: 0,
        presetH: 0,
        allowEnlarging: false,
      } satisfies ResizeSettings,
    }),
    validate: (l) => {
      if (l.type !== "resize") return null;
      const s = l.settings;
      if (s.mode === "percentage" && !(s.percent >= 1 && s.percent <= 1000))
        return "Percentage must be between 1 and 1000.";
      if (s.mode === "oneSide" && s.sidePx < 1)
        return "Enter a width or height of at least 1 pixel.";
      if (s.mode === "exact" && !(s.exactW >= 1 && s.exactH >= 1))
        return "Enter both width and height of at least 1 pixel.";
      if (s.mode === "fit" && !(s.fitW >= 1 && s.fitH >= 1))
        return "Enter both fit dimensions of at least 1 pixel.";
      if (s.mode === "preset" && !(s.presetW >= 1 && s.presetH >= 1))
        return "Choose a preset size first.";
      return null;
    },
  },
};

/** the fixed semantic order the whole studio agrees on */
export const LAYER_RANK_ORDER: LayerType[] = [
  "transform",
  "crop",
  "tone",
  "enhance",
  "retouch",
  "privacy",
  "resize",
];

export function layerRank(type: LayerType): number {
  return LAYER_DEFINITIONS[type].rank;
}

export function layerLabel(type: LayerType): string {
  return LAYER_DEFINITIONS[type].label;
}

export function layerOrderingNote(type: LayerType): string {
  return LAYER_DEFINITIONS[type].orderingNote;
}

/** default name for the Nth layer of a type ("Enhance 2") */
export function defaultLayerName(type: LayerType, doc: ImageDocument): string {
  const count = doc.layers.filter((l) => l.type === type).length;
  return count === 0 ? layerLabel(type) : `${layerLabel(type)} ${count + 1}`;
}
