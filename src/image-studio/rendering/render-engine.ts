/**
 * FreeSeak Image Studio — the render engine (v1.14.0 foundation; v1.16.0
 * rewritten for tasks 2, 3 and 6 of the reliability plan).
 *
 * Executes a render plan (see render-plan.ts) against real pixels. Two
 * paths share one evaluation — the SAME plan, the SAME stage functions:
 *   • preview — an edge-bounded pass for responsiveness (long edge ≤
 *     PREVIEW_EDGE, stepped down further when memory runs low);
 *   • export — a fresh full-resolution pass from the ORIGINAL asset,
 *     capped to the browser-safe canvas area with an honest warning;
 *     a low-resolution preview is never the export source.
 *
 * SCALE MODEL (v1.16.0). Every stage carries a scale relative to document
 * space. A preview is bounded by an EDGE budget, applied where it costs
 * memory: the source is copied at most once, at the scale that fits the
 * edge; a crop or a resize draws straight from the source into an
 * output no larger than the edge; pixel stages (tone, retouch, privacy)
 * mutate the working canvas in place. So a tight crop of a 24 MP photo
 * previews at full resolution from a small canvas — the old engine
 * copied the whole source (91.6 MiB) to cut a window out of it.
 *
 * EXPORT SCALE (task 6). An export pass runs at the scale its pixel cap
 * allows (1 until the output, or the largest stage the plan must hold,
 * exceeds it). Its edge budget is never below the preview's own rung, so
 * a document whose whole chain fits that rung is exported through
 * exactly the preview's chain — the same resampling, in the same order,
 * pixel for pixel. And every stage carries AT LEAST the share of the
 * pass scale the later stages need (stageNeeds): a resize draws from an
 * intermediate that carries the final resolution, never upsamples a
 * throttled one, and a transform followed by a crop is not cut down to
 * the final edge only to come out smaller than the document. A pass
 * that still comes out smaller says so in its warnings.
 *
 * CANCELLATION (task 2). render(req, { signal }) is cooperatively
 * cancellable: the signal is checked before every stage and inside the
 * strip loops; the enhance worker of a cancelled render is terminated
 * (a worker cannot take a message mid-frame — ending it is the only
 * real stop). A cancelled render never returns and never commits. Every
 * render owns its OWN worker client, so cancelling one job can never
 * kill another (a slider must not cancel an export).
 *
 * MEMORY (task 3). Every pixel buffer passes the memory budget BEFORE it
 * exists (allocation → ledger) and is released the moment the render no
 * longer needs it (the canvas is zero-sized, not left to the collector).
 */

import { EnhanceClient, type Scale } from "@/lib/enhance-image";
import { cropPlacement } from "@/image-studio/rendering/render-plan";
import { drawTransformed, inscribedRect, type TransformParams } from "@/lib/crop-straighten";
import { applyTone } from "@/lib/tone-engine";
import { applyRetouchStrokes } from "@/lib/retouch-engine";
import { applyPrivacyRegions } from "@/lib/privacy-engine";
import { applyPixelEdit, type PixelEditInput } from "@/image-studio/engines/pixel-edit-engine";
import { throwIfAborted } from "@/lib/cancel";
import { planRender, type PlanOp, type RenderPlan } from "./render-plan";
import {
  BYTES_PER_PIXEL,
  MemoryBudgetError,
  TOO_LARGE_EDITING_MESSAGE,
  admitRenderAllocation,
  admitRenderBytes,
  choosePreviewEdge,
  estimateRgbaBytes,
  isAllocationError,
  studioMemory,
  studioMemoryLimits,
  type MemoryLedger,
  type MemoryLimits,
  type RenderScope,
} from "../core/memory-budget";
import type { CropLayer, EnhanceLayer, ImageDocument, ImageLayer } from "@/image-studio/document/document-types";

/** the long-edge budget the interactive preview renders at on a healthy tab */
export const PREVIEW_EDGE = 1400;

/** the ladder a low-memory tab walks down when it renders a preview */
export const PREVIEW_EDGE_LADDER: readonly number[] = [1400, 1000, 700, 480];

/** the browser-safe output area the export pass honours (iOS canvas cap) */
export const EXPORT_MAX_PIXELS = 16_777_216;

/** the pixel budget the enhance worker gets for an interactive preview */
const PREVIEW_ENHANCE_PIXELS = 1_600_000;

/** canvases larger than this get their tone mapping in horizontal strips
    (identical pixels — tone is a per-pixel lookup — a fraction of the memory) */
const STRIP_THRESHOLD_PIXELS = 4_000_000;
const STRIP_PIXELS = 1_000_000;

/** RGBA buffers a full-size stage holds at its peak */
const EXPORT_BUFFERS_PER_STAGE = 3;
const PREVIEW_BUFFERS_PER_STAGE = 4;

/** a canvas above this size that the browser refuses a context for is a
    memory refusal, not a missing feature */
const BIG_CANVAS_BYTES = 64 * 1024 * 1024;

export interface RenderRequest {
  /** the decoded original asset — every render starts from the source pixels */
  source: HTMLImageElement;
  doc: ImageDocument;
  mode: "preview" | "export";
  /** compare shows the ORIGINAL with every layer bypassed (section 7.2) */
  compare?: boolean;
  /** the caller's cache key (document id + revision + draft revision + flags) */
  cacheKey?: string;
  /**
   * v1.16.05: the active selection's grayscale mask, in the DOCUMENT
   * frame (post transform/crop — the same frame the layer rects use).
   * When present, the pixel stages (tone / retouch / privacy) blend
   * their output with the untouched pixels by this mask:
   *   out = original × (1 − M) + edited × M
   * so the operation applies only inside the selection. Callers may
   * pass it explicitly; otherwise the renderer asks the wired provider
   * (the selection store, via document-store's studioRenderer()).
   */
  selectionMask?: { data: Uint8Array; width: number; height: number; revision: number } | null;
}

