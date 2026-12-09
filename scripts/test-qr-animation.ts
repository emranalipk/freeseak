/* QR animation encoder verification — run with: bun scripts/test-qr-animation.ts
 *
 * The GIF encoder is round-tripped through a minimal test-side GIF decoder
 * (pixel-exact expectations, including the table-clear path at 4096 codes),
 * and the APNG assembler is validated by walking its chunks: signature,
 * acTL frame count, fcTL sequence numbering and delays, fdAT ordering,
 * CRC integrity and a trailing IEND. hueRotate is checked at exact stops.
 */

import { assembleApng, encodeGif, hueRotate, type AnimFrame } from "../src/lib/qr-animation";

let failures = 0;
function eq(label: string, got: unknown, want: unknown) {
  const ok = got === want;
  if (!ok) failures++;
  console.log(
    `${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`}`,
  );
}

function near(label: string, got: number, want: number, tol: number) {
  const ok = Math.abs(got - want) <= tol;
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: ${got} (want ${want} ±${tol})`);
}

/* ---- synthetic frames ------------------------------------------------------ */

function solidFrame(w: number, h: number, rgb: [number, number, number], delayMs = 100): AnimFrame {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = rgb[0];
    data[i * 4 + 1] = rgb[1];
    data[i * 4 + 2] = rgb[2];
    data[i * 4 + 3] = 255;
  }
  return { data, width: w, height: h, delayMs };
}

/** one-axis colour ramp — QR-like content (flat fills + antialias-like
    gradients) for the quantization checks: 32 buckets, every one present
    in the palette, so the mean-per-bucket error stays tiny. A full 2D
    gradient would need 1024 buckets — the honest limit of any
    256-colour GIF palette, not a QR's case. */
function rampFrame(w: number, h: number, delayMs = 100): AnimFrame {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = Math.round((x / (w - 1)) * 255);
      data[i + 1] = 59;
      data[i + 2] = 112;
      data[i + 3] = 255;
    }
  }
  return { data, width: w, height: h, delayMs };
}

/** two-colour random pattern — zero quantization error with maximum LZW
    entropy: forces dictionary growth past 4096 codes and the table-clear
    path, and the flat colours must still survive exactly */
function checkerFrame(w: number, h: number, seed: number, delayMs = 100): AnimFrame {
  const data = new Uint8ClampedArray(w * h * 4);
  let s = seed;
  const next = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s;
  };
  for (let i = 0; i < w * h; i++) {
    const dark = (next() & 1) === 0;
    data[i * 4] = dark ? 23 : 243;
    data[i * 4 + 1] = dark ? 59 : 243;
    data[i * 4 + 2] = dark ? 112 : 243;
    data[i * 4 + 3] = 255;
  }
  return { data, width: w, height: h, delayMs };
}

/* ---- test-side GIF decoder -------------------------------------------------- */

function lzwDecode(bytes: Uint8Array, minCodeSize: number, expected: number): Uint8Array {
  const clear = 1 << minCodeSize;
  const eoi = clear + 1;
  let codeSize = minCodeSize + 1;
  let next = eoi + 1;
  const dict: number[][] = [];
  for (let i = 0; i < clear; i++) dict[i] = [i];
  const out: number[] = [];
  let bitPos = 0;
  let prev: number[] | null = null;
  while (out.length < expected) {
    let code = 0;
    for (let b = 0; b < codeSize; b++) {
      const byte = bytes[bitPos >> 3];
      if (byte === undefined) throw new Error("lzw: out of data");
      code |= ((byte >> (bitPos & 7)) & 1) << b;
      bitPos++;
    }
    if (code === clear) {
      dict.length = clear;
      codeSize = minCodeSize + 1;
      next = eoi + 1;
      prev = null;
      continue;
    }
    if (code === eoi) break;
    let entry: number[];
    if (code < dict.length && dict[code]) entry = dict[code];
    else if (prev) entry = [...prev, prev[0]];
    else throw new Error("lzw: bad first code");
    for (const px of entry) out.push(px);
    if (prev && next < 4096) {
      dict[next++] = [...prev, entry[0]];
      if (next >= 1 << codeSize && codeSize < 12) codeSize++;
    }
    prev = entry;
  }
  return Uint8Array.from(out);
}

