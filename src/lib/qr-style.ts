/* ============================================================================
 * QR style engine — module shapes, gradients, art modes, verification.
 * ----------------------------------------------------------------------------
 * v1.5.0. The `qrcode` library still does the encoding — a QR code is a
 * container, and the art can only bend it, never replace it. This module
 * turns the module grid into pixels and keeps the bending honest:
 *
 *   1. buildMatrix    — the raw black/white grid for a payload at an ECC level.
 *   2. renderQrCanvas — the grid drawn with a module style (square, rounded,
 *                       dots, classy, diamond), styled corner eyes in their
 *                       own colours if wanted, a solid or gradient foreground,
 *                       four art modes (the dark modules drawn as the letters
 *                       of a word; a word set into the middle; a word dithered
 *                       into the middle modules; a photo turned into halftone
 *                       — dark module sizes follow the picture's luminance),
 *                       a logo patch and a caption band.
 *   3. verifyQrCanvas — jsQR reads the rendered pixels BACK; the generator
 *                       only shows "verified scannable" when the picture
 *                       decodes to the payload that went in.
 *   4. renderQrSvg    — the same grid as vector shapes (geometric styles;
 *                       art modes and logos need the PNG/JPG/WebP exports).
 *   5. asciiQr        — the same grid as block text for bios and terminals.
 *
 * Error correction pays for the art (High absorbs ~30% damage), and the
 * verifier keeps the promise honest: a code that cannot be read is
 * re-rendered safer or labelled as unverified — never silently shipped.
 * Everything here runs on the device; no byte leaves the browser.
 * ========================================================================== */

import QRCode from "qrcode";
import jsQR from "jsqr";

/* ---- style vocabulary ----------------------------------------------------- */

export type DotStyle = "square" | "rounded" | "dots" | "classy" | "diamond";
export type EyeFrameStyle = "square" | "rounded" | "circle" | "leaf";
export type EyeBallStyle = "square" | "rounded" | "circle" | "diamond";
export type FgMode = "solid" | "linear" | "radial";
export type ArtMode = "none" | "wordDots" | "centerWord" | "dither" | "photo";
export type EccLevel = "L" | "M" | "Q" | "H";

export interface FgStyle {
  mode: FgMode;
  /** solid colour, and the gradient start */
  color: string;
  /** gradient end */
  to: string;
  /** linear-gradient angle in degrees (0 = left→right) */
  angle: number;
}

export interface ArtSpec {
  mode: ArtMode;
  /** the word the art is made of (letters only — spaces never encode) */
  word: string;
  /** the photo for halftone art (mode "photo") — its luminance drives module size */
  photo?: QrLogo | null;
}

export interface QrLogo {
  img: CanvasImageSource;
  width: number;
  height: number;
  name: string;
}

export interface QrStyle {
  dots: DotStyle;
  eyeFrame: EyeFrameStyle;
  eyeBall: EyeBallStyle;
  fg: FgStyle;
  /** "#rrggbb" or "transparent" */
  bg: string;
  art: ArtSpec;
  caption: string;
  logo: QrLogo | null;
  /** custom corner-eye colours — null follows the code colour/gradient */
  eyeFrameColor: string | null;
  eyeBallColor: string | null;
}

export const DEFAULT_FG: FgStyle = {
  mode: "solid",
  color: "#173B70",
  to: "#3E8E5A",
  angle: 45,
};

export const DEFAULT_STYLE: QrStyle = {
  dots: "square",
  eyeFrame: "square",
  eyeBall: "square",
  fg: DEFAULT_FG,
  bg: "#FFFFFF",
  art: { mode: "none", word: "", photo: null },
  caption: "",
  logo: null,
  eyeFrameColor: null,
  eyeBallColor: null,
};

export const DOT_STYLES: { value: DotStyle; label: string }[] = [
  { value: "square", label: "Square — classic" },
  { value: "rounded", label: "Rounded — soft" },
  { value: "dots", label: "Dots — modern" },
  { value: "classy", label: "Classy — alternating" },
  { value: "diamond", label: "Diamond — sharp" },
];

