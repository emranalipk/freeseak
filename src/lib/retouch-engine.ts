/**
 * FreeSeak — the retouch engine (v1.15.01, wave V1.17).
 *
 * Brush-based local edits as ONE pure module: blur / sharpen /
 * desaturate / clone, replayed along a stroke path inside a soft round
 * brush mask. No React, no canvas, no DOM — the studio's Retouch layer,
 * the standalone Retouch tool and the bun property tests share it.
 *
 * Coordinate model: strokes are stored NORMALIZED to the working frame
 * (every point x/y and the brush size are fractions of the frame), so a
 * stroke keeps marking the same feature when earlier layers move the
 * composition — the same document-space honesty the crop overlay uses.
 *
 * Replay is deterministic: each stroke reads from a snapshot of the
 * buffer taken before the stroke starts, so a clone never samples pixels
 * it has already changed, and a blur never feeds back on itself.
 */

export type RetouchMode = "blur" | "sharpen" | "desaturate" | "clone";

export interface RetouchPoint {
  /** normalized 0..1 relative to the working frame */
  x: number;
  y: number;
}

export interface RetouchStroke {
  mode: RetouchMode;
  /** brush diameter as a fraction of the frame width (0.002 .. 1) */
  size: number;
  /** 1 .. 100 */
  strength: number;
  points: RetouchPoint[];
  /** clone mode: the source offset, normalized to the frame */
  cloneOffset?: RetouchPoint;
  /** optional clip region (the marquee selection), normalized to the frame */
  clip?: { x: number; y: number; w: number; h: number };
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** stamps along the path at most half a brush-radius apart */
export function stampCenters(stroke: RetouchStroke, w: number, h: number): { x: number; y: number }[] {
  if (stroke.points.length === 0) return [];
  const radius = Math.max(1, (clamp01(stroke.size) * w) / 2);
  const spacing = Math.max(1, radius / 2);
  const centers: { x: number; y: number }[] = [];
  let prev = { x: stroke.points[0]!.x * w, y: stroke.points[0]!.y * h };
  centers.push(prev);
  for (let i = 1; i < stroke.points.length; i += 1) {
    const next = { x: stroke.points[i]!.x * w, y: stroke.points[i]!.y * h };
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const dist = Math.hypot(dx, dy);
    if (dist < spacing) continue;
    const steps = Math.floor(dist / spacing);
    for (let s = 1; s <= steps; s += 1) {
      centers.push({ x: prev.x + (dx * s) / dist, y: prev.y + (dy * s) / dist });
    }
    prev = centers[centers.length - 1]!;
  }
  return centers;
}

function insideClip(
  x: number,
  y: number,
  clip: RetouchStroke["clip"],
  w: number,
  h: number,
): boolean {
  if (!clip) return true;
  const x0 = clip.x * w;
  const y0 = clip.y * h;
  const x1 = (clip.x + clip.w) * w;
  const y1 = (clip.y + clip.h) * h;
  return x >= x0 && x <= x1 && y >= y0 && y <= y1;
}

/** separable box blur over a sub-rect of a snapshot — returns a new buffer */
function boxBlurRect(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
): Uint8ClampedArray {
  const rw = x1 - x0;
  const rh = y1 - y0;
  if (rw <= 0 || rh <= 0) return new Uint8ClampedArray(0);
  const tmp = new Uint8ClampedArray(rw * rh * 4);
  const out = new Uint8ClampedArray(rw * rh * 4);
  /* horizontal pass */
  for (let y = 0; y < rh; y += 1) {
    for (let x = 0; x < rw; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let k = -radius; k <= radius; k += 1) {
        const sx = x + k;
        if (sx < 0 || sx >= rw) continue;
        r += src[((y0 + y) * w + (x0 + sx)) * 4]!;
        g += src[((y0 + y) * w + (x0 + sx)) * 4 + 1]!;
        b += src[((y0 + y) * w + (x0 + sx)) * 4 + 2]!;
        a += src[((y0 + y) * w + (x0 + sx)) * 4 + 3]!;
        n += 1;
      }
      const o = (y * rw + x) * 4;
      tmp[o] = r / n;
      tmp[o + 1] = g / n;
      tmp[o + 2] = b / n;
      tmp[o + 3] = a / n;
    }
  }
  /* vertical pass */
  for (let y = 0; y < rh; y += 1) {
    for (let x = 0; x < rw; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let k = -radius; k <= radius; k += 1) {
        const sy = y + k;
        if (sy < 0 || sy >= rh) continue;
        const idx = (sy * rw + x) * 4;
        r += tmp[idx]!;
        g += tmp[idx + 1]!;
        b += tmp[idx + 2]!;
        a += tmp[idx + 3]!;
        n += 1;
      }
      const o = (y * rw + x) * 4;
      out[o] = r / n;
      out[o + 1] = g / n;
      out[o + 2] = b / n;
      out[o + 3] = a / n;
    }
  }
  return out;
}

