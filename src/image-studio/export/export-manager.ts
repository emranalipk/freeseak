/**
 * FreeSeak Image Studio — the export manager (v1.14.0, foundation phase).
 *
 * Turns the current document into files. The document's exportSettings
 * are OUTPUT CONFIGURATION (the directive's section 12B): compression
 * and format are not layers, so nothing here renders anything — it
 * asks the render engine for a fresh full-resolution pass and encodes.
 *
 * Metadata honesty: the shared canvas pipeline bakes orientation into
 * pixels and does not carry EXIF through a re-encode; the export note
 * says so instead of offering a fake "preserve metadata" toggle.
 */

import {
  encodeCanvas,
  outputFilename,
  brandFilename,
  downloadBlob,
  type OutputMime,
} from "@/lib/image-pipeline";
import { resolveMimeFor } from "./export-types";
import type { ImageDocument, ExportSettings } from "@/image-studio/document/document-types";
import type { StudioRenderer } from "@/image-studio/rendering/render-engine";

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

const TARGET_SEARCH_STEPS = 7;
const TARGET_MIN_EDGE = 240;

/**
 * encode the canvas; with a target budget, binary-search the quality
 * and, if the floor still overshoots, step the dimensions down until it
 * fits (or the 240 px floor — then deliver the best achieved, honestly).
 */
async function encodeExport(
  canvas: HTMLCanvasElement,
  mime: OutputMime,
  quality: number | null,
  targetBytes: number | null,
): Promise<{ blob: Blob; canvas: HTMLCanvasElement; hitTarget: boolean }> {
  if (targetBytes == null) {
    const enc = await encodeCanvas(canvas, { mime, quality: quality ?? defaultQuality(mime) });
    return { blob: enc.blob, canvas, hitTarget: true };
  }
  let work = canvas;
  let best: { blob: Blob; bytes: number } | null = null;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    let lo = 0.3;
    let hi = 0.97;
    best = null;
    for (let i = 0; i < TARGET_SEARCH_STEPS; i += 1) {
      const q = (lo + hi) / 2;
      const enc = await encodeCanvas(work, { mime, quality: q });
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
      const smaller = makeFrom(work, Math.max(TARGET_MIN_EDGE / long, 0.85));
      work = smaller;
      continue;
    }
    return { blob: best.blob, canvas: work, hitTarget: true };
  }
  /* deliver the best achieved (floor quality at the smallest size tried) */
  const fallback = await encodeCanvas(work, { mime, quality: 0.3 });
  return { blob: fallback.blob, canvas: work, hitTarget: false };
}

function makeFrom(canvas: HTMLCanvasElement, scale: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(canvas.width * scale));
  c.height = Math.max(1, Math.round(canvas.height * scale));
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas, 0, 0, c.width, c.height);
  }
  return c;
}

function defaultQuality(mime: OutputMime): number {
  return mime === "image/png" ? 1 : 0.9;
}

/**
 * render + encode + download. Returns the result so the UI can report
 * honestly (sizes, hit/miss, the metadata note).
 */
export async function exportDocument(
  doc: ImageDocument,
  renderer: StudioRenderer,
  source: HTMLImageElement,
): Promise<ExportResult> {
  const plan = resolveExport(doc);
  const rendered = await renderer.render({ source, doc, mode: "export" });
  const { blob, hitTarget } = await encodeExport(
    rendered.canvas,
    plan.mime,
    plan.quality,
    plan.targetKB == null ? null : plan.targetKB * 1024,
  );
  const notes: string[] = [];
  for (const w of rendered.warnings) notes.push(w);
  if (plan.targetKB != null && !hitTarget) {
    notes.push(`Couldn't reach ${plan.targetKB} KB even at the smallest workable size — delivered the closest possible file.`);
  }
  notes.push("Re-encoding on your device bakes orientation into the pixels and strips EXIF — the export is exactly what the canvas shows.");
  const suffix = exportSuffix(doc, plan);
  const fileName = brandFilename(outputFilename(doc.name, suffix, plan.mime));
  downloadBlob(blob, fileName);
  return { blob, fileName, bytes: blob.size, hitTarget, notes };
}

function exportSuffix(doc: ImageDocument, plan: ExportPlan): string {
  if (plan.targetKB != null) return "-compressed";
  return doc.layers.length > 0 ? "-edited" : "";
}

/**
 * the size estimate for the Compress panel: a preview-resolution search
 * labelled as an estimate — the real search runs on the full export.
 */
export async function estimateExportBytes(
  doc: ImageDocument,
  renderer: StudioRenderer,
  source: HTMLImageElement,
): Promise<number | null> {
  const plan = resolveExport(doc);
  if (plan.mime === "image/png") return null; /* PNG has no quality dial */
  const rendered = await renderer.render({ source, doc, mode: "preview" });
  const enc = await encodeCanvas(rendered.canvas, {
    mime: plan.mime,
    quality: plan.quality ?? 0.9,
  });
  return enc.blob.size;
}