export const EYE_FRAME_STYLES: { value: EyeFrameStyle; label: string }[] = [
  { value: "square", label: "Square" },
  { value: "rounded", label: "Rounded" },
  { value: "circle", label: "Circle" },
  { value: "leaf", label: "Leaf" },
];

export const EYE_BALL_STYLES: { value: EyeBallStyle; label: string }[] = [
  { value: "square", label: "Square" },
  { value: "rounded", label: "Rounded" },
  { value: "circle", label: "Circle" },
  { value: "diamond", label: "Diamond" },
];

export const ART_MODES: { value: ArtMode; label: string }[] = [
  { value: "none", label: "No art — standard pattern" },
  { value: "wordDots", label: "Word module letters — the dark modules are drawn as your word" },
  { value: "centerWord", label: "Word in the middle — set into a clean patch" },
  { value: "dither", label: "Word pattern (beta) — dithered into the middle modules" },
  { value: "photo", label: "Photo halftone — dark module sizes follow your picture" },
];

/* ---- module grid ----------------------------------------------------------- */

/** the black/white grid for a payload at an ECC level; throws when the
    payload is too long for a QR code at that level */
export function buildMatrix(payload: string, ecc: EccLevel): boolean[][] {
  const qr = QRCode.create(payload, { errorCorrectionLevel: ecc });
  const n = qr.modules.size;
  const grid: boolean[][] = [];
  for (let r = 0; r < n; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < n; c++) row.push(qr.modules.get(r, c) === 1);
    grid.push(row);
  }
  return grid;
}

/** inside one of the three 7×7 finder (eye) zones? */
function isEye(r: number, c: number, n: number): boolean {
  const inCorner = (ro: number, co: number) =>
    r >= ro && r < ro + 7 && c >= co && c < co + 7;
  return inCorner(0, 0) || inCorner(0, n - 7) || inCorner(n - 7, 0);
}

/* ---- paint ------------------------------------------------------------------ */

/** fill style for one code: solid colour, or a canvas gradient across the
    code area (angle in degrees, radial centred) */
function makePaint(
  ctx: CanvasRenderingContext2D,
  fg: FgStyle,
  x: number,
  y: number,
  w: number,
): string | CanvasGradient {
  if (fg.mode === "solid") return fg.color;
  if (fg.mode === "radial") {
    const g = ctx.createRadialGradient(
      x + w / 2, y + w / 2, w * 0.05,
      x + w / 2, y + w / 2, w * 0.72,
    );
    g.addColorStop(0, fg.color);
    g.addColorStop(1, fg.to);
    return g;
  }
  const rad = (fg.angle * Math.PI) / 180;
  const cx = x + w / 2;
  const cy = y + w / 2;
  const half = w / 2;
  const g = ctx.createLinearGradient(
    cx - Math.cos(rad) * half, cy - Math.sin(rad) * half,
    cx + Math.cos(rad) * half, cy + Math.sin(rad) * half,
  );
  g.addColorStop(0, fg.color);
  g.addColorStop(1, fg.to);
  return g;
}

/* ---- shapes ------------------------------------------------------------------ */

/** rounded rect helper (ctx.roundRect is missing on older browsers; radii
    may be given per corner: [tl, tr, br, bl]) */
export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | number[],
) {
  const radii = Array.isArray(r) ? r : [r, r, r, r];
  if (typeof ctx.roundRect === "function") {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radii);
    return;
  }
  const [tl, tr, br, bl] = radii;
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.arcTo(x + w, y, x + w, y + tr, tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
  ctx.lineTo(x + bl, y + h);
  ctx.arcTo(x, y + h, x, y + h - bl, bl);
  ctx.lineTo(x, y + tl);
  ctx.arcTo(x, y, x + tl, y, tl);
  ctx.closePath();
}