export interface RenderOptions {
  /** cooperative cancellation — see the module note */
  signal?: AbortSignal;
  /** the longest preview edge this pass may use (the adaptive ladder, walked down under memory pressure) */
  maxEdge?: number;
}

export interface RenderOutput {
  canvas: HTMLCanvasElement;
  seq: number;
  /** the plan's document-space output dims (the status bar shows these) */
  outputW: number;
  outputH: number;
  /** the scale the pass actually rendered at (1 = full resolution) */
  passScale: number;
  warnings: string[];
  /**
   * give the pixels back. Mandatory for export output once the file is
   * encoded; a no-op for a cached preview (the renderer owns that one).
   */
  release: () => void;
}

/** what this render allocated: freed on the way out unless handed over */
interface Owned {
  kind: "working" | "intermediate";
  bytes: number;
  freed: boolean;
  /** handed to the caller or the cache — the sweep leaves it alone */
  kept: boolean;
}

type Stage = "tone" | "retouch" | "privacy" | "pixelEdit";

/** one render's working state */
interface Frame {
  req: RenderRequest;
  signal?: AbortSignal;
  plan: RenderPlan;
  /** the long-edge budget of this pass (document-space sizes × scale ≤ edge) */
  edge: number;
  owned: Map<HTMLCanvasElement, Owned>;
  scope: RenderScope;
  ledger: MemoryLedger;
  limits: MemoryLimits;
  /** the source drawn at the scale that fits the edge — created once, on first need */
  scaled: HTMLCanvasElement | null;
  sourceScale: number;
  /** per stage, the least scale its output must carry (export passes; zero in previews) */
  needs: number[];
  /** v1.16.05: the selection blend state (null when no selection applies) */
  sel: {
    mask: { data: Uint8Array; width: number; height: number; revision: number };
    /** the mask scaled to THIS render's working canvas, read once */
    scaled: { data: Uint8ClampedArray; width: number; height: number } | null;
  } | null;
}

/** the scale that brings a longest edge inside an edge budget (never above 1) */
function edgeScale(longest: number, edge: number): number {
  if (!(longest >= 1)) return 1;
  return longest > edge ? Math.max(1 / longest, edge / longest) : 1;
}

/**
 * per stage: the share of the final output's scale its output must carry
 * at least (task 6). Walking the plan back from the final output, a
 * resize multiplies what its input needs by its own ratio; a crop, a
 * transform and the enhance upscale keep the pixel density. A stage
 * that is later cropped can therefore need MORE than the final edge
 * suggests: a flipped 4:3 photo cropped square used to export at three
 * quarters of the chosen size, silently, and a resize after a rotate
 * upscaled a throttled intermediate instead of downsampling the photo.
 */
function stageRatios(plan: RenderPlan): number[] {
  const ratios: number[] = new Array<number>(plan.ops.length);
  let ratio = 1;
  for (let k = plan.ops.length - 1; k >= 0; k -= 1) {
    ratios[k] = ratio;
    const op = plan.ops[k]!;
    if (op.layerType === "resize" && op.inW >= 1 && op.inH >= 1) ratio *= Math.max(op.outW / op.inW, op.outH / op.inH);
  }
  return ratios;
}

/**
 * the least scale every stage's output must carry in an export pass
 * running at `passScale` — never above 1, which would invent detail
 */
function stageNeeds(plan: RenderPlan, passScale: number): number[] {
  return stageRatios(plan).map((ratio) => Math.min(1, passScale * ratio));
}

/**
 * the largest canvas an export pass holds at scale 1: every stage's
 * output at the scale it must carry, the source copy included. The
 * export pixel cap is applied to THIS area, so a stage the plan needs at
 * full size lowers the pass scale instead of failing mid-render
 */
export function largestExportStage(plan: RenderPlan): number {
  const ratios = stageRatios(plan);
  const longest = Math.max(plan.outputW, plan.outputH);
  let area = Math.max(1, plan.outputW * plan.outputH);
  const consider = (w: number, h: number, ratio: number): void => {
    if (!(w >= 1 && h >= 1)) return;
    const factor = Math.max(longest / Math.max(w, h), ratio);
    area = Math.max(area, factor * factor * w * h);
  };
  plan.ops.forEach((op, k) => consider(op.outW, op.outH, ratios[k]!));
  const first = plan.ops[0];
  if (!first || (first.layerType !== "transform" && first.layerType !== "crop")) {
    consider(plan.sourceW, plan.sourceH, first ? ratios[0]! : 1);
  }
  return area;
}

function canvasRefused(frame: Frame, canvas: HTMLCanvasElement): MemoryBudgetError {
  return new MemoryBudgetError("working", TOO_LARGE_EDITING_MESSAGE, canvas.width * canvas.height * BYTES_PER_PIXEL, frame.limits.workingBytes, {
    width: canvas.width,
    height: canvas.height,
  });
}

