/* ============================================================================
 * QR animation encoders — animated GIF (GIF89a) and APNG, in-project.
 * ----------------------------------------------------------------------------
 * v1.5.0. The design studio can cycle a code's colours around the wheel;
 * this module turns the rendered frames into the two file formats every
 * browser and chat app actually animates. Written from scratch rather
 * than pulled from npm — FreeSeak added zero dependencies in v1.4.0 and
 * the encoders are small enough to keep it that way:
 *
 *   1. quantizeFrames  — one global 256-colour palette for all frames
 *                        (popularity buckets at 5 bits/channel, nearest
 *                        match for the rest). QR art is flat-coloured, so
 *                        this is visually lossless for the fill and the
 *                        antialiased edges land on close colours.
 *   2. lzwEncode       — GIF's variable-width LZW, clear code at 4096,
 *                        LSB-first bit packing, 255-byte sub-blocks.
 *   3. encodeGif       — GIF89a: logical screen + global colour table +
 *                        NETSCAPE2.0 infinite loop + per-frame graphic
 *                        control + image descriptors + trailer.
 *   4. assembleApng    — re-chunks ordinary PNG frames into an APNG:
 *                        acTL + fcTL/fdAT sequence, correct CRCs. Frames
 *                        come from canvas.toBlob("image/png"), so the
 *                        browser's own DEFLATE does the heavy lifting.
 *
 * The pure cores take raw pixel arrays / PNG bytes (no DOM), which is
 * what scripts/test-qr-animation.ts round-trips: the GIF is decoded
 * back pixel-by-pixel and the APNG chunk walk is validated.
 * Animated WebP is deliberately absent: canvas encoders are single-frame,
 * and a real animated-WebP encoder would mean shipping a new dependency —
 * the GIF covers every chat app and the APNG covers full-colour cases.
 * ========================================================================== */

/* ---- shared frame shape ---------------------------------------------------- */

export interface AnimFrame {
  /** RGBA pixel data (canvas ImageData.data) */
  data: Uint8ClampedArray;
  width: number;
  height: number;
  /** how long the frame stays on screen, in milliseconds */
  delayMs: number;
}

