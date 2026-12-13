import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

const root = new URL("../../", import.meta.url);
const autoSrc = readFileSync(new URL("public/enhance-auto.js", root), "utf8");
const workerSrc = readFileSync(new URL("public/enhance-worker.js", root), "utf8");

/* v1.16.0 — the sandbox worker for the auto engine suites: loads the
 * REAL /enhance-worker.js and /enhance-auto.js into a vm context with a fake
 * `self`, plus synthetic test photos and statistics. Used by
 * scripts/test-auto-engine.ts and by ad-hoc diagnostics. */
/* ---- the sandbox worker ------------------------------------------------ */
export interface Img {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}
export interface Analysis {
  mean: number;
  median: number;
  p005: number;
  p995: number;
  noise: number;
  wb: [number, number, number];
  wbConf: number;
  ev: number;
  rec: Record<string, number>;
}
export interface Done {
  type: "done" | "error" | "analyzed";
  width: number;
  height: number;
  data: ArrayBuffer;
  analysis: Analysis | null;
  metrics: unknown;
  message?: string;
}

const posted: Record<string, unknown>[] = [];
const sandbox: Record<string, unknown> = {
  console,
  Math,
  Date,
  JSON,
  Error,
  ArrayBuffer,
  Uint8Array,
  Uint8ClampedArray,
  Uint16Array,
  Uint32Array,
  Int8Array,
  Int16Array,
  Int32Array,
  Float32Array,
  Float64Array,
  setTimeout,
  clearTimeout,
  performance: { now: () => 0 },
};
export const ctx = createContext(sandbox);
sandbox.self = sandbox;
sandbox.postMessage = (msg: Record<string, unknown>) => {
  posted.push(msg);
};
sandbox.importScripts = (name: string) => {
  if (/enhance-auto/.test(name)) runInContext(autoSrc, ctx);
};
runInContext(workerSrc, ctx);
const onMessage = sandbox.onmessage as (_e: { data: unknown }) => void;

let seq = 0;
/** the client always posts a copy of the pixels; the worker paints in place */
export function send(message: Record<string, unknown>): Done {
  seq += 1;
  posted.length = 0;
  const m = { ...message } as Record<string, unknown> & { image?: Img };
  if (m.image) m.image = { data: new Uint8ClampedArray(m.image.data), width: m.image.width, height: m.image.height };
  onMessage({ data: { ...m, id: seq } });
  const final = posted.find((x) => x.type === "done" || x.type === "analyzed" || x.type === "error");
  if (!final) throw new Error("the worker did not answer");
  return final as unknown as Done;
}
export const AUTO_KEYS = ["light", "contrast", "color", "vibrance", "dehaze", "sharpness", "denoise"];
export const zeroAuto = Object.fromEntries(AUTO_KEYS.map((k) => [k, 0])) as Record<string, number>;
export const LEGACY = { scale: 1, denoise: 0, sharpen: 0, clarity: 0, brightness: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, autoLevels: false };
export const analyse = (img: Img): Analysis => send({ type: "analyze", image: img }).analysis as Analysis;
export const enhance = (img: Img, auto: Record<string, unknown> | null = null, advanced: Record<string, unknown> | null = null, legacy: Record<string, unknown> = {}): Img & { analysis: Analysis | null } => {
  const done = send({ type: "enhance", image: img, settings: { ...LEGACY, ...legacy, auto, advanced } });
  if (done.type !== "done") throw new Error(`the worker failed: ${done.message}`);
  return { data: new Uint8ClampedArray(done.data), width: done.width, height: done.height, analysis: done.analysis as Analysis | null };
};

