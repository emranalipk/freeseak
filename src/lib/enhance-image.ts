/*
 * FreeSeak — the enhance engine: presets, auto-tune analysis, the
 * non-destructive geometry ops and the worker client.
 *
 * v1.12.0 (Image Studio R3, Phase 1): the decode/canvas primitives moved
 * to the platform pipeline (src/lib/image-pipeline.ts) — the engine had
 * duplicated them AND imported its HEIC fallback from the UI layer
 * (@/components/tools/image-utils), an inverted seam. The engine now
 * imports the pipeline like every other consumer and keeps only the
 * domain logic: what enhancement MEANS, not how images decode.
 */

import { decodeFile, drawImageData, scaleImageData, type OutputMime } from './image-pipeline';

export type Scale = 1 | 1.5 | 2 | 3 | 4;

/* ------------------------------------------------------------------ */
/* v1.16.0 Image Studio: the smart auto stage and the advanced set     */
/* ------------------------------------------------------------------ */

/** the seven auto effects, each with a 0 - 100 strength */
export const AUTO_EFFECT_KEYS = ['light', 'contrast', 'color', 'vibrance', 'dehaze', 'sharpness', 'denoise'] as const;
export type AutoEffectKey = (typeof AUTO_EFFECT_KEYS)[number];
export type AutoStrengths = Record<AutoEffectKey, number>;

export const LOOK_STYLES = ['none', 'vivid', 'warm', 'cool', 'vintage', 'dramatic', 'mono'] as const;
export type LookStyle = (typeof LOOK_STYLES)[number];

export interface EnhanceLook {
  style: LookStyle;
  /** 0 - 100 */
  amount: number;
}

/**
 * `fix` (0 - 100) takes the engine's own recommendation for every effect
 * at that strength; the single values are manual overrides on top of it.
 */
export interface AutoEnhance extends Partial<AutoStrengths> {
  fix?: number;
  look?: EnhanceLook;
}

export const MIX_KEYS = ['reds', 'oranges', 'yellows', 'greens', 'aquas', 'blues', 'purples', 'magentas'] as const;
export type MixKey = (typeof MIX_KEYS)[number];

export interface MixEntry {
  /** -100 - 100, a third of a degree per point */
  hue: number;
  /** -100 - 100 */
  sat: number;
  /** -100 - 100 */
  lum: number;
}

export interface AdvancedEnhance {
  exposure: number;
  contrast: number;
  highlights: number;
  shadows: number;
  whites: number;
  blacks: number;
  temperature: number;
  tint: number;
  vibrance: number;
  saturation: number;
  hue: number;
  dehaze: number;
  texture: number;
  clarity: number;
  sharpenAmount: number;
  sharpenRadius: number;
  colorNoise: number;
  vignette: number;
  vignetteMid: number;
  grain: number;
  /** v1.16.13b: grain speck size in pixels (1 = fine film grain) */
  grainSize: number;
  splitHighlightsHue: number;
  splitHighlightsSat: number;
  splitShadowsHue: number;
  splitShadowsSat: number;
  splitBalance: number;
  colorMix: Partial<Record<MixKey, MixEntry>>;
  monoAmount: number;
  monoMix: Partial<Record<MixKey, number>>;
  monoTintHue: number;
  monoTintSat: number;
}

export const ADVANCED_DEFAULTS: AdvancedEnhance = {
  exposure: 0, contrast: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0,
  temperature: 0, tint: 0, vibrance: 0, saturation: 0, hue: 0, dehaze: 0,
  texture: 0, clarity: 0, sharpenAmount: 0, sharpenRadius: 1, colorNoise: 0,
  vignette: 0, vignetteMid: 50, grain: 0, grainSize: 1,
  splitHighlightsHue: 45, splitHighlightsSat: 0, splitShadowsHue: 215, splitShadowsSat: 0, splitBalance: 0,
  colorMix: {}, monoAmount: 0, monoMix: {}, monoTintHue: 40, monoTintSat: 0,
};

/** slider ranges of the advanced set — shared by the panel and validation */
export type AdvancedRangeKey = Exclude<keyof AdvancedEnhance, 'colorMix' | 'monoMix'>;
export const ADVANCED_RANGES: Record<AdvancedRangeKey, readonly [number, number]> = {
  exposure: [-100, 100], contrast: [-100, 100],
  highlights: [-100, 100], shadows: [-100, 100], whites: [-100, 100], blacks: [-100, 100],
  temperature: [-100, 100], tint: [-100, 100],
  vibrance: [-100, 100], saturation: [-100, 100], hue: [-150, 150],
  dehaze: [-100, 100], texture: [-100, 100], clarity: [-100, 100],
  sharpenAmount: [0, 100], sharpenRadius: [0.3, 3], colorNoise: [0, 100],
  vignette: [-100, 100], vignetteMid: [0, 100], grain: [0, 100], grainSize: [1, 4],
  splitHighlightsHue: [0, 360], splitHighlightsSat: [0, 100],
  splitShadowsHue: [0, 360], splitShadowsSat: [0, 100], splitBalance: [-100, 100],
  monoAmount: [0, 100], monoTintHue: [0, 360], monoTintSat: [0, 100],
};
export const MIX_RANGES = { hue: [-100, 100], sat: [-100, 100], lum: [-100, 100] } as const;

