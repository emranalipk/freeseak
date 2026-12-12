/**
 * FreeSeak — the privacy engine (v1.15.01, wave V1.18 — the moat).
 *
 * Regional redaction as ONE pure module: blur, pixelate and blackout
 * over normalized rectangles. No React, no canvas, no DOM — the
 * studio's Privacy layer, the standalone Privacy Guard tool and the bun
 * tests share the same maths.
 *
 * Redaction honesty (the moat's whole point): these operations ALTER
 * THE PIXELS on export — a blackout region survives every later re-encode,
 * because the export bakes exactly what the canvas shows. A blurred face
 * is unrecoverable from the file, and the re-encode strips the metadata
 * that could have identified the camera. Nothing is uploaded anywhere.
 *
 * Regions are stored normalized to the working frame (like retouch
 * strokes), so a region keeps covering the same feature when earlier
 * layers move the composition.
 */

export type PrivacyKind = "blur" | "pixelate" | "blackout";

export interface PrivacyRegion {
  kind: PrivacyKind;
  /** normalized 0..1 relative to the working frame */
  x: number;
  y: number;
  w: number;
  h: number;
  /** 1 .. 100 — blur radius / pixel block size scale */
  strength: number;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

export function regionRect(
  region: PrivacyRegion,
  w: number,
  h: number,
): { x0: number; y0: number; x1: number; y1: number } {
  const ax = clamp01(region.x);
  const ay = clamp01(region.y);
  const bx = clamp01(region.x + clamp01(region.w));
  const by = clamp01(region.y + clamp01(region.h));
  return {
    x0: Math.round(ax * w),
    y0: Math.round(ay * h),
    x1: Math.round(bx * w),
    y1: Math.round(by * h),
  };
}

function boxBlurRectInPlace(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
): void {
  const rw = x1 - x0;
  const rh = y1 - y0;
  if (rw <= 0 || rh <= 0) return;
  const tmp = new Uint8ClampedArray(rw * rh * 4);
  const out = new Uint8ClampedArray(rw * rh * 4);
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
        const i = ((y0 + y) * w + (x0 + sx)) * 4;
        r += data[i]!;
        g += data[i + 1]!;
        b += data[i + 2]!;
        a += data[i + 3]!;
        n += 1;
      }
      const o = (y * rw + x) * 4;
      tmp[o] = r / n;
      tmp[o + 1] = g / n;
      tmp[o + 2] = b / n;
      tmp[o + 3] = a / n;
    }
  }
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
        const i = (sy * rw + x) * 4;
        r += tmp[i]!;
        g += tmp[i + 1]!;
        b += tmp[i + 2]!;
        a += tmp[i + 3]!;
        n += 1;
      }
      const o = (y * rw + x) * 4;
      out[o] = r / n;
      out[o + 1] = g / n;
      out[o + 2] = b / n;
      out[o + 3] = a / n;
    }
  }
  for (let y = 0; y < rh; y += 1) {
    for (let x = 0; x < rw; x += 1) {
      const s = (y * rw + x) * 4;
      const d = ((y0 + y) * w + (x0 + x)) * 4;
      data[d] = out[s]!;
      data[d + 1] = out[s + 1]!;
      data[d + 2] = out[s + 2]!;
      data[d + 3] = out[s + 3]!;
    }
  }
}

/**
 * Apply regions in order, in place on an RGBA buffer. Returns the
 * number of pixels altered (0 for empty regions).
 */
export function applyPrivacyRegions(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  regions: PrivacyRegion[],
): number {
  let touched = 0;
  for (const region of regions) {
    touched += applyOneRegion(data, w, h, region);
  }
  return touched;
}

function applyOneRegion(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  region: PrivacyRegion,
): number {
  const { x0, y0, x1, y1 } = regionRect(region, w, h);
  const rx0 = Math.max(0, x0);
  const ry0 = Math.max(0, y0);
  const rx1 = Math.min(w, x1);
  const ry1 = Math.min(h, y1);
  if (rx1 <= rx0 || ry1 <= ry0) return 0;
  const strength = Math.min(100, Math.max(1, region.strength)) / 100;
  const minDim = Math.min(rx1 - rx0, ry1 - ry0);

  if (region.kind === "blackout") {
    for (let y = ry0; y < ry1; y += 1) {
      for (let x = rx0; x < rx1; x += 1) {
        const i = (y * w + x) * 4;
        data[i] = 16;
        data[i + 1] = 16;
        data[i + 2] = 16;
      }
    }
    return (rx1 - rx0) * (ry1 - ry0);
  }

  if (region.kind === "blur") {
    const radius = Math.max(2, Math.round(((minDim / 10) * strength) / 2));
    boxBlurRectInPlace(data, w, h, rx0, ry0, rx1, ry1, Math.min(radius, Math.floor(minDim / 2)));
    return (rx1 - rx0) * (ry1 - ry0);
  }

  /* pixelate: block means read from a snapshot, blocks clamped at the
     region edge so the rect stays crisp */
  const snapshot = new Uint8ClampedArray(data);
  const block = Math.max(2, Math.round(2 + ((minDim / 10) * strength) / 2));
  for (let by = ry0; by < ry1; by += block) {
    for (let bx = rx0; bx < rx1; bx += block) {
      const bx1 = Math.min(rx1, bx + block);
      const by1 = Math.min(ry1, by + block);
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let y = by; y < by1; y += 1) {
        for (let x = bx; x < bx1; x += 1) {
          const i = (y * w + x) * 4;
          r += snapshot[i]!;
          g += snapshot[i + 1]!;
          b += snapshot[i + 2]!;
          a += snapshot[i + 3]!;
          n += 1;
        }
      }
      const mr = r / n;
      const mg = g / n;
      const mb = b / n;
      const ma = a / n;
      for (let y = by; y < by1; y += 1) {
        for (let x = bx; x < bx1; x += 1) {
          const i = (y * w + x) * 4;
          data[i] = mr;
          data[i + 1] = mg;
          data[i + 2] = mb;
          data[i + 3] = ma;
        }
      }
    }
  }
  return (rx1 - rx0) * (ry1 - ry0);
}

/** local variance inside a rect — the engine tests' honesty probe */
export function regionVariance(
  data: Uint8ClampedArray,
  w: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): number {
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = Math.max(0, y0); y < y1; y += 1) {
    for (let x = Math.max(0, x0); x < x1; x += 1) {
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
