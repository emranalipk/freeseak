/**
 * FreeSeak — the pixel-edit engine (v1.16.07, the owner's request:
 * "there should be some common things like Delete, fill color, fill
 * gradient" + the Move tool).
 *
 * One engine behind the SELECTION ACTIONS and the Move tool. Every
 * operation commits as a reversible `pixelEdit` LAYER (rank 6 — after
 * redaction, before resize), so Delete, Fill and Move stay undoable,
 * re-orderable and re-editable exactly like every other studio edit,
 * and the export bakes exactly the previewed pixels (the render-parity
 * contract).
 *
 * Operations (the mask is the committed selection, output-frame coords,
 * RLE-encoded on the layer):
 *  - erase: the selection's contents go transparent (a JPEG export
 *    flattens that to white — the panel says so);
 *  - fill: solid colour or a gradient (horizontal / vertical / diagonal
 *    / radial) across the region's own bounds, feather kept;
 *  - move: the region's contents are lifted and stamped at an offset —
 *    the vacated area goes transparent, the move clips at the document
 *    edge honestly.
 *
 * Pure functions over ImageData arrays — the bun suites pin them.
 */

/** a selection mask stored on the layer: run-length encoded, base64 */
export interface RleMask {
  width: number;
  height: number;
  /** base64 of [value, countLo, countHi] triples (count ≤ 65535) */
  rle: string;
}

export type PixelEditDirection = "h" | "v" | "diag" | "radial";

export interface PixelEditFill {
  kind: "solid" | "gradient";
  /** "#rrggbb" */
  color: string;
  /** gradient's second stop */
  colorTo?: string;
  direction?: PixelEditDirection;
}

export interface PixelEditInput {
  op: "erase" | "fill" | "move";
  mask: RleMask;
  fill?: PixelEditFill;
  /** move offset, output-frame pixels */
  dx?: number;
  dy?: number;
}

/* ---------------- the RLE codec ---------------- */

export function encodeRleMask(data: Uint8Array, width: number, height: number): RleMask {
  const parts: number[] = [];
  let i = 0;
  const n = data.length;
  while (i < n) {
    const v = data[i]!;
    let count = 1;
    while (i + count < n && data[i + count] === v && count < 65535) count += 1;
    parts.push(v, count & 0xff, (count >> 8) & 0xff);
    i += count;
  }
  let bin = "";
  for (const b of parts) bin += String.fromCharCode(b);
  return { width, height, rle: btoa(bin) };
}

export function decodeRleMask(mask: RleMask): Uint8Array {
  const bin = atob(mask.rle);
  const out = new Uint8Array(mask.width * mask.height);
  let o = 0;
  for (let i = 0; i + 2 < bin.length + 1 && o < out.length; i += 3) {
    const v = bin.charCodeAt(i);
    const count = bin.charCodeAt(i + 1) | (bin.charCodeAt(i + 2) << 8);
    for (let k = 0; k < count && o < out.length; k += 1) out[o++] = v;
  }
  return out;
}

/* ---------------- colour ---------------- */

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 0, 0];
  const int = parseInt(m[1]!, 16);
  return [(int >> 16) & 0xff, (int >> 8) & 0xff, int & 0xff];
}

/** the mask's bounding box (for gradient geometry), in mask pixels */
function maskBounds(data: Uint8Array, width: number, height: number): [number, number, number, number] {
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[y * width + x]! > 0) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return [0, 0, width - 1, height - 1];
  return [x0, y0, x1, y1];
}

/**
 * apply one pixel edit in place. `data` is RGBA, `w`/`h` the working
 * canvas (the layer's mask scales to it nearest-neighbour — the working
 * canvas may be at the enhance upscale's density). Deterministic.
 */