interface DecodedGif {
  width: number;
  height: number;
  gctFlag: boolean;
  loopFound: boolean;
  trailer: boolean;
  frames: { rgb: Uint8Array; delayMs: number }[];
}

function decodeGif(bytes: Uint8Array): DecodedGif {
  const sig = String.fromCharCode(...bytes.slice(0, 6));
  if (sig !== "GIF89a") throw new Error("bad signature");
  const width = bytes[6] | (bytes[7] << 8);
  const height = bytes[8] | (bytes[9] << 8);
  const packed = bytes[10];
  const gctFlag = (packed & 0x80) !== 0;
  const gctSize = gctFlag ? 3 * (1 << ((packed & 7) + 1)) : 0;
  const gct = bytes.slice(13, 13 + gctSize);
  const gif: DecodedGif = {
    width,
    height,
    gctFlag,
    loopFound: false,
    trailer: false,
    frames: [],
  };
  let off = 13 + gctSize;
  let pendingDelay = 100;
  while (off < bytes.length) {
    const b = bytes[off++];
    if (b === 0x3b) {
      gif.trailer = true;
      break;
    }
    if (b === 0x21) {
      const label = bytes[off++];
      if (label === 0xf9) {
        const size = bytes[off++];
        /* GCE body: [packed][delayLo][delayHi][transparentIdx] — delay starts at off+1 */
        pendingDelay = (bytes[off + 1] | (bytes[off + 2] << 8)) * 10;
        off += size;
        off++; /* block terminator */
      } else if (label === 0xff) {
        const size = bytes[off++];
        const appId = String.fromCharCode(...bytes.slice(off, off + size));
        if (appId.startsWith("NETSCAPE2.0")) gif.loopFound = true;
        off += size;
        /* skip its sub-blocks */
        while (bytes[off] !== 0) off += 1 + bytes[off];
        off++;
      } else {
        /* unknown extension — skip sub-blocks */
        while (bytes[off] !== 0) off += 1 + bytes[off];
        off++;
      }
      continue;
    }
    if (b === 0x2c) {
      /* image descriptor */
      off += 8; /* x, y, w, h */
      const imgPacked = bytes[off++];
      if (imgPacked & 0x80) throw new Error("local colour tables not expected");
      const minCodeSize = bytes[off++];
      const lzw: number[] = [];
      while (bytes[off] !== 0) {
        const len = bytes[off++];
        for (let i = 0; i < len; i++) lzw.push(bytes[off + i]);
        off += len;
      }
      off++;
      const pixels = lzwDecode(Uint8Array.from(lzw), minCodeSize, width * height);
      const rgb = new Uint8Array(width * height * 3);
      for (let p = 0; p < width * height; p++) {
        const idx = pixels[p] * 3;
        rgb[p * 3] = gct[idx];
        rgb[p * 3 + 1] = gct[idx + 1];
        rgb[p * 3 + 2] = gct[idx + 2];
      }
      gif.frames.push({ rgb, delayMs: pendingDelay });
      pendingDelay = 100;
      continue;
    }
    throw new Error(`unknown block 0x${b.toString(16)}`);
  }
  return gif;
}

/* ---- GIF round-trips --------------------------------------------------------- */

{
  const frames = [solidFrame(16, 16, [255, 0, 0], 80), solidFrame(16, 16, [0, 255, 0], 160)];
  const gif = decodeGif(encodeGif(frames));
  eq("gif signature+trailer", gif.trailer && gif.frames.length === 2, true);
  eq("gif dims", `${gif.width}x${gif.height}`, "16x16");
  eq("gif gct present", gif.gctFlag, true);
  eq("gif netscape loop", gif.loopFound, true);
  eq("gif delay frame0", gif.frames[0].delayMs, 80);
  eq("gif delay frame1", gif.frames[1].delayMs, 160);
  eq("gif frame0 colour", `${gif.frames[0].rgb[0]},${gif.frames[0].rgb[1]},${gif.frames[0].rgb[2]}`, "255,0,0");
  eq("gif frame1 colour", `${gif.frames[1].rgb[0]},${gif.frames[1].rgb[1]},${gif.frames[1].rgb[2]}`, "0,255,0");
}

