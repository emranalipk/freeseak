/**
 * FreeSeak Image Studio — preview ↔ export parity harness (v1.16.0,
 * task 6 of the reliability plan).
 *
 * This file is bundled for the BROWSER (scripts/test-render-parity.mjs
 * runs `bun build` on it) and exposes `window.__parity`: a small remote
 * control over the REAL render engine, export manager, asset decoder and
 * layer commands — no doubles. It only prepares sources and documents,
 * keeps pixel buffers page-side (nothing large crosses to the driver)
 * and answers the driver's questions with plain numbers.
 *
 * Run: node scripts/test-render-parity.mjs
 */
import { StudioRenderer } from "@/image-studio/rendering/render-engine";
import {
  exportDocument,
  exportNeedsMatte,
} from "@/image-studio/export/export-manager";
import { studioAssets } from "@/image-studio/assets/asset-manager";
import { createDocument } from "@/image-studio/document/document-factory";
import {
  addLayer,
  setExportSettings,
  updateLayerSettings,
} from "@/image-studio/document/commands";
import type {
  ExportSettings,
  ImageDocument,
  ImageLayer,
  LayerType,
} from "@/image-studio/document/document-types";

/* ---- pixel buffers (kept page-side; the driver only sees handles) --------- */

interface Buf {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Rgb = [number, number, number];

type PaintSpec =
  | { kind: "photo" | "gradient" | "alpha" | "corners" | "portrait"; w: number; h: number }
  | { kind: "checker"; w: number; h: number; cell: number }
  | { kind: "noise"; w: number; h: number; seed: number }
  | { kind: "flat"; w: number; h: number; rgb: Rgb }
  | { kind: "quads"; w: number; h: number; colours: Rgb[] };

type Mime = "image/jpeg" | "image/png";

interface LayerOp {
  type: LayerType;
  /** merged into the layer's `settings` (enhance / tone / resize) */
  settings?: Record<string, unknown>;
  rect?: Rect;
  straightenDeg?: number;
  rotation?: 0 | 90 | 180 | 270;
  flipH?: boolean;
  flipV?: boolean;
  strokes?: unknown[];
  regions?: unknown[];
}

interface Levels {
  inBlack: number;
  inWhite: number;
  outBlack: number;
  outWhite: number;
}

const buffers = new Map<string, Buf>();
const blobs = new Map<string, Blob>();
const docs = new Map<string, ImageDocument>();
const renderer = new StudioRenderer();
let seq = 0;

const newId = (prefix: string): string => `${prefix}${(seq += 1)}`;

function keep(buf: Buf): string {
  const id = newId("buf");
  buffers.set(id, buf);
  return id;
}

function take(id: string): Buf {
  const buf = buffers.get(id);
  if (!buf) throw new Error(`unknown buffer ${id}`);
  return buf;
}

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  return ctx;
}

function readCanvas(canvas: HTMLCanvasElement): Buf {
  const data = context(canvas).getImageData(0, 0, canvas.width, canvas.height).data;
  return { width: canvas.width, height: canvas.height, data: new Uint8ClampedArray(data) };
}

function canvasOf(buf: Buf): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = buf.width;
  canvas.height = buf.height;
  const ctx = context(canvas);
  const image = ctx.createImageData(buf.width, buf.height);
  image.data.set(buf.data);
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function liveDoc(docId: string): { doc: ImageDocument; source: HTMLImageElement } {
  const doc = docs.get(docId);
  const asset = doc ? studioAssets().get(doc.asset.id) : null;
  const source = asset && !asset.released ? asset.img : null;
  if (!doc || !source) throw new Error(`no live source for document ${docId}`);
  return { doc, source };
}

/* ---- source painting ----------------------------------------------------- */