/** allocate a canvas AFTER its byte cost passed the budget */
function allocate(frame: Frame, w: number, h: number, kind: "working" | "intermediate"): HTMLCanvasElement {
  const width = Math.max(1, Math.round(w));
  const height = Math.max(1, Math.round(h));
  const bytes = admitRenderAllocation(kind, width, height, frame.ledger, frame.limits, frame.scope);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  frame.owned.set(canvas, { kind, bytes, freed: false, kept: false });
  return canvas;
}

/** a 2D context, or the honest failure (memory refusal vs unsupported) */
function context(frame: Frame, canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext("2d");
  } catch (err) {
    if (isAllocationError(err) && frame.owned.has(canvas)) throw canvasRefused(frame, canvas);
    throw err;
  }
  if (!ctx) {
    if (frame.owned.has(canvas) && canvas.width * canvas.height * BYTES_PER_PIXEL >= BIG_CANVAS_BYTES) {
      throw canvasRefused(frame, canvas);
    }
    throw new Error("canvas-unsupported");
  }
  return ctx;
}

/** give a canvas back now: zero-sized (the browser frees the pixels
    immediately) and removed from the books */
function releaseCanvas(frame: Frame, canvas: HTMLCanvasElement): void {
  const entry = frame.owned.get(canvas);
  if (!entry || entry.freed) return;
  entry.freed = true;
  canvas.width = 0;
  canvas.height = 0;
  frame.ledger.release(entry.kind, entry.bytes);
  frame.scope.reserved -= entry.bytes;
  if (canvas === frame.scaled) frame.scaled = null;
}

/** a pixel buffer (ImageData) has no canvas — gate and track it in bytes */
function reserveBuffer(frame: Frame, width: number, height: number): number {
  return admitRenderBytes("working", estimateRgbaBytes(width, height), frame.ledger, frame.limits, frame.scope, { width, height });
}

function releaseBuffer(frame: Frame, bytes: number): void {
  frame.ledger.release("working", bytes);
  frame.scope.reserved -= bytes;
}

/**
 * the one full-frame copy a render may make: the source at the scale
 * that fits the edge budget. Pixel stages that come first (no transform,
 * crop or resize before them) work on this copy.
 */
function materialize(frame: Frame, need = 0): HTMLCanvasElement {
  if (frame.scaled) return frame.scaled;
  frame.sourceScale = Math.max(edgeScale(Math.max(frame.plan.sourceW, frame.plan.sourceH), frame.edge), need);
  const canvas = allocate(frame, frame.plan.sourceW * frame.sourceScale, frame.plan.sourceH * frame.sourceScale, "working");
  const ctx = context(frame, canvas);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(frame.req.source, 0, 0, canvas.width, canvas.height);
  frame.scaled = canvas;
  return canvas;
}

/**
 * the in-place pixel stages (tone / retouch / privacy): each evaluates
 * its pure engine against the working canvas — the same functions the
 * bun suites pin, running on real pixels here. The canvas is mutated in
 * place (this render owns it); big canvases get their tone in strips.
 */
function inPlaceStage(frame: Frame, canvas: HTMLCanvasElement, stage: Stage, layer: ImageLayer): HTMLCanvasElement {
  const ctx = context(frame, canvas);
  const apply = (data: Uint8ClampedArray, w: number, h: number): void => {
    if (stage === "tone" && layer.type === "tone") applyTone(data, w, h, layer.settings);
    else if (stage === "retouch" && layer.type === "retouch") applyRetouchStrokes(data, w, h, layer.strokes);
    else if (stage === "privacy" && layer.type === "privacy") applyPrivacyRegions(data, w, h, layer.regions);
    else if (stage === "pixelEdit" && layer.type === "pixelEdit")
      applyPixelEdit(data, w, h, { op: layer.op, mask: layer.mask, fill: layer.fill, dx: layer.dx, dy: layer.dy } satisfies PixelEditInput);
  };
  /* v1.16.05: with an active selection the stage's output blends with the
     untouched pixels — out = original × (1 − M) + edited × M (M 0-1).
     The filter still reads the FULL source (the mask controls the final
     blend, not the engine's sampling), so blur/sharpen edges stay natural
     at the boundary. The blend is alpha-honest: the mask never invents
     colour on transparent pixels. */
  const selMask = frame.sel?.mask ?? null;
  const pixels = canvas.width * canvas.height;
  if (stage === "tone" && pixels > STRIP_THRESHOLD_PIXELS) {
    const stripH = Math.max(1, Math.floor(STRIP_PIXELS / canvas.width));
    const bytes = reserveBuffer(frame, canvas.width, stripH);
    const preBytes = selMask ? reserveBuffer(frame, canvas.width, stripH) : 0;
    try {
      for (let y = 0; y < canvas.height; y += stripH) {
        throwIfAborted(frame.signal); /* the chunk boundary */
        const h = Math.min(stripH, canvas.height - y);
        const pre = selMask ? ctx.getImageData(0, y, canvas.width, h) : null;
        const strip = ctx.getImageData(0, y, canvas.width, h);
        apply(strip.data, canvas.width, h);
        if (pre) blendByMask(strip.data, pre.data, maskValuesFor(frame, canvas.width, canvas.height, y, h));
        ctx.putImageData(strip, 0, y);
      }
    } finally {
      releaseBuffer(frame, bytes);
      if (preBytes) releaseBuffer(frame, preBytes);
    }
    return canvas;
  }
  const bytes = reserveBuffer(frame, canvas.width, canvas.height);
  const preBytes = selMask ? reserveBuffer(frame, canvas.width, canvas.height) : 0;
  try {
    const pre = selMask ? ctx.getImageData(0, 0, canvas.width, canvas.height) : null;
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    apply(imageData.data, canvas.width, canvas.height);
    if (pre) blendByMask(imageData.data, pre.data, maskValuesFor(frame, canvas.width, canvas.height, 0, 0));
    ctx.putImageData(imageData, 0, 0);
  } finally {
    releaseBuffer(frame, bytes);
    if (preBytes) releaseBuffer(frame, preBytes);
  }
  return canvas;
}