{
  /* soft ramps exercise quantization on QR-like content */
  const frames = [rampFrame(48, 48, 120), rampFrame(48, 48, 60)];
  const gif = decodeGif(encodeGif(frames));
  eq("gif ramp frame count", gif.frames.length, 2);
  const src = frames[0].data;
  const out = gif.frames[0].rgb;
  let maxDiff = 0;
  for (let i = 0; i < 48 * 48 * 3; i++) {
    /* src is RGBA, out is RGB — align channel-by-channel */
    maxDiff = Math.max(maxDiff, Math.abs(src[Math.floor(i / 3) * 4 + (i % 3)] - out[i]));
  }
  /* a full-sweep bucket (0–31 in one 5-bit bucket) means the mean can sit
     ~14 away from an edge pixel — 16 is the honest bound for a 256-colour
     GIF; real desyncs show errors above 100 */
  near("gif ramp roundtrip max channel error ≤ 16", maxDiff, 0, 16);
}

{
  /* 160×160 binary random — dictionary crosses 4096 codes (the clear path)
     and the two flat colours must survive byte-exactly */
  const frames = [checkerFrame(160, 160, 42)];
  const gif = decodeGif(encodeGif(frames));
  eq("gif checker frame count", gif.frames.length, 1);
  const src = frames[0].data;
  const out = gif.frames[0].rgb;
  let maxDiff = 0;
  for (let i = 0; i < 160 * 160 * 3; i++) {
    maxDiff = Math.max(maxDiff, Math.abs(src[Math.floor(i / 3) * 4 + (i % 3)] - out[i]));
  }
  eq("gif checker (clear-path) byte-exact", maxDiff, 0);
}

{
  /* flat two-colour QR-like frame: with the mean-per-bucket palette the
     flat colours must survive byte-exact */
  const w = 64;
  const h = 64;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dark = (x * 7 + y * 13) % 3 === 0;
      data[(y * w + x) * 4] = dark ? 23 : 243;
      data[(y * w + x) * 4 + 1] = dark ? 59 : 243;
      data[(y * w + x) * 4 + 2] = dark ? 112 : 243;
      data[(y * w + x) * 4 + 3] = 255;
    }
  }
  const gif = decodeGif(encodeGif([{ data, width: w, height: h, delayMs: 100 }]));
  const out = gif.frames[0].rgb;
  let maxDiff = 0;
  for (let p = 0; p < w * h; p++) {
    for (let ch = 0; ch < 3; ch++) {
      maxDiff = Math.max(maxDiff, Math.abs(data[p * 4 + ch] - out[p * 3 + ch]));
    }
  }
  eq("gif flat frame byte-exact (max diff 0)", maxDiff, 0);
}

/* ---- APNG chunk walk ----------------------------------------------------------- */

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c ^= data[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: number[]): number[] {
  const out: number[] = [];
  const len = data.length;
  out.push((len >>> 24) & 255, (len >>> 16) & 255, (len >>> 8) & 255, len & 255);
  for (let i = 0; i < 4; i++) out.push(type.charCodeAt(i));
  out.push(...data);
  const crcInput = Uint8Array.from([...type.split("").map((ch) => ch.charCodeAt(0)), ...data]);
  const crc = crc32(crcInput);
  out.push((crc >>> 24) & 255, (crc >>> 16) & 255, (crc >>> 8) & 255, crc & 255);
  return out;
}

/** minimal valid RGB PNG (stored-deflate IDAT) — enough for the assembler */
function miniPng(w: number, h: number, fill: [number, number, number]): Uint8Array {
  const ihdr = [
    (w >>> 24) & 255, (w >>> 16) & 255, (w >>> 8) & 255, w & 255,
    (h >>> 24) & 255, (h >>> 16) & 255, (h >>> 8) & 255, h & 255,
    8, 2, 0, 0, 0,
  ];
  const raw: number[] = [];
  for (let y = 0; y < h; y++) {
    raw.push(0); /* filter none */
    for (let x = 0; x < w; x++) raw.push(fill[0], fill[1], fill[2]);
  }
  /* zlib stream with stored deflate blocks + adler32 */
  const stored: number[] = [0x78, 0x01];
  let off = 0;
  while (off < raw.length) {
    const len = Math.min(65535, raw.length - off);
    const last = off + len >= raw.length ? 1 : 0;
    stored.push(last, len & 255, (len >> 8) & 255, (~len) & 255, ((~len) >> 8) & 255);
    for (let i = 0; i < len; i++) stored.push(raw[off + i]);
    off += len;
  }
  const adler = (buf: number[]): number[] => {
    let a = 1;
    let b = 0;
    for (const v of buf) {
      a = (a + v) % 65521;
      b = (b + a) % 65521;
    }
    return [(b >>> 8) & 255, b & 255, (a >>> 8) & 255, a & 255];
  };
  stored.push(...adler(raw));
  return Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...pngChunk("IHDR", ihdr),
    ...pngChunk("IDAT", stored),
    ...pngChunk("IEND", []),
  ]);
}