/* ---- colour helpers --------------------------------------------------------- */

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 0, 0];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** rotate a #rrggbb colour around the colour wheel by `deg` degrees
    (HSL hue rotation, s/l preserved — the animation's colour cycle) */
export function hueRotate(hex: string, deg: number): string {
  const [r255, g255, b255] = hexToRgb(hex);
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  h = (h + deg + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = h / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r2 = 0;
  let g2 = 0;
  let b2 = 0;
  if (hp < 1) [r2, g2, b2] = [c, x, 0];
  else if (hp < 2) [r2, g2, b2] = [x, c, 0];
  else if (hp < 3) [r2, g2, b2] = [0, c, x];
  else if (hp < 4) [r2, g2, b2] = [0, x, c];
  else if (hp < 5) [r2, g2, b2] = [x, 0, c];
  else [r2, g2, b2] = [c, 0, x];
  const m = l - c / 2;
  return rgbToHex(
    Math.round((r2 + m) * 255),
    Math.round((g2 + m) * 255),
    Math.round((b2 + m) * 255),
  );
}

/* ---- GIF89a ------------------------------------------------------------------ */

const BUCKET_BITS = 5; /* 32 levels per channel — visually flat-safe for QR art */
const BUCKET_COUNT = 1 << (BUCKET_BITS * 3); /* 32768 */

interface Quantized {
  /** global colour table, 256 × 3 bytes (padded with black) */
  table: Uint8Array;
  /** bucket → palette index, -1 when the bucket is unused */
  bucketIndex: Int16Array;
}

/** one popularity palette for every frame: count the 5-bit colour buckets
    across all frames, keep the 256 most common — and store each bucket's
    MEAN actual colour, not its centre, so flat designs (a QR's brand
    colour on a background) survive GIF encoding byte-exactly */
function quantizeFrames(frames: AnimFrame[]): Quantized {
  const counts = new Uint32Array(BUCKET_COUNT);
  const sums = new Uint32Array(BUCKET_COUNT * 3);
  for (const f of frames) {
    const d = f.data;
    for (let i = 0; i < d.length; i += 4) {
      const b =
        (d[i] >> BUCKET_BITS << (BUCKET_BITS * 2)) |
        (d[i + 1] >> BUCKET_BITS << BUCKET_BITS) |
        (d[i + 2] >> BUCKET_BITS);
      counts[b]++;
      sums[b * 3] += d[i];
      sums[b * 3 + 1] += d[i + 1];
      sums[b * 3 + 2] += d[i + 2];
    }
  }
  /* rank buckets by frequency — 32768-entry pass, no sort needed */
  const order: number[] = [];
  for (let b = 0; b < BUCKET_COUNT; b++) if (counts[b] > 0) order.push(b);
  order.sort((a, b) => counts[b] - counts[a]);
  const table = new Uint8Array(256 * 3);
  const bucketIndex = new Int16Array(BUCKET_COUNT).fill(-1);
  const keep = Math.min(256, order.length);
  for (let i = 0; i < keep; i++) {
    const b = order[i];
    bucketIndex[b] = i;
    table[i * 3] = Math.round(sums[b * 3] / counts[b]);
    table[i * 3 + 1] = Math.round(sums[b * 3 + 1] / counts[b]);
    table[i * 3 + 2] = Math.round(sums[b * 3 + 2] / counts[b]);
  }
  return { table, bucketIndex };
}

/** map one pixel to its palette index — exact bucket when present, else the
    nearest palette colour (memoised per bucket) */
function paletteIndex(q: Quantized, cache: Int16Array, r: number, g: number, b: number): number {
  const bucket = (r >> BUCKET_BITS << (BUCKET_BITS * 2)) | (g >> BUCKET_BITS << BUCKET_BITS) | (b >> BUCKET_BITS);
  const exact = q.bucketIndex[bucket];
  if (exact >= 0) return exact;
  const cached = cache[bucket];
  if (cached >= 0) return cached;
  let best = 0;
  let bestDist = Number.MAX_SAFE_INTEGER;
  for (let i = 0; i < 256; i++) {
    const dr = q.table[i * 3] - r;
    const dg = q.table[i * 3 + 1] - g;
    const db = q.table[i * 3 + 2] - b;
    const dist = dr * dr + dg * dg + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
      if (dist === 0) break;
    }
  }
  cache[bucket] = best;
  return best;
}

/** GIF variable-width LZW — LSB-first bit packing, clear code at 4096,
    min code size 8 (palette ≤ 256). Matches every mainstream decoder's
    code-size growth point (grow when the next code would not fit). */
function lzwEncode(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const out: number[] = [];
  let curCodeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  let bitBuf = 0;
  let bitCnt = 0;
  const dict = new Map<number, number>();

  const emit = (code: number) => {
    bitBuf |= code << bitCnt;
    bitCnt += curCodeSize;
    while (bitCnt >= 8) {
      out.push(bitBuf & 255);
      bitBuf >>= 8;
      bitCnt -= 8;
    }
  };

  emit(clearCode);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 12) | k;
    const found = dict.get(key);
    if (found !== undefined) {
      prefix = found;
      continue;
    }
    emit(prefix);
    if (nextCode === 4096) {
      emit(clearCode);
      dict.clear();
      curCodeSize = minCodeSize + 1;
      nextCode = eoiCode + 1;
    } else {
      if (nextCode >= 1 << curCodeSize) curCodeSize++;
      dict.set(key, nextCode++);
    }
    prefix = k;
  }
  emit(prefix);
  emit(eoiCode);
  if (bitCnt > 0) out.push(bitBuf & 255);
  return Uint8Array.from(out);
}

