/**
 * FreeSeak — the tone engine (v1.15.01, wave V1.16).
 *
 * Levels, curves and histograms as ONE pure module: no React, no canvas,
 * no DOM — the studio's Tone layer, the standalone Curves & Levels tool
 * and the bun property tests all evaluate the same maths.
 *
 * LUT model (the classic 256-entry look-up table):
 *   - levels: in-black → in-white range, gamma between them, remapped to
 *     out-black…out-white. One LUT applied identically to R, G and B.
 *   - curve: monotone-cubic interpolation through the editor's control
 *     points (Fritsch–Carlson tangents — the curve never overshoots into
 *     an inversion, which a plain Catmull-Rom spline can do). A master
 *     curve applies to every channel first, then the per-channel curve.
 *   - composition is lut-out = channelLut[masterLut[v]] — a single table
 *     lookup per channel per pixel, so the preview stays interactive.
 *
 * The histogram is computed from the SAME pixel buffer the render engine
 * hands over — the panel's graph is the honest picture of the preview.
 */

/** a curve control point, normalized to the 0..1 square (x: input, y: output) */
export interface CurvePoint {
  x: number;
  y: number;
}

/** classic levels: in range, gamma, out range (all 0-255 except gamma) */
export interface ToneLevels {
  inBlack: number;
  inGamma: number;
  inWhite: number;
  outBlack: number;
  outWhite: number;
}

/** the four curves the editor drives — empty array means "identity" */
export interface ToneCurveSet {
  master: CurvePoint[];
  r: CurvePoint[];
  g: CurvePoint[];
  b: CurvePoint[];
}

export type ToneMode = "levels" | "curve";

export interface ToneSettings {
  mode: ToneMode;
  levels: ToneLevels;
  curve: ToneCurveSet;
}

export const DEFAULT_TONE_LEVELS: ToneLevels = {
  inBlack: 0,
  inGamma: 1,
  inWhite: 255,
  outBlack: 0,
  outWhite: 255,
};

export const DEFAULT_TONE_CURVES: ToneCurveSet = {
  master: [],
  r: [],
  g: [],
  b: [],
};

export const DEFAULT_TONE_SETTINGS: ToneSettings = {
  mode: "levels",
  levels: DEFAULT_TONE_LEVELS,
  curve: DEFAULT_TONE_CURVES,
};

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp255 = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v);

/** a settings object that would change nothing — the engine skips work */
export function isNeutralTone(s: ToneSettings): boolean {
  const l = s.levels;
  const levelsNeutral =
    l.inBlack === 0 && l.inWhite === 255 && l.outBlack === 0 && l.outWhite === 255 &&
    (Math.abs(l.inGamma - 1) < 1e-9);
  const curvesNeutral =
    s.curve.master.length === 0 && s.curve.r.length === 0 &&
    s.curve.g.length === 0 && s.curve.b.length === 0;
  return levelsNeutral && curvesNeutral;
}

/* ---- the levels LUT ------------------------------------------------- */

export function buildLevelsLut(l: ToneLevels): Uint8Array {
  const lut = new Uint8Array(256);
  const lo = clamp255(Math.min(l.inBlack, l.inWhite));
  const hi = clamp255(Math.max(l.inBlack, l.inWhite));
  const span = Math.max(1, hi - lo);
  const gamma = l.inGamma > 0 ? l.inGamma : 1;
  const outLo = clamp255(Math.min(l.outBlack, l.outWhite));
  const outHi = clamp255(Math.max(l.outBlack, l.outWhite));
  const outSpan = outHi - outLo;
  for (let v = 0; v < 256; v += 1) {
    const t = clamp01((v - lo) / span);
    const shaped = Math.pow(t, 1 / gamma);
    lut[v] = clamp255(Math.round(outLo + shaped * outSpan));
  }
  return lut;
}

/* ---- the curve LUT (monotone cubic, Fritsch–Carlson) ---------------- */

interface MonoSegment {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** tangents at both ends */
  m0: number;
  m1: number;
}

