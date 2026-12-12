/**
 * FreeSeak Image Studio — the batch engine (v1.15.01, wave V1.20).
 *
 * The pure half of the Bulk & Batch tool: recipe validation and the
 * per-file plan (target dimensions, output name, honest notes). No
 * React, no canvas — the browser-side runner in the panel applies the
 * plan to real files, but EVERY decision (name, size, format, skip)
 * comes from here, so the tests pin the behaviour.
 *
 * The recipe reuses the shared resize engine's own input shape — batch
 * resizing is the same maths as the Resize tool, never a second copy.
 */

import { computeResizeTarget, type ResizeTargetInput, type TargetDims } from "./resize-engine";
import type { OutputMime } from "@/lib/image-pipeline";

export type BatchFormat = "keep" | "jpeg" | "png" | "webp";

export interface BatchRecipe {
  /** "none" keeps each file's own size; otherwise a resize-engine input */
  resize: "none" | ResizeTargetInput;
  /** output format; "keep" follows each file's own encodable format */
  format: BatchFormat;
  /** 40-100 for the lossy formats; null = encoder default */
  qualityPct: number | null;
}

export const DEFAULT_BATCH_RECIPE: BatchRecipe = {
  resize: "none",
  format: "keep",
  qualityPct: null,
};

export interface BatchFilePlan {
  sourceName: string;
  outName: string;
  /** the resize target, or null when the recipe keeps the size */
  target: TargetDims | null;
  mime: OutputMime;
  ext: string;
  /** "keep" fell back to PNG for an unencodable source */
  fellBack: boolean;
  notes: string[];
}

const KEEPABLE: Record<string, { mime: OutputMime; ext: string }> = {
  "image/jpeg": { mime: "image/jpeg", ext: "jpg" },
  "image/png": { mime: "image/png", ext: "png" },
  "image/webp": { mime: "image/webp", ext: "webp" },
  "image/avif": { mime: "image/avif", ext: "avif" },
};

const EXT_FOR: Record<string, string> = {
  jpeg: "jpg",
  png: "png",
  webp: "webp",
  avif: "avif",
};

export function validateRecipe(recipe: BatchRecipe): string | null {
  if (recipe.format !== "keep" && !(recipe.format in EXT_FOR)) {
    return "Choose a supported output format.";
  }
  if (recipe.qualityPct != null && !(recipe.qualityPct >= 40 && recipe.qualityPct <= 100)) {
    return "Quality must be between 40 and 100.";
  }
  if (recipe.resize !== "none") {
    const probe = computeResizeTarget(1000, 800, recipe.resize);
    if (probe.skip) {
      return "The resize target enlarges the picture — allow enlarging in the size controls or pick a smaller target.";
    }
  }
  return null;
}

function resolveMime(sourceMime: string, format: BatchFormat): { mime: OutputMime; ext: string; fellBack: boolean } {
  if (format !== "keep") {
    return { mime: `image/${format}` as OutputMime, ext: EXT_FOR[format]!, fellBack: false };
  }
  const keep = KEEPABLE[sourceMime];
  if (keep) return { ...keep, fellBack: false };
  return { mime: "image/png", ext: "png", fellBack: true };
}

/**
 * The plan for ONE file. Pure: no file is read here — the runner calls
 * this first, then applies the target and encodes.
 */
export function planBatchFile(
  sourceName: string,
  sourceMime: string,
  w: number,
  h: number,
  recipe: BatchRecipe,
): BatchFilePlan {
  const { mime, ext, fellBack } = resolveMime(sourceMime, recipe.format);
  const notes: string[] = [];
  let target: TargetDims | null = null;
  let suffix = "";
  if (recipe.resize !== "none") {
    target = computeResizeTarget(w, h, recipe.resize);
    if (target.skip) {
      notes.push(target.note ?? "The size was kept — the target would enlarge the picture.");
    } else {
      suffix = target.suffix;
      if (target.note) notes.push(target.note);
    }
  }
  if (fellBack) {
    notes.push("This file's format can't be encoded in your browser — saved as PNG instead.");
  }
  const base = sourceName.replace(/\.[a-z0-9]+$/i, "") || "image";
  const outName = `${base}${suffix}.${ext}`;
  return { sourceName, outName, target, mime, ext, fellBack, notes };
}

/** the runner's honest result rows */
export interface BatchItemResult {
  sourceName: string;
  outName: string;
  status: "ok" | "failed" | "skipped";
  bytes: number | null;
  note: string | null;
}

export function batchSummary(results: BatchItemResult[]): { ok: number; failed: number; skipped: number; totalBytes: number } {
  const ok = results.filter((r) => r.status === "ok").length;
  const failed = results.filter((r) => r.status === "failed").length;
  const skipped = results.filter((r) => r.status === "skipped").length;
  const totalBytes = results.reduce((acc, r) => acc + (r.bytes ?? 0), 0);
  return { ok, failed, skipped, totalBytes };
}