function drawModuleShape(
  ctx: CanvasRenderingContext2D,
  style: DotStyle,
  r: number,
  c: number,
  x: number,
  y: number,
  cell: number,
  scale = 1,
) {
  /* the halftone inset — scale 1 fills the cell exactly as before */
  const inset = (cell * (1 - scale)) / 2;
  const sx = x + inset;
  const sy = y + inset;
  const s = cell * scale;
  const m = sx + s / 2;
  const mm = sy + s / 2;
  switch (style) {
    case "square":
      ctx.fillRect(sx, sy, s, s);
      break;
    case "rounded":
      roundRect(ctx, sx, sy, s, s, s * 0.34);
      ctx.fill();
      break;
    case "dots": {
      ctx.beginPath();
      ctx.arc(m, mm, s * 0.46, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "classy": {
      /* two diagonal corners rounded, orientation alternating per module */
      const flip = (r + c) % 2 === 0;
      const rr = s * 0.5;
      roundRect(ctx, sx, sy, s, s, flip ? [rr, 0, rr, 0] : [0, rr, 0, rr]);
      ctx.fill();
      break;
    }
    case "diamond": {
      ctx.beginPath();
      ctx.moveTo(m, sy);
      ctx.lineTo(sx + s, mm);
      ctx.lineTo(m, sy + s);
      ctx.lineTo(sx, mm);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }
}

/* ---- corner eyes --------------------------------------------------------------- */

/** draw one 7×7 finder eye (frame ring + centre ball) at module coords —
    frame and ball take their own paints so the corners can carry colours
    independent of the code fill */
function drawEye(
  ctx: CanvasRenderingContext2D,
  r0: number,
  c0: number,
  cell: number,
  off: number,
  frame: EyeFrameStyle,
  ball: EyeBallStyle,
  framePaint: string | CanvasGradient,
  ballPaint: string | CanvasGradient,
) {
  const x = off + c0 * cell;
  const y = off + r0 * cell;
  ctx.fillStyle = framePaint;
  ctx.strokeStyle = framePaint;

  /* the frame: 7×7 outer with a 5×5 hole, one path filled even-odd */
  const outer7 = 7 * cell;
  const inner5 = 5 * cell;
  const ix = x + cell;
  const iy = y + cell;
  ctx.beginPath();
  if (frame === "circle") {
    ctx.arc(x + outer7 / 2, y + outer7 / 2, outer7 / 2, 0, Math.PI * 2);
    ctx.moveTo(ix + inner5 / 2, iy);
    ctx.arc(ix + inner5 / 2, iy + inner5 / 2, inner5 / 2, 0, Math.PI * 2, true);
  } else {
    const ro = frame === "rounded" ? outer7 * 0.3 : outer7 * 0.24;
    /* leaf: the outer corners facing AWAY from the code centre are round,
       the inner-facing corners stay sharp */
    const away = r0 === 0 && c0 === 0 ? 0 : r0 === 0 ? 1 : 2;
    if (frame === "leaf") {
      const rr = outer7 * 0.34;
      const radii =
        away === 0 ? [rr, 0, rr, 0] : away === 1 ? [0, rr, 0, rr] : [rr, 0, 0, rr];
      roundRect(ctx, x, y, outer7, outer7, radii);
    } else {
      roundRect(ctx, x, y, outer7, outer7, ro);
    }
    const ri = frame === "rounded" ? inner5 * 0.3 : inner5 * 0.2;
    /* reverse winding so the hole punches out under even-odd fill */
    ctx.moveTo(ix + ri, iy);
    ctx.lineTo(ix + inner5 - ri, iy);
    ctx.arcTo(ix + inner5, iy, ix + inner5, iy + ri, ri);
    ctx.lineTo(ix + inner5, iy + inner5 - ri);
    ctx.arcTo(ix + inner5, iy + inner5, ix + inner5 - ri, iy + inner5, ri);
    ctx.lineTo(ix + ri, iy + inner5);
    ctx.arcTo(ix, iy + inner5, ix, iy + inner5 - ri, ri);
    ctx.lineTo(ix, iy + ri);
    ctx.arcTo(ix, iy, ix + ri, iy, ri);
    ctx.closePath();
  }
  ctx.fill("evenodd");

  /* the ball: solid 3×3 centre */
  const bx = off + (c0 + 2) * cell;
  const by = off + (r0 + 2) * cell;
  const ball7 = 3 * cell;
  ctx.fillStyle = ballPaint;
  ctx.beginPath();
  switch (ball) {
    case "square":
      ctx.rect(bx, by, ball7, ball7);
      break;
    case "rounded":
      roundRect(ctx, bx, by, ball7, ball7, ball7 * 0.42);
      break;
    case "circle":
      ctx.arc(bx + ball7 / 2, by + ball7 / 2, ball7 / 2, 0, Math.PI * 2);
      break;
    case "diamond": {
      const mx = bx + ball7 / 2;
      const my = by + ball7 / 2;
      ctx.moveTo(mx, by);
      ctx.lineTo(bx + ball7, my);
      ctx.lineTo(mx, by + ball7);
      ctx.lineTo(bx, my);
      ctx.closePath();
      break;
    }
  }
  ctx.fill();
}

/* ---- art helpers ------------------------------------------------------------------ */

/** letter glyphs for word-dots art: the dark modules are drawn as the
    characters of the word, cycling so the word repeats across the code */
function wordGlyph(word: string): string[] {
  const chars = word.toUpperCase().replace(/\s+/g, "").split("");
  return chars.length > 0 ? chars : ["F", "R", "E", "E"];
}

/** luminance (0–255) of a rendered word tile, sampled per module */
function tileLuminance(data: Uint8ClampedArray, w: number, x0: number, y0: number, s: number): number {
  let sum = 0;
  let count = 0;
  for (let y = y0; y < y0 + s && y < w; y += 2) {
    for (let x = x0; x < x0 + s && x < w; x += 2) {
      const i = (y * w + x) * 4;
      sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      count++;
    }
  }
  return count > 0 ? sum / count : 255;
}

/** per-module luminance (0 = black, 1 = white) of the photo, cover-fitted
    over the whole code area — the halftone size map */
function photoLuminanceGrid(photo: QrLogo, n: number): Float32Array | null {
  const c = document.createElement("canvas");
  c.width = n;
  c.height = n;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const cover = Math.max(n / photo.width, n / photo.height);
  const w = photo.width * cover;
  const h = photo.height * cover;
  ctx.drawImage(photo.img, (n - w) / 2, (n - h) / 2, w, h);
  const data = ctx.getImageData(0, 0, n, n).data;
  const grid = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const j = i * 4;
    grid[i] = (0.2126 * data[j] + 0.7152 * data[j + 1] + 0.0722 * data[j + 2]) / 255;
  }
  return grid;
}

/** how many centre modules the art may take: clear of the three 7×7 eyes
    plus a 1-module buffer, capped so art never dominates the code */
function centerSpan(n: number): number {
  const cap = n - 16; /* (n − span)/2 must clear the 7-module eyes */
  if (cap < 7) return 0; /* code too small for centre art */
  return Math.min(Math.max(Math.round(n * 0.3), 7), cap);
}

/** render the art word onto an offscreen tile at `px` resolution; returns
    null when the word cannot be fitted legibly at that resolution */
function renderWordTile(word: string, px: number): HTMLCanvasElement | null {
  const c = document.createElement("canvas");
  c.width = px;
  c.height = px;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.fillStyle = "#000000";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = word.toUpperCase().split(/\s+/).filter(Boolean).slice(0, 2);
  if (lines.length === 0) return null;
  const per = px / lines.length;
  let fontPx = per * 0.78;
  for (let guard = 0; guard < 24; guard++) {
    ctx.font = `700 ${fontPx}px system-ui, -apple-system, sans-serif`;
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (widest <= px * 0.94 || fontPx <= 4) break;
    fontPx *= 0.9;
  }
  ctx.font = `700 ${fontPx}px system-ui, -apple-system, sans-serif`;
  lines.forEach((l, i) => {
    ctx.fillText(l, px / 2, per * (i + 0.5), px * 0.96);
  });
  return c;
}

/** dither the word tile into the centre of the grid: modules whose tile
    luminance is dark are forced black, light ones forced white. The code's
    own data in that area is sacrificed — High error correction absorbs it,
    and the verifier has the final say. */
function ditherCenter(grid: boolean[][], word: string): { grid: boolean[][]; span: number } | null {
  const n = grid.length;
  const span = centerSpan(n);
  if (span < 7) return null;
  const px = span * 8;
  const tile = renderWordTile(word, px);
  if (!tile) return null;
  const tctx = tile.getContext("2d", { willReadFrequently: true });
  if (!tctx) return null;
  const data = tctx.getImageData(0, 0, px, px).data;
  const out = grid.map((row) => row.slice());
  const startR = Math.floor((n - span) / 2);
  const startC = Math.floor((n - span) / 2);
  const s = px / span;
  for (let r = 0; r < span; r++) {
    for (let c = 0; c < span; c++) {
      const lum = tileLuminance(data, px, Math.round(c * s), Math.round(r * s), Math.ceil(s));
      out[startR + r][startC + c] = lum < 140;
    }
  }
  return { grid: out, span };
}

/* ---- the renderer ------------------------------------------------------------------ */

export interface RenderRequest {
  payload: string;
  ecc: EccLevel;
  marginModules: number;
  sizePx: number;
  style: QrStyle;
}

export interface QrRender {
  canvas: HTMLCanvasElement;
  /** module count of the encoded code (side length of the grid) */
  moduleCount: number;
  /** the base grid (art unmodified) — the SVG and ASCII exports use this */
  grid: boolean[][];
  /** honest notes the UI should surface (art fell back, patch filled …) */
  notes: string[];
}

export function renderQrCanvas(req: RenderRequest): QrRender {
  const { payload, ecc, sizePx, style } = req;
  const margin = Math.max(0, Math.min(8, Math.round(req.marginModules)));
  const base = buildMatrix(payload, ecc);
  const n = base.length;
  const notes: string[] = [];

  const art = style.art;
  const word = art.word.trim();
  let grid = base;
  let centerSpanPx = 0;

  if (art.mode === "dither" && word) {
    const dith = ditherCenter(base, word);
    if (dith) {
      grid = dith.grid;
      centerSpanPx = dith.span;
    } else {
      notes.push(
        "This code has too few modules for the word pattern — the middle word was skipped.",
      );
    }
  }

  const caption = style.caption.trim();
  const band = caption ? Math.round(sizePx * 0.16) : 0;
  const canvas = document.createElement("canvas");
  canvas.width = sizePx;
  canvas.height = sizePx + band;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas-unsupported");

  const cell = sizePx / (n + margin * 2);
  const off = margin * cell;
  const codeW = n * cell;

  /* background — a transparent canvas keeps alpha for PNG/WebP */
  if (style.bg !== "transparent") {
    ctx.fillStyle = style.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const paint = makePaint(ctx, style.fg, off, off, codeW);

  /* modules — the dark cells, in the chosen shape, or as word letters */
  const glyphs = art.mode === "wordDots" && word ? wordGlyph(word) : null;
  ctx.fillStyle = paint;
  if (glyphs) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${Math.round(cell * 0.98)}px system-ui, -apple-system, sans-serif`;
  }
  /* photo halftone: the photo's luminance at each dark module sets its size */
  let lumGrid: Float32Array | null = null;
  if (art.mode === "photo" && art.photo) {
    lumGrid = photoLuminanceGrid(art.photo, n);
    if (lumGrid) {
      notes.push(
        "Halftone: each dark module's size follows your photo — the test scan below still has the final say.",
      );
    }
  }
  let glyphIndex = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!grid[r][c] || isEye(r, c, n)) continue;
      const x = off + c * cell;
      const y = off + r * cell;
      if (glyphs) {
        ctx.fillText(glyphs[glyphIndex % glyphs.length], x + cell / 2, y + cell / 2);
        glyphIndex++;
      } else {
        const scale = lumGrid ? 0.34 + (1 - lumGrid[r * n + c]) * 0.56 : 1;
        drawModuleShape(ctx, style.dots, r, c, x, y, cell, scale);
      }
    }
  }

  /* the three eyes — drawn last so their shapes stay crisp; each takes its
     own colour when the design sets one */
  const framePaint = style.eyeFrameColor ?? paint;
  const ballPaint = style.eyeBallColor ?? paint;
  drawEye(ctx, 0, 0, cell, off, style.eyeFrame, style.eyeBall, framePaint, ballPaint);
  drawEye(ctx, 0, n - 7, cell, off, style.eyeFrame, style.eyeBall, framePaint, ballPaint);
  drawEye(ctx, n - 7, 0, cell, off, style.eyeFrame, style.eyeBall, framePaint, ballPaint);

  /* centre word: a clean patch with the word set into it */
  if (art.mode === "centerWord" && word) {
    const span = centerSpan(n);
    if (span >= 7) {
      const px = span * cell;
      const px0 = off + ((n - span) / 2) * cell;
      const patchColor = style.bg !== "transparent" ? style.bg : "#FFFFFF";
      if (style.bg === "transparent") {
        notes.push(
          "A transparent background cannot hold the centre word — the patch is filled white. Use a solid background to control its colour.",
        );
      }
      ctx.fillStyle = patchColor;
      roundRect(ctx, px0, px0, px, px, px * 0.18);
      ctx.fill();
      ctx.fillStyle = paint;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const tile = renderWordTile(word, 320);
      if (tile) {
        /* draw the fitted word at canvas resolution for crispness */
        const lines = word.toUpperCase().split(/\s+/).filter(Boolean).slice(0, 2);
        const per = px / lines.length;
        let fontPx = per * 0.78;
        for (let guard = 0; guard < 24; guard++) {
          ctx.font = `700 ${fontPx}px system-ui, -apple-system, sans-serif`;
          const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
          if (widest <= px * 0.92 || fontPx <= 6) break;
          fontPx *= 0.9;
        }
        ctx.font = `700 ${fontPx}px system-ui, -apple-system, sans-serif`;
        lines.forEach((l, i) => {
          ctx.fillText(l, px0 + px / 2, px0 + per * (i + 0.5), px * 0.94);
        });
      }
      centerSpanPx = span;
    } else {
      notes.push(
        "This code has too few modules for a centre word — the word was skipped.",
      );
    }
  }

  /* logo — a clean patch in the middle (wins over centre art if both set) */
  if (style.logo) {
    if (centerSpanPx > 0) {
      notes.push("The logo replaced the centre word — both want the middle of the code.");
    }
    const patch = Math.round(sizePx * 0.26);
    const pad = (sizePx - patch) / 2;
    const patchColor = style.bg !== "transparent" ? style.bg : "#FFFFFF";
    ctx.fillStyle = patchColor;
    roundRect(ctx, pad, pad, patch, patch, patch * 0.18);
    ctx.fill();
    const inner = patch * 0.74;
    const scale = Math.min(inner / style.logo.width, inner / style.logo.height);
    const w = style.logo.width * scale;
    const h = style.logo.height * scale;
    ctx.drawImage(style.logo.img, (sizePx - w) / 2, (sizePx - h) / 2, w, h);
  }

  /* caption band under the code */
  if (caption && band > 0) {
    ctx.fillStyle = style.bg !== "transparent" ? style.bg : "#FFFFFF";
    ctx.fillRect(0, sizePx, sizePx, band);
    const fontPx = Math.max(18, Math.round(sizePx * 0.075));
    ctx.fillStyle = style.fg.mode === "solid" ? style.fg.color : style.fg.color;
    ctx.font = `700 ${fontPx}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(caption, sizePx / 2, sizePx + band / 2, sizePx * 0.9);
  }

  return { canvas, moduleCount: n, grid: base, notes };
}

/* ---- verification ------------------------------------------------------------------ */

/** read the rendered picture back with jsQR — returns the decoded text, or
    null when the pixels do not decode to anything */
export function verifyQrCanvas(canvas: HTMLCanvasElement): string | null {
  const attempts: number[] = [320, Math.min(canvas.width, 1024)];
  for (const target of attempts) {
    const scale = Math.min(1, target / Math.max(canvas.width, canvas.height));
    const w = Math.max(80, Math.round(canvas.width * scale));
    const h = Math.max(80, Math.round(canvas.height * scale));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(canvas, 0, 0, w, h);
    const res = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, {
      inversionAttempts: "attemptBoth",
    });
    if (res?.data) return res.data;
  }
  return null;
}

/* ---- SVG export --------------------------------------------------------------------- */

/** SVG path for a rounded rect with per-corner radii */
function rrPath(x: number, y: number, w: number, h: number, radii: number[]): string {
  const [tl, tr, br, bl] = radii;
  return (
    `M${x + tl},${y} L${x + w - tr},${y} Q${x + w},${y} ${x + w},${y + tr} ` +
    `L${x + w},${y + h - br} Q${x + w},${y + h} ${x + w - br},${y + h} ` +
    `L${x + bl},${y + h} Q${x},${y + h} ${x},${y + h - bl} ` +
    `L${x},${y + tl} Q${x},${y} ${x + tl},${y} Z`
  );
}

function svgGradientDef(fg: FgStyle, id: string): string {
  if (fg.mode === "solid") return "";
  if (fg.mode === "radial") {
    return (
      `<radialGradient id="${id}" cx="0.5" cy="0.5" r="0.72">` +
      `<stop offset="0" stop-color="${fg.color}"/><stop offset="1" stop-color="${fg.to}"/>` +
      `</radialGradient>`
    );
  }
  const rad = (fg.angle * Math.PI) / 180;
  const x1 = (0.5 - Math.cos(rad) / 2).toFixed(4);
  const y1 = (0.5 - Math.sin(rad) / 2).toFixed(4);
  const x2 = (0.5 + Math.cos(rad) / 2).toFixed(4);
  const y2 = (0.5 + Math.sin(rad) / 2).toFixed(4);
  return (
    `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">` +
    `<stop offset="0" stop-color="${fg.color}"/><stop offset="1" stop-color="${fg.to}"/>` +
    `</linearGradient>`
  );
}

/**
 * The styled code as vector shapes — geometric module styles, corner eyes
 * and gradients translate; the art modes, logo and caption do not (they are
 * raster effects), so callers keep the SVG button honest with a note.
 */
export function renderQrSvg(req: Omit<RenderRequest, "sizePx">): string {
  const { payload, ecc, style } = req;
  const margin = Math.max(0, Math.min(8, Math.round(req.marginModules)));
  const grid = buildMatrix(payload, ecc);
  const n = grid.length;
  const total = n + margin * 2;
  const paint = style.fg.mode === "solid" ? style.fg.color : "url(#fsfg)";

  const defs = svgGradientDef(style.fg, "fsfg");
  const body: string[] = [];
  if (style.bg !== "transparent") {
    body.push(`<rect width="${total}" height="${total}" fill="${style.bg}"/>`);
  }

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!grid[r][c] || isEye(r, c, n)) continue;
      const x = margin + c;
      const y = margin + r;
      switch (style.dots) {
        case "square":
          body.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`);
          break;
        case "rounded":
          body.push(`<rect x="${x}" y="${y}" width="1" height="1" rx="0.34"/>`);
          break;
        case "dots":
          body.push(`<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.46"/>`);
          break;
        case "classy": {
          /* alternating rounded pair — same look as the canvas renderer */
          const flip = (r + c) % 2 === 0;
          body.push(`<path d="${rrPath(x, y, 1, 1, flip ? [0.5, 0, 0.5, 0] : [0, 0.5, 0, 0.5])}"/>`);
          break;
        }
        case "diamond":
          body.push(
            `<path d="M${x + 0.5},${y} L${x + 1},${y + 0.5} L${x + 0.5},${y + 1} L${x},${y + 0.5} Z"/>`,
          );
          break;
      }
    }
  }

  /* eyes: even-odd ring + ball, at the three corners — custom eye colours
     ride as per-element fills that override the group fill */
  const eyeFrameFill = style.eyeFrameColor ? ` fill="${style.eyeFrameColor}"` : "";
  const eyeBallFill = style.eyeBallColor ? ` fill="${style.eyeBallColor}"` : "";
  const eyes: [number, number][] = [
    [margin, margin],
    [margin + n - 7, margin],
    [margin, margin + n - 7],
  ];
  for (const [ex, ey] of eyes) {
    if (style.eyeFrame === "circle") {
      body.push(
        `<path${eyeFrameFill} fill-rule="evenodd" d="M${ex + 3.5},${ey} a3.5,3.5 0 1,0 0.001,0 Z ` +
          `M${ex + 2.5},${ey + 1} a1.5,1.5 0 1,1 -0.001,0 Z"/>`,
      );
    } else {
      const ro = style.eyeFrame === "rounded" ? 2.1 : 1.7;
      const ri = style.eyeFrame === "rounded" ? 1.5 : 1.0;
      body.push(
        `<path${eyeFrameFill} fill-rule="evenodd" d="${rrPath(ex, ey, 7, 7, [ro, ro, ro, ro])} ` +
          `${rrPath(ex + 1, ey + 1, 5, 5, [ri, ri, ri, ri])}"/>`,
      );
    }
    const bx = ex + 2;
    const by = ey + 2;
    switch (style.eyeBall) {
      case "square":
        body.push(`<rect${eyeBallFill} x="${bx}" y="${by}" width="3" height="3"/>`);
        break;
      case "rounded":
        body.push(`<rect${eyeBallFill} x="${bx}" y="${by}" width="3" height="3" rx="1.26"/>`);
        break;
      case "circle":
        body.push(`<circle${eyeBallFill} cx="${bx + 1.5}" cy="${by + 1.5}" r="1.5"/>`);
        break;
      case "diamond":
        body.push(
          `<path${eyeBallFill} d="M${bx + 1.5},${by} L${bx + 3},${by + 1.5} L${bx + 1.5},${by + 3} L${bx},${by + 1.5} Z"/>`,
        );
        break;
    }
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" ` +
    `shape-rendering="geometricPrecision">` +
    (defs ? `<defs>${defs}</defs>` : "") +
    `<g fill="${paint}">${body.join("")}</g></svg>`
  );
}