/** sort + dedupe control points; x must be strictly increasing */
function normalizePoints(points: CurvePoint[]): CurvePoint[] {
  const sorted = [...points]
    .map((p) => ({ x: clamp01(p.x), y: clamp01(p.y) }))
    .sort((a, b) => a.x - b.x);
  const out: CurvePoint[] = [];
  for (const p of sorted) {
    if (out.length === 0 || p.x - out[out.length - 1]!.x > 1e-6) out.push(p);
  }
  return out;
}

/** build monotone-cubic segments (Fritsch–Carlson tangent limiting) */
function buildSegments(points: CurvePoint[]): MonoSegment[] {
  const pts = normalizePoints(points);
  if (pts.length === 0) return [];
  if (pts.length === 1) {
    const p = pts[0]!;
    return [{ x0: 0, x1: 1, y0: p.y, y1: p.y, m0: 0, m1: 0 }];
  }
  const n = pts.length;
  const delta: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    delta.push((pts[i + 1]!.y - pts[i]!.y) / (pts[i + 1]!.x - pts[i]!.x));
  }
  const m: number[] = new Array(n).fill(0);
  m[0] = delta[0]!;
  m[n - 1] = delta[n - 2]!;
  for (let i = 1; i < n - 1; i += 1) {
    m[i] = delta[i - 1]! * delta[i]! <= 0 ? 0 : (delta[i - 1]! + delta[i]!) / 2;
  }
  for (let i = 0; i < n - 1; i += 1) {
    if (delta[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i]! / delta[i]!;
    const b = m[i + 1]! / delta[i]!;
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * delta[i]!;
      m[i + 1] = t * b * delta[i]!;
    }
  }
  const segments: MonoSegment[] = [];
  /* extend to the 0 and 1 edges so sparse point sets still cover [0,1] */
  const first = pts[0]!;
  const last = pts[n - 1]!;
  if (first.x > 0) {
    segments.push({ x0: 0, x1: first.x, y0: first.y, y1: first.y, m0: 0, m1: 0 });
  }
  for (let i = 0; i < n - 1; i += 1) {
    segments.push({
      x0: pts[i]!.x,
      x1: pts[i + 1]!.x,
      y0: pts[i]!.y,
      y1: pts[i + 1]!.y,
      m0: m[i]!,
      m1: m[i + 1]!,
    });
  }
  if (last.x < 1) {
    segments.push({ x0: last.x, x1: 1, y0: last.y, y1: last.y, m0: 0, m1: 0 });
  }
  return segments;
}

function evalSegment(seg: MonoSegment, x: number): number {
  const h = seg.x1 - seg.x0;
  if (h <= 0) return seg.y0;
  const t = (x - seg.x0) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  return h00 * seg.y0 + h10 * h * seg.m0 + h01 * seg.y1 + h11 * h * seg.m1;
}

export function buildCurveLut(points: CurvePoint[]): Uint8Array {
  const lut = new Uint8Array(256);
  const segments = buildSegments(points);
  if (segments.length === 0) {
    for (let v = 0; v < 256; v += 1) lut[v] = v;
    return lut;
  }
  for (let v = 0; v < 256; v += 1) {
    const x = v / 255;
    const seg = segments.find((sg) => x >= sg.x0 && x <= sg.x1) ??
      (x < segments[0]!.x0 ? segments[0]! : segments[segments.length - 1]!);
    lut[v] = clamp255(Math.round(evalSegment(seg, x) * 255));
  }
  /* monotone cubic guarantees no inversion, but keep the LUT honest
     against float noise: the table must be non-decreasing */
  for (let v = 1; v < 256; v += 1) {
    if (lut[v]! < lut[v - 1]!) lut[v] = lut[v - 1]!;
  }
  return lut;
}

