/* v1.15.01 (wave V1.18) — the privacy engine + metadata inspector
 * run with: bun scripts/test-privacy-engine.ts
 * Covers: blur/pixelate/blackout region effects (variance + exact
 * blackout), region normalization, the JPEG EXIF parser (a crafted
 * APP1/TIFF payload), GPS detection, the PNG chunk reader, and the
 * honest verdict strings. */
import {
  applyPrivacyRegions,
  regionRect,
  regionVariance,
  type PrivacyRegion,
} from "../src/lib/privacy-engine";
import {
  exifHasGps,
  inspectImageMetadata,
  parseExifPayload,
} from "../src/lib/metadata-inspector";

let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}

const W = 64;
const H = 64;
function makeImage(): Uint8ClampedArray {
  const data = new Uint8ClampedArray(W * H * 4);
  let seed = 999;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < data.length; i += 4) {
    const v = 30 + rand() * 180;
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }
  return data;
}

/* 1 — region rect normalization */
const r = regionRect({ kind: "blur", x: 0.25, y: 0.25, w: 0.5, h: 0.5, strength: 50 }, W, H);
check("a 0.25/0.5 region maps to px 16..48", [r.x0, r.y0, r.x1, r.y1], [16, 16, 48, 48]);
const clamped = regionRect({ kind: "blur", x: -0.2, y: 0.9, w: 0.6, h: 0.5, strength: 50 }, W, H);
check("regions clamp into the frame", [clamped.x0, clamped.y1], [0, 64]);

/* 2 — blackout is exact and total inside the rect */
{
  const img = makeImage();
  const touched = applyPrivacyRegions(img, W, H, [
    { kind: "blackout", x: 0.25, y: 0.25, w: 0.5, h: 0.5, strength: 50 },
  ]);
  check("blackout touches exactly the region area", touched, 32 * 32);
  const i = (32 * W + 32) * 4;
  check("blackout writes near-black pixels", [img[i], img[i + 1]], [16, 16]);
  const outside = (4 * W + 4) * 4;
  check("outside the region nothing changed", img[outside] > 0 && img[outside] !== 16, true);
}

/* 3 — blur and pixelate destroy local detail */
{
  const img = makeImage();
  const region: PrivacyRegion = { kind: "blur", x: 0.25, y: 0.25, w: 0.5, h: 0.5, strength: 90 };
  const before = regionVariance(img, W, 20, 20, 44, 44);
  applyPrivacyRegions(img, W, H, [region]);
  const after = regionVariance(img, W, 20, 20, 44, 44);
  check("blur collapses the region's variance", after < before * 0.5, true);
  const img2 = makeImage();
  applyPrivacyRegions(img2, W, H, [{ kind: "pixelate", x: 0.25, y: 0.25, w: 0.5, h: 0.5, strength: 90 }]);
  const after2 = regionVariance(img2, W, 20, 20, 44, 44);
  check("pixelate collapses the region's variance", after2 < before * 0.5, true);
  const outsideAfter = regionVariance(img, W, 0, 0, 8, 8);
  const outsideBefore = regionVariance(makeImage(), W, 0, 0, 8, 8);
  check("outside the region the picture is untouched", Math.abs(outsideAfter - outsideBefore) < 1, true);
}

/* 4 — stacked regions apply in order (each region counts its own area) */
{
  const img = makeImage();
  const touched = applyPrivacyRegions(img, W, H, [
    { kind: "blur", x: 0.1, y: 0.1, w: 0.3, h: 0.3, strength: 50 },
    { kind: "blackout", x: 0.6, y: 0.6, w: 0.3, h: 0.3, strength: 50 },
  ]);
  check("two regions both apply (6..26 and 38..58 → 20×20 each)", touched, 20 * 20 + 20 * 20);
}

