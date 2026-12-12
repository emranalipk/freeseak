/**
 * FreeSeak Image Studio — the render engine (v1.14.0, foundation phase).
 *
 * Executes a render plan (see render-plan.ts) against real pixels. Two
 * paths share one evaluation:
 *   • preview — a scale-bounded pass for responsiveness (long edge ≤
 *     PREVIEW_EDGE); the enhance stage keeps its worker cost bounded.
 *   • export — a fresh full-resolution pass from the ORIGINAL asset,
 *     capped to the browser-safe canvas area with an honest warning;
 *     a low-resolution preview is never the export source (section 7.1).
 *
 * Stale-render protection: every call takes a sequence number and the
 * caller discards results whose sequence is no longer the newest (the
 * enhance worker cannot be cancelled mid-frame, so the guard is
 * discard-on-arrival — section 11.4). The enhance stage rides the
 * EXISTING worker pipeline (EnhanceClient) — no processing is invented.
 *
 * Memory: one canvas per stage, one preview cache slot keyed by the
 * caller's cache key; dispose() terminates the worker and drops the
 * cache (the asset manager owns the source's lifecycle).
 */

import { EnhanceClient } from "@/lib/enhance-image";
import { drawTransformed, inscribedRect, type TransformParams } from "@/lib/crop-straighten";
import { applyTone } from "@/lib/tone-engine";
import { applyRetouchStrokes } from "@/lib/retouch-engine";
import { applyPrivacyRegions } from "@/lib/privacy-engine";
import { planRender } from "./render-plan";
import type { ImageDocument } from "@/image-studio/document/document-types";

/** the long-edge budget the interactive preview renders at */
export const PREVIEW_EDGE = 1400;

/** the browser-safe output area the export pass honours (iOS canvas cap) */
export const EXPORT_MAX_PIXELS = 16_777_216;

/** the pixel budget the enhance worker gets for an interactive preview */
const PREVIEW_ENHANCE_PIXELS = 1_600_000;

export interface RenderRequest {
  /** the decoded original asset — every render starts from the source pixels */
  source: HTMLImageElement;
  doc: ImageDocument;
  mode: "preview" | "export";
  /** compare shows the ORIGINAL with every layer bypassed (section 7.2) */
  compare?: boolean;
  /** the caller's cache key (document revision + draft revision + flags) */
  cacheKey?: string;
}

export interface RenderOutput {
  canvas: HTMLCanvasElement;
  seq: number;
  /** the plan's document-space output dims (the status bar shows these) */
  outputW: number;
  outputH: number;
  warnings: string[];
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return canvas;
}

function ctxOf(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas-unsupported");
  return ctx;
}

function asCanvas(source: HTMLImageElement | HTMLCanvasElement): HTMLCanvasElement {
  if (source instanceof HTMLCanvasElement) return source;
  const c = makeCanvas(source.naturalWidth || source.width, source.naturalHeight || source.height);
  ctxOf(c).drawImage(source, 0, 0);
  return c;
}

/** the enhance stage: real worker pipeline, output area capped honestly */
async function runEnhance(
  client: EnhanceClient,
  input: HTMLCanvasElement,
  doc: ImageDocument,
  layerId: string,
  maxOutputPixels: number,
): Promise<HTMLCanvasElement> {
  const layer = doc.layers.find((l) => l.id === layerId);
  if (!layer || layer.type !== "enhance") return input;
  const settings = { ...layer.settings };
  const desired = input.width * input.height * settings.scale * settings.scale;
  let work = input;
  if (desired > maxOutputPixels) {
    const down = Math.sqrt(maxOutputPixels / desired);
    work = makeCanvas(input.width * down, input.height * down);
    const wctx = ctxOf(work);
    wctx.imageSmoothingQuality = "high";
    wctx.drawImage(input, 0, 0, work.width, work.height);
  }
  const imageData = ctxOf(work).getImageData(0, 0, work.width, work.height);
  const result = await client.run(
    { data: imageData.data, width: work.width, height: work.height },
    settings,
  );
  const out = makeCanvas(result.width, result.height);
  const octx = ctxOf(out);
  const outData = octx.createImageData(result.width, result.height);
  outData.data.set(result.data);
  octx.putImageData(outData, 0, 0);
  return out;
}

/**
 * the in-place pixel stages (tone / retouch / privacy): each evaluates
 * its pure engine against the working buffer — the same functions the
 * bun suites pin, running on real pixels here.
 */