/** the engine's recommended 0 - 100 strength for every auto effect */
export type EnhanceRecommendation = AutoStrengths;

/** what the engine measured, as the UI reads it */
export interface EnhanceAnalysis {
  mean: number;
  median: number;
  p005: number;
  p995: number;
  range: number;
  satMean: number;
  satNeutral: number;
  skinFrac: number;
  haze: number;
  hazeScore: number;
  noise: number;
  /** the blur width of a typical edge, in pixels */
  blur: number;
  soft: number;
  /** white balance gains [R, G, B] that would neutralise a cast */
  wb: [number, number, number];
  wbConf: number;
  neutralFrac: number;
  /** the exposure the picture wants, in stops */
  ev: number;
  stretch: number;
  rec: EnhanceRecommendation;
}

export interface EnhanceSettings {
  scale: Scale;
  /** 0 - 100 */
  denoise: number;
  /** 0 - 100 */
  sharpen: number;
  /** 0 - 100 (local contrast) */
  clarity: number;
  /** -50 - 50 */
  brightness: number;
  /** -50 - 50 */
  contrast: number;
  /** -50 - 50 */
  saturation: number;
  /** -50 - 50, + = warmer */
  temperature: number;
  /** -50 - 50, + = magenta, - = green */
  tint: number;
  autoLevels: boolean;
  /** v1.16.0: Image Studio only; the standalone Enhance tool sends neither */
  auto?: AutoEnhance | null;
  advanced?: AdvancedEnhance | null;
}

export const PRESETS: Record<'auto' | 'photo' | 'portrait' | 'text', EnhanceSettings> = {
  auto: {
    scale: 1, denoise: 20, sharpen: 45, clarity: 10, brightness: 3, contrast: 10,
    saturation: 10, temperature: 0, tint: 0, autoLevels: true,
  },
  photo: {
    scale: 1, denoise: 30, sharpen: 55, clarity: 14, brightness: 2, contrast: 12,
    saturation: 14, temperature: 0, tint: 0, autoLevels: true,
  },
  portrait: {
    scale: 1, denoise: 45, sharpen: 28, clarity: 6, brightness: 4, contrast: 6,
    saturation: 8, temperature: 4, tint: 0, autoLevels: true,
  },
  text: {
    scale: 1, denoise: 8, sharpen: 85, clarity: 18, brightness: 6, contrast: 25,
    saturation: -25, temperature: 0, tint: 0, autoLevels: false,
  },
};

export const PREVIEW_MAX_DIM = 1000;
export const FULL_MAX_PIXELS = 16_000_000;
export const MAX_OUTPUT_PIXELS = 25_000_000;
export const MAX_FILE_BYTES = 30 * 1024 * 1024;

export type PresetKey = keyof typeof PRESETS | 'custom';
export type OutputFormat = 'jpeg' | 'png' | 'webp';

export const FORMAT_META: Record<OutputFormat, { mime: OutputMime; ext: string; lossy: boolean }> = {
  jpeg: { mime: 'image/jpeg', ext: 'jpg', lossy: true },
  png: { mime: 'image/png', ext: 'png', lossy: false },
  webp: { mime: 'image/webp', ext: 'webp', lossy: true },
};