/* 5 — the EXIF parser: a crafted APP1/TIFF payload */
function buildExifPayload(withGps: boolean): Uint8Array {
  /* TIFF-relative layout (little-endian), everything computed explicitly:
       0  II, 42, IFD0@8
       8  IFD0 entry count (3 or 4)
       10 entry 1: Make (ASCII)
       22 entry 2: Model (ASCII)
       34 entry 3: GPSInfo pointer (only with GPS) | ExifIFD pointer
       46 entry 4: ExifIFD pointer (only with GPS)
       D  data area: strings, GPS IFD, Exif IFD, date string
  */
  const makeStr = "TestCam";
  const modelStr = "Pixel 99";
  const dateStr = "2026:12:12 09:00:00";
  const entryCount = withGps ? 4 : 3;
  const dataStart = 8 + 2 + entryCount * 12 + 4;
  const makeOffset = dataStart;
  const modelOffset = makeOffset + makeStr.length + 1;
  const gpsOffset = withGps ? modelOffset + modelStr.length + 1 : 0;
  const exifOffset = withGps
    ? gpsOffset + 2 + 12 + 4
    : modelOffset + modelStr.length + 1;
  const dateOffset = exifOffset + 2 + 12 + 4;

  const u32 = (v: number): number[] => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >> 24) & 255];
  const u16 = (v: number): number[] => [v & 255, (v >> 8) & 255];
  const entry = (tag: number, type: number, count: number, value: number[] | { inline: number[] }): number[] =>
    [...u16(tag), ...u16(type), ...u32(count), ...(Array.isArray(value) ? value : value.inline)];
  const ascii = (s: string): number[] => { const out: number[] = []; for (const ch of s) out.push(ch.charCodeAt(0)); return out; };

  const parts: number[] = [
    ...ascii("Exif"), 0, 0,
    ...ascii("II"), ...u16(42), ...u32(8),
    ...u16(entryCount),
    /* Make: ASCII 8 bytes → too big for inline, offset */
    ...entry(0x010f, 2, makeStr.length + 1, u32(makeOffset)),
    /* Model */
    ...entry(0x0110, 2, modelStr.length + 1, u32(modelOffset)),
  ];
  if (withGps) {
    parts.push(...entry(0x8825, 4, 1, u32(gpsOffset)));
  }
  parts.push(...entry(0x8769, 4, 1, u32(exifOffset)));
  parts.push(...u32(0)); /* next IFD */
  /* the data area must start exactly at dataStart */
  const fill = dataStart - parts.length + 6; /* parts includes the 6-byte Exif header */
  for (let i = 0; i < fill; i += 1) parts.push(0);
  parts.push(...ascii(makeStr), 0);
  parts.push(...ascii(modelStr), 0);
  if (withGps) {
    /* GPS IFD: one entry (GPSVersionID, BYTE x4, inline) + next=0 */
    parts.push(...u16(1), ...entry(0x0000, 1, 4, { inline: [2, 2, 0, 1] }), ...u32(0));
  }
  /* Exif IFD: DateTimeOriginal ASCII → offset */
  parts.push(...u16(1), ...entry(0x9003, 2, dateStr.length + 1, u32(dateOffset)), ...u32(0));
  parts.push(...ascii(dateStr), 0);
  return new Uint8Array(parts);
}

{
  const payload = buildExifPayload(false);
  const fields = parseExifPayload(payload);
  check("the parser reads Make from the crafted TIFF", fields.find((f) => f.label === "Camera make")?.value, "TestCam");
  check("the parser reads Model", fields.find((f) => f.label === "Camera model")?.value, "Pixel 99");
  check("the parser skips the GPS pointer when absent", fields.some((f) => f.label === "GPS data"), false);
  const withGps = buildExifPayload(true);
  check("a GPS IFD with entries is detected", exifHasGps(withGps), true);
  check("a GPS-less payload has no GPS", exifHasGps(payload), false);
}

/* 6 — a minimal JPEG wrapping the payload */
function buildJpeg(payload: Uint8Array): Uint8Array {
  const head = [0xff, 0xd8, 0xff, 0xe1];
  const len = payload.length + 2;
  const tail = [0xff, 0xda, 0x00, 0x02];
  const out = new Uint8Array(head.length + 2 + payload.length + tail.length);
  out.set(head, 0);
  out[4] = (len >> 8) & 255;
  out[5] = len & 255;
  out.set(payload, 6);
  out.set(tail, 6 + payload.length);
  return out;
}
{
  const jpeg = buildJpeg(buildExifPayload(true));
  const report = inspectImageMetadata(jpeg, "image/jpeg");
  check("the JPEG report flags GPS", report.hasGps, true);
  check("the JPEG report flags EXIF", report.hasExif, true);
  check("the GPS verdict is the honest one", report.summary.includes("location data"), true);
  check("the fields list includes the camera", report.fields.some((f) => f.label === "Camera model"), true);
  const clean = inspectImageMetadata(buildJpeg(new Uint8Array([0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8])), "image/jpeg");
  check("a metadata-free JPEG reads as clean", clean.hasExif, false);
}

/* 7 — PNG text chunks */
function buildPngWithText(): Uint8Array {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  const chunk = (type: string, body: number[]): number[] => {
    const out: number[] = [];
    const len = body.length;
    out.push((len >> 24) & 255, (len >> 16) & 255, (len >> 8) & 255, len & 255);
    for (const ch of type) out.push(ch.charCodeAt(0));
    out.push(...body);
    /* CRC is not validated by the reader — zeros suffice */
    out.push(0, 0, 0, 0);
    return out;
  };
  const textBody: number[] = [];
  for (const ch of "Software\0GIMP 3") textBody.push(ch.charCodeAt(0));
  const bytes = [...sig, ...chunk("tEXt", textBody), ...chunk("IEND", [])];
  return new Uint8Array(bytes);
}
{
  const report = inspectImageMetadata(buildPngWithText(), "image/png");
  check("PNG text chunks are found", report.fields.some((f) => f.label === "PNG text chunk"), true);
  check("the PNG verdict names the chunks", report.summary.includes("Text chunks"), true);
}

/* 8 — unknown containers stay honest */
{
  const report = inspectImageMetadata(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), "image/heic");
  check("HEIC reports unreadable, not fake-clean", report.unreadable, true);
  check("the unreadable verdict still promises the strip", report.summary.includes("strips every metadata"), true);
}

console.log(failures === 0 ? "\nALL PRIVACY ENGINE TESTS PASSED" : `\n${failures} PRIVACY TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
