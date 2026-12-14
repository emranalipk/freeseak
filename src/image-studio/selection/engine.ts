/* ============================================================================
 * FreeSeak Image Studio — the shared SELECTION ENGINE (v1.16.05)
 * ----------------------------------------------------------------------------
 * The Improved Plan's §3 engine, implemented as pure functions: one
 * grayscale mask representation, the four combining modes, the V1
 * generators (rectangle, ellipse, freehand lasso, magic wand, brush) and
 * the first commands (feather, invert, select all, clear).
 *
 * The central rules (§1, §10):
 *   - a selection NEVER modifies pixels — it only describes which pixels
 *     a later operation targets (0 = not selected, 255 = fully selected,
 *     partial values = feathered edges);
 *   - everything lives in DOCUMENT coordinates (the post-transform/crop
 *     working frame — the same frame the layer rects use), so zoom, pan
 *     and preview scale can never shift a selection;
 *   - modes and commands are engine operations, never separate tools;
 *   - local processing only — no network, no model, no paid API.
 * ========================================================================== */

/** how the next mask combines with the active one (§3.2 — modes, not tools) */
export type SelectionMode = "replace" | "add" | "subtract" | "intersect";

/** where a committed selection came from (the overlay and help use it) */
export type SelectionSource =
  | "rectangle"
  | "ellipse"
  | "lasso"
  | "wand"
  | "brush"
  | "all"
  | "inverse";

export interface SelectionBounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** the active selection: a grayscale mask in document space */
export interface ActiveSelection {
  data: Uint8Array;
  width: number;
  height: number;
  bounds: SelectionBounds;
  source: SelectionSource;
  /** the feather radius this mask last carried (0 = hard edges) */
  featherRadius: number;
  /** pixel count with mask > 0 — drives the status chip honestly */
  selectedPixels: number;
}

/**
 * the memory honesty rule (§3.4): a 24 MP reference image's mask is
 * ≈24 MB — beyond this the generator refuses BEFORE allocating, with an
 * honest reason. The budget is an acceptance criterion, not advice.
 */
export const MAX_SELECTION_PIXELS = 24_000_000;

export function selectionAllowed(pixels: number): boolean {
  return pixels >= 1 && pixels <= MAX_SELECTION_PIXELS;
}

export type GenerationOutcome =
  | { ok: true; mask: Uint8Array; width: number; height: number }
  | { ok: false; reason: string };

/* ---- bounds & helpers --------------------------------------------------- */

export function boundsOf(mask: Uint8Array, width: number, height: number): SelectionBounds | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      if (mask[row + x]! > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

export function selectedPixelCount(mask: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < mask.length; i += 1) if (mask[i]! > 0) n += 1;
  return n;
}

/** stable hash for the save/load parity tests (FNV-1a over the mask bytes) */
export function hashMask(mask: Uint8Array, width: number, height: number): string {
  let h = 0x811c9dc5;
  h = mix(h, width);
  h = mix(h, height);
  for (let i = 0; i < mask.length; i += 1) h = mix(h, mask[i]!);
  return (h >>> 0).toString(16).padStart(8, "0");
}

function mix(h: number, v: number): number {
  h ^= v & 0xff;
  h = Math.imul(h, 0x01000193);
  h ^= (v >>> 8) & 0xff;
  return Math.imul(h, 0x01000193);
}

/* ---- modes (§3.2) — the four combining operations ----------------------- */

export interface CombinedSelection {
  data: Uint8Array;
  bounds: SelectionBounds;
  source: SelectionSource;
  selectedPixels: number;
  featherRadius: number;
}

/**
 * combine `next` into `active` under `mode`. Both masks must describe the
 * same document frame (same width × height) — the store guarantees it.
 * `feather` reports the incoming mask's feather so the status chip stays
 * honest about what the user last did.
 */