function clampNum(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

/* ------------------------------------------------------------------ */
/* Image analysis -> automatic settings ("Scan & Auto-tune")           */
/* ------------------------------------------------------------------ */

export interface ImageMetrics {
  meanLum: number;
  p1: number;
  p99: number;
  lapVar: number;
  noise: number;
  satMean: number;
  avgR: number;
  avgG: number;
  avgB: number;
}

export function autoSettingsFromMetrics(m: ImageMetrics): Partial<EnhanceSettings> {
  const brightness = clampNum(Math.round((118 - m.meanLum) * 0.25), -25, 30);
  const range = m.p99 - m.p1;
  const contrast = clampNum(Math.round((195 - range) * 0.18), 0, 30);
  const denoise = clampNum(Math.round((m.noise - 2.2) * 9), 0, 70);
  const blurScore = Math.log10(Math.max(1, m.lapVar)); // ~0 (very blurry) .. 3 (very sharp)
  const sharpen = clampNum(Math.round(32 + (1.55 - blurScore) * 26), 18, 92);
  const saturation = clampNum(Math.round((0.34 - m.satMean) * 95), -10, 28);
  const temperature = clampNum(Math.round((m.avgB - m.avgR) * 0.45), -30, 30);
  const tint = clampNum(Math.round((m.avgG - (m.avgR + m.avgB) / 2) * -0.45), -25, 25);
  const clarity = blurScore < 1.9 ? 14 : 8;
  return { brightness, contrast, denoise, sharpen, saturation, temperature, tint, clarity, autoLevels: true };
}

/* ------------------------------------------------------------------ */
/* Rotation / flipping                                                 */
/* ------------------------------------------------------------------ */

/** dir: 1 = 90° clockwise, -1 = 90° counter-clockwise */
export function rotateImageData(data: ImageData, dir: 1 | -1): ImageData {
  const { width: w, height: h } = data;
  const src = data.data;
  const out = new ImageData(h, w);
  const dst = out.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      let di: number;
      /* v1.10.0 fix: dir=1 is clockwise — the top row becomes the RIGHT
         column. The old dir=1 mapping was counter-clockwise despite this
         docstring, so the "Rotate right" button turned the image left. */
      if (dir === 1) di = (x * h + (h - 1 - y)) * 4;
      else di = ((w - 1 - x) * h + y) * 4;
      dst[di] = src[si];
      dst[di + 1] = src[si + 1];
      dst[di + 2] = src[si + 2];
      dst[di + 3] = src[si + 3];
    }
  }
  return out;
}