{
  const pngs = [miniPng(8, 8, [255, 0, 0]), miniPng(8, 8, [0, 255, 0]), miniPng(8, 8, [0, 0, 255])];
  const apng = assembleApng(pngs, [120, 120, 120]);
  const sig = [0x89, 0x50, 0x4e, 0x47];
  eq(
    "apng signature",
    sig.every((v, i) => apng[i] === v),
    true,
  );
  /* walk chunks with CRC validation */
  const chunks: { type: string; data: Uint8Array }[] = [];
  let off = 8;
  let crcOk = true;
  while (off + 8 <= apng.length) {
    const len = (apng[off] << 24 | apng[off + 1] << 16 | apng[off + 2] << 8 | apng[off + 3]) >>> 0;
    const type = String.fromCharCode(apng[off + 4], apng[off + 5], apng[off + 6], apng[off + 7]);
    const data = apng.slice(off + 8, off + 8 + len);
    const crcAt = off + 8 + len;
    const crc = ((apng[crcAt] << 24 | apng[crcAt + 1] << 16 | apng[crcAt + 2] << 8 | apng[crcAt + 3]) >>> 0);
    const crcInput = new Uint8Array(4 + len);
    for (let i = 0; i < 4; i++) crcInput[i] = apng[off + 4 + i];
    crcInput.set(data, 4);
    if (crc32(crcInput) !== crc) crcOk = false;
    chunks.push({ type, data });
    off = crcAt + 4;
    if (type === "IEND") break;
  }
  eq("apng all chunk CRCs valid", crcOk, true);
  eq(
    "apng chunk order",
    chunks.map((c) => c.type).join(","),
    "IHDR,acTL,fcTL,IDAT,fcTL,fdAT,fcTL,fdAT,IEND",
  );
  const actl = chunks[1].data;
  eq(
    "apng acTL frame count",
    (actl[0] << 24 | actl[1] << 16 | actl[2] << 8 | actl[3]) >>> 0,
    3,
  );
  eq(
    "apng acTL loops (infinite)",
    (actl[4] << 24 | actl[5] << 16 | actl[6] << 8 | actl[7]) >>> 0,
    0,
  );
  const seqs = chunks
    .filter((c) => c.type === "fcTL" || c.type === "fdAT")
    .map((c) => (c.data[0] << 24 | c.data[1] << 16 | c.data[2] << 8 | c.data[3]) >>> 0);
  eq(
    "apng sequence numbers 0,1,2,3,4",
    seqs.join(","),
    "0,1,2,3,4",
  );
  const fctl = chunks[2].data;
  eq(
    "apng delay 120ms of 1000",
    `${((fctl[20] << 8) | fctl[21])}/${(fctl[22] << 8) | fctl[23]}`,
    "120/1000",
  );
  eq(
    "apng ihdr dims",
    `${(chunks[0].data[0] << 24 | chunks[0].data[1] << 16 | chunks[0].data[2] << 8 | chunks[0].data[3]) >>> 0}x${(chunks[0].data[4] << 24 | chunks[0].data[5] << 16 | chunks[0].data[6] << 8 | chunks[0].data[7]) >>> 0}`,
    "8x8",
  );
}

/* ---- hue rotation --------------------------------------------------------------- */

eq("hueRotate red +120 = green", hueRotate("#ff0000", 120), "#00ff00");
eq("hueRotate full circle = identity", hueRotate("#173b70", 360), "#173b70");
eq("hueRotate red +60 = yellow", hueRotate("#ff0000", 60), "#ffff00");

console.log(failures === 0 ? "\nALL QR ANIMATION TESTS PASSED" : `\n${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