/**
 * the mask values at THIS render's working scale, read once per render:
 * the document-frame mask is drawn into a working-size canvas (smoothly
 * scaled — a feathered edge stays feathered at every zoom), then read as
 * alpha. Cached on the frame; released with the render's canvases.
 */
function maskValuesFor(frame: Frame, w: number, h: number, offsetY: number, sliceH: number): Uint8ClampedArray | null {
  const sel = frame.sel;
  if (!sel) return null;
  if (!sel.scaled) {
    const src = allocate(frame, sel.mask.width, sel.mask.height, "intermediate");
    const sctx = context(frame, src);
    const md = new ImageData(sel.mask.width, sel.mask.height);
    for (let p = 0; p < sel.mask.data.length; p += 1) md.data[p * 4 + 3] = sel.mask.data[p]!;
    sctx.putImageData(md, 0, 0);
    const scaled = allocate(frame, w, h, "intermediate");
    const dctx = context(frame, scaled);
    dctx.imageSmoothingEnabled = true;
    dctx.imageSmoothingQuality = "high";
    dctx.drawImage(src, 0, 0, w, h);
    const read = dctx.getImageData(0, 0, w, h);
    sel.scaled = { data: new Uint8ClampedArray(read.data), width: w, height: h };
    releaseCanvas(frame, src);
    releaseCanvas(frame, scaled);
  }
  if (offsetY === 0 && sliceH === 0) return sel.scaled.data;
  /* a strip: slice the cached full-size mask alpha */
  const out = new Uint8ClampedArray(sliceH * w * 4);
  const row = sel.scaled.width;
  for (let y = 0; y < sliceH; y += 1) {
    const from = ((offsetY + y) * row) * 4;
    out.set(sel.scaled.data.subarray(from, from + w * 4), y * w * 4);
  }
  return out;
}

/** out = pre × (1 − m) + post × m — the plan's §3.3 blend, per channel.
    v1.16.15 fix: the m === 0 shortcut SKIPPED the assignment and left the
    EDITED pixels outside the selection (the comment said "discarded" but
    the code kept post) — every selection-scoped effect leaked outside its
    mask. The formula alone is correct: at m 0 it restores pre, at m 1 it
    keeps post, and the feather in between blends. */
function blendByMask(post: Uint8ClampedArray, pre: Uint8ClampedArray, mask: Uint8ClampedArray | null): void {
  if (!mask) return;
  for (let i = 0; i < post.length; i += 4) {
    const m = mask[i + 3]! / 255;
    if (m === 1) continue; /* fully inside: keep the edited value */
    post[i] = pre[i]! * (1 - m) + post[i]! * m;
    post[i + 1] = pre[i + 1]! * (1 - m) + post[i + 1]! * m;
    post[i + 2] = pre[i + 2]! * (1 - m) + post[i + 2]! * m;
    post[i + 3] = pre[i + 3]! * (1 - m) + post[i + 3]! * m;
  }
}

/**
 * the crop stage: ONE rotated draw from the working image straight into
 * the selection — no tilted intermediate canvas. The selection is
 * document-space inside the tilted (inscribed-rectangle) working area, so
 * the draw places the working image's centre where that area's centre
 * lies, turned by the straighten angle. The same maths as the two-step
 * draw-and-cut of the classic crop engine, with a fraction of the memory.
 */
function cropStage(frame: Frame, input: HTMLCanvasElement | null, inScale: number, op: PlanOp, layer: CropLayer, need = 0): HTMLCanvasElement {
  const theta = (layer.straightenDeg * Math.PI) / 180;
  const insc = inscribedRect(op.inW, op.inH, layer.straightenDeg);
  /* the tilted area's canvas size, as the classic engine floors it */
  const areaW = Math.max(1, Math.floor(insc.w));
  const areaH = Math.max(1, Math.floor(insc.h));
  /* the plan already clamps the output to the tilted area */
  const cw = Math.min(layer.rect.w, op.outW);
  const ch = Math.min(layer.rect.h, op.outH);
  /* never more resolution than the input carries, never beyond the edge
     — and never less than the rest of the plan needs */
  const outScale = Math.min(input ? inScale : 1, Math.max(edgeScale(Math.max(cw, ch), frame.edge), need));
  const out = allocate(frame, cw * outScale, ch * outScale, "intermediate");
  const ctx = context(frame, out);
  ctx.imageSmoothingQuality = "high";
  ctx.translate(out.width / 2, out.height / 2);
  if (layer.straightenDeg !== 0) ctx.rotate(theta);
  /* in the rotated frame: the working image's centre sits MINUS the
     selection centre's offset from the tilted area's centre, so the
     canvas's window is exactly the selection's own pixels (v1.16.13b —
     cropPlacement; the old sign mirrored the region about the centre) */
  const placement = cropPlacement(areaW, areaH, { x: layer.rect.x, y: layer.rect.y, w: cw, h: ch });
  const drawW = op.inW * outScale;
  const drawH = op.inH * outScale;
  ctx.drawImage(input ?? frame.req.source, placement.centreX * outScale - drawW / 2, placement.centreY * outScale - drawH / 2, drawW, drawH);
  return out;
}

