/**
 * FreeSeak — the retouch engine (v1.16.0, rewritten).
 *
 * Brush-based local edits as ONE pure module, replayed over a stroke
 * path. No React, no canvas, no DOM — the studio's Retouch layer, the
 * standalone Retouch tool and the bun suites share it.
 *
 * Coordinate model: strokes are stored NORMALIZED to the working frame
 * (every point x/y and the brush size are fractions of the frame), so a
 * stroke keeps marking the same feature when earlier layers move the
 * composition — the same document-space honesty the crop overlay uses.
 *
 * v1.16.0 — what makes a brush feel professional (the v1.15.01 engine
 * repainted each stamp over the previous one, which is why clone and
 * blur came out blotchy):
 *   • ONE soft mask per stroke. The stamps of the path only accumulate
 *     coverage (Photoshop's flow model); the effect is then mixed in
 *     with that mask exactly once, so a spot crossed twice by the brush
 *     is not blurred or cloned twice.
 *   • Every effect is computed from a snapshot taken before the stroke:
 *     a clone never samples what it has already painted, a blur never
 *     feeds back on itself, and the result along the stroke is uniform.
 *   • clone takes its source with a constant offset (no edge clamp), and
 *     can match its tone to the target so the patch does not show.
 *   • heal fills the spot from the colour around it (a diffusion solve
 *     on the mask) and puts back the texture of the neighbouring skin.
 */

export type RetouchMode =
  | "heal"
  | "clone"
  | "smooth"
  | "blur"
  | "sharpen"
  | "dodge"
  | "burn"
  | "desaturate"
  | "saturate"
  | "pixelate"
  | "redeye";

export const RETOUCH_MODES: RetouchMode[] = [
  "heal",
  "clone",
  "smooth",
  "blur",
  "sharpen",
  "dodge",
  "burn",
  "desaturate",
  "saturate",
  "pixelate",
  "redeye",
];

export interface RetouchPoint {
  /** normalized 0..1 relative to the working frame */
  x: number;
  y: number;
}