/* ---- synthetic photos --------------------------------------------------- */
export const W = 192;
export const H = 128;
export function rand(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

/** a little landscape: a mild sky, a warm-grey ground with a dark tree
    block, a grey card, a red and a green patch, fine texture; then an
    exposure (stops), a colour cast (channel gains), haze (a blend into
    bright air) and grain (sigma in levels) applied */
export function synth(o: { ev?: number; cast?: [number, number, number]; haze?: number; noise?: number; flat?: number; tex?: number; neutral?: boolean; chromaNoise?: number } = {}): Img {
  const r = rand(7);
  const data = new Uint8ClampedArray(W * H * 4);
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const srgb = (l: number) => (l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055);
  const cast = o.cast ?? [1, 1, 1];
  const gain = Math.pow(2, -(o.ev ?? 0));
  const haze = o.haze ?? 0;
  const texAmp = (o.tex ?? 3) * 2;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      let rgb: [number, number, number];
      if (o.flat !== undefined) {
        rgb = [o.flat, o.flat, o.flat];
      } else {
        const tex = (r() - 0.5) * texAmp;
        // `neutral`: the same scene in greys with only small colour patches,
        // so a cast is measurable in the raw channel means
        const colourBox = o.neutral ? 35 : 50;
        const greenR = o.neutral ? 8 : 20;
        let base: [number, number, number] = y < H * 0.45 ? [128 + (50 * y) / (H * 0.45), 150, 190] : [92, 86, 72];
        if (y >= H * 0.45) base = base.map((v) => v + (24 * (y - H * 0.45)) / (H * 0.55)) as [number, number, number];
        if (o.neutral) base = [base[0]!, base[0]!, base[0]!];
        if (x >= 100 && x <= 118 && y >= 30 && y <= 57) base = o.neutral ? [18, 18, 18] : [18, 20, 16];
        if (x >= 130 && x <= 170 && y >= 60 && y <= 110) base = [128, 128, 128];
        if (x >= 20 && x <= colourBox && y >= 20 && y <= colourBox) base = [190, 50, 45];
        if (Math.hypot(x - 75, y - 92) < greenR) base = [40, 120, 55];
        rgb = base.map((v) => Math.max(0, Math.min(255, v + tex))) as [number, number, number];
      }
      const i = (y * W + x) * 4;
      for (let c = 0; c < 3; c += 1) {
        const l = lin(rgb[c]! / 255) * gain * cast[c]!;
        let v = srgb(Math.min(1, l)) * 255;
        v = v * (1 - haze) + [232, 236, 241][c]! * haze;
        if (o.noise) {
          let g = 0;
          for (let k = 0; k < 6; k += 1) g += r();
          v += (g - 3) * o.noise;
        }
        // colour speckle: a different grain on every channel
        if (o.chromaNoise) {
          let gc = 0;
          for (let k = 0; k < 6; k += 1) gc += r();
          v += (gc - 3) * o.chromaNoise;
        }
        data[i + c] = Math.max(0, Math.min(255, v));
      }
      data[i + 3] = 255;
    }
  }
  return { data, width: W, height: H };
}

/* ---- statistics ---------------------------------------------------------- */
export const luma = (d: Uint8ClampedArray, i: number) => 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;
export function stats(img: Img) {
  const n = img.width * img.height;
  let sum = 0;
  let sumSq = 0;
  let sat = 0;
  let cr = 0;
  let cg = 0;
  let cb = 0;
  const lum: number[] = [];
  for (let p = 0; p < n * 4; p += 4) {
    const l = luma(img.data, p);
    sum += l;
    sumSq += l * l;
    lum.push(l);
    const rr = img.data[p]!;
    const g = img.data[p + 1]!;
    const b = img.data[p + 2]!;
    const mx = Math.max(rr, g, b);
    cr += rr;
    cg += g;
    cb += b;
    if (mx > 0) sat += (mx - Math.min(rr, g, b)) / mx;
  }
  lum.sort((a, b) => a - b);
  const q = (f: number) => lum[Math.min(n - 1, Math.floor(f * n))]!;
  return {
    mean: sum / n,
    std: Math.sqrt(Math.max(0, sumSq / n - (sum / n) ** 2)),
    p005: q(0.005),
    p05: q(0.05),
    p50: q(0.5),
    p95: q(0.95),
    p995: q(0.995),
    sat: sat / n,
    channels: [cr / n, cg / n, cb / n] as [number, number, number],
  };
}
/** mean squared channel gap — 0 for a greyscale picture */
export function chroma(img: Img): number {
  const n = img.width * img.height;
  let acc = 0;
  for (let p = 0; p < n * 4; p += 4) {
    const m = (img.data[p]! + img.data[p + 1]! + img.data[p + 2]!) / 3;
    for (let c = 0; c < 3; c += 1) acc += (img.data[p + c]! - m) ** 2;
  }
  return acc / n;
}
/** standard deviation on a rect of the frame (grain) */
export function grainStd(img: Img, x0: number, y0: number, x1: number, y1: number): number {
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const l = luma(img.data, (y * img.width + x) * 4);
      sum += l;
      sumSq += l * l;
      n += 1;
    }
  }
  return Math.sqrt(Math.max(0, sumSq / n - (sum / n) ** 2));
}
/** the mean luma of the grey card, as linear light (exposure is stops) */
export function cardLinear(img: Img): number {
  let acc = 0;
  let n = 0;
  for (let y = 62; y < 109; y += 1) {
    for (let x = 132; x < 169; x += 1) {
      const c = luma(img.data, (y * img.width + x) * 4) / 255;
      acc += c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      n += 1;
    }
  }
  return acc / n;
}
/** the biggest step between neighbours across the grey card's left edge */
export function edgeStep(img: Img): number {
  let best = 0;
  for (let y = 66; y < 106; y += 3) {
    for (let x = 126; x <= 133; x += 1) {
      best = Math.max(best, Math.abs(luma(img.data, (y * img.width + x + 1) * 4) - luma(img.data, (y * img.width + x) * 4)));
    }
  }
  return best;
}
export const sameBytes = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
};