export function combine(
  active: ActiveSelection | null,
  next: { mask: Uint8Array; width: number; height: number },
  mode: SelectionMode,
  meta: { source: SelectionSource; featherRadius?: number },
): ActiveSelection {
  const { width, height } = next;
  if (mode === "replace" || !active || active.width !== width || active.height !== height) {
    const bounds = boundsOf(next.mask, width, height) ?? { x: 0, y: 0, w: 0, h: 0 };
    return {
      data: next.mask,
      width,
      height,
      bounds,
      source: meta.source,
      featherRadius: meta.featherRadius ?? 0,
      selectedPixels: selectedPixelCount(next.mask),
    };
  }
  const out = new Uint8Array(width * height);
  const a = active.data;
  const b = next.mask;
  for (let i = 0; i < out.length; i += 1) {
    const x = a[i]!;
    const y = b[i]!;
    let v: number;
    if (mode === "add") v = Math.max(x, y);
    else if (mode === "subtract") v = Math.max(0, x - y);
    else v = Math.min(x, y); /* intersect */
    out[i] = v;
  }
  const bounds = boundsOf(out, width, height) ?? { x: 0, y: 0, w: 0, h: 0 };
  return {
    data: out,
    width,
    height,
    bounds,
    source: meta.source,
    featherRadius: meta.featherRadius ?? 0,
    selectedPixels: selectedPixelCount(out),
  };
}

/* ---- generators (§5 Phase 1) -------------------------------------------- */

function failIfTooBig(w: number, h: number): GenerationOutcome | null {
  if (!selectionAllowed(w * h)) {
    return {
      ok: false,
      reason: `This picture is too large for a selection (${(w * h / 1e6).toFixed(1)} MP — the honest limit is ${MAX_SELECTION_PIXELS / 1e6} MP). Nothing was allocated.`,
    };
  }
  return null;
}

/** SEL rectangle: a hard mask over the rect, clamped to the frame */
export function rectangleMask(
  width: number,
  height: number,
  rect: { x: number; y: number; w: number; h: number },
): GenerationOutcome {
  const refused = failIfTooBig(width, height);
  if (refused) return refused;
  const mask = new Uint8Array(width * height);
  const x0 = Math.max(0, Math.floor(rect.x));
  const y0 = Math.max(0, Math.floor(rect.y));
  const x1 = Math.min(width, Math.ceil(rect.x + rect.w));
  const y1 = Math.min(height, Math.ceil(rect.y + rect.h));
  for (let y = y0; y < y1; y += 1) {
    mask.fill(255, y * width + x0, y * width + x1);
  }
  return { ok: true, mask, width, height };
}

/** SEL ellipse: inside = 255, the antialiased rim carries partial values */
export function ellipseMask(
  width: number,
  height: number,
  rect: { x: number; y: number; w: number; h: number },
): GenerationOutcome {
  const refused = failIfTooBig(width, height);
  if (refused) return refused;
  const mask = new Uint8Array(width * height);
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const rx = Math.max(0.5, rect.w / 2);
  const ry = Math.max(0.5, rect.h / 2);
  const y0 = Math.max(0, Math.floor(rect.y));
  const y1 = Math.min(height, Math.ceil(rect.y + rect.h));
  const x0 = Math.max(0, Math.floor(rect.x));
  const x1 = Math.min(width, Math.ceil(rect.x + rect.w));
  for (let y = y0; y < y1; y += 1) {
    const ny = (y + 0.5 - cy) / ry;
    for (let x = x0; x < x1; x += 1) {
      const nx = (x + 0.5 - cx) / rx;
      const d = Math.sqrt(nx * nx + ny * ny);
      /* 1px soft rim: full inside, a linear falloff across the boundary */
      if (d <= 1) mask[y * width + x] = 255;
      else if (d < 1 + 1 / Math.min(rx, ry)) {
        mask[y * width + x] = Math.max(0, Math.round(255 * (1 - (d - 1) * Math.min(rx, ry))));
      }
    }
  }
  return { ok: true, mask, width, height };
}

export interface Point {
  x: number;
  y: number;
}

/**
 * SEL freehand lasso: even-odd scanline fill of the (auto-closed)
 * polygon, then a small smoothing of the polygon before the fill so a
 * shaky hand produces a usable boundary (the plan's "closes, smooths,
 * produces a usable mask").
 */