/** the scale a stage's output canvas carries, relative to document space */
function outScaleOf(canvas: HTMLCanvasElement, op: PlanOp, fallback: number): number {
  return op.outW >= 1 ? canvas.width / op.outW : fallback;
}

const releaseNothing = (): void => undefined;

export class StudioRenderer {
  /** v1.16.05: wired by document-store — returns the live selection mask */
  private selectionProvider: (() => { data: Uint8Array; width: number; height: number; revision: number } | null) | null = null;
  private idleClients: EnhanceClient[] = [];
  private cacheKey: string | null = null;
  private cacheCanvas: HTMLCanvasElement | null = null;
  private cacheBytes = 0;
  private seq = 0;
  /** outputs handed to callers that have not been released yet */
  private outstanding = new Map<HTMLCanvasElement, { bytes: number; kind: "working" | "intermediate" }>();
  /** matte canvases handed out and not yet returned */
  private mattes = new Map<HTMLCanvasElement, number>();
  private readonly ledger: MemoryLedger;
  private readonly limits: () => MemoryLimits;

  constructor(options: { ledger?: MemoryLedger; limits?: () => MemoryLimits } = {}) {
    this.ledger = options.ledger ?? studioMemory();
    this.limits = options.limits ?? (() => studioMemoryLimits());
  }

  /** v1.16.05: wire the live selection provider (the selection store) */
  setSelectionProvider(provider: (() => { data: Uint8Array; width: number; height: number; revision: number } | null) | null): void {
    this.selectionProvider = provider;
  }

  /**
   * the export pixel cap in force: the browser-safe area, lowered when
   * this device's working budget cannot hold a full-size stage.
   */
  exportPixelCap(limits: MemoryLimits = this.limits()): number {
    return Math.max(1, Math.min(EXPORT_MAX_PIXELS, Math.floor(limits.workingBytes / (BYTES_PER_PIXEL * EXPORT_BUFFERS_PER_STAGE))));
  }

  /** the output scale of an export pass (1 until the pixel cap binds) */
  exportScaleFor(plan: RenderPlan, limits: MemoryLimits = this.limits()): number {
    const area = largestExportStage(plan);
    const maxPixels = this.exportPixelCap(limits);
    return area > maxPixels ? Math.sqrt(maxPixels / area) : 1;
  }

  /**
   * the preview edge this tab can afford: the longest rung whose working
   * set still fits what is left of the session budget (a low tab renders
   * smaller — honestly, never fails by default). A zoomed-in view may
   * ask for a sharper edge than the ladder's top rung; it is the first
   * candidate, and the ladder follows it.
   */
  affordablePreviewEdge(plan: RenderPlan, ledger: MemoryLedger = this.ledger, limits: MemoryLimits = this.limits(), wanted: number = PREVIEW_EDGE): number {
    const allowance = Math.max(0, limits.sessionBytes - ledger.total());
    const longest = Math.max(plan.outputW, plan.outputH);
    const aspect = Math.min(1, Math.min(plan.outputW, plan.outputH) / Math.max(1, longest));
    const costAt = (edge: number) =>
      PREVIEW_BUFFERS_PER_STAGE * estimateRgbaBytes(Math.round(edge), Math.max(1, Math.round(edge * aspect)));
    const candidates = wanted > PREVIEW_EDGE_LADDER[0] ? [wanted, ...PREVIEW_EDGE_LADDER] : PREVIEW_EDGE_LADDER;
    return choosePreviewEdge(candidates, costAt, allowance);
  }

  /** the scale this pass renders its output at */
  passScaleFor(mode: RenderRequest["mode"], plan: RenderPlan, ledger: MemoryLedger = this.ledger, limits: MemoryLimits = this.limits()): number {
    const longest = Math.max(plan.outputW, plan.outputH);
    if (!(longest >= 1)) return 1;
    if (mode === "export") return this.exportScaleFor(plan, limits);
    return Math.min(1, this.affordablePreviewEdge(plan, ledger, limits) / longest);
  }