/* ---- ASCII export --------------------------------------------------------------------- */

/** the grid as block text — two characters per module so it stays square in
    monospace, with one blank module of quiet zone on every side */
export function asciiQr(req: Omit<RenderRequest, "sizePx">): { text: string; tooWide: boolean } {
  const { payload, ecc } = req;
  const margin = Math.max(1, Math.min(8, Math.round(req.marginModules)));
  const grid = buildMatrix(payload, ecc);
  const n = grid.length;
  const lines: string[] = [];
  const blankRow = "  ".repeat(n + margin * 2);
  lines.push(blankRow);
  for (let r = 0; r < n; r++) {
    let line = "  ".repeat(margin);
    for (let c = 0; c < n; c++) line += grid[r][c] ? "██" : "  ";
    line += "  ".repeat(margin);
    lines.push(line);
  }
  lines.push(blankRow);
  return { text: lines.join("\n"), tooWide: (n + margin * 2) * 2 > 240 };
}

/* ---- print sizing --------------------------------------------------------------------- */

export interface PrintSizeHint {
  min: number;
  comfortable: number;
  /** both values restated in the other unit */
  minOther: string;
  comfyOther: string;
}

/**
 * The print rule of thumb: scanning distance ÷ 10 is the minimum code width,
 * ÷ 7 is comfortable. (Distance ÷ 10 keeps the module angle small enough for
 * phone cameras; closer scanning tolerates smaller codes, never the reverse.)
 */
export function printSizeHint(distance: number, unit: "cm" | "inch"): PrintSizeHint {
  const d = Math.max(0, distance);
  const min = d / 10;
  const comfy = d / 7;
  const toOther = (v: number) =>
    unit === "cm" ? `${(v / 2.54).toFixed(1)} in` : `${(v * 2.54).toFixed(1)} cm`;
  return {
    min,
    comfortable: comfy,
    minOther: toOther(min),
    comfyOther: toOther(comfy),
  };
}

/** a physical width in cm at a DPI → the pixel size to render for print */
export function cmToPixels(cm: number, dpi: number): number {
  return Math.round((cm / 2.54) * Math.max(72, Math.min(1200, dpi)));
}