export function applyPixelEdit(data: Uint8ClampedArray, w: number, h: number, edit: PixelEditInput): void {
  const maskData = decodeRleMask(edit.mask);
  const mw = edit.mask.width;
  const mh = edit.mask.height;
  /* the mask at working scale (nearest — masks are hard-edged or
     feathered bytes; nearest keeps every level) */
  const m = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    const my = Math.min(mh - 1, Math.floor((y * mh) / h));
    for (let x = 0; x < w; x += 1) {
      const mx = Math.min(mw - 1, Math.floor((x * mw) / w));
      m[y * w + x] = maskData[my * mw + mx]! / 255;
    }
  }

  if (edit.op === "erase") {
    for (let i = 0, p = 0; i < m.length; i += 1, p += 4) {
      const mv = m[i]!;
      if (mv === 0) continue;
      data[p + 3] = data[p + 3]! * (1 - mv);
    }
    return;
  }

  if (edit.op === "fill" && edit.fill) {
    const [r0, g0, b0] = hexToRgb(edit.fill.color);
    const [r1, g1, b1] = edit.fill.kind === "gradient" && edit.fill.colorTo ? hexToRgb(edit.fill.colorTo) : [r0, g0, b0];
    let bx0 = 0, by0 = 0, bw = 1, bh = 1, cx = 0, cy = 0, maxR = 1;
    if (edit.fill.kind === "gradient") {
      const [x0, y0, x1, y1] = maskBounds(maskData, mw, mh);
      bx0 = x0;
      by0 = y0;
      bw = Math.max(1, x1 - x0);
      bh = Math.max(1, y1 - y0);
      cx = x0 + bw / 2;
      cy = y0 + bh / 2;
      maxR = Math.max(bw, bh) / 2 || 1;
    }
    const dir = edit.fill.direction ?? "v";
    for (let y = 0; y < h; y += 1) {
      const my = Math.min(mh - 1, Math.floor((y * mh) / h));
      for (let x = 0; x < w; x += 1) {
        const i = y * w + x;
        const mv = m[i]!;
        if (mv === 0) continue;
        const mx = Math.min(mw - 1, Math.floor((x * mw) / w));
        let t = 0;
        if (edit.fill.kind === "gradient") {
          if (dir === "h") t = (mx - bx0) / bw;
          else if (dir === "v") t = (my - by0) / bh;
          else if (dir === "diag") t = ((mx - bx0) / bw + (my - by0) / bh) / 2;
          else t = Math.min(1, Math.hypot(mx - cx, my - cy) / maxR);
        }
        const p = i * 4;
        data[p] = r0 + (r1 - r0) * t;
        data[p + 1] = g0 + (g1 - g0) * t;
        data[p + 2] = b0 + (b1 - b0) * t;
        data[p + 3] = 255 * mv;
      }
    }
    return;
  }

  if (edit.op === "move") {
    const dx = Math.round(edit.dx ?? 0);
    const dy = Math.round(edit.dy ?? 0);
    if (dx === 0 && dy === 0) return;
    /* 1 — lift the region's pixels (before anything moves) */
    let any = false;
    const lifted = new Uint8ClampedArray(data.length);
    for (let i = 0, p = 0; i < m.length; i += 1, p += 4) {
      const mv = m[i]!;
      if (mv === 0) continue;
      any = true;
      const mv255 = Math.round(mv * 255);
      lifted[p] = data[p]!;
      lifted[p + 1] = data[p + 1]!;
      lifted[p + 2] = data[p + 2]!;
      lifted[p + 3] = (data[p + 3]! * mv255) / 255;
    }
    if (!any) return;
    /* 2 — vacate the source (feather-honest) */
    for (let i = 0, p = 0; i < m.length; i += 1, p += 4) {
      const mv = m[i]!;
      if (mv === 0) continue;
      data[p + 3] = data[p + 3]! * (1 - mv);
    }
    /* 3 — stamp at the offset, clipped at the document edge */
    for (let y = 0; y < h; y += 1) {
      const ty = y + dy;
      if (ty < 0 || ty >= h) continue;
      for (let x = 0; x < w; x += 1) {
        const i = y * w + x;
        const mv = m[i]!;
        if (mv === 0) continue;
        const tx = x + dx;
        if (tx < 0 || tx >= w) continue;
        const sp = i * 4;
        const dp = (ty * w + tx) * 4;
        data[dp] = lifted[sp]!;
        data[dp + 1] = lifted[sp + 1]!;
        data[dp + 2] = lifted[sp + 2]!;
        data[dp + 3] = lifted[sp + 3]!;
      }
    }
  }
}