  async render(req: RenderRequest, options: RenderOptions = {}): Promise<RenderOutput> {
    const { signal } = options;
    throwIfAborted(signal);
    const doc = req.compare ? { ...req.doc, layers: [] } : req.doc;
    const plan = planRender(doc);
    const warnings = plan.warnings.map((w) => w.message);
    const seq = ++this.seq;
    const limits = this.limits();
    const longest = Math.max(plan.outputW, plan.outputH);
    const passScale = this.passScaleFor(req.mode, plan, this.ledger, limits);

    if (req.mode === "export" && passScale < 1) {
      warnings.push(
        `Scaled to the browser's ~${Math.round(this.exportPixelCap(limits) / 1_000_000)} MP canvas cap — the document's full ${plan.outputW} × ${plan.outputH} output can't be delivered in one file.`,
      );
    }

    /* the edge budget: preview → the ladder rung in force (or the
       sharper zoomed edge); export → never below that rung, and up to
       the full output when the pass scale allows it. A document whose
       whole chain fits the rung is exported through exactly the
       preview's chain — the same resampling, in the same order */
    const wanted = req.mode === "export" ? PREVIEW_EDGE : (options.maxEdge ?? PREVIEW_EDGE);
    const rung = Math.min(wanted, this.affordablePreviewEdge(plan, this.ledger, limits, wanted));
    const edge = Math.max(1, req.mode === "export" ? Math.max(passScale * longest, rung) : rung);

    /* v1.16.05: the selection blend — an explicit request mask wins, then
       the wired provider. The mask lives in the DOCUMENT frame: it only
       applies when the plan is geometry-identity (no transform / crop /
       resize before the pixel stages) — the store clears the selection
       loudly when geometry changes, this is the defensive backstop. */
    const selFrame = req.selectionMask ?? this.selectionProvider?.() ?? null;
    const geometryBeforePixels = plan.ops.some((op) => {
      const l = doc.layers.find((layer) => layer.id === op.layerId);
      return l != null && (l.type === "transform" || l.type === "crop" || l.type === "resize");
    });
    const sel =
      selFrame && selFrame.width === plan.sourceW && selFrame.height === plan.sourceH && !geometryBeforePixels
        ? { mask: selFrame, scaled: null }
        : null;
    const selCacheKey = sel ? `:sel${sel.mask.revision}` : "";



    /* cache hit: nothing to compute, nothing to own. A cache rendered at
       a reduced edge during a low-memory moment is not a hit once the
       full edge is affordable again — it is re-rendered sharper */
    if (req.mode === "preview" && req.cacheKey && req.cacheKey + selCacheKey === this.cacheKey && this.cacheCanvas) {
      const cachedEdge = Math.max(this.cacheCanvas.width, this.cacheCanvas.height);
      const fullEdge = Math.min(PREVIEW_EDGE, longest);
      if (cachedEdge >= edge - 1 || cachedEdge >= fullEdge - 1) {
        return this.wrap(this.cacheCanvas, plan, seq, passScale, warnings, releaseNothing);
      }
      this.dropCache();
    }

    const frame: Frame = {
      req,
      signal,
      plan,
      edge,
      owned: new Map(),
      scope: { reserved: 0 },
      ledger: this.ledger,
      limits,
      scaled: null,
      sourceScale: 1,
      /* an export never draws a stage below what the later stages need;
         a preview follows its edge alone (its scale is reported) */
      needs: req.mode === "export" ? stageNeeds(plan, passScale) : plan.ops.map(() => 0),
      sel,
    };

    /* the worker client this render is using right now — the abort
       listener ends exactly this one */
    let activeClient: EnhanceClient | null = null;
    const onAbort = (): void => {
      activeClient?.cancel();
    };
    signal?.addEventListener("abort", onAbort);

    try {
      let current: HTMLCanvasElement | null = null;
      /* the scale of `current` relative to document space */
      let scale = 1;
      /* a stage's output replaces the last one — the old intermediate is
         released before the next stage allocates, not after */
      const replace = (next: HTMLCanvasElement, nextScale: number): void => {
        if (current && current !== next) releaseCanvas(frame, current);
        current = next;
        scale = nextScale;
      };

      for (const [index, op] of plan.ops.entries()) {
        throwIfAborted(signal); /* the stage boundary */
        const layer = doc.layers.find((l) => l.id === op.layerId)!;
        const need = frame.needs[index] ?? 0;
        if (layer.type === "transform") {
          const t: TransformParams = { rotation: layer.rotation, straightenDeg: 0, flipH: layer.flipH, flipV: layer.flipV };
          const outScale = Math.max(edgeScale(Math.max(op.outW, op.outH), frame.edge), need);
          const out = allocate(frame, op.outW * outScale, op.outH * outScale, "intermediate");
          drawTransformed(current ?? req.source, t, out.width, out.height, op.inW * outScale, op.inH * outScale, out);
          replace(out, outScale);
        } else if (layer.type === "crop") {
          const out = cropStage(frame, current, scale, op, layer, need);
          replace(out, outScaleOf(out, op, scale));
        } else if (layer.type === "tone" || layer.type === "retouch" || layer.type === "privacy") {
          if (!current) {
            current = materialize(frame, need);
            scale = frame.sourceScale;
          }
          current = inPlaceStage(frame, current, layer.type, layer);
        } else if (layer.type === "enhance") {
          /* the selection scopes the enhancement as well: the worker's
             output blends against the untouched pixels through the
             feathered mask — out = original x (1 - M) + enhanced x M.
             The untouched side is re-drawn HERE (the worker drew straight
             from the source when no earlier stage ran), at the output's
             own size so a scale 1 blend is exact. */
          const out = await this.enhance(frame, current, scale, op, layer, need, (c) => (activeClient = c));

          if (frame.sel?.mask) {
            const untouched = allocate(frame, out.width, out.height, "intermediate");
            const uctx = context(frame, untouched);
            uctx.drawImage(current ?? req.source, 0, 0, untouched.width, untouched.height);
            const preData = uctx.getImageData(0, 0, untouched.width, untouched.height);
            const octx = out.getContext("2d", { willReadFrequently: true });
            if (octx) {
              const post = octx.getImageData(0, 0, out.width, out.height);
              blendByMask(post.data, preData.data, maskValuesFor(frame, out.width, out.height, 0, 0));
              octx.putImageData(post, 0, 0);
            }
            releaseCanvas(frame, untouched);
          }
          replace(out, outScaleOf(out, op, scale));
        } else if (layer.type === "resize") {
          const outScale = Math.max(edgeScale(Math.max(op.outW, op.outH), frame.edge), need);
          const out = allocate(frame, op.outW * outScale, op.outH * outScale, "intermediate");
          const octx = context(frame, out);
          octx.imageSmoothingQuality = "high";
          octx.drawImage(current ?? req.source, 0, 0, out.width, out.height);
          replace(out, outScale);
        }
      }

      if (!current) {
        current = materialize(frame);
        scale = frame.sourceScale;
      }

      const finalCanvas = current;
      const entry = frame.owned.get(finalCanvas)!;
      entry.kept = true;
      const bytes = entry.bytes;

      /* a stage that came out smaller than this pass promised (the
         enhance pixel cap keeps a result under its target) is said out
         loud — an export is never silently reduced */
      if (req.mode === "export" && (passScale * plan.outputW - finalCanvas.width > 1 || passScale * plan.outputH - finalCanvas.height > 1)) {
        warnings.push(
          `Exported at ${Math.round((finalCanvas.width / Math.max(1, plan.outputW)) * 100)} % of the document's ${plan.outputW} × ${plan.outputH} size — a step of this edit needs more pixels than this device's budget holds.`,
        );
      }

      if (req.mode === "preview") {
        const stillCurrent = seq === this.seq;
        if (req.cacheKey && stillCurrent) {
          /* the cache owns it: reclassify the bytes, drop the previous cache */
          this.ledger.release(entry.kind, bytes);
          this.ledger.reserve("cache", bytes);
          this.dropCache();
          this.cacheCanvas = finalCanvas;
          this.cacheKey = req.cacheKey + selCacheKey;
          this.cacheBytes = bytes;
          return this.wrap(finalCanvas, plan, seq, passScale, warnings, releaseNothing);
        }
        /* superseded before it finished, or uncached: the caller copies
           the pixels and must call release() when done */
      }

      this.outstanding.set(finalCanvas, { bytes, kind: entry.kind });
      const release = (): void => {
        if (!this.outstanding.delete(finalCanvas)) return;
        finalCanvas.width = 0;
        finalCanvas.height = 0;
        this.ledger.release(entry.kind, bytes);
        frame.scope.reserved -= bytes;
        entry.freed = true;
      };
      return this.wrap(finalCanvas, plan, seq, passScale, warnings, release);
    } finally {
      signal?.removeEventListener("abort", onAbort);
      /* everything this render still owns — the scaled source, replaced
         intermediates, temporaries — and their ledger bytes */
      for (const [canvas, entry] of frame.owned) {
        if (entry.freed || entry.kept) continue;
        canvas.width = 0;
        canvas.height = 0;
        this.ledger.release(entry.kind, entry.bytes);
        frame.scope.reserved -= entry.bytes;
        entry.freed = true;
      }
    }
  }