/** master + per-channel composition — one 256-entry table per channel */
export function buildToneChannelLuts(s: ToneSettings): [Uint8Array, Uint8Array, Uint8Array] {
  if (s.mode === "levels") {
    const lut = buildLevelsLut(s.levels);
    return [lut, lut.slice(), lut.slice()];
  }
  const master = buildCurveLut(s.curve.master);
  const r = buildCurveLut(s.curve.r);
  const g = buildCurveLut(s.curve.g);
  const b = buildCurveLut(s.curve.b);
  const compose = (chan: Uint8Array): Uint8Array => {
    const out = new Uint8Array(256);
    for (let v = 0; v < 256; v += 1) out[v] = chan[master[v]!]!;
    return out;
  };
  return [compose(r), compose(g), compose(b)];
}

/* ---- the pixel pass -------------------------------------------------- */

/**
 * apply tone in place on an RGBA buffer (length = w * h * 4). Alpha is
 * never touched. Returns true when any byte changed (skips cheaply for
 * neutral settings).
 */
export function applyTone(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  settings: ToneSettings,
): boolean {
  if (isNeutralTone(settings)) return false;
  const [lr, lg, lb] = buildToneChannelLuts(settings);
  const len = width * height * 4;
  let changed = false;
  for (let i = 0; i < len; i += 4) {
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    const nr = lr[r]!;
    const ng = lg[g]!;
    const nb = lb[b]!;
    if (nr !== r || ng !== g || nb !== b) changed = true;
    data[i] = nr;
    data[i + 1] = ng;
    data[i + 2] = nb;
  }
  return changed;
}

/* ---- the histogram --------------------------------------------------- */

export interface Histogram {
  r: number[];
  g: number[];
  b: number[];
  /** luma (Rec. 601) */
  l: number[];
  total: number;
}

const EMPTY_CHANNEL = (): number[] => new Array<number>(256).fill(0);

export function emptyHistogram(): Histogram {
  return { r: EMPTY_CHANNEL(), g: EMPTY_CHANNEL(), b: EMPTY_CHANNEL(), l: EMPTY_CHANNEL(), total: 0 };
}

export function computeHistogram(data: Uint8ClampedArray, width: number, height: number): Histogram {
  const hist = emptyHistogram();
  const len = width * height * 4;
  const { r, g, b, l } = hist;
  for (let i = 0; i < len; i += 4) {
    const cr = data[i]!;
    const cg = data[i + 1]!;
    const cb = data[i + 2]!;
    r[cr]! += 1;
    g[cg]! += 1;
    b[cb]! += 1;
    l[Math.round(0.299 * cr + 0.587 * cg + 0.114 * cb)]! += 1;
  }
  hist.total = width * height;
  return hist;
}

/** the mean of a histogram channel — the levels panel's readouts */
export function histogramMean(channel: number[], total: number): number {
  if (total <= 0) return 0;
  let sum = 0;
  for (let v = 0; v < 256; v += 1) sum += v * channel[v]!;
  return sum / total;
}

/** a [0..1] normalized curve point from a histogram's percentile — the
    auto-levels suggestion: 0.4% of the mass from each end */
export function autoLevelsFromHistogram(hist: Histogram): ToneLevels {
  const pick = (channel: number[], fromStart: boolean): number => {
    const target = Math.max(1, Math.floor(hist.total * 0.004));
    let acc = 0;
    if (fromStart) {
      for (let v = 0; v < 256; v += 1) {
        acc += channel[v]!;
        if (acc >= target) return v;
      }
      return 255;
    }
    for (let v = 255; v >= 0; v -= 1) {
      acc += channel[v]!;
      if (acc >= target) return v;
      if (v === 0) break;
    }
    return 0;
  };
  const luma = hist.l;
  const black = pick(luma, true);
  let white = pick(luma, false);
  /* degenerate range guard: an image with almost no tonal spread
     (e.g. every pixel near 20) would stretch 20→20 and go flat — keep
     at least a 16-level window so the mapping stays sane */
  if (white - black < 16) white = Math.min(255, black + 16);
  return {
    inBlack: black,
    inGamma: 1,
    inWhite: white,
    outBlack: 0,
    outWhite: 255,
  };
}