export function lassoMask(
  width: number,
  height: number,
  rawPoints: Point[],
  smoothing: number,
): GenerationOutcome {
  const refused = failIfTooBig(width, height);
  if (refused) return refused;
  if (rawPoints.length < 3) {
    return { ok: false, reason: "A lasso needs at least three points — drag a shape and release." };
  }
  const pts = smoothPolygon(rawPoints, Math.max(0, Math.min(10, smoothing)));
  const mask = new Uint8Array(width * height);
  /* scanline even-odd fill over the closed polygon */
  const edges: { topY: number; bottomY: number; topX: number; slope: number }[] = [];
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i]!;
    const q = pts[(i + 1) % pts.length]!;
    if (p.y === q.y) continue;
    const top = p.y < q.y ? p : q;
    const bottom = p.y < q.y ? q : p;
    edges.push({
      topY: top.y,
      bottomY: bottom.y,
      topX: top.x,
      slope: (bottom.x - top.x) / (bottom.y - top.y),
    });
  }
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));
  for (let y = Math.max(0, Math.floor(minY)); y <= Math.min(height - 1, Math.ceil(maxY)); y += 1) {
    const cy = y + 0.5;
    const xs: number[] = [];
    for (const e of edges) {
      if (cy >= e.topY && cy < e.bottomY) xs.push(e.topX + (cy - e.topY) * e.slope);
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const sx = Math.max(0, Math.ceil(xs[k]! - 0.5));
      const ex = Math.min(width - 1, Math.floor(xs[k + 1]! + 0.5));
      for (let x = sx; x <= ex; x += 1) mask[y * width + x] = 255;
    }
  }
  return { ok: true, mask, width, height };
}

/** Chaikin-style corner cutting, `passes` rounds — smoothing without new deps */
function smoothPolygon(points: Point[], passes: number): Point[] {
  let pts = points;
  for (let p = 0; p < passes; p += 1) {
    const next: Point[] = [];
    for (let i = 0; i < pts.length; i += 1) {
      const cur = pts[i]!;
      const nxt = pts[(i + 1) % pts.length]!;
      next.push({ x: cur.x * 0.75 + nxt.x * 0.25, y: cur.y * 0.75 + nxt.y * 0.25 });
      next.push({ x: cur.x * 0.25 + nxt.x * 0.75, y: cur.y * 0.25 + nxt.y * 0.75 });
    }
    pts = next;
  }
  return pts;
}

export interface WandImageData {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/**
 * SEL magic wand: flood from the seed over pixels whose RGB distance
 * from the seed colour stays within `tolerance` (0-255 scale).
 * `contiguous` off selects EVERY matching pixel in the frame.
 */
export function wandMask(
  image: WandImageData,
  seed: Point,
  tolerance: number,
  contiguous: boolean,
): GenerationOutcome {
  const { width, height, data } = image;
  const refused = failIfTooBig(width, height);
  if (refused) return refused;
  const sx = Math.max(0, Math.min(width - 1, Math.floor(seed.x)));
  const sy = Math.max(0, Math.min(height - 1, Math.floor(seed.y)));
  const si = (sy * width + sx) * 4;
  const r0 = data[si]!;
  const g0 = data[si + 1]!;
  const b0 = data[si + 2]!;
  const tol = Math.max(0, Math.min(255, tolerance));
  const limit = (tol / 255) * 441.67; /* the RGB cube diagonal */
  const matches = (i: number): boolean => {
    const dr = data[i]! - r0;
    const dg = data[i + 1]! - g0;
    const db = data[i + 2]! - b0;
    return Math.sqrt(dr * dr + dg * dg + db * db) <= limit;
  };
  const mask = new Uint8Array(width * height);
  if (!contiguous) {
    for (let p = 0; p < width * height; p += 1) {
      if (matches(p * 4)) mask[p] = 255;
    }
    return { ok: true, mask, width, height };
  }
  const stack: number[] = [sy * width + sx];
  const seen = new Uint8Array(width * height);
  while (stack.length > 0) {
    const p = stack.pop()!;
    if (seen[p]) continue;
    seen[p] = 1;
    if (!matches(p * 4)) continue;
    mask[p] = 255;
    const x = p % width;
    const y = (p / width) | 0;
    if (x > 0) stack.push(p - 1);
    if (x < width - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - width);
    if (y < height - 1) stack.push(p + width);
  }
  return { ok: true, mask, width, height };
}

/**
 * SEL brush: soft circular stamps along the stroke. `add` paints toward
 * 255, remove toward 0; the stamp falls off linearly to the radius edge
 * so the painted correction keeps a feathered boundary of its own.
 */
export function brushStroke(
  target: { mask: Uint8Array; width: number; height: number },
  stroke: Point[],
  radius: number,
  add: boolean,
  strength = 255,
): void {
  const { mask, width, height } = target;
  const r = Math.max(1, radius);
  for (const pt of stroke) {
    const x0 = Math.max(0, Math.floor(pt.x - r));
    const x1 = Math.min(width - 1, Math.ceil(pt.x + r));
    const y0 = Math.max(0, Math.floor(pt.y - r));
    const y1 = Math.min(height - 1, Math.ceil(pt.y + r));
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const d = Math.sqrt((x + 0.5 - pt.x) ** 2 + (y + 0.5 - pt.y) ** 2);
        if (d > r) continue;
        const fall = 1 - d / r;
        const v = Math.round(strength * fall);
        const i = y * width + x;
        if (add) mask[i] = Math.min(255, mask[i]! + v);
        else mask[i] = Math.max(0, mask[i]! - v);
      }
    }
  }
}