  /**
   * the enhance stage: the real worker pipeline, its upscale and output
   * area bounded honestly by the stage's target scale:
   *   • the worker's own upscale (1×/2×/4×) is applied only up to the
   *     resolution the stage wants — never to inflate pixels the input
   *     does not carry (a 2× layer on a 6000 px photo still previews at
   *     the preview edge);
   *   • a result overshooting the target (a 3.3× request lands between
   *     the worker's 2× and 4×) is resampled down to the target — one
   *     honest resample instead of a fake extra step;
   *   • a result the pixel cap kept under the target is left as it is
   *     and the real scale is reported.
   * Each render runs on its own client so a cancellation can only ever
   * reach this render's job.
   */
  private async enhance(
    frame: Frame,
    current: HTMLCanvasElement | null,
    scale: number,
    op: PlanOp,
    layer: EnhanceLayer,
    need: number,
    register: (_client: EnhanceClient) => void,
  ): Promise<HTMLCanvasElement> {
    const input = current ?? materialize(frame, need);
    const inScale = current ? scale : frame.sourceScale;
    const settings = layer.settings;
    const maxOutputPixels = frame.req.mode === "preview" ? PREVIEW_ENHANCE_PIXELS : EXPORT_MAX_PIXELS;
    /* the output scale this stage aims for (document space) — never
       below what the rest of the plan needs */
    const target = Math.min(inScale, Math.max(edgeScale(Math.max(op.outW, op.outH), frame.edge), need));
    /* the upscale factor that takes the real input pixels to the target */
    const needed = (op.outW * target) / Math.max(1, input.width);
    /* the worker can only upscale 1×/2×/4×: the nearest of the three
       (geometrically) to what the stage needs */
    const workerScale: Scale = needed < Math.SQRT2 ? 1 : needed < 2 * Math.SQRT2 ? 2 : 4;
    /* the pixel cap: applied by shrinking the INPUT before the run, so
       the worker never builds an oversized result */
    const predicted = input.width * input.height * workerScale * workerScale;
    const down = predicted > maxOutputPixels ? Math.sqrt(maxOutputPixels / predicted) : 1;
    let work = input;
    if (down < 1) {
      work = allocate(frame, input.width * down, input.height * down, "intermediate");
      const wctx = context(frame, work);
      wctx.imageSmoothingQuality = "high";
      wctx.drawImage(input, 0, 0, work.width, work.height);
    }
    /* the result and its ImageData copy must pass the budget BEFORE the
       worker spends the time building them */
    const resultW = work.width * workerScale;
    const resultH = work.height * workerScale;
    const resultBytes = estimateRgbaBytes(resultW, resultH);
    admitRenderBytes("working", resultBytes * 2, frame.ledger, frame.limits, frame.scope, { width: resultW, height: resultH });
    frame.scope.reserved -= resultBytes * 2;
    frame.ledger.release("working", resultBytes * 2);

    const client = this.idleClients.pop() ?? new EnhanceClient();
    register(client);
    let inputBytes = 0;
    try {
      inputBytes = reserveBuffer(frame, work.width, work.height);
      const imageData = context(frame, work).getImageData(0, 0, work.width, work.height);
      /* client.run copies the pixels synchronously, then transfers the copy */
      const pending = client.run(
        { data: imageData.data, width: work.width, height: work.height },
        { ...settings, scale: workerScale },
      );
      releaseBuffer(frame, inputBytes);
      inputBytes = 0;
      const result = await pending;
      throwIfAborted(frame.signal);
      let out: HTMLCanvasElement;
      const outBytes = reserveBuffer(frame, result.width, result.height);
      try {
        out = allocate(frame, result.width, result.height, "intermediate");
        const octx = context(frame, out);
        const outData = octx.createImageData(result.width, result.height);
        outData.data.set(result.data);
        octx.putImageData(outData, 0, 0);
      } finally {
        releaseBuffer(frame, outBytes);
      }
      if (work !== input) releaseCanvas(frame, work);
      /* overshoot: bring the result down to the stage's target size */
      const targetW = Math.round(op.outW * target);
      const targetH = Math.round(op.outH * target);
      if (out.width > targetW + 1 && out.height > targetH + 1) {
        const fitted = allocate(frame, targetW, targetH, "intermediate");
        const fctx = context(frame, fitted);
        fctx.imageSmoothingQuality = "high";
        fctx.drawImage(out, 0, 0, fitted.width, fitted.height);
        releaseCanvas(frame, out);
        out = fitted;
      }
      return out;
    } catch (err) {
      /* a failure while the job is still queued must not leave it running */
      if (client.busy) client.cancel();
      throw err;
    } finally {
      if (inputBytes) releaseBuffer(frame, inputBytes);
      /* a terminated client recreates its worker lazily — safe to recycle */
      if (this.idleClients.length < 2) this.idleClients.push(client);
      else client.dispose();
    }
  }

