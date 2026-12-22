/**
 * FreeSeak Image Studio — the export manager (v1.14.0, foundation phase;
 * v1.16.0 rewritten for tasks 2, 3 and 6 of the reliability plan).
 *
 * Turns the current document into files. The document's exportSettings
 * are OUTPUT CONFIGURATION (the directive's section 12B): compression
 * and format are not layers, so nothing here renders anything — it
 * asks the render engine for a fresh full-resolution pass and encodes.
 *
 * Metadata honesty: the shared canvas pipeline bakes orientation into
 * pixels and does not carry EXIF through a re-encode; the export note
 * says so instead of offering a fake "preserve metadata" toggle.
 *
 * v1.16.0:
 *   CANCELLATION — the export runs on the caller's AbortSignal. It is
 *   checked between every stage and between every encode step of the
 *   size-target search; canvas.toBlob() itself offers no stop, so its
 *   late result is dropped on the floor. A cancelled export never
 *   downloads.
 *   MEMORY — the rendered pixels and every downscale step of the
 *   target-size search are returned to the budget as soon as they are
 *   no longer needed (they used to be left to the garbage collector).
 *   DEFINED BACKGROUND — a JPEG has no alpha channel and the browser
 *   flattens transparency to black; every JPEG export is composed on a
 *   white matte and says so in its note.
 */

import {
  encodeCanvas,
  outputFilename,
  brandFilename,
  downloadBlob,
  type OutputMime,
} from "@/lib/image-pipeline";
import { throwIfAborted } from "@/lib/cancel";
import {
  MemoryBudgetError,
  TOO_LARGE_EDITING_MESSAGE,
  studioMemory,
  studioMemoryLimits,
  type MemoryLimits,
} from "../core/memory-budget";
import { resolveMimeFor } from "./export-types";
import type { ImageDocument, ExportSettings } from "@/image-studio/document/document-types";
import type { StudioRenderer } from "@/image-studio/rendering/render-engine";

/** source formats that can never carry transparency — no matte needed */
const OPAQUE_SOURCES = new Set(["image/jpeg", "image/bmp"]);

/** the one background every JPEG export is flattened onto */
export const JPEG_MATTE = "#ffffff";

export interface ExportPlan {
  mime: OutputMime;
  ext: string;
  targetKB: number | null;
  quality: number | null;
  /** true when "keep" fell back to PNG (unencodable original) */
  fellBack: boolean;
}

export function resolveExport(doc: ImageDocument): ExportPlan {
  const s: ExportSettings = doc.exportSettings;
  const { mime, ext, fellBack } = resolveMimeFor(doc.asset.mimeType, s.format);
  return {
    mime,
    ext,
    fellBack,
    targetKB: s.targetKB,
    quality: s.qualityPct == null ? null : s.qualityPct / 100,
  };
}

export interface ExportResult {
  blob: Blob;
  fileName: string;
  bytes: number;
  hitTarget: boolean;
  notes: string[];
}

/** true when the export must be composed on the white matte */
export function exportNeedsMatte(doc: ImageDocument, plan: ExportPlan = resolveExport(doc)): boolean {
  return plan.mime === "image/jpeg" && !OPAQUE_SOURCES.has(doc.asset.mimeType);
}

const TARGET_SEARCH_STEPS = 7;
const TARGET_MIN_EDGE = 240;

/**
 * encode the canvas; with a target budget, binary-search the quality
 * and, if the floor still overshoots, step the dimensions down until it
 * fits (or the 240 px floor — then deliver the best achieved, honestly).
 * Every intermediate downscale is returned to the memory budget as soon
 * as the next one exists.
 */
async function encodeExport(
  canvas: HTMLCanvasElement,
  mime: OutputMime,
  quality: number | null,
  targetBytes: number | null,
  signal?: AbortSignal,
): Promise<{ blob: Blob; hitTarget: boolean }> {
  const ledger = studioMemory();
  /* the downscale steps smaller than the full render — accounted, and
     released on the way out */
  const steps: { canvas: HTMLCanvasElement; bytes: number }[] = [];
  try {
    if (targetBytes == null) {
      const enc = await encodeCanvas(canvas, { mime, quality: quality ?? defaultQuality(mime) }, signal);
      return { blob: enc.blob, hitTarget: true };
    }
    let work = canvas;
    let best: { blob: Blob; bytes: number } | null = null;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      let lo = 0.3;
      let hi = 0.97;
      best = null;
      for (let i = 0; i < TARGET_SEARCH_STEPS; i += 1) {
        throwIfAborted(signal); /* the encode boundary — toBlob cannot be stopped */
        const q = (lo + hi) / 2;
        const enc = await encodeCanvas(work, { mime, quality: q }, signal);
        if (enc.blob.size <= targetBytes) {
          best = { blob: enc.blob, bytes: enc.blob.size };
          lo = q;
        } else {
          hi = q;
        }
      }
      if (!best) {
        /* even the floor quality overshoots at this size — try smaller */
        const long = Math.max(work.width, work.height);
        if (long <= TARGET_MIN_EDGE) break;
        const smaller = await makeStep(work, Math.max(TARGET_MIN_EDGE / long, 0.85), steps);
        work = smaller;
        continue;
      }
      return { blob: best.blob, hitTarget: true };
    }
    /* deliver the best achieved (floor quality at the smallest size tried) */
    const fallback = await encodeCanvas(work, { mime, quality: 0.3 }, signal);
    return { blob: fallback.blob, hitTarget: false };
  } finally {
    for (const step of steps) {
      step.canvas.width = 0;
      step.canvas.height = 0;
      ledger.release("export", step.bytes);
    }
  }
}

