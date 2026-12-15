/**
 * FreeSeak Image Studio — the job preset registry (v1.16.03, the Doors
 * plan's §5: "preset: 'dgip' // must exist in the Studio preset
 * registry").
 *
 * A job preset is a NAMED starting point a DOOR can open the studio
 * with: "Compress to 20 KB", "Pakistan 35×45", "Hide a CNIC". Each one
 * is data, and each one applies through the ordinary studio paths —
 * store drafts, the privacy brush's interaction defaults, the
 * document's export settings, or a seed a tool panel with local state
 * consumes once. No preset injects values into an engine: the values
 * land in the same validated settings the panels themselves write.
 *
 * The Doors plan's honesty rules that live here:
 *  - a preset whose numbers encode official rules carries its SOURCE
 *    (name + checked date) — "source + date where official" (§3);
 *  - a preset declares the URL params a door may carry (§6: "parameters
 *    are validated against the registry") — the kb=20/50/100 family is
 *    exactly the plan's own type-A example;
 *  - nothing points at a planned tool: presets exist only for tools in
 *    the tool registry, which holds the real ones (§8.1).
 */

import type { EnhanceSettings } from "@/lib/enhance-image";
import { scaleRecipe, recipeById } from "@/lib/auto-recipes";
import type { ResizeSettings } from "@/image-studio/document/document-types";
import type { PrivacyKind } from "@/lib/privacy-engine";
import type { BatchRecipe } from "@/image-studio/engines/batch-engine";
import type { ExportSettings } from "@/image-studio/document/document-types";

/** a URL param a door may carry with this preset (§6, validated) */
export interface JobPresetParam {
  /** the closed set of values the param accepts */
  values: string[];
  /** where a valid value lands */
  applies: "targetKB";
}

export interface JobPresetDef {
  id: string;
  toolId: string;
  label: string;
  description: string;
  /** where the preset's official numbers come from (§3, honest) */
  source?: { name: string; url?: string; checked: string };
  /** URL params beyond tool/preset that this preset accepts */
  params?: Record<string, JobPresetParam>;
  /** the document's export settings the preset sets (applied at arrival,
   *  or at open when the arrival precedes the photo) */
  exportPatch?: Partial<Pick<ExportSettings, "format" | "qualityPct" | "targetKB">>;
  /** store drafts the preset writes on arrival (enhance / resize) */
  draft?: { enhance?: EnhanceSettings; resize?: ResizeSettings };
  /** the privacy brush's arrival defaults (the store's interaction) */
  privacyBrush?: { kind: PrivacyKind; strength: number };
  /** a seed a tool panel with LOCAL state consumes once (passport, batch) */
  seed?: { passportSpecId?: string; batchRecipe?: BatchRecipe };
}

/* the neutral enhance settings, so the presets stay complete objects */
const ENHANCE_BASE: EnhanceSettings = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  tint: 0,
  denoise: 0,
  sharpen: 0,
  clarity: 0,
  autoLevels: false,
  scale: 1,
};

/** the resize settings' full shape (the panel's own default) */
const RESIZE_BASE: ResizeSettings = {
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
};