/** local variance (sum of squared channel deviations) inside a rect */
export function regionVariance(data: Uint8ClampedArray, w: number, x0: number, y0: number, x1: number, y1: number): number {
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = Math.max(0, y0); y < Math.min(data.length / 4 / w, y1); y += 1) {
    for (let x = Math.max(0, x0); x < Math.min(w, x1); x += 1) {
      const i = (y * w + x) * 4;
      const l = 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
      sum += l;
      sumSq += l * l;
      n += 1;
    }
  }
  if (n === 0) return 0;
  const mean = sum / n;
  return sumSq / n - mean * mean;
}

/**
 * Replay strokes in order, in place. The buffer is RGBA; alpha is
 * preserved. Returns the number of pixels touched (0 for empty strokes).
 */
export function applyRetouchStrokes(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  strokes: RetouchStroke[],
): number {
  let touched = 0;
  for (const stroke of strokes) {
    touched += applyOneStroke(data, w, h, stroke);
  }
  return touched;
}

function applyOneStroke(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  stroke: RetouchStroke,
): number {
  const centers = stampCenters(stroke, w, h);
  if (centers.length === 0) return 0;
  const strength = Math.min(100, Math.max(1, stroke.strength)) / 100;
  const radius = Math.max(1, (clamp01(stroke.size) * w) / 2);
  /* one snapshot per stroke: effects never sample their own output */
  const snapshot = new Uint8ClampedArray(data);
  let touched = 0;

  for (const c of centers) {
    const cx = Math.round(c.x);
    const cy = Math.round(c.y);
    const x0 = Math.max(0, cx - Math.ceil(radius));
    const x1 = Math.min(w, cx + Math.ceil(radius) + 1);
    const y0 = Math.max(0, cy - Math.ceil(radius));
    const y1 = Math.min(h, cy + Math.ceil(radius) + 1);
    if (x1 <= x0 || y1 <= y0) continue;

    let effect: Uint8ClampedArray | null = null;
    const rw = x1 - x0;
    const readPx = (x: number, y: number, off: { x: number; y: number } = { x: 0, y: 0 }): [number, number, number, number] => {
      let sx = x + off.x;
      let sy = y + off.y;
      sx = Math.min(w - 1, Math.max(0, sx));
      sy = Math.min(h - 1, Math.max(0, sy));
      const i = (sy * w + sx) * 4;
      return [snapshot[i]!, snapshot[i + 1]!, snapshot[i + 2]!, snapshot[i + 3]!];
    };

    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const dx = x - c.x;
        const dy = y - c.y;
        const dist = Math.hypot(dx, dy);
        if (dist > radius) continue;
        if (!insideClip(x, y, stroke.clip, w, h)) continue;
        /* soft edge: full strength inside 60% of the radius, falloff to 0 */
        const falloff = dist <= radius * 0.6 ? 1 : 1 - (dist - radius * 0.6) / (radius * 0.4);
        const alpha = strength * falloff;
        if (alpha <= 0) continue;
        const o = (y * w + x) * 4;
        let tr: number;
        let tg: number;
        let tb: number;
        if (stroke.mode === "blur") {
          if (!effect) {
            const blurRadius = Math.max(1, Math.round(radius * 0.35 * (0.5 + strength / 2)));
            effect = boxBlurRect(snapshot, w, h, x0, y0, x1, y1, blurRadius);
          }
          const e = ((y - y0) * rw + (x - x0)) * 4;
          tr = effect[e]!;
          tg = effect[e + 1]!;
          tb = effect[e + 2]!;
        } else if (stroke.mode === "sharpen") {
          if (!effect) {
            const blurRadius = Math.max(1, Math.round(radius * 0.25));
            effect = boxBlurRect(snapshot, w, h, x0, y0, x1, y1, blurRadius);
          }
          const e = ((y - y0) * rw + (x - x0)) * 4;
          const k = 0.6 + strength; /* unsharp amount */
          tr = snapshot[o]! + k * (snapshot[o]! - effect[e]!);
          tg = snapshot[o + 1]! + k * (snapshot[o + 1]! - effect[e + 1]!);
          tb = snapshot[o + 2]! + k * (snapshot[o + 2]! - effect[e + 2]!);
        } else if (stroke.mode === "desaturate") {
          const [sr, sg, sb] = readPx(x, y);
          const gray = 0.299 * sr + 0.587 * sg + 0.114 * sb;
          tr = gray;
          tg = gray;
          tb = gray;
        } else {
          /* clone: sample the snapshot at the offset */
          const off = stroke.cloneOffset ?? { x: 0, y: 0 };
          const [sr, sg, sb, sa] = readPx(x, y, { x: off.x * w, y: off.y * h });
          tr = sr;
          tg = sg;
          tb = sb;
          data[o + 3] = Math.round(data[o + 3]! * (1 - alpha) + sa * alpha);
        }
        data[o] = Math.round(data[o]! * (1 - alpha) + tr * alpha);
        data[o + 1] = Math.round(data[o + 1]! * (1 - alpha) + tg * alpha);
        data[o + 2] = Math.round(data[o + 2]! * (1 - alpha) + tb * alpha);
        touched += 1;
      }
    }
  }
  return touched;
}