export function flipImageData(data: ImageData): ImageData {
  const { width: w, height: h } = data;
  const out = new ImageData(w, h);
  const dst = out.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      const di = (y * w + (w - 1 - x)) * 4;
      dst[di] = data.data[si];
      dst[di + 1] = data.data[si + 1];
      dst[di + 2] = data.data[si + 2];
      dst[di + 3] = data.data[si + 3];
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Geometry history (v1.10.0, Image Studio R1) — non-destructive       */
/* rotate/flip with undo/redo.                                         */
/* ------------------------------------------------------------------ */

export type GeometryOp = { kind: "rotate"; dir: 1 | -1 } | { kind: "flip" };

/** one lossless geometry step (rotate 90° or horizontal flip) */
export function applyGeometryOp(data: ImageData, op: GeometryOp): ImageData {
  if (op.kind === "flip") return flipImageData(data);
  return rotateImageData(data, op.dir);
}

/**
 * replay a stack of geometry ops on the pristine pixels. The caller
 * keeps the untouched load and re-derives the current image on every
 * undo/redo, so history navigation can never accumulate resampling
 * loss — rotations and flips are pure pixel permutations and stay exact
 * no matter how many steps are stacked.
 */
export function applyGeometryStack(data: ImageData, ops: GeometryOp[]): ImageData {
  let out = data;
  for (const op of ops) out = applyGeometryOp(out, op);
  return out;
}

/* ------------------------------------------------------------------ */
/* Preparation pipeline                                                */
/* ------------------------------------------------------------------ */

export interface PreparedImage {
  name: string;
  fileBytes: number;
  origW: number;
  origH: number;
  /** Processing base: original, or downscaled if above FULL_MAX_PIXELS */
  fullData: ImageData;
  /** Small copy used for live preview */
  previewData: ImageData;
  srcUrl: string;
  downscaled: boolean;
}

export async function prepareImage(file: File): Promise<PreparedImage> {
  const { bitmap, width, height } = await decodeFile(file);
  try {
    const fullPx = width * height;
    let fw = width;
    let fh = height;
    const downscaled = fullPx > FULL_MAX_PIXELS;
    if (downscaled) {
      const s = Math.sqrt(FULL_MAX_PIXELS / fullPx);
      fw = Math.max(1, Math.round(width * s));
      fh = Math.max(1, Math.round(height * s));
    }
    const fullData = drawImageData(bitmap, fw, fh);
    const previewData = scaleImageData(fullData, PREVIEW_MAX_DIM);
    return {
      name: file.name || 'image',
      fileBytes: file.size,
      origW: width,
      origH: height,
      fullData,
      previewData,
      srcUrl: URL.createObjectURL(file),
      downscaled,
    };
  } finally {
    if ('close' in bitmap && typeof bitmap.close === 'function') bitmap.close();
  }
}

/* ------------------------------------------------------------------ */
/* Worker client                                                       */
/* ------------------------------------------------------------------ */

export interface WorkerImage {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface EnhanceResult {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  ms: number;
  /** present when the settings carried `auto` or `advanced` */
  analysis: EnhanceAnalysis | null;
}

export interface AnalyzeResult {
  metrics: ImageMetrics;
  analysis: EnhanceAnalysis | null;
}

/** the error a cancelled job rejects with (`err.name === 'AbortError'`) */
export function isAbort(err: unknown): boolean {
  return !!err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError';
}

type Pending = {
  resolve: (_r: EnhanceResult) => void;
  reject: (_e: Error) => void;
  onProgress?: (_stage: string) => void;
};

type AnalyzePending = {
  resolve: (_m: AnalyzeResult) => void;
  reject: (_e: Error) => void;
};

type WorkerInMsg =
  | { type: 'progress'; id: number; stage: string }
  | { type: 'done'; id: number; width: number; height: number; data: ArrayBuffer; ms: number; analysis?: EnhanceAnalysis | null }
  | { type: 'analyzed'; id: number; metrics: ImageMetrics; analysis?: EnhanceAnalysis | null }
  | { type: 'error'; id: number; code?: string; message: string };

function abortError() {
  const err = new Error('Cancelled') as Error & { name: string };
  err.name = 'AbortError';
  return err;
}

export class EnhanceClient {
  private worker: Worker | null = null;
  private seq = 0;
  private pending = new Map<number, Pending>();
  private analyzePending = new Map<number, AnalyzePending>();

  private ensure(): Worker {
    if (this.worker) return this.worker;
    const w = new Worker('/enhance-worker.js');
    w.onmessage = (ev: MessageEvent<WorkerInMsg>) => {
      const msg = ev.data;
      const entry = this.pending.get(msg.id);
      const aEntry = this.analyzePending.get(msg.id);
      if (!entry && !aEntry) return;
      if (msg.type === 'progress') {
        entry?.onProgress?.(msg.stage);
      } else if (msg.type === 'done') {
        this.pending.delete(msg.id);
        entry?.resolve({ data: new Uint8ClampedArray(msg.data), width: msg.width, height: msg.height, ms: msg.ms, analysis: msg.analysis ?? null });
      } else if (msg.type === 'analyzed') {
        this.analyzePending.delete(msg.id);
        aEntry?.resolve({ metrics: msg.metrics, analysis: msg.analysis ?? null });
      } else {
        this.pending.delete(msg.id);
        this.analyzePending.delete(msg.id);
        const err = new Error(msg.message);
        entry?.reject(err);
        aEntry?.reject(err);
      }
    };
    w.onerror = () => {
      const err = new Error('The enhancement engine failed to start. Please reload the page.');
      this.pending.forEach((p) => p.reject(err));
      this.analyzePending.forEach((p) => p.reject(err));
      this.pending.clear();
      this.analyzePending.clear();
    };
    this.worker = w;
    return w;
  }

  run(image: WorkerImage, settings: EnhanceSettings, onProgress?: (_stage: string) => void): Promise<EnhanceResult> {
    const worker = this.ensure();
    const id = ++this.seq;
    const copy = new Uint8ClampedArray(image.data);
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, onProgress });
      worker.postMessage(
        { type: 'enhance', id, image: { data: copy, width: image.width, height: image.height }, settings },
        [copy.buffer]
      );
    });
  }

  private requestAnalyze(image: WorkerImage): Promise<AnalyzeResult> {
    const worker = this.ensure();
    const id = ++this.seq;
    const copy = new Uint8ClampedArray(image.data);
    return new Promise((resolve, reject) => {
      this.analyzePending.set(id, { resolve, reject });
      worker.postMessage(
        { type: 'analyze', id, image: { data: copy, width: image.width, height: image.height } },
        [copy.buffer]
      );
    });
  }

  /** legacy metrics, read by the standalone Enhance tool's "Scan & Auto-tune" */
  analyze(image: WorkerImage): Promise<ImageMetrics> {
    return this.requestAnalyze(image).then((r) => r.metrics);
  }

  /** v1.16.0: the smart engine's measurements and recommendations */
  inspect(image: WorkerImage): Promise<EnhanceAnalysis | null> {
    return this.requestAnalyze(image).then((r) => r.analysis);
  }

  /**
   * v1.16.0: stop the running job. A worker cannot take a message while it
   * computes, so the only real cancel is to end it; every pending job
   * rejects with an AbortError and the next run starts a fresh worker.
   */
  cancel(): boolean {
    const busy = this.pending.size > 0 || this.analyzePending.size > 0;
    if (!busy) return false;
    const err = abortError();
    this.pending.forEach((p) => p.reject(err));
    this.analyzePending.forEach((p) => p.reject(err));
    this.dispose();
    return true;
  }

  get busy(): boolean {
    return this.pending.size > 0 || this.analyzePending.size > 0;
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    this.pending.clear();
    this.analyzePending.clear();
  }
}
