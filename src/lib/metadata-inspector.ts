/**
 * FreeSeak — the metadata inspector (v1.15.01, wave V1.18).
 *
 * Reads what a photo reveals about its origin — EXIF camera tags, GPS
 * presence, PNG text chunks — DIRECTLY FROM THE BYTES, in the browser,
 * with nothing uploaded. Pure functions: the studio's Privacy panel,
 * the standalone Privacy Guard tool and the bun tests parse the same
 * buffers.
 *
 * Honesty first: this module only claims what it actually parses. It
 * reports the fields it found and says so when a container it does not
 * understand (HEIC, AVIF…) is handed over — never a fake "clean" result.
 *
 * The export story (stated in the UI): FreeSeak's pipeline decodes to
 * pixels and re-encodes on your device, so the exported file carries NO
 * EXIF, no GPS and no thumbnails — the metadata stays behind.
 */

export interface MetadataField {
  label: string;
  value: string;
  /** true when the field can identify the shooter or the place */
  sensitive: boolean;
}

export interface MetadataReport {
  format: "jpeg" | "png" | "unknown";
  /** parsed, human-readable fields */
  fields: MetadataField[];
  /** a GPS IFD (or PNG GPS payload) was present */
  hasGps: boolean;
  /** any EXIF metadata was present at all */
  hasExif: boolean;
  /** the container could not be parsed (HEIC, AVIF, WebP…) */
  unreadable: boolean;
  /** the honest one-line verdict the UI shows */
  summary: string;
}

const TIFF_TAGS: Record<number, { label: string; sensitive: boolean }> = {
  0x010f: { label: "Camera make", sensitive: true },
  0x0110: { label: "Camera model", sensitive: true },
  0x0112: { label: "Orientation", sensitive: false },
  0x0131: { label: "Software", sensitive: true },
  0x0132: { label: "Date and time", sensitive: true },
  0x013b: { label: "Artist", sensitive: true },
  0x8298: { label: "Copyright", sensitive: false },
  0x9003: { label: "Original date", sensitive: true },
  0x920a: { label: "Focal length", sensitive: false },
  0xa002: { label: "Pixel width", sensitive: false },
  0xa003: { label: "Pixel height", sensitive: false },
};