/** sub-block framing: [len][…≤255 bytes]… [0x00] */
function subBlocks(bytes: Uint8Array): number[] {
  const out: number[] = [];
  let off = 0;
  while (off < bytes.length) {
    const len = Math.min(255, bytes.length - off);
    out.push(len);
    for (let i = 0; i < len; i++) out.push(bytes[off + i]);
    off += len;
  }
  out.push(0);
  return out;
}

/**
 * Encode animated frames as a looping GIF89a. Pure — takes raw pixel
 * arrays so the round-trip test can run without a browser.
 */
export function encodeGif(frames: AnimFrame[]): Uint8Array {
  if (frames.length === 0) throw new Error("no-frames");
  const { width, height } = frames[0];
  for (const f of frames) {
    if (f.width !== width || f.height !== height) throw new Error("frame-size-mismatch");
  }
  const q = quantizeFrames(frames);
  const cache = new Int16Array(BUCKET_COUNT).fill(-1);
  const bytes: number[] = [];

  const pushStr = (s: string) => {
    for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
  };
  const push16 = (v: number) => {
    bytes.push(v & 255, (v >> 8) & 255);
  };

  pushStr("GIF89a");
  push16(width);
  push16(height);
  bytes.push(0xf7); /* GCT present (0x80), colour resolution 7 (0x70), table = 256 entries (0x07) */
  bytes.push(0, 0); /* background index, aspect */

  /* the global colour table: 256 entries, black-padded */
  for (let i = 0; i < 256 * 3; i++) bytes.push(q.table[i] ?? 0);

  /* NETSCAPE2.0 — loop forever */
  pushStr("\u0021\u00FF\u000BNETSCAPE2.0\u0003\u0001");
  push16(0);
  bytes.push(0);

  for (const f of frames) {
    /* graphic control extension: disposal "do not dispose", delay in cs */
    bytes.push(0x21, 0xf9, 0x04, 0x04);
    push16(Math.max(1, Math.round(f.delayMs / 10)));
    bytes.push(0x00, 0x00);

    /* image descriptor: full frame, no local table, not interlaced */
    bytes.push(0x2c);
    push16(0);
    push16(0);
    push16(width);
    push16(height);
    bytes.push(0x00, 0x08); /* packed flags, LZW minimum code size */

    const indices = new Uint8Array(width * height);
    for (let i = 0, p = 0; p < indices.length; p++, i += 4) {
      indices[p] = paletteIndex(q, cache, f.data[i], f.data[i + 1], f.data[i + 2]);
    }
    for (const b of subBlocks(lzwEncode(indices, 8))) bytes.push(b);
  }

  bytes.push(0x3b); /* trailer */
  return Uint8Array.from(bytes);
}

/* ---- APNG ------------------------------------------------------------------ */

/* CRC-32 (PNG polynomial), table built once */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunkBytes(type: string, data: Uint8Array): number[] {
  const out: number[] = [];
  const len = data.length;
  out.push((len >>> 24) & 255, (len >>> 16) & 255, (len >>> 8) & 255, len & 255);
  for (let i = 0; i < 4; i++) out.push(type.charCodeAt(i));
  for (let i = 0; i < len; i++) out.push(data[i]);
  const crcInput = new Uint8Array(4 + len);
  for (let i = 0; i < 4; i++) crcInput[i] = type.charCodeAt(i);
  crcInput.set(data, 4);
  const crc = crc32(crcInput);
  out.push((crc >>> 24) & 255, (crc >>> 16) & 255, (crc >>> 8) & 255, crc & 255);
  return out;
}

function u32(v: number): Uint8Array {
  return Uint8Array.from([v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255]);
}

/** parse a PNG byte stream into its chunks ([type, data] pairs) */
function parsePngChunks(bytes: Uint8Array): { type: string; data: Uint8Array }[] {
  if (bytes[0] !== 0x89 || bytes[1] !== 0x50) throw new Error("not-a-png");
  const chunks: { type: string; data: Uint8Array }[] = [];
  let off = 8;
  while (off + 8 <= bytes.length) {
    const len = (bytes[off] << 24 | bytes[off + 1] << 16 | bytes[off + 2] << 8 | bytes[off + 3]) >>> 0;
    const type = String.fromCharCode(bytes[off + 4], bytes[off + 5], bytes[off + 6], bytes[off + 7]);
    const data = bytes.slice(off + 8, off + 8 + len);
    chunks.push({ type, data });
    off += 12 + len;
    if (type === "IEND") break;
  }
  return chunks;
}