function paint(spec: PaintSpec): HTMLCanvasElement {
  const w = spec.w;
  const h = spec.h;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = context(canvas);
  const rgb = (c: Rgb): string => `rgb(${c[0]},${c[1]},${c[2]})`;
  const half = Math.floor(h / 2);
  switch (spec.kind) {
    case "photo":
      /* a landscape: a sky that lightens towards the ground, a lawn, a
         sun and a red roof — flat, exact, opaque */
      for (let y = 0; y < h; y += 1) {
        const t = y / (h - 1);
        ctx.fillStyle = `rgb(${Math.round(70 + 120 * t)},${Math.round(140 + 90 * t)},${Math.round(230 + 25 * t)})`;
        ctx.fillRect(0, y, w, 1);
      }
      ctx.fillStyle = "rgb(34,120,60)";
      ctx.fillRect(0, Math.round(h * 0.62), w, h);
      ctx.fillStyle = "rgb(250,210,40)";
      ctx.beginPath();
      ctx.arc(Math.round(w * 0.2), Math.round(h * 0.28), Math.round(h * 0.12), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgb(200,30,30)";
      ctx.fillRect(Math.round(w * 0.66), Math.round(h * 0.5), Math.round(w * 0.2), Math.round(h * 0.2));
      break;
    case "gradient":
      for (let x = 0; x < w; x += 1) {
        const v = Math.round((x * 255) / (w - 1));
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, 0, 1, h);
      }
      break;
    case "alpha":
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgb(255,0,0)";
      ctx.fillRect(20, 20, 80, 80); /* hard transparent edge */
      ctx.fillStyle = "rgb(0,128,255)";
      ctx.beginPath();
      ctx.arc(180, 60, 38, 0, Math.PI * 2); /* anti-aliased edge */
      ctx.fill();
      ctx.fillStyle = "rgba(200,40,120,0.5)"; /* 50 % */
      ctx.fillRect(130, 110, 90, 40);
      ctx.fillStyle = "rgba(20,220,90,0.25)"; /* 25 % */
      ctx.fillRect(20, 120, 50, 30);
      ctx.fillStyle = "rgba(240,180,10,0.75)"; /* 75 % */
      ctx.fillRect(76, 120, 50, 30);
      break;
    case "corners":
      ctx.fillStyle = "rgb(128,128,128)";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgb(255,0,0)";
      ctx.fillRect(0, 0, 40, 40);
      ctx.fillStyle = "rgb(0,255,0)";
      ctx.fillRect(w - 40, 0, 40, 40);
      ctx.fillStyle = "rgb(0,0,255)";
      ctx.fillRect(0, h - 40, 40, 40);
      ctx.fillStyle = "rgb(255,255,0)";
      ctx.fillRect(w - 40, h - 40, 40, 40);
      break;
    case "portrait":
      for (let y = 0; y < h; y += 1) {
        const t = y / (h - 1);
        ctx.fillStyle = `rgb(${Math.round(20 + 30 * t)},${Math.round(40 + 60 * t)},${Math.round(90 + 80 * t)})`;
        ctx.fillRect(0, y, w, 1);
      }
      ctx.fillStyle = "rgb(60,20,10)"; /* hair */
      ctx.beginPath();
      ctx.ellipse(120, 170, 74, 96, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgb(233,190,160)"; /* face */
      ctx.beginPath();
      ctx.ellipse(120, 190, 62, 84, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgb(40,60,40)";
      ctx.fillRect(92, 178, 14, 8);
      ctx.fillRect(134, 178, 14, 8);
      ctx.fillStyle = "rgb(180,60,70)";
      ctx.fillRect(104, 236, 32, 8);
      break;
    case "checker": {
      ctx.fillStyle = "rgb(255,255,255)";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgb(0,0,0)";
      for (let y = 0; y < h; y += spec.cell) {
        for (let x = 0; x < w; x += spec.cell) {
          if ((x / spec.cell + y / spec.cell) % 2 === 0) ctx.fillRect(x, y, spec.cell, spec.cell);
        }
      }
      break;
    }
    case "noise": {
      const image = ctx.createImageData(w, h);
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const n = ((x * 73856093) ^ (y * 19349663) ^ (spec.seed * 83492791)) >>> 0;
          const v = (n % 211) + 20;
          const i = (y * w + x) * 4;
          image.data[i] = v;
          image.data[i + 1] = 255 - v;
          image.data[i + 2] = (v * 3) % 256;
          image.data[i + 3] = 255;
        }
      }
      ctx.putImageData(image, 0, 0);
      break;
    }
    case "flat":
      ctx.fillStyle = rgb(spec.rgb);
      ctx.fillRect(0, 0, w, h);
      break;
    case "quads": {
      const qw = Math.floor(w / 2);
      const qh = half;
      spec.colours.forEach((c, i) => {
        ctx.fillStyle = rgb(c);
        ctx.fillRect((i % 2) * qw, Math.floor(i / 2) * qh, qw, qh);
      });
      break;
    }
  }
  return canvas;
}

