/**
 * FreeSeak — the crop & straighten geometry engine (v1.13.0, Image
 * Studio R4 Phase 1).
 *
 * The maths behind the Crop & Rotate tool, extracted from the component
 * per the M4-B inventory's explicit finding: the 300-case property test
 * re-implemented `inscribedRect` instead of importing the real code, so
 * the test proved nothing about the shipped behaviour. The engine now
 * holds the geometry and the test imports it.
 *
 * Engine layer: no React, no tool UI — canvas/DOM creation is the
 * working surface (the platform boundary allows it; the encode/download
 * stages stay in the shared pipeline).
 */

export type Rotation = 0 | 90 | 180 | 270;

export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TransformParams {
  rotation: Rotation;
  straightenDeg: number;
  flipH: boolean;
  flipV: boolean;
}

/** iOS Safari refuses canvases above ~16.7M pixels */
export const MAX_OUTPUT_PIXELS = 16_777_216;

/** the smallest crop box a pointer drag can produce */
export const MIN_CROP = 16;

/**
 * Largest centred, axis-aligned rectangle that stays fully inside a bw×bh
 * rectangle tilted by thetaDeg (|θ| ≤ 15° here). This is what makes the
 * straighten slider honest: the working area is pre-cropped to the tilted
 * image, so there are no empty corners to export by accident.
 * Three regimes: very wide images (height binds), very tall ones (width
 * binds), everything in between (both constraints bind).
 */
export function inscribedRect(bw: number, bh: number, thetaDeg: number): { w: number; h: number } {
  const a = (thetaDeg * Math.PI) / 180;
  const s = Math.abs(Math.sin(a));
  const c = Math.cos(a);
  if (s === 0) return { w: bw, h: bh };
  if (2 * s * c >= bh / bw) {
    return { w: bh / (2 * s), h: bh / (2 * c) };
  }
  if (2 * s * c >= bw / bh) {
    return { w: bw / (2 * c), h: bw / (2 * s) };
  }
  const denom = c * c - s * s;
  return { w: (bw * c - bh * s) / denom, h: (bh * c - bw * s) / denom };
}

/** natural dims after a 90°-step rotation (90/270 swap w and h) */
export function baseDimsAfterRotation(
  width: number,
  height: number,
  rotation: Rotation,
): { w: number; h: number } {
  return rotation === 90 || rotation === 270
    ? { w: height, h: width }
    : { w: width, h: height };
}

/** the full working area as a crop box (the "reset to all of it" shape) */
export function fullBox(rw: number, rh: number): CropRect {
  return { x: 0, y: 0, w: rw, h: rh };
}

/** biggest centred box with the given aspect that fits rw×rh (null for Free) */
export function aspectBox(rw: number, rh: number, aspect: number | null): CropRect | null {
  if (aspect == null || rw <= 0 || rh <= 0) return null;
  let w = rw;
  let h = w / aspect;
  if (h > rh) {
    h = rh;
    w = h * aspect;
  }
  return { x: (rw - w) / 2, y: (rh - h) / 2, w, h };
}

/**
 * keep an existing crop box usable when the working area changes (the
 * straighten slider tightens it): clamp the size, then clamp the position.
 * No minimum is imposed here — MIN_CROP is a DRAG constraint in the tool,
 * not a clamp constraint (a hairline box in a tighter area must survive).
 * Returns null when there is no box or no area to keep it in.
 */
export function clampCrop(
  prev: CropRect | null,
  nw: number,
  nh: number,
): CropRect | null {
  if (!prev || nw <= 0 || nh <= 0) return null;
  const w = Math.min(prev.w, nw);
  const h = Math.min(prev.h, nh);
  return {
    x: Math.max(0, Math.min(prev.x, nw - w)),
    y: Math.max(0, Math.min(prev.y, nh - h)),
    w,
    h,
  };
}

/**
 * draw the composed transform (90° rotation + straighten tilt + flips)
 * centred into an outW×outH canvas, with the source drawn at drawW×drawH
 * (both already carrying whatever scale the caller applies). The preview
 * and the full-resolution download use the SAME transform maths — what
 * you crop is what you download.
 *
 * `target` (v1.16.0): a canvas the caller already allocated and sized —
 * the Studio renderer passes one so every pixel buffer passes its memory
 * budget BEFORE it exists. Without it a canvas is created as before.
 */
export function drawTransformed(
  img: CanvasImageSource,
  t: TransformParams,
  outW: number,
  outH: number,
  drawW: number,
  drawH: number,
  target?: HTMLCanvasElement,
): HTMLCanvasElement {
  const canvas = target ?? document.createElement("canvas");
  if (!target) {
    canvas.width = Math.max(1, Math.round(outW));
    canvas.height = Math.max(1, Math.round(outH));
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas-unsupported");
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(((t.rotation + t.straightenDeg) * Math.PI) / 180);
  ctx.scale(t.flipH ? -1 : 1, t.flipV ? -1 : 1);
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  return canvas;
}

/** the browser-safe scale factor for a rw×rh working area (≤ 1) */
export function scaleForCap(rw: number, rh: number, maxPixels: number = MAX_OUTPUT_PIXELS): number {
  const area = rw * rh;
  return area > maxPixels ? Math.sqrt(maxPixels / area) : 1;
}

/**
 * the full-resolution output: the transformed image at the browser-safe
 * scale, then the crop selection cut out of it (with an optional matte
 * painted first for formats without alpha). Returns the canvas and the
 * scale actually applied, so the tool can be honest about a cap-driven
 * downscale.
 */
export function renderCropOutput(
  img: HTMLImageElement,
  t: TransformParams,
  crop: CropRect,
  rw: number,
  rh: number,
  opts?: { maxPixels?: number; matte?: string },
): { canvas: HTMLCanvasElement; scale: number } {
  const scale = scaleForCap(rw, rh, opts?.maxPixels);
  const full = drawTransformed(
    img,
    t,
    rw * scale,
    rh * scale,
    img.width * scale,
    img.height * scale,
  );
  const cw = Math.max(1, Math.round(crop.w * scale));
  const ch = Math.max(1, Math.round(crop.h * scale));
  const out = document.createElement("canvas");
  out.width = cw;
  out.height = ch;
  const ctx = out.getContext("2d");
  if (!ctx) throw new Error("canvas-unsupported");
  if (opts?.matte) {
    ctx.fillStyle = opts.matte;
    ctx.fillRect(0, 0, cw, ch);
  }
  ctx.drawImage(full, crop.x * scale, crop.y * scale, crop.w * scale, crop.h * scale, 0, 0, cw, ch);
  return { canvas: out, scale };
}

/**
 * the honest output naming: the file is "-cropped" when the selection
 * is smaller than the working area, "-rotated" when only transforms were
 * applied, "-edited" as the fallback.
 */
export function cropSuffix(
  crop: CropRect,
  rw: number,
  rh: number,
  t: TransformParams,
): "cropped" | "rotated" | "edited" {
  const cropped =
    crop.w < rw - 0.5 || crop.h < rh - 0.5 || crop.x > 0.5 || crop.y > 0.5;
  const transformed =
    t.rotation !== 0 || t.straightenDeg !== 0 || t.flipH || t.flipV;
  return cropped ? "cropped" : transformed ? "rotated" : "edited";
}