/**
 * Re-chunk ordinary PNG frames into one APNG byte stream. Pure — takes
 * PNG byte arrays (canvas.toBlob output), so the chunk walk can be
 * validated without a browser. `delays` are milliseconds per frame;
 * `loops` = 0 means loop forever. The output is deliberately minimal —
 * IHDR, acTL, then fcTL + data per frame, IEND — so no ancillary chunk
 * of any source frame can fight the APNG semantics.
 */
export function assembleApng(framePngs: Uint8Array[], delays: number[], loops = 0): Uint8Array {
  if (framePngs.length === 0 || framePngs.length !== delays.length) {
    throw new Error("frame-count-mismatch");
  }
  const parsed = framePngs.map((b) => parsePngChunks(b));
  const ihdr = parsed[0].find((c) => c.type === "IHDR");
  if (!ihdr || ihdr.data.length < 8) throw new Error("no-ihdr");
  const width = ((ihdr.data[0] << 24 | ihdr.data[1] << 16 | ihdr.data[2] << 8 | ihdr.data[3]) >>> 0);
  const height = ((ihdr.data[4] << 24 | ihdr.data[5] << 16 | ihdr.data[6] << 8 | ihdr.data[7]) >>> 0);

  const out: number[] = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  out.push(...chunkBytes("IHDR", ihdr.data));
  out.push(...chunkBytes("acTL", new Uint8Array([...u32(framePngs.length), ...u32(loops)])));

  let seq = 0;
  for (let f = 0; f < parsed.length; f++) {
    /* frame control: seq, w, h, x, y, delay (ms over 1000), dispose/blend */
    const delay = Math.max(1, Math.round(delays[f]));
    const fctl = new Uint8Array(26);
    fctl.set(u32(seq++), 0);
    fctl.set(u32(width), 4);
    fctl.set(u32(height), 8);
    fctl.set(u32(0), 12); /* x offset */
    fctl.set(u32(0), 16); /* y offset */
    fctl[20] = (delay >> 8) & 255;
    fctl[21] = delay & 255;
    fctl[22] = 0x03; /* delay denominator 1000 → millisecond ticks */
    fctl[23] = 0xe8;
    fctl[24] = 0; /* dispose: none (frames are full and opaque) */
    fctl[25] = 0; /* blend: source */
    out.push(...chunkBytes("fcTL", fctl));
    for (const c of parsed[f]) {
      if (c.type === "IDAT") {
        if (f === 0) {
          out.push(...chunkBytes("IDAT", c.data)); /* first frame keeps plain IDAT */
        } else {
          out.push(...chunkBytes("fdAT", new Uint8Array([...u32(seq++), ...c.data])));
        }
      }
      /* every other chunk of every frame is dropped — minimal valid APNG */
    }
  }
  out.push(...chunkBytes("IEND", new Uint8Array(0)));
  return Uint8Array.from(out);
}

/**
 * DOM wrapper: render canvases → APNG Blob. The pure assembler does the
 * real work; this only runs canvas.toBlob per frame.
 */
export async function encodeApngFromCanvases(
  canvases: HTMLCanvasElement[],
  delayMs: number,
  loops = 0,
): Promise<Blob> {
  const pngs: Uint8Array[] = [];
  for (const c of canvases) {
    const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("png-encode-failed");
    pngs.push(new Uint8Array(await blob.arrayBuffer()));
  }
  const bytes = assembleApng(
    pngs,
    canvases.map(() => delayMs),
    loops,
  );
  return new Blob([Uint8Array.from(bytes)], { type: "image/png" });
}