function readAscii(view: DataView, offset: number, count: number): string {
  let out = "";
  for (let i = 0; i < count; i += 1) {
    const code = view.getUint8(offset + i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out.trim();
}

interface ParsedIfd {
  fields: MetadataField[];
  exifIfdOffset: number | null;
  gpsIfdOffset: number | null;
}

/** parse one IFD (a chain of 12-byte entries) inside the TIFF block */
function parseIfd(view: DataView, tiffStart: number, ifdOffset: number, le: boolean): ParsedIfd {
  const fields: MetadataField[] = [];
  let exifIfdOffset: number | null = null;
  let gpsIfdOffset: number | null = null;
  const abs = tiffStart + ifdOffset;
  if (abs + 2 > view.byteLength) return { fields, exifIfdOffset, gpsIfdOffset };
  const count = view.getUint16(abs, le);
  for (let i = 0; i < count; i += 1) {
    const entry = abs + 2 + i * 12;
    if (entry + 12 > view.byteLength) break;
    const tag = view.getUint16(entry, le);
    const type = view.getUint16(entry + 2, le);
    const num = view.getUint32(entry + 4, le);
    if (tag === 0x8769) {
      exifIfdOffset = view.getUint32(entry + 8, le);
      continue;
    }
    if (tag === 0x8825) {
      gpsIfdOffset = view.getUint32(entry + 8, le);
      continue;
    }
    const meta = TIFF_TAGS[tag];
    if (!meta) continue;
    /* ASCII (type 2) is the only payload this inspector quotes verbatim;
       SHORT/LONG (3/4) are quoted as numbers, everything else as present */
    const valueOffset = num <= 4 ? entry + 8 : tiffStart + view.getUint32(entry + 8, le);
    if (type === 2 && valueOffset + num <= view.byteLength) {
      fields.push({ label: meta.label, value: readAscii(view, valueOffset, num), sensitive: meta.sensitive });
    } else if ((type === 3 || type === 4) && valueOffset + 2 <= view.byteLength) {
      const v = type === 3 ? view.getUint16(valueOffset, le) : view.getUint32(valueOffset, le);
      fields.push({ label: meta.label, value: String(v), sensitive: meta.sensitive });
    } else {
      fields.push({ label: meta.label, value: "present", sensitive: meta.sensitive });
    }
  }
  return { fields, exifIfdOffset, gpsIfdOffset };
}

/** parse the EXIF APP1 payload ("Exif\0\0" + TIFF block) */
export function parseExifPayload(payload: Uint8Array): MetadataField[] {
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  if (payload.length < 10) return [];
  if (!(payload[0] === 0x45 && payload[1] === 0x78 && payload[2] === 0x69 && payload[3] === 0x66)) return [];
  const tiffStart = 6;
  const order = view.getUint16(tiffStart);
  const le = order === 0x4949; /* "II" */
  if (!le && order !== 0x4d4d) return [];
  const ifd0Offset = view.getUint32(tiffStart + 4, le);
  const ifd0 = parseIfd(view, tiffStart, ifd0Offset, le);
  const fields = [...ifd0.fields];
  if (ifd0.exifIfdOffset != null) {
    fields.push(...parseIfd(view, tiffStart, ifd0.exifIfdOffset, le).fields);
  }
  return fields;
}

/** does the TIFF block carry a GPS IFD with entries? */
export function exifHasGps(payload: Uint8Array): boolean {
  try {
    const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
    if (payload.length < 10) return false;
    const tiffStart = 6;
    const order = view.getUint16(tiffStart);
    const le = order === 0x4949;
    if (!le && order !== 0x4d4d) return false;
    const ifd0Offset = view.getUint32(tiffStart + 4, le);
    const ifd0 = parseIfd(view, tiffStart, ifd0Offset, le);
    if (ifd0.gpsIfdOffset == null) return false;
    const abs = tiffStart + ifd0.gpsIfdOffset;
    if (abs + 2 > view.byteLength) return false;
    return view.getUint16(abs, le) > 0;
  } catch {
    return false;
  }
}

function scanJpeg(bytes: Uint8Array): Omit<MetadataReport, "summary"> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return { format: "unknown", fields: [], hasGps: false, hasExif: false, unreadable: true };
  }
  let fields: MetadataField[] = [];
  let hasExif = false;
  let hasGps = false;
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1]!;
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    if (marker === 0xda) break; /* start of scan — metadata lives before it */
    const segLen = view.getUint16(offset + 2);
    if (segLen < 2) break;
    if (marker === 0xe1 && offset + 10 <= bytes.length) {
      /* APP1 — check the "Exif\0\0" signature */
      if (bytes[offset + 4] === 0x45 && bytes[offset + 5] === 0x78 && bytes[offset + 6] === 0x69 && bytes[offset + 7] === 0x66 && bytes[offset + 8] === 0x00 && bytes[offset + 9] === 0x00) {
        const payload = bytes.subarray(offset + 4, offset + 2 + segLen);
        const exifFields = parseExifPayload(payload);
        if (exifFields.length > 0 || exifHasGps(payload)) {
          hasExif = true;
          hasGps = hasGps || exifHasGps(payload);
          fields = [...fields, ...exifFields];
        }
      }
    }
    offset += 2 + segLen;
  }
  if (hasGps) {
    fields.unshift({ label: "GPS data", value: "Location coordinates are embedded in this file", sensitive: true });
  }
  return { format: "jpeg", fields, hasGps, hasExif, unreadable: false };
}

function scanPng(bytes: Uint8Array): Omit<MetadataReport, "summary"> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 8 || signature.some((b, i) => bytes[i] !== b)) {
    return { format: "unknown", fields: [], hasGps: false, hasExif: false, unreadable: true };
  }
  const fields: MetadataField[] = [];
  let hasGps = false;
  let hasExif = false;
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const len = view.getUint32(offset);
    const type = readAscii(view, offset + 4, 4);
    if (type === "tEXt" || type === "iTXt") {
      const content = readAscii(view, offset + 8, Math.min(len, 256));
      if (content) {
        fields.push({ label: type === "tEXt" ? "PNG text chunk" : "PNG international text", value: content, sensitive: true });
      }
    } else if (type === "eXIf") {
      hasExif = true;
      fields.push({ label: "EXIF chunk", value: "Camera metadata is embedded in this PNG", sensitive: true });
    } else if (type === "pHYs" || type === "tIME") {
      fields.push({
        label: type === "pHYs" ? "Physical dimensions" : "Modification time",
        value: "present",
        sensitive: type === "tIME",
      });
    }
    offset += 12 + len;
    if (type === "IEND") break;
  }
  return { format: "png", fields, hasGps, hasExif, unreadable: false };
}

/** inspect raw file bytes — the honest report the Privacy surfaces show */
export function inspectImageMetadata(bytes: Uint8Array, mime: string): MetadataReport {
  const base =
    mime.includes("png") || (bytes.length > 8 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
      ? scanPng(bytes)
      : scanJpeg(bytes);
  const summary = base.unreadable
    ? "This container can't be inspected in your browser — the export still strips every metadata payload, because the file is rebuilt from pixels on your device."
    : base.hasGps
      ? "This photo carries location data. The FreeSeak export removes it — the download contains pixels only."
      : base.hasExif
        ? "Camera metadata found (make, model or dates). The FreeSeak export removes all of it."
        : base.format === "png" && base.fields.length > 0
          ? "Text chunks found in this PNG. The FreeSeak export rebuilds the file without them."
          : "No identifying metadata found — and the FreeSeak export removes whatever exists anyway.";
  return { ...base, summary };
}