export const JOB_PRESETS: JobPresetDef[] = [
  /* ---- v1.16.06: the Auto Tune & Enhance doors (the plan's §5.1) ----
   * Each preset IS the recipe at its default Intensity, applied through
   * the ordinary draft path — the panel shows it, Undo reaches it, and
   * the user dials the Intensity from there. Automatic adjustments,
   * not AI. */
  ...(["auto-tune", "smart-sharpen", "fix-dark", "document-enhance", "product-pop"] as const).map((recipeId) => {
    const recipe = recipeById(recipeId)!;
    const { auto, manual } = scaleRecipe(recipe, recipe.defaultIntensity);
    const label: Record<string, string> = {
      "auto-tune": "Auto Tune — balanced one-click",
      "smart-sharpen": "Smart Sharpen — denoise first, then unsharp",
      "fix-dark": "Fix Dark — shadows up, highlights protected",
      "document-enhance": "Document Enhance — readability first",
      "product-pop": "Product Pop — bright, punchy, sharp",
    };
    return {
      id: `enhance-${recipeId}`,
      toolId: "enhance-image",
      label: label[recipeId]!,
      description: `${recipe.blurb} Applied at Intensity ${recipe.defaultIntensity} — dial it in the panel.`,
      draft: { enhance: { ...ENHANCE_BASE, ...manual, auto: { fix: recipeId === "auto-tune" ? recipe.defaultIntensity : 0, ...auto } } },
    };
  }),

  {
    id: "pk-35x45",
    toolId: "passport-photo",
    label: "Pakistan 35 × 45",
    description: "The common Pakistan form size — FPSC, PPSC, NTS and passport — with the head placed to spec and the print sheet composed.",
    source: { name: "FreeSeak Doors Plan v1.0 (owner-provided)", checked: "2026-12-14" },
    seed: { passportSpecId: "pk-35x45" },
  },
  {
    id: "pk-dgip",
    toolId: "passport-photo",
    label: "DGIP 350 × 467",
    description: "DGIP's online application size: compose at the DGIP frame, then compress the export under 20 KB for the portal upload.",
    source: { name: "FreeSeak Doors Plan v1.0 (owner-provided)", checked: "2026-12-14" },
    seed: { passportSpecId: "pk-dgip" },
  },
  {
    id: "kb-20",
    toolId: "compress-image",
    label: "Compress to 20 KB",
    description: "An exact 20 KB ceiling for online form uploads — the export finds the quality that fits under it. The kb= link param selects 20, 50 or 100.",
    source: { name: "FreeSeak Doors Plan v1.0 (owner-provided)", checked: "2026-12-14" },
    params: { kb: { values: ["20", "50", "100"], applies: "targetKB" } },
    exportPatch: { format: "jpeg", targetKB: 20 },
  },
  /* ---- the Pakistan form pack (the master plan's researched table:
       official figures with source + checked; conflicting figures →
       the preset targets the SAFE value that passes all versions) ---- */
  {
    id: "ppsc-25kb",
    toolId: "passport-photo",
    label: "PPSC 25 KB ceiling",
    description: "The safe PPSC target: 35×45 at the form size with the export held under 25 KB — the procedure says 25, older guides say 60; under 25 passes both.",
    source: { name: "PPSC application procedure, via the FreeSeak Master Plan v1.0", checked: "2026-12-14" },
    seed: { passportSpecId: "pk-35x45" },
    exportPatch: { format: "jpeg", targetKB: 25 },
  },
  {
    id: "fpsc-30kb",
    toolId: "passport-photo",
    label: "FPSC 30 KB ceiling",
    description: "FPSC's guidelines (Sep 2025) want a passport-size JPEG under 30 KB — the same 35×45 frame with the export ceiling set to it.",
    source: { name: "FPSC guidelines (Sep 2025), via the FreeSeak Master Plan v1.0", checked: "2026-12-14" },
    seed: { passportSpecId: "pk-35x45" },
    exportPatch: { format: "jpeg", targetKB: 30 },
  },
  {
    id: "nadra-60kb",
    toolId: "passport-photo",
    label: "NADRA Pak-ID 60 KB",
    description: "Pak-ID's photo rules: 35×45 on white with the face 70–80% of the frame, the export under 60 KB.",
    source: { name: "NADRA Pak-ID guidance, via the FreeSeak Master Plan v1.0", checked: "2026-12-14" },
    seed: { passportSpecId: "pk-35x45" },
    exportPatch: { format: "jpeg", targetKB: 60 },
  },
  {
    id: "signature-kb",
    toolId: "compress-image",
    label: "Signature to exact KB",
    description: "No Pakistani body publishes a signature size — this is the honest generic: crop the signature tight on white, then hit the exact ceiling the form asks for (10, 20 or 50 KB).",
    params: { kb: { values: ["10", "20", "50"], applies: "targetKB" } },
    exportPatch: { format: "jpeg", targetKB: 20 },
  },
  {
    id: "pu-admission",
    toolId: "passport-photo",
    label: "Admission photo ≤200 KB",
    description: "University admission portals (Punjab University's shape): photo under 200 KB on a light background; the CNIC scan side of the job rides the same ceiling.",
    source: { name: "Punjab University admission guidance, via the FreeSeak Master Plan v1.0", checked: "2026-12-14" },
    seed: { passportSpecId: "pk-35x45" },
    exportPatch: { format: "jpeg", targetKB: 200 },
  },

  /* ---- the seller / creator pack ---- */
  {
    id: "daraz-1200",
    toolId: "resize-image",
    label: "Daraz 1200 × 1200",
    description: "The marketplace product image: an exact 1200×1200 square, centre-crop kept, exported as JPG — Daraz requires 1:1 on pure white (#FFFFFF), recommends ≥1024 px; batch the rest with the sellers' recipe.",
    source: { name: "Daraz seller requirements, via the FreeSeak Master Plan v1.0", checked: "2026-12-14" },
    draft: { resize: { ...RESIZE_BASE, mode: "exact", exactW: 1200, exactH: 1200, keepAspect: true } },
  },
  {
    id: "wa-dp",
    toolId: "resize-image",
    label: "WhatsApp DP 640",
    description: "A 640×640 square, centre-kept — WhatsApp shows it round and small, so the subject stays centre-safe.",
    draft: { resize: { ...RESIZE_BASE, mode: "exact", exactW: 640, exactH: 640, keepAspect: true } },
  },
  {
    id: "yt-thumb",
    toolId: "resize-image",
    label: "YouTube thumbnail",
    description: "The 1280×720 frame YouTube recommends — centre-crop kept; the export stays well under the 2 MB limit at normal quality.",
    draft: { resize: { ...RESIZE_BASE, mode: "exact", exactW: 1280, exactH: 720, keepAspect: true } },
  },
  {
    id: "og-preview",
    toolId: "resize-image",
    label: "Link preview 1200 × 630",
    description: "The OG card frame every network (Facebook, LinkedIn, WhatsApp) shows at full width — 1200×630, the subject centre-safe for the 1.91:1 crop.",
    draft: { resize: { ...RESIZE_BASE, mode: "exact", exactW: 1200, exactH: 630, keepAspect: true } },
  },
  {
    id: "blur-face",
    toolId: "privacy-guard",
    label: "Blur a face or plate",
    description: "Soft blur redaction at honest strength — draw regions over faces and number plates; the manual brush, never an auto-detect promise.",
    privacyBrush: { kind: "blur", strength: 70 },
  },

  {
    id: "heic-jpg",
    toolId: "convert-image",
    label: "HEIC to JPG",
    description: "Open the iPhone photo and export it as JPG. HEIC opens directly on iPhone Safari; other browsers may refuse it — the studio says which, never a silent failure.",
    exportPatch: { format: "jpeg" },
  },
  {
    id: "exif-strip",
    toolId: "convert-image",
    label: "Strip metadata",
    description: "Every export rebuilds from pixels on this device, so EXIF, GPS and embedded thumbnails never survive into the file. Keep the format, lose the metadata.",
    exportPatch: { format: "keep" },
  },
  {
    id: "ig-square",
    toolId: "resize-image",
    label: "Instagram square",
    description: "The 1:1 feed post at 1080 × 1080 — the shared social-preset table's Instagram entry, applied as the resize draft.",
    draft: { resize: { ...RESIZE_BASE, mode: "preset", presetW: 1080, presetH: 1080 } },
  },
  {
    id: "hide-cnic",
    toolId: "privacy-guard",
    label: "Hide a CNIC or face",
    description: "Pixelate redaction at high strength — unmistakable on numbers and faces, and baked into every export by design.",
    privacyBrush: { kind: "pixelate", strength: 85 },
  },
  {
    id: "dark-photo",
    toolId: "enhance-image",
    label: "Fix a dark photo",
    description: "The honest starting point for an underexposed picture: auto levels claim the true ends, a gentle brightness lift, a touch of contrast.",
    draft: { enhance: { ...ENHANCE_BASE, autoLevels: true, brightness: 8, contrast: 4 } },
  },
  {
    id: "seller-1080",
    toolId: "batch-image",
    label: "Shop photos to 1080",
    description: "The batch recipe for sellers: every photo fit within 1080 px and re-encoded as JPG at quality 85, one ZIP at the end.",
    seed: {
      batchRecipe: {
        resize: { ...RESIZE_BASE, mode: "fit", fitW: 1080, fitH: 1080 },
        format: "jpeg",
        qualityPct: 85,
      },
    },
  },
];

export function jobPresetById(id: string): JobPresetDef | null {
  return JOB_PRESETS.find((p) => p.id === id) ?? null;
}

export function jobPresetsForTool(toolId: string): JobPresetDef[] {
  return JOB_PRESETS.filter((p) => p.toolId === toolId);
}

/** the presets of a tool that declare a param key (the type-A arrival:
 *  "?tool=compress&kb=50" with no preset — one declaring preset means
 *  the param is unambiguous) */
export function presetsDeclaringParam(toolId: string, paramKeys: string[]): JobPresetDef[] {
  return JOB_PRESETS.filter(
    (p) => p.toolId === toolId && paramKeys.every((k) => p.params?.[k] !== undefined),
  );
}
