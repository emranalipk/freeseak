/**
 * FreeSeak — image dimension sniffing (v1.16.0, reliability plan task 3).
 *
 * The dimensions of an image BEFORE it is decoded, read from the first
 * bytes of the file. The memory budget needs them: a decoded image costs
 * width × height × 4 bytes (a 6000 × 4000 photo ≈ 91.6 MiB), so an
 * oversized photo must be refused before the browser allocates that
 * memory, not after.
 *
 * Advisory by design: a format this sniffer cannot read (HEIC, AVIF, an
 * unusual container) returns null and the caller falls back to checking
 * the decoded dimensions. A wrong answer is worse than no answer, so
 * every branch is strict about the bytes it accepts.
 *
 * Pure TypeScript (no DOM, no React): unit-testable with byte fixtures.
 */

export type SniffedFormat = "jpeg" | "png" | "webp" | "gif" | "bmp" | "avif";

export interface ProbedSize {
  width: number;
  height: number;
  format: SniffedFormat;
}

/** how much of the file the sniffer reads (EXIF-heavy JPEGs carry
    their frame header well within this) */
export const PROBE_BYTES = 512 * 1024;

const ascii = (bytes: Uint8Array, at: number, text: string): boolean => {
  if (at + text.length > bytes.length) return false;
  for (let i = 0; i < text.length; i += 1) {
    if (bytes[at + i] !== text.charCodeAt(i)) return false;
  }
  return true;
};

const u16be = (b: Uint8Array, p: number) => (b[p]! << 8) | b[p + 1]!;
const u24le = (b: Uint8Array, p: number) => b[p]! | (b[p + 1]! << 8) | (b[p + 2]! << 16);
const u16le = (b: Uint8Array, p: number) => b[p]! | (b[p + 1]! << 8);
const u32le = (b: Uint8Array, p: number) =>
  (b[p]! | (b[p + 1]! << 8) | (b[p + 2]! << 16) | (b[p + 3]! << 24)) >>> 0;
const u32be = (b: Uint8Array, p: number) =>
  ((b[p]! << 24) | (b[p + 1]! << 16) | (b[p + 2]! << 8) | b[p + 3]!) >>> 0;

/** JPEG: walk the marker segments to the first frame header (SOFn) */
function jpegSize(b: Uint8Array): ProbedSize | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let off = 2;
  let guard = 0;
  while (off + 4 <= b.length && guard < 4096) {
    guard += 1;
    if (b[off] !== 0xff) return null; /* lost synchronisation */
    const marker = b[off + 1]!;
    /* standalone markers carry no length */
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0xff) {
      off += marker === 0xff ? 1 : 2;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) return null; /* scan data reached: no frame header */
    const segLen = u16be(b, off + 2);
    if (segLen < 2) return null;
    const isSof =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSof) {
      if (off + 10 > b.length) return null;
      const height = u16be(b, off + 5);
      const width = u16be(b, off + 7);
      if (width === 0 || height === 0) return null;
      return { width, height, format: "jpeg" };
    }
    off += 2 + segLen;
  }
  return null;
}

function pngSize(b: Uint8Array): ProbedSize | null {
  /* 8-byte signature, then the IHDR chunk: length(4) type(4) width(4) height(4) */
  if (b.length < 24 || !ascii(b, 12, "IHDR")) return null;
  const width = u32be(b, 16);
  const height = u32be(b, 20);
  if (width === 0 || height === 0) return null;
  return { width, height, format: "png" };
}

function gifSize(b: Uint8Array): ProbedSize | null {
  if (b.length < 10 || !ascii(b, 0, "GIF8")) return null;
  const width = b[6]! | (b[7]! << 8);
  const height = b[8]! | (b[9]! << 8);
  if (width === 0 || height === 0) return null;
  return { width, height, format: "gif" };
}

function bmpSize(b: Uint8Array): ProbedSize | null {
  /* "BM", then the info header: width/height are signed and height may be negative */
  if (b.length < 26 || !ascii(b, 0, "BM")) return null;
  const width = u32le(b, 18) | 0;
  const height = u32le(b, 22) | 0;
  if (width === 0 || height === 0) return null;
  return { width: Math.abs(width), height: Math.abs(height), format: "bmp" };
}