export interface RetouchStroke {
  mode: RetouchMode;
  /** brush diameter as a fraction of the frame width (0.002 .. 1) */
  size: number;
  /** 1 .. 100 — how much of the effect is mixed into the stroke */
  strength: number;
  points: RetouchPoint[];
  /** clone mode: the source offset, normalized to the frame */
  cloneOffset?: RetouchPoint;
  /** optional clip region (the marquee selection), normalized to the frame */
  clip?: { x: number; y: number; w: number; h: number };
  /** 0 .. 100 — the share of the radius at full strength (default 70) */
  hardness?: number;
  /** 1 .. 100 — coverage one pass of the brush lays down (default 100) */
  flow?: number;
  /** 1 .. 100 — ceiling on the stroke's coverage (default 100) */
  opacity?: number;
  /** clone: 0 .. 100 — how far the source is matched to the target's tone (default 45) */
  match?: number;
  /** pixelate: the block size in pixels (2 .. 64, default scales with the brush) */
  block?: number;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const clampNum = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** the brush radius in pixels for the working width */
export function brushRadius(stroke: Pick<RetouchStroke, "size">, w: number): number {
  return Math.max(1, (clamp01(stroke.size) * w) / 2);
}

/** stamps along the path a quarter brush-radius apart (the last point of
    the path is always stamped, so a stroke never stops short of its end) */
export function stampCenters(stroke: RetouchStroke, w: number, h: number): { x: number; y: number }[] {
  if (stroke.points.length === 0) return [];
  const radius = brushRadius(stroke, w);
  const spacing = Math.max(1, radius / 2);
  const centers: { x: number; y: number }[] = [];
  const first = stroke.points[0]!;
  let prev = { x: first.x * w, y: first.y * h };
  centers.push(prev);
  for (let i = 1; i < stroke.points.length; i += 1) {
    const next = { x: stroke.points[i]!.x * w, y: stroke.points[i]!.y * h };
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const dist = Math.hypot(dx, dy);
    if (dist < spacing) continue;
    const steps = Math.floor(dist / spacing);
    for (let s = 1; s <= steps; s += 1) {
      centers.push({ x: prev.x + ((dx / dist) * spacing * s), y: prev.y + ((dy / dist) * spacing * s) });
    }
    prev = centers[centers.length - 1]!;
  }
  const last = stroke.points[stroke.points.length - 1]!;
  const tail = centers[centers.length - 1]!;
  if (Math.hypot(last.x * w - tail.x, last.y * h - tail.y) > 0.5) centers.push({ x: last.x * w, y: last.y * h });
  return centers;
}

function insideClip(x: number, y: number, clip: RetouchStroke["clip"], w: number, h: number): boolean {
  if (!clip) return true;
  return x >= clip.x * w && x <= (clip.x + clip.w) * w && y >= clip.y * h && y <= (clip.y + clip.h) * h;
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

/* ---- the rect a stroke works on ------------------------------------ */
interface Work {
  x0: number;
  y0: number;
  rw: number;
  rh: number;
}

/** the RGB of a rect copied out of a buffer */
function copyRgb(src: Uint8ClampedArray, w: number, h: number, a: Work): Float64Array {
  const out = new Float64Array(a.rw * a.rh * 3);
  for (let y = 0; y < a.rh; y += 1) {
    const row = (a.y0 + y) * w + a.x0;
    for (let x = 0; x < a.rw; x += 1) {
      const s = (row + x) * 4;
      const d = (y * a.rw + x) * 3;
      out[d] = src[s]!;
      out[d + 1] = src[s + 1]!;
      out[d + 2] = src[s + 2]!;
    }
  }
  return out;
}

/**
 * separable box blur on an RGB rect (running sums, so the cost does not
 * grow with the radius). Values outside the rect repeat the edge pixel.
 */
function boxBlur(buf: Float64Array, rw: number, rh: number, radius: number): void {
  if (radius < 1) return;
  const tmp = new Float64Array(buf.length);
  const win = radius * 2 + 1;
  for (let y = 0; y < rh; y += 1) {
    const row = y * rw;
    for (let c = 0; c < 3; c += 1) {
      let sum = buf[(row + 0) * 3 + c]! * (radius + 1);
      for (let k = 1; k <= radius; k += 1) sum += buf[(row + Math.min(k, rw - 1)) * 3 + c]!;
      for (let x = 0; x < rw; x += 1) {
        tmp[(row + x) * 3 + c] = sum / win;
        const add = Math.min(x + radius + 1, rw - 1);
        const rem = Math.max(x - radius, 0);
        sum += buf[(row + add) * 3 + c]! - buf[(row + rem) * 3 + c]!;
      }
    }
  }
  for (let x = 0; x < rw; x += 1) {
    for (let c = 0; c < 3; c += 1) {
      let sum = tmp[x * 3 + c]! * (radius + 1);
      for (let k = 1; k <= radius; k += 1) sum += tmp[(Math.min(k, rh - 1) * rw + x) * 3 + c]!;
      for (let y = 0; y < rh; y += 1) {
        buf[(y * rw + x) * 3 + c] = sum / win;
        const add = Math.min(y + radius + 1, rh - 1);
        const rem = Math.max(y - radius, 0);
        sum += tmp[(add * rw + x) * 3 + c]! - tmp[(rem * rw + x) * 3 + c]!;
      }
    }
  }
}

function blurRgb(buf: Float64Array, rw: number, rh: number, radius: number, passes: number): void {
  for (let p = 0; p < passes; p += 1) boxBlur(buf, rw, rh, radius);
}

/* ---- exposure brushes in linear light ---------------------------------- */

const LIN = new Float64Array(256);
for (let v = 0; v < 256; v += 1) {
  const c = v / 255;
  LIN[v] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function exposureLut(gain: number): Float64Array {
  const lut = new Float64Array(256);
  for (let v = 0; v < 256; v += 1) {
    const lin = Math.min(1, LIN[v]! * gain);
    /* encoded, and on the 0 .. 255 scale the brushes paint with */
    lut[v] = 255 * (lin <= 0.0031308 ? lin * 12.92 : 1.055 * Math.pow(lin, 1 / 2.4) - 0.055);
  }
  return lut;
}

/* ---- edge-preserving smoothing ------------------------------------------ */

/* range weight of the bilateral filter per squared luma gap (sigma = 14 levels) */
const RANGE_W = new Float64Array(255 * 255 + 1);
for (let d = 0; d < RANGE_W.length; d += 1) RANGE_W[d] = Math.exp(-d / 392);

const luma3 = (buf: Float64Array, i: number): number => buf[i * 3]! * 0.299 + buf[i * 3 + 1]! * 0.587 + buf[i * 3 + 2]! * 0.114;

/**
 * A bilateral filter: neighbours are averaged with a spatial weight times
 * a range weight, so grain (a few levels off its pixel) is averaged away
 * while a real edge (tens of levels) gets almost no weight from the other
 * side and keeps its step. Values outside the rect repeat the edge pixel.
 */
function bilateral(buf: Float64Array, rw: number, rh: number, radius: number, iterations: number): Float64Array {
  const win = radius * 2 + 1;
  const spatial = new Float64Array(win * win);
  const spatialSigma = 2 * (radius * 0.6) * (radius * 0.6);
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) spatial[(dy + radius) * win + dx + radius] = Math.exp(-(dx * dx + dy * dy) / spatialSigma);
  }
  let cur = new Float64Array(buf);
  for (let it = 0; it < iterations; it += 1) {
    const next = new Float64Array(cur.length);
    for (let y = 0; y < rh; y += 1) {
      for (let x = 0; x < rw; x += 1) {
        const l0 = luma3(cur, y * rw + x);
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let sw = 0;
        for (let dy = -radius; dy <= radius; dy += 1) {
          const qy = Math.min(rh - 1, Math.max(0, y + dy)) * rw;
          for (let dx = -radius; dx <= radius; dx += 1) {
            const q = qy + Math.min(rw - 1, Math.max(0, x + dx));
            const dl = luma3(cur, q) - l0;
            const w = spatial[(dy + radius) * win + dx + radius]! * RANGE_W[Math.min(RANGE_W.length - 1, Math.round(dl * dl))]!;
            sr += cur[q * 3]! * w;
            sg += cur[q * 3 + 1]! * w;
            sb += cur[q * 3 + 2]! * w;
            sw += w;
          }
        }
        const d = (y * rw + x) * 3;
        next[d] = sr / sw;
        next[d + 1] = sg / sw;
        next[d + 2] = sb / sw;
      }
    }
    cur = next;
  }
  return cur;
}

/* ---- the mask ------------------------------------------------------------ */

/**
 * coverage of the brush along the path: a soft disc at every stamp,
 * accumulated with flow (1 − (1 − m)(1 − a·flow)) and capped by opacity.
 */
function strokeMask(stroke: RetouchStroke, centers: { x: number; y: number }[], work: Work, w: number, _h: number): Float64Array {
  const radius = brushRadius(stroke, w);
  const hardness = clampNum(stroke.hardness ?? 70, 0, 100) / 100;
  const flow = clampNum(stroke.flow ?? 100, 1, 100) / 100;
  const opacity = clampNum(stroke.opacity ?? 100, 1, 100) / 100;
  /* the share of the radius over which the brush fades out */
  const edge = 1 - 0.95 * hardness;
  const mask = new Float64Array(work.rw * work.rh);
  const reach = radius + 1;
  for (const c of centers) {
    const sx0 = Math.max(work.x0, Math.floor(c.x - reach));
    const sy0 = Math.max(work.y0, Math.floor(c.y - reach));
    const sx1 = Math.min(work.x0 + work.rw, Math.ceil(c.x + reach) + 1);
    const sy1 = Math.min(work.y0 + work.rh, Math.ceil(c.y + reach) + 1);
    for (let y = sy0; y < sy1; y += 1) {
      for (let x = sx0; x < sx1; x += 1) {
        const dist = Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y) / radius;
        if (dist > 1) continue;
        let a: number;
        if (dist <= 1 - edge) a = 1;
        else {
          const s = (dist - (1 - edge)) / edge;
          a = 1 - s * s * (3 - 2 * s);
        }
        const i = (y - work.y0) * work.rw + (x - work.x0);
        mask[i] = 1 - (1 - mask[i]!) * (1 - a * flow);
      }
    }
  }
  for (let i = 0; i < mask.length; i += 1) mask[i] = Math.min(mask[i]!, opacity);
  return mask;
}