  private wrap(
    canvas: HTMLCanvasElement,
    plan: RenderPlan,
    seq: number,
    passScale: number,
    warnings: string[],
    release: () => void,
  ): RenderOutput {
    /* the scale the pixels really carry, relative to the document's output */
    const rendered = plan.outputW >= 1 ? canvas.width / plan.outputW : 1;
    return { canvas, seq, outputW: plan.outputW, outputH: plan.outputH, passScale: Math.min(passScale, rendered), warnings, release };
  }

  /** forget the preview cache — a document was replaced, closed or changed under it */
  dropCache(): void {
    const canvas = this.cacheCanvas;
    const bytes = this.cacheBytes;
    this.cacheCanvas = null;
    this.cacheKey = null;
    this.cacheBytes = 0;
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
      this.ledger.release("cache", bytes);
    }
  }

  /**
   * a full-size copy of a render on an opaque matte — the DEFINED
   * background of every JPEG export (v1.16.0, task 6). Browsers flatten
   * transparent pixels to BLACK when a canvas is encoded as JPEG; the
   * preview shows them over a light checkerboard, so the file would not
   * match the screen. White is the one background the whole studio
   * agrees on. The copy is gated by the session budget like every other
   * buffer and must be returned with releaseMatte().
   */
  matte(canvas: HTMLCanvasElement, color: string): HTMLCanvasElement {
    const bytes = estimateRgbaBytes(canvas.width, canvas.height);
    const limits = this.limits();
    if (this.ledger.total() + bytes > limits.sessionBytes) {
      throw new MemoryBudgetError("session", TOO_LARGE_EDITING_MESSAGE, bytes, limits.sessionBytes, {
        width: canvas.width,
        height: canvas.height,
      });
    }
    this.ledger.reserve("export", bytes);
    const out = document.createElement("canvas");
    out.width = canvas.width;
    out.height = canvas.height;
    const ctx = out.getContext("2d");
    if (!ctx) {
      this.ledger.release("export", bytes);
      throw new Error("canvas-unsupported");
    }
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(canvas, 0, 0);
    this.mattes.set(out, bytes);
    return out;
  }

  /** give a matte canvas back — safe to call twice */
  releaseMatte(canvas: HTMLCanvasElement | null): void {
    if (!canvas) return;
    const bytes = this.mattes.get(canvas);
    if (bytes === undefined) return;
    this.mattes.delete(canvas);
    canvas.width = 0;
    canvas.height = 0;
    this.ledger.release("export", bytes);
  }

  /**
   * release what nobody is using: the preview cache and the idle worker
   * clients. Outputs and mattes still in a caller's hands — an export the
   * person asked for — stay alive until that caller releases them, so a
   * close or a route change during an export never zeroes the pixels it
   * is encoding (v1.16.0, task 2).
   */
  dispose(): void {
    this.dropCache();
    for (const client of this.idleClients) client.dispose();
    this.idleClients = [];
  }

  /** full teardown: everything, including pixels a caller still holds */
  disposeForced(): void {
    this.dispose();
    for (const canvas of this.mattes.keys()) this.releaseMatte(canvas);
    for (const [canvas, entry] of [...this.outstanding]) {
      canvas.width = 0;
      canvas.height = 0;
      this.ledger.release(entry.kind, entry.bytes);
      this.outstanding.delete(canvas);
    }
  }
}