function findAscii(bytes: Uint8Array, text: string): number {
  const t = Array.from(text, (ch) => ch.charCodeAt(0));
  const last = bytes.length - t.length;
  for (let i = 0; i <= last; i += 1) {
    let ok = true;
    for (let k = 0; k < t.length; k += 1) {
      if (bytes[i + k] !== t[k]) {
        ok = false;
        break;
      }
    }
    if (ok) return i;
  }
  return -1;
}

const hasAscii = (bytes: Uint8Array, text: string): boolean => findAscii(bytes, text) >= 0;

/** the ICC block of an encoded image: its size and a hash — or null when there is none */
function iccOf(bytes: Uint8Array): { bytes: number; hash: number } | null {
  const at = findAscii(bytes, "ICC_PROFILE\u0000");
  if (at < 2) return null;
  const end = at - 2 + ((bytes[at - 2]! << 8) | bytes[at - 1]!);
  const payload = bytes.subarray(at + 14, Math.min(bytes.length, end));
  let hash = 0x811c9dc5;
  for (const b of payload) hash = Math.imul(hash ^ b, 0x01000193) >>> 0;
  return { bytes: payload.length, hash };
}

async function decodeBlob(blob: Blob): Promise<{ buf: Buf; width: number; height: number }> {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    context(canvas).drawImage(bitmap, 0, 0);
    return { buf: readCanvas(canvas), width: bitmap.width, height: bitmap.height };
  } finally {
    bitmap.close();
  }
}

/* ---- the page-side API --------------------------------------------------- */

async function render(docId: string, mode: "preview" | "export") {
  const { doc, source } = liveDoc(docId);
  const out = await renderer.render({ source, doc, mode });
  try {
    return {
      handle: keep(readCanvas(out.canvas)),
      width: out.canvas.width,
      height: out.canvas.height,
      passScale: out.passScale,
      warnings: out.warnings,
    };
  } finally {
    out.release();
  }
}

function levelsOf(v: number, l: Levels): number {
  const lo = Math.min(l.inBlack, l.inWhite);
  const hi = Math.max(l.inBlack, l.inWhite);
  const span = Math.max(1, hi - lo);
  const outLo = Math.min(l.outBlack, l.outWhite);
  const outHi = Math.max(l.outBlack, l.outWhite);
  const t = Math.min(1, Math.max(0, (v - lo) / span));
  return Math.round(outLo + t * (outHi - outLo));
}

function lumaAt(buf: Buf, x: number, y: number): number {
  const i = (y * buf.width + x) * 4;
  return (buf.data[i] + buf.data[i + 1] + buf.data[i + 2]) / 3;
}

function rectOf(buf: Buf, rect?: Rect): Rect {
  return rect ?? { x: 0, y: 0, w: buf.width, h: buf.height };
}