/* ---- effects ------------------------------------------------------------- */

function applyOneStroke(data: Uint8ClampedArray, w: number, h: number, stroke: RetouchStroke): number {
  const centers = stampCenters(stroke, w, h);
  if (centers.length === 0) return 0;
  const radius = brushRadius(stroke, w);
  const strength = clampNum(stroke.strength, 1, 100) / 100;
  const mode = stroke.mode;

  /* the kernel the effect needs around the brush */
  let kernel: number;
  if (mode === "blur") kernel = Math.max(1, Math.round(radius * 0.3));
  else if (mode === "smooth") kernel = Math.max(1, Math.round(radius * 0.45));
  else if (mode === "sharpen") kernel = Math.max(1, Math.round(radius * 0.25));
  else if (mode === "heal") kernel = Math.max(2, Math.round(radius * 0.8));
  else kernel = 1;
  const margin = Math.max(radius + 2, kernel * 4 + 2);

  let bx0 = Infinity;
  let by0 = Infinity;
  let bx1 = -Infinity;
  let by1 = -Infinity;
  for (const c of centers) {
    bx0 = Math.min(bx0, c.x - radius);
    by0 = Math.min(by0, c.y - radius);
    bx1 = Math.max(bx1, c.x + radius);
    by1 = Math.max(by1, c.y + radius);
  }
  const work: Work = {
    x0: Math.max(0, Math.floor(bx0 - margin)),
    y0: Math.max(0, Math.floor(by0 - margin)),
    rw: 0,
    rh: 0,
  };
  work.rw = Math.max(1, Math.min(w, Math.ceil(bx1 + margin)) - work.x0);
  work.rh = Math.max(1, Math.min(h, Math.ceil(by1 + margin)) - work.y0);

  /* one snapshot per stroke: effects never sample their own output */
  const snapshot = new Uint8ClampedArray(data);
  const mask = strokeMask(stroke, centers, work, w, h);
  const rw = work.rw;
  const rh = work.rh;
  const n = rw * rh;
  const orig = copyRgb(snapshot, w, h, work);
  let fx: Float64Array;

  if (mode === "blur") {
    fx = new Float64Array(orig);
    blurRgb(fx, rw, rh, kernel, 3);
  } else if (mode === "smooth") {
    fx = bilateral(orig, rw, rh, Math.max(2, Math.min(6, Math.round(radius * 0.3))), 3);
  } else if (mode === "sharpen") {
    const blur = new Float64Array(orig);
    blurRgb(blur, rw, rh, kernel, 3);
    const amount = 0.5 + strength * 1.1;
    fx = new Float64Array(n * 3);
    for (let i = 0; i < n * 3; i += 1) fx[i] = orig[i]! + amount * (orig[i]! - blur[i]!);
  } else if (mode === "desaturate") {
    fx = new Float64Array(n * 3);
    for (let i = 0; i < n; i += 1) {
      const l = orig[i * 3]! * 0.299 + orig[i * 3 + 1]! * 0.587 + orig[i * 3 + 2]! * 0.114;
      fx[i * 3] = l;
      fx[i * 3 + 1] = l;
      fx[i * 3 + 2] = l;
    }
  } else if (mode === "saturate") {
    /* the mirror of Desaturate: chroma scaled up around the pixel's luma */
    const k = 1 + strength * 1.2;
    fx = new Float64Array(n * 3);
    for (let i = 0; i < n; i += 1) {
      const r = orig[i * 3]!;
      const g = orig[i * 3 + 1]!;
      const b = orig[i * 3 + 2]!;
      const l = r * 0.299 + g * 0.587 + b * 0.114;
      fx[i * 3] = l + (r - l) * k;
      fx[i * 3 + 1] = l + (g - l) * k;
      fx[i * 3 + 2] = l + (b - l) * k;
    }
  } else if (mode === "pixelate") {
    /* block-average inside the mask — baked into the export, so it is
       privacy-safe; the block size follows the brush unless it is set */
    const block = clampNum(stroke.block ?? Math.max(3, Math.round(radius * 0.5)), 2, 64);
    fx = new Float64Array(n * 3);
    for (let by = 0; by < rh; by += block) {
      for (let bx = 0; bx < rw; bx += block) {
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let cnt = 0;
        for (let y = by; y < Math.min(by + block, rh); y += 1) {
          for (let x = bx; x < Math.min(bx + block, rw); x += 1) {
            sr += orig[(y * rw + x) * 3]!;
            sg += orig[(y * rw + x) * 3 + 1]!;
            sb += orig[(y * rw + x) * 3 + 2]!;
            cnt += 1;
          }
        }
        if (cnt === 0) continue;
        const mr = sr / cnt;
        const mg = sg / cnt;
        const mb = sb / cnt;
        for (let y = by; y < Math.min(by + block, rh); y += 1) {
          for (let x = bx; x < Math.min(bx + block, rw); x += 1) {
            const d = (y * rw + x) * 3;
            fx[d] = mr;
            fx[d + 1] = mg;
            fx[d + 2] = mb;
          }
        }
      }
    }
  } else if (mode === "redeye") {
    /* the click fix: red-dominant pixels inside the brush lose their red
       and darken; everything else keeps its own pixels */
    fx = new Float64Array(n * 3);
    for (let i = 0; i < n; i += 1) {
      const r = orig[i * 3]!;
      const g = orig[i * 3 + 1]!;
      const b = orig[i * 3 + 2]!;
      const reddish = r > 60 && r > (g + b) * 0.75;
      if (reddish) {
        const l = r * 0.299 + g * 0.587 + b * 0.114;
        const dark = Math.min(l, (g + b) / 2) * 0.85;
        fx[i * 3] = dark;
        fx[i * 3 + 1] = Math.min(g, dark * 1.1);
        fx[i * 3 + 2] = Math.min(b, dark * 1.1);
      } else {
        fx[i * 3] = r;
        fx[i * 3 + 1] = g;
        fx[i * 3 + 2] = b;
      }
    }
  } else if (mode === "dodge" || mode === "burn") {
    /* one stroke at full strength moves the area by 1.5 stops */
    const ev = 1.5 * strength;
    const lut = exposureLut(mode === "dodge" ? Math.pow(2, ev) : Math.pow(2, -ev));
    fx = new Float64Array(n * 3);
    for (let i = 0; i < n * 3; i += 1) fx[i] = lut[Math.round(orig[i]!)]!;
  } else if (mode === "clone") {
    const off = stroke.cloneOffset ?? { x: 0, y: 0 };
    const dx = Math.round(off.x * w);
    const dy = Math.round(off.y * h);
    const match = clampNum(stroke.match ?? 45, 0, 100) / 100;
    fx = new Float64Array(n * 3);
    /* where the source leaves the picture nothing is painted */
    const valid = new Uint8Array(n);
    for (let y = 0; y < rh; y += 1) {
      const sy = work.y0 + y + dy;
      for (let x = 0; x < rw; x += 1) {
        const sx = work.x0 + x + dx;
        if (sx < 0 || sx >= w || sy < 0 || sy >= h) continue;
        const s = (sy * w + sx) * 4;
        const d = (y * rw + x) * 3;
        fx[d] = snapshot[s]!;
        fx[d + 1] = snapshot[s + 1]!;
        fx[d + 2] = snapshot[s + 2]!;
        valid[y * rw + x] = 1;
      }
    }
    /* tone match: the mean colour gap between target and source under
       the brush, removed from the source in that share */
    if (match > 0) {
      let msum = 0;
      let dr = 0;
      let dg = 0;
      let db = 0;
      for (let i = 0; i < n; i += 1) {
        if (!valid[i] || mask[i]! <= 0) continue;
        msum += mask[i]!;
        dr += (orig[i * 3]! - fx[i * 3]!) * mask[i]!;
        dg += (orig[i * 3 + 1]! - fx[i * 3 + 1]!) * mask[i]!;
        db += (orig[i * 3 + 2]! - fx[i * 3 + 2]!) * mask[i]!;
      }
      if (msum > 0) {
        const sr = ((dr / msum) * match);
        const sg = ((dg / msum) * match);
        const sb = ((db / msum) * match);
        for (let i = 0; i < n; i += 1) {
          if (!valid[i]) continue;
          fx[i * 3] = fx[i * 3]! + sr;
          fx[i * 3 + 1] = fx[i * 3 + 1]! + sg;
          fx[i * 3 + 2] = fx[i * 3 + 2]! + sb;
        }
      }
    }
    /* pixels without a source are not painted */
    for (let i = 0; i < n; i += 1) if (!valid[i]) mask[i] = 0;
  } else {
    /* heal: diffuse the surrounding colour into the spot */
    const fill = new Float64Array(orig);
    blurRgb(fill, rw, rh, kernel, 3);
    const step = Math.max(1, Math.round(radius * 0.35));
    for (let k = 0; k < 8; k += 1) {
      boxBlur(fill, rw, rh, step);
      for (let i = 0; i < n; i += 1) {
        if (mask[i]! <= 0.02) {
          fill[i * 3] = orig[i * 3]!;
          fill[i * 3 + 1] = orig[i * 3 + 1]!;
          fill[i * 3 + 2] = orig[i * 3 + 2]!;
        }
      }
    }
    /* the fine texture of the ring around the spot, moved onto it */
    const detail = new Float64Array(orig);
    blurRgb(detail, rw, rh, 1, 2);
    for (let i = 0; i < n * 3; i += 1) detail[i] = orig[i]! - detail[i]!;
    const mid = centers.reduce((acc, c) => ({ x: acc.x + c.x / centers.length, y: acc.y + c.y / centers.length }), { x: 0, y: 0 });
    fx = fill;
    for (let y = 0; y < rh; y += 1) {
      const py = work.y0 + y + 0.5 - mid.y;
      for (let x = 0; x < rw; x += 1) {
        const i = y * rw + x;
        if (mask[i]! <= 0) continue;
        const px = work.x0 + x + 0.5 - mid.x;
        const len = Math.hypot(px, py) || 1;
        const ux = px / len;
        const uy = py / len;
        const reach = radius * 2.4;
        /* a point of the ring around the spot; for a long stroke the
           radial point can lie on the stroke itself, so the four sides
           are tried as well */
        const cands: [number, number][] = [
          [ux * reach, uy * reach],
          [reach, 0],
          [0, reach],
          [-reach, 0],
          [0, -reach],
        ];
        for (const [ox, oy] of cands) {
          const tx = Math.round(work.x0 + x + 0.5 + ox) - work.x0;
          const ty = Math.round(work.y0 + y + 0.5 + oy) - work.y0;
          const qx = Math.min(rw - 1, Math.max(0, tx));
          const qy = Math.min(rh - 1, Math.max(0, ty));
          const q = qy * rw + qx;
          if (mask[q]! > 0.05) continue;
          for (let c = 0; c < 3; c += 1) fx[i * 3 + c] = fill[i * 3 + c]! + detail[q * 3 + c]! * 0.9;
          break;
        }
      }
    }
  }

  /* mix the effect in with the mask — once, uniformly */
  let touched = 0;
  for (let y = 0; y < rh; y += 1) {
    const gy = work.y0 + y;
    for (let x = 0; x < rw; x += 1) {
      const i = y * rw + x;
      const m = mask[i]!;
      if (m <= 0) continue;
      const gx = work.x0 + x;
      if (!insideClip(gx, gy, stroke.clip, w, h)) continue;
      const a = m * strength;
      const o = (gy * w + gx) * 4;
      data[o] = data[o]! * (1 - a) + fx[i * 3]! * a;
      data[o + 1] = data[o + 1]! * (1 - a) + fx[i * 3 + 1]! * a;
      data[o + 2] = data[o + 2]! * (1 - a) + fx[i * 3 + 2]! * a;
      touched += 1;
    }
  }
  return touched;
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
    if (!RETOUCH_MODES.includes(stroke.mode)) continue;
    touched += applyOneStroke(data, w, h, stroke);
  }
  return touched;
}