function runInPlaceStage(
  canvas: HTMLCanvasElement,
  stage: "tone" | "retouch" | "privacy",
  layerId: string,
  doc: ImageDocument,
): HTMLCanvasElement {
  const layer = doc.layers.find((l) => l.id === layerId);
  if (!layer) return canvas;
  const ctx = ctxOf(canvas);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  if (stage === "tone" && layer.type === "tone") {
    applyTone(imageData.data, canvas.width, canvas.height, layer.settings);
  } else if (stage === "retouch" && layer.type === "retouch") {
    applyRetouchStrokes(imageData.data, canvas.width, canvas.height, layer.strokes);
  } else if (stage === "privacy" && layer.type === "privacy") {
    applyPrivacyRegions(imageData.data, canvas.width, canvas.height, layer.regions);
  }
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

export class StudioRenderer {
  private client: EnhanceClient | null = null;
  private cacheKey: string | null = null;
  private cacheCanvas: HTMLCanvasElement | null = null;
  private seq = 0;

  private ensureClient(): EnhanceClient {
    if (!this.client) this.client = new EnhanceClient();
    return this.client;
  }

  async render(req: RenderRequest): Promise<RenderOutput> {
    const seq = ++this.seq;
    if (req.mode === "preview" && req.cacheKey && req.cacheKey === this.cacheKey && this.cacheCanvas) {
      return this.wrap(this.cacheCanvas, req, seq);
    }

    const doc = req.compare ? { ...req.doc, layers: [] } : req.doc;
    const plan = planRender(doc);
    const warnings = plan.warnings.map((w) => w.message);

    /* the pass scale: preview fits the budget; export caps to the safe area */
    let passScale: number;
    if (req.mode === "preview") {
      passScale = Math.min(1, PREVIEW_EDGE / Math.max(plan.outputW, plan.outputH));
    } else {
      const area = plan.outputW * plan.outputH;
      passScale = area > EXPORT_MAX_PIXELS ? Math.sqrt(EXPORT_MAX_PIXELS / area) : 1;
      if (passScale < 1) {
        warnings.push(
          `Scaled to the browser's ~${Math.round(EXPORT_MAX_PIXELS / 1_000_000)} MP canvas cap — the document's full ${plan.outputW} × ${plan.outputH} output can't be delivered in one file.`,
        );
      }
    }

    let current: HTMLCanvasElement | null = null;

    for (const op of plan.ops) {
      const layer = doc.layers.find((l) => l.id === op.layerId)!;
      if (layer.type === "transform") {
        const t: TransformParams = {
          rotation: layer.rotation,
          straightenDeg: 0,
          flipH: layer.flipH,
          flipV: layer.flipV,
        };
        const src = current ?? req.source;
        const w = op.inW * passScale;
        const h = op.inH * passScale;
        current = drawTransformed(src, t, w, h, w, h);
      } else if (layer.type === "crop") {
        const t: TransformParams = {
          rotation: 0,
          straightenDeg: layer.straightenDeg,
          flipH: false,
          flipV: false,
        };
        const src = current ?? req.source;
        /* draw the tilted working area — the inscribed rect of the tilted
           frame, computed with the same engine maths the plan used */
        const insc = inscribedRect(op.inW, op.inH, layer.straightenDeg);
        const iw = Math.floor(insc.w) * passScale;
        const ih = Math.floor(insc.h) * passScale;
        const tilted = drawTransformed(src, t, iw, ih, src.width, src.height);
        /* cut the document-space selection out of the tilted working area */
        const out = makeCanvas(op.outW * passScale, op.outH * passScale);
        const octx = ctxOf(out);
        const rx = Math.min(layer.rect.x * passScale, Math.max(0, tilted.width - 1));
        const ry = Math.min(layer.rect.y * passScale, Math.max(0, tilted.height - 1));
        octx.drawImage(
          tilted,
          rx,
          ry,
          Math.max(1, Math.min(layer.rect.w * passScale, tilted.width - rx)),
          Math.max(1, Math.min(layer.rect.h * passScale, tilted.height - ry)),
          0,
          0,
          out.width,
          out.height,
        );
        current = out;
      } else if (layer.type === "tone") {
        current = runInPlaceStage(asCanvas(current ?? req.source), "tone", layer.id, doc);
      } else if (layer.type === "enhance") {
        const budget = req.mode === "preview" ? PREVIEW_ENHANCE_PIXELS : EXPORT_MAX_PIXELS;
        current = await runEnhance(
          this.ensureClient(),
          asCanvas(current ?? req.source),
          doc,
          layer.id,
          budget,
        );
      } else if (layer.type === "retouch") {
        current = runInPlaceStage(asCanvas(current ?? req.source), "retouch", layer.id, doc);
      } else if (layer.type === "privacy") {
        current = runInPlaceStage(asCanvas(current ?? req.source), "privacy", layer.id, doc);
      } else if (layer.type === "resize") {
        const out = makeCanvas(op.outW * passScale, op.outH * passScale);
        const octx = ctxOf(out);
        octx.imageSmoothingQuality = "high";
        octx.drawImage(asCanvas(current ?? req.source), 0, 0, out.width, out.height);
        current = out;
      }
    }

    if (!current) {
      /* no layers: the original at the pass scale */
      current = makeCanvas(plan.sourceW * passScale, plan.sourceH * passScale);
      const cctx = ctxOf(current);
      cctx.imageSmoothingQuality = "high";
      cctx.drawImage(req.source, 0, 0, current.width, current.height);
    }

    if (req.mode === "preview" && req.cacheKey) {
      this.cacheKey = req.cacheKey;
      this.cacheCanvas = current;
    }
    return this.wrap(current, req, seq);
  }

  private wrap(canvas: HTMLCanvasElement, req: RenderRequest, seq: number): RenderOutput {
    const plan = planRender(req.compare ? { ...req.doc, layers: [] } : req.doc);
    return {
      canvas,
      seq,
      outputW: plan.outputW,
      outputH: plan.outputH,
      warnings: plan.warnings.map((w) => w.message),
    };
  }

  dispose(): void {
    this.client?.dispose();
    this.client = null;
    this.cacheCanvas = null;
    this.cacheKey = null;
  }
}