/** one downscale of the size search, gated by the session budget */
async function makeStep(
  canvas: HTMLCanvasElement,
  scale: number,
  steps: { canvas: HTMLCanvasElement; bytes: number }[],
): Promise<HTMLCanvasElement> {
  const width = Math.max(1, Math.round(canvas.width * scale));
  const height = Math.max(1, Math.round(canvas.height * scale));
  const ledger = studioMemory();
  const limits: MemoryLimits = studioMemoryLimits();
  const bytes = width * height * 4;
  if (ledger.total() + bytes > limits.sessionBytes) {
    throw new MemoryBudgetError("session", TOO_LARGE_EDITING_MESSAGE, bytes, limits.sessionBytes, { width, height });
  }
  ledger.reserve("export", bytes);
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d");
  if (!ctx) {
    ledger.release("export", bytes);
    throw new Error("canvas-unsupported");
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, c.width, c.height);
  steps.push({ canvas: c, bytes });
  return c;
}

function defaultQuality(mime: OutputMime): number {
  return mime === "image/png" ? 1 : 0.9;
}

/**
 * render + encode + download. Returns the result so the UI can report
 * honestly (sizes, hit/miss, the metadata note). `signal` cancels the
 * export with an AbortError — nothing is downloaded in that case.
 */
export async function exportDocument(
  doc: ImageDocument,
  renderer: StudioRenderer,
  source: HTMLImageElement,
  options: { signal?: AbortSignal; /** v1.16.13b: a hand-off render skips the download */ download?: boolean } = {},
): Promise<ExportResult> {
  const { signal, download = true } = options;
  const plan = resolveExport(doc);
  const rendered = await renderer.render({ source, doc, mode: "export" }, { signal });
  let matte: HTMLCanvasElement | null = null;
  try {
    throwIfAborted(signal);
    /* a JPEG can't hold alpha: compose on the defined white background
       BEFORE encoding (the browser would otherwise flatten to black) */
    if (exportNeedsMatte(doc, plan)) matte = renderer.matte(rendered.canvas, JPEG_MATTE);
    const { blob, hitTarget } = await encodeExport(
      matte ?? rendered.canvas,
      plan.mime,
      plan.quality,
      plan.targetKB == null ? null : plan.targetKB * 1024,
      signal,
    );
    /* a cancel that arrived during the last encode must not download;
       a hand-off render (download: false) never downloads at all */
    throwIfAborted(signal);
    const notes: string[] = [];
    for (const w of rendered.warnings) notes.push(w);
    if (matte) notes.push("Transparent areas were flattened onto white — JPG has no transparency.");
    if (plan.targetKB != null && !hitTarget) {
      notes.push(`Couldn't reach ${plan.targetKB} KB even at the smallest workable size — delivered the closest possible file.`);
    }
    if (plan.fellBack) {
      notes.push(`The original ${doc.asset.mimeType.replace("image/", "").toUpperCase()} can't be written by browsers — exported as PNG instead.`);
    }
    notes.push("Re-encoding on your device bakes orientation into the pixels and strips EXIF — the export is exactly what the canvas shows.");
    const suffix = exportSuffix(doc, plan);
    const fileName = brandFilename(outputFilename(doc.name, suffix, plan.mime));
    if (download) downloadBlob(blob, fileName);
    return { blob, fileName, bytes: blob.size, hitTarget, notes };
  } finally {
    renderer.releaseMatte(matte);
    rendered.release();
  }
}

function exportSuffix(doc: ImageDocument, plan: ExportPlan): string {
  if (plan.targetKB != null) return "-compressed";
  return doc.layers.length > 0 ? "-edited" : "";
}

/**
 * the honest text for a failed export; null when it was a cancellation
 * (nothing to explain — the person asked for it) or not an Error.
 */
export function exportFailureMessage(err: unknown): string | null {
  if (!(err instanceof Error) || err.name === "AbortError") return null;
  if (err.name === "MemoryBudgetError") return err.message;
  switch (err.message) {
    case "canvas-unsupported":
      return "Your browser blocked the export canvas — try a smaller image or another browser.";
    case "encode-failed":
      return "The file couldn't be encoded — try JPG or PNG.";
    case "source-released":
      return "The photo was closed while it was still needed — open it again and retry.";
    default:
      return "The export couldn't be completed. Try a different format or a smaller selection.";
  }
}