function webpSize(b: Uint8Array): ProbedSize | null {
  if (b.length < 30 || !ascii(b, 0, "RIFF") || !ascii(b, 8, "WEBP")) return null;
  const chunk = 12;
  if (ascii(b, chunk, "VP8X")) {
    /* extended header: 1 reserved + 3 flags, then canvas width-1 / height-1 (24-bit) */
    const width = 1 + u24le(b, chunk + 12);
    const height = 1 + u24le(b, chunk + 15);
    if (width > 16_777_216 || height > 16_777_216) return null;
    return { width, height, format: "webp" };
  }
  if (ascii(b, chunk, "VP8 ")) {
    /* lossy: the frame tag (3) + start code 9d 01 2a (3), then 14-bit dimensions */
    const data = chunk + 8;
    if (data + 10 > b.length || b[data + 3] !== 0x9d || b[data + 4] !== 0x01 || b[data + 5] !== 0x2a) return null;
    const width = u16le(b, data + 6) & 0x3fff;
    const height = u16le(b, data + 8) & 0x3fff;
    if (width === 0 || height === 0) return null;
    return { width, height, format: "webp" };
  }
  if (ascii(b, chunk, "VP8L")) {
    /* lossless: 1 signature byte, then 14-bit width-1 and 14-bit height-1 */
    const data = chunk + 8;
    if (data + 5 > b.length || b[data] !== 0x2f) return null;
    const bits = b[data + 1]! | (b[data + 2]! << 8) | (b[data + 3]! << 16) | (b[data + 4]! << 24);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >>> 14) & 0x3fff) + 1;
    return { width, height, format: "webp" };
  }
  return null;
}

const AVIF_BRANDS = ["avif", "avis", "mif1", "miaf"];

/** AVIF: walk the top-level meta → iprp → ipco boxes for the `ispe` entry */
function avifSize(b: Uint8Array): ProbedSize | null {
  if (b.length < 16 || !ascii(b, 4, "ftyp")) return null;
  let brand = "";
  for (let i = 8; i < 12; i += 1) brand += String.fromCharCode(b[i]!);
  if (!AVIF_BRANDS.includes(brand)) return null;
  /* locate the meta box (full box: 4 bytes version/flags after the type) */
  let off = 0;
  let metaStart = -1;
  let metaEnd = -1;
  while (off + 8 <= b.length) {
    let size = u32be(b, off);
    if (size === 1) {
      /* 64-bit size: too large to matter for a header sniff */
      return null;
    }
    if (size === 0) size = b.length - off;
    if (size < 8) return null;
    if (ascii(b, off + 4, "meta")) {
      metaStart = off + 12;
      metaEnd = Math.min(off + size, b.length);
      break;
    }
    off += size;
  }
  if (metaStart < 0) return null;
  /* inside meta: nested boxes (iprp → ipco → ispe). Walk them by size. */
  const findIspe = (from: number, to: number, depth: number): ProbedSize | null => {
    let p = from;
    while (p + 8 <= to) {
      const size = u32be(b, p);
      if (size < 8 || p + size > to + 8) return null;
      if (ascii(b, p + 4, "ispe")) {
        if (p + 20 > b.length) return null;
        const width = u32be(b, p + 12);
        const height = u32be(b, p + 16);
        return width > 0 && height > 0 ? { width, height, format: "avif" } : null;
      }
      if (depth < 3 && (ascii(b, p + 4, "iprp") || ascii(b, p + 4, "ipco"))) {
        /* iprp is a plain box; ipco too; recurse into it */
        const inner = findIspe(p + 8, Math.min(p + size, to), depth + 1);
        if (inner) return inner;
      }
      p += size;
    }
    return null;
  };
  return findIspe(metaStart, metaEnd, 0);
}

/**
 * read the header of a Blob and report its pixel dimensions, or null
 * when they cannot be established from the bytes read.
 */
export async function probeImageDimensions(file: Blob, maxBytes: number = PROBE_BYTES): Promise<ProbedSize | null> {
  let buffer: ArrayBuffer;
  try {
    buffer = await file.slice(0, maxBytes).arrayBuffer();
  } catch {
    return null;
  }
  return sniffImageDimensions(new Uint8Array(buffer));
}

/** the synchronous half — the sniffer proper (tests feed it fixtures) */
export function sniffImageDimensions(b: Uint8Array): ProbedSize | null {
  if (b.length < 12) return null;
  try {
    if (b[0] === 0xff && b[1] === 0xd8) return jpegSize(b);
    if (b[0] === 0x89 && ascii(b, 1, "PNG")) return pngSize(b);
    if (ascii(b, 0, "GIF8")) return gifSize(b);
    if (ascii(b, 0, "BM")) return bmpSize(b);
    if (ascii(b, 0, "RIFF")) return webpSize(b);
    if (ascii(b, 4, "ftyp")) return avifSize(b);
  } catch {
    return null;
  }
  return null;
}