/* ---- commands ------------------------------------------------------------ */

export function selectAllMask(width: number, height: number): GenerationOutcome {
  const refused = failIfTooBig(width, height);
  if (refused) return refused;
  const mask = new Uint8Array(width * height);
  mask.fill(255);
  return { ok: true, mask, width, height };
}

/** invert within the whole frame (§3.2: scope shown in UI — whole image) */
export function invertMask(
  active: ActiveSelection,
): { mask: Uint8Array; width: number; height: number } {
  const out = new Uint8Array(active.data.length);
  for (let i = 0; i < out.length; i += 1) out[i] = 255 - active.data[i]!;
  return { mask: out, width: active.width, height: active.height };
}

/**
 * feather: a separable box blur over the mask values (two passes), so a
 * hard selection gains the gradual 255 → 0 edge the plan's §3.1 wants.
 * `radius` 0 returns the mask unchanged. Values stay 0-255; the gradient
 * is measured in the acceptance tests.
 */
export function featherMask(
  input: { mask: Uint8Array; width: number; height: number },
  radius: number,
): { mask: Uint8Array; width: number; height: number } {
  const { width, height } = input;
  const r = Math.max(0, Math.round(radius));
  if (r === 0) return input;
  const tmp = new Uint8Array(width * height);
  const out = new Uint8Array(width * height);
  const span = 2 * r + 1;
  /* horizontal */
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    let sum = 0;
    for (let k = -r; k <= r; k += 1) sum += input.mask[row + Math.min(width - 1, Math.max(0, k))]!;
    for (let x = 0; x < width; x += 1) {
      tmp[row + x] = Math.round(sum / span);
      const outV = input.mask[row + Math.min(width - 1, x + r + 1)]!;
      const inV = input.mask[row + Math.max(0, x - r)]!;
      sum += outV - inV;
    }
  }
  /* vertical */
  for (let x = 0; x < width; x += 1) {
    let sum = 0;
    for (let k = -r; k <= r; k += 1) sum += tmp[Math.min(height - 1, Math.max(0, k)) * width + x]!;
    for (let y = 0; y < height; y += 1) {
      out[y * width + x] = Math.round(sum / span);
      const outV = tmp[Math.min(height - 1, y + r + 1) * width + x]!;
      const inV = tmp[Math.max(0, y - r) * width + x]!;
      sum += outV - inV;
    }
  }
  return { mask: out, width, height };
}

/** feather a COPY (the committed mask stays untouched until re-committed) */
export function featherActive(
  active: ActiveSelection,
  radius: number,
): ActiveSelection & { featherRadius: number } {
  const { mask, width, height } = featherMask({ mask: active.data, width: active.width, height: active.height }, radius);
  return {
    ...active,
    data: mask,
    width,
    height,
    bounds: boundsOf(mask, width, height) ?? { x: 0, y: 0, w: 0, h: 0 },
    selectedPixels: selectedPixelCount(mask),
    featherRadius: radius,
    source: active.source,
  };
}