const api = {
  ready: true as const,

  async paint(input: { spec: PaintSpec; mime: Mime }) {
    const { spec, mime } = input;
    const canvas = paint(spec);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.92));
    if (!blob) throw new Error("encode failed");
    const id = newId("blob");
    blobs.set(id, blob);
    return { id, bytes: blob.size, width: spec.w, height: spec.h };
  },

  async bytesOf(blobId: string): Promise<number[]> {
    const blob = blobs.get(blobId);
    if (!blob) throw new Error(`unknown blob ${blobId}`);
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  },

  makeBlob(input: { bytes: number[]; mime: string }) {
    const { bytes, mime } = input;
    const id = newId("blob");
    blobs.set(id, new Blob([Uint8Array.from(bytes)], { type: mime }));
    return { id };
  },

  async openImage(input: { blobId: string; name: string; mime: string }) {
    const { blobId, name, mime } = input;
    const blob = blobs.get(blobId);
    if (!blob) throw new Error(`unknown blob ${blobId}`);
    const asset = await studioAssets().open(new File([blob], name, { type: mime }));
    return { id: asset.id, width: asset.width, height: asset.height };
  },

  newDoc(input: { asset: string; name: string }) {
    const { name } = input;
    const asset = studioAssets().get(input.asset);
    if (!asset) throw new Error(`unknown asset ${input.asset}`);
    const doc = createDocument(
      {
        id: asset.id,
        fileName: asset.file.name,
        mimeType: asset.file.type,
        fileSize: asset.file.size,
        width: asset.width,
        height: asset.height,
      },
      name,
    );
    const id = newId("doc");
    docs.set(id, doc);
    return { id };
  },

  exportSettings(docId: string, patch: Partial<ExportSettings>) {
    const { doc } = liveDoc(docId);
    const result = setExportSettings(doc, patch);
    if (!result.ok) return { ok: false as const, reason: result.reason };
    docs.set(docId, result.document);
    return { ok: true as const };
  },

  layers(docId: string) {
    return (docs.get(docId)?.layers ?? []).map((l) => l.type);
  },

  apply(input: { docId: string; op: LayerOp }) {
    const { docId, op } = input;
    const doc = docs.get(docId);
    if (!doc) return { ok: false as const, reason: `unknown document ${docId}` };
    const top: Record<string, unknown> = {};
    for (const key of ["rect", "straightenDeg", "rotation", "flipH", "flipV", "strokes", "regions"] as const) {
      if (op[key] !== undefined) top[key] = op[key];
    }
    /* a crop needs its rectangle the moment it is created — the
       command refuses an empty selection */
    const fresh = addLayer(doc, op.type);
    const added = fresh.ok ? fresh : addLayer(doc, op.type, top as Partial<ImageLayer>);
    /* single-instance kinds (crop, transform, resize…) are edited in
       place the way the panels do it */
    const layer = added.ok
      ? added.document.layers.find((l) => !doc.layers.some((old) => old.id === l.id))
      : doc.layers.find((l) => l.type === op.type);
    if (!layer) return { ok: false as const, reason: added.ok ? "the new layer was not found" : added.reason };
    const patch: Record<string, unknown> = { ...top };
    if (op.settings && "settings" in layer) {
      patch.settings = { ...(layer as unknown as { settings: Record<string, unknown> }).settings, ...op.settings };
    }
    let next = added.ok ? added.document : doc;
    if (Object.keys(patch).length > 0) {
      const updated = updateLayerSettings(next, layer.id, patch as Partial<ImageLayer>);
      if (!updated.ok) return { ok: false as const, reason: updated.reason };
      next = updated.document;
    }
    docs.set(docId, next);
    return { ok: true as const, layer: layer.id };
  },

  async sourcePixels(assetId: string) {
    const asset = studioAssets().get(assetId);
    const img = asset && !asset.released ? asset.img : null;
    if (!img) throw new Error(`no live asset ${assetId}`);
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    context(canvas).drawImage(img, 0, 0);
    return keep(readCanvas(canvas));
  },

  preview: (docId: string) => render(docId, "preview"),
  exportCanvas: (docId: string) => render(docId, "export"),

  async exportFile(docId: string) {
    const { doc, source } = liveDoc(docId);
    const result = await exportDocument(doc, renderer, source);
    const bytes = new Uint8Array(await result.blob.arrayBuffer());
    const decoded = await decodeBlob(result.blob);
    return {
      handle: keep(decoded.buf),
      width: decoded.width,
      height: decoded.height,
      bytes: result.bytes,
      fileName: result.fileName,
      mime: result.blob.type,
      needsMatte: exportNeedsMatte(doc),
      notes: result.notes,
      markers: {
        icc: hasAscii(bytes, "ICC_PROFILE") || hasAscii(bytes, "iCCP"),
        exif: hasAscii(bytes, "Exif\u0000\u0000"),
      },
      icc: iccOf(bytes),
    };
  },

  /** pixel statistics of one buffer against another */
  compare(a: string, b: string, opts: { tolerance?: number; alpha?: boolean } = {}) {
    const A = take(a);
    const B = take(b);
    if (A.width !== B.width || A.height !== B.height) {
      return { sameDims: false, a: [A.width, A.height], b: [B.width, B.height] };
    }
    const tolerance = opts.tolerance ?? 0;
    let max = 0;
    let sum = 0;
    let samples = 0;
    let over = 0;
    const worst: [number, number] = [0, 0];
    const n = A.width * A.height;
    for (let p = 0; p < n; p += 1) {
      let pixelMax = 0;
      for (let c = 0; c < 4; c += 1) {
        if (!opts.alpha && c === 3) continue;
        const d = Math.abs(A.data[p * 4 + c] - B.data[p * 4 + c]);
        sum += d;
        samples += 1;
        if (d > pixelMax) pixelMax = d;
      }
      if (pixelMax > max) {
        max = pixelMax;
        worst[0] = p % A.width;
        worst[1] = Math.floor(p / A.width);
      }
      if (pixelMax > tolerance) over += 1;
    }
    return { sameDims: true, max, mean: sum / samples, over, worst, pixels: n };
  },

  /** block-mean comparison: the same picture at two working resolutions */
  blockCompare(a: string, b: string, block = 8) {
    const A = take(a);
    const B = take(b);
    if (A.width !== B.width || A.height !== B.height) {
      return { sameDims: false, a: [A.width, A.height], b: [B.width, B.height] };
    }
    let max = 0;
    let sum = 0;
    let blocks = 0;
    for (let by = 0; by < A.height; by += block) {
      for (let bx = 0; bx < A.width; bx += block) {
        const bw = Math.min(block, A.width - bx);
        const bh = Math.min(block, A.height - by);
        const ma = [0, 0, 0, 0];
        const mb = [0, 0, 0, 0];
        for (let y = by; y < by + bh; y += 1) {
          for (let x = bx; x < bx + bw; x += 1) {
            const i = (y * A.width + x) * 4;
            for (let c = 0; c < 4; c += 1) {
              ma[c] += A.data[i + c];
              mb[c] += B.data[i + c];
            }
          }
        }
        let d = 0;
        for (let c = 0; c < 4; c += 1) {
          d = Math.max(d, Math.abs(ma[c] - mb[c]) / (bw * bh));
        }
        max = Math.max(max, d);
        sum += d;
        blocks += 1;
      }
    }
    return { sameDims: true, max, mean: sum / blocks, blocks };
  },

  /** a buffer built from literal pixel values (no file, no decode) */
  pixels(values: number[][]) {
    const data = new Uint8ClampedArray(values.length * 4);
    values.forEach((px, i) => data.set(px, i * 4));
    return keep({ width: values.length, height: 1, data });
  },

  crop(handle: string, rect: Rect) {
    const src = take(handle);
    const data = new Uint8ClampedArray(rect.w * rect.h * 4);
    for (let y = 0; y < rect.h; y += 1) {
      const from = ((rect.y + y) * src.width + rect.x) * 4;
      data.set(src.data.subarray(from, from + rect.w * 4), y * rect.w * 4);
    }
    return keep({ width: rect.w, height: rect.h, data });
  },

  downscale(handle: string, w: number, h: number) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = context(canvas);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvasOf(take(handle)), 0, 0, w, h);
    return keep(readCanvas(canvas));
  },

  sample(handle: string, x: number, y: number): number[] {
    const buf = take(handle);
    const i = (y * buf.width + x) * 4;
    return [buf.data[i], buf.data[i + 1], buf.data[i + 2], buf.data[i + 3]];
  },

  rectMean(handle: string, rect: Rect): number[] {
    const buf = take(handle);
    const sum = [0, 0, 0, 0];
    for (let y = rect.y; y < rect.y + rect.h; y += 1) {
      for (let x = rect.x; x < rect.x + rect.w; x += 1) {
        const i = (y * buf.width + x) * 4;
        for (let c = 0; c < 4; c += 1) sum[c] += buf.data[i + c];
      }
    }
    const n = rect.w * rect.h;
    return sum.map((s) => Math.round(s / n));
  },

  alphaStats(handle: string) {
    const buf = take(handle);
    const alphas = new Set<number>();
    let zero = 0;
    let full = 0;
    let partial = 0;
    const n = buf.width * buf.height;
    for (let p = 0; p < n; p += 1) {
      const a = buf.data[p * 4 + 3];
      alphas.add(a);
      if (a === 0) zero += 1;
      else if (a === 255) full += 1;
      else partial += 1;
    }
    return { zero, full, partial, distinct: alphas.size };
  },

  /** luma statistics inside a rect: distinct values, range, neighbour roughness */
  lumaStats(handle: string, rect?: Rect) {
    const buf = take(handle);
    const r = rectOf(buf, rect);
    const values = new Set<number>();
    let min = 255;
    let max = 0;
    for (let y = r.y; y < r.y + r.h; y += 1) {
      for (let x = r.x; x < r.x + r.w; x += 1) {
        const v = lumaAt(buf, x, y);
        values.add(v);
        min = Math.min(min, v);
        max = Math.max(max, v);
      }
    }
    let roughH = 0;
    let roughV = 0;
    let pairs = 0;
    for (let y = r.y; y < r.y + r.h; y += 1) {
      for (let x = r.x; x < r.x + r.w - 1; x += 1) {
        roughH += Math.abs(lumaAt(buf, x + 1, y) - lumaAt(buf, x, y));
        pairs += 1;
      }
    }
    for (let y = r.y; y < r.y + r.h - 1; y += 1) {
      for (let x = r.x; x < r.x + r.w; x += 1) roughV += Math.abs(lumaAt(buf, x, y + 1) - lumaAt(buf, x, y));
    }
    return {
      distinct: values.size,
      min,
      max,
      roughH: roughH / pairs,
      roughV: roughV / pairs,
    };
  },

  /** monotone check along rows: the most one step may move against the direction */
  monotone(handle: string, increasing: boolean, tol = 0) {
    const buf = take(handle);
    let worst = 0;
    for (let y = 0; y < buf.height; y += 1) {
      for (let x = 0; x < buf.width - 1; x += 1) {
        const d = lumaAt(buf, x + 1, y) - lumaAt(buf, x, y);
        worst = Math.max(worst, increasing ? -d : d);
      }
    }
    return { worst, violations: worst > tol };
  },

  /** out against the levels formula applied to a (turned) reference */
  mapResidual(out: string, ref: string, map: "identity" | "rot180", l: Levels) {
    const O = take(out);
    const R = take(ref);
    if (O.width !== R.width || O.height !== R.height) throw new Error("mapResidual: sizes differ");
    let max = 0;
    let sum = 0;
    let samples = 0;
    for (let y = 0; y < O.height; y += 1) {
      for (let x = 0; x < O.width; x += 1) {
        const sx = map === "rot180" ? R.width - 1 - x : x;
        const sy = map === "rot180" ? R.height - 1 - y : y;
        const o = (y * O.width + x) * 4;
        const s = (sy * R.width + sx) * 4;
        for (let c = 0; c < 3; c += 1) {
          const d = Math.abs(O.data[o + c] - levelsOf(R.data[s + c], l));
          max = Math.max(max, d);
          sum += d;
          samples += 1;
        }
      }
    }
    return { max, mean: sum / samples };
  },

  matte(handle: string, colour: string) {
    const matted = renderer.matte(canvasOf(take(handle)), colour);
    try {
      return keep(readCanvas(matted));
    } finally {
      renderer.releaseMatte(matted);
    }
  },

  needsMatte(mimeType: string, format: ExportSettings["format"]) {
    const doc = createDocument({ id: "probe", fileName: "probe", mimeType, fileSize: 1, width: 1, height: 1 });
    const result = setExportSettings(doc, { format });
    return result.ok ? exportNeedsMatte(result.document) : null;
  },

  /** the share of horizontal neighbour pairs inside a rect that are identical */
  equalNeighbours(handle: string, rect: Rect) {
    const buf = take(handle);
    let equal = 0;
    let pairs = 0;
    for (let y = rect.y; y < rect.y + rect.h; y += 1) {
      for (let x = rect.x; x < rect.x + rect.w - 1; x += 1) {
        const a = (y * buf.width + x) * 4;
        const b = a + 4;
        pairs += 1;
        if (buf.data[a] === buf.data[b] && buf.data[a + 1] === buf.data[b + 1] && buf.data[a + 2] === buf.data[b + 2]) {
          equal += 1;
        }
      }
    }
    return equal / pairs;
  },

  reset() {
    studioAssets().releaseAll();
    renderer.dropCache();
    docs.clear();
    buffers.clear();
    blobs.clear();
  },
};

export type ParityApi = typeof api;

declare global {
  interface Window {
    __parity?: ParityApi;
    __workerStarts?: number;
  }
}

window.__parity = api;
