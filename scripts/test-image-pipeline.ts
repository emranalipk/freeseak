/* Image Studio R3 Phase 1 — the shared pipeline promotion
 * run with: bun scripts/test-image-pipeline.ts
 * Covers: the layer-direction rule (src/lib never imports the UI layer —
 * the v1.11.0 inversion the promotion fixed), the facade matching the
 * pipeline's public surface exactly (REAL module imports, not regex),
 * the engine keeping only domain logic, and real behavior of the pure
 * helpers (mime resolution, names, branding, EXIF byte parsing). */
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as pipeline from "../src/lib/image-pipeline";
import * as facade from "../src/components/tools/image-utils";
import {
  brandFilename,
  dimsForMaxDim,
  extForMime,
  formatBytes,
  outputFilename,
  readJpegOrientation,
  resolveMime,
} from "../src/lib/image-pipeline";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}

/* 1 — the pipeline is the single source; the facade is its documented
 * tool-layer surface (a strict subset — new code imports the pipeline) */
const FACADE_SURFACE = [
  "FORMAT_OPTIONS", "MAX_CANVAS_PIXELS", "brandFilename", "detectWebpEncode",
  "dimsForMaxDim", "downloadBlob", "encodeImage", "encodeToTarget", "extForMime",
  "formatBytes", "imageErrorMessage", "loadImageFile", "loadJsZip", "outputFilename",
  "readJpegOrientation", "resolveMime", "zipAndDownload",
];
const pipelineKeys = Object.keys(pipeline).sort();
const facadeKeys = Object.keys(facade).sort();
check("facade exports exactly its documented surface", facadeKeys, FACADE_SURFACE);
check("pipeline covers everything the facade re-exports", FACADE_SURFACE.every((k) => pipelineKeys.includes(k)), true);
check("pipeline carries the prepare primitives", ["decodeFile", "canvas2d", "drawImageData", "imageDataToCanvas", "toImageData", "scaleImageData", "imageDataToObjectUrl", "loadImageFile"].every((k) => pipelineKeys.includes(k)), true);
check("pipeline carries the encode primitives", ["encodeImage", "encodeCanvas", "canvasToObjectUrl", "encodeToTarget", "dimsForMaxDim", "detectWebpEncode"].every((k) => pipelineKeys.includes(k)), true);
check("pipeline carries the export primitives", ["downloadBlob", "zipAndDownload", "loadJsZip", "brandFilename", "outputFilename", "formatBytes", "extForMime"].every((k) => pipelineKeys.includes(k)), true);

/* 2 — the layer-direction rule: src/lib never imports the UI layer.
 * This is the scan that FAILS on the pre-R3 engine (which imported
 * @/components/tools/image-utils) and must stay green forever. */
const libDir = join(root, "src/lib");
const offenders: string[] = [];
for (const name of readdirSync(libDir)) {
  if (!/\.tsx?$/.test(name)) continue;
  const src = readFileSync(join(libDir, name), "utf8");
  if (/from\s+["']@\/components|from\s+["'](\.\.\/)+components/.test(src)) {
    offenders.push(`src/lib/${name}`);
  }
}
check("no src/lib module imports the UI layer", offenders, []);

/* 3 — the engine keeps only domain logic; primitives come from the pipeline */
const engine = readFileSync(join(root, "src/lib/enhance-image.ts"), "utf8");
check("engine imports the pipeline (not the UI layer)", /from\s+['"]\.\/image-pipeline['"]/.test(engine), true);
check("engine no longer defines decode/canvas primitives", ["async function decodeFile", "function canvas2d", "function drawImageData", "export function imageDataToCanvas", "export function toImageData", "export function scaleImageData", "export async function imageDataToObjectUrl"].some((s) => engine.includes(s)), false);
check("engine keeps the domain ops", /export function rotateImageData/.test(engine) && /export function flipImageData/.test(engine) && /export function applyGeometryStack/.test(engine) && /export async function prepareImage/.test(engine), true);

/* 4 — real behavior of the pure helpers */
check("resolveMime: keep/png stays png", resolveMime("image/png", "keep"), "image/png");
check("resolveMime: keep/jpeg falls to jpg", resolveMime("image/jpeg", "keep"), "image/jpeg");
check("resolveMime: explicit choice wins", resolveMime("image/png", "image/webp"), "image/webp");
check("extForMime table", ["image/jpeg", "image/png", "image/webp", "image/avif"].map(extForMime), ["jpg", "png", "webp", "avif"]);
check("outputFilename joins suffix + ext", outputFilename("holiday photo.jpeg", "-100kb", "image/jpeg"), "holiday photo-100kb.jpg");
check("outputFilename survives extensionless names", outputFilename("noext", "-x", "image/png"), "noext-x.png");
check("brandFilename marks plain names", brandFilename("beach.jpg"), "beach-freeseak.jpg");
check("brandFilename never double-marks", brandFilename("photo-freeseak.jpg"), "photo-freeseak.jpg");
check("brandFilename keeps prefix-style names", brandFilename("freeseak-qr-code.png"), "freeseak-qr-code.png");
check("brandFilename strips filesystem-illegal characters", brandFilename(`bad:ne?me*.png`), "badneme-freeseak.png");
check("brandFilename caps 100-char bases", brandFilename(`${"a".repeat(120)}.jpg`).length, 100 + "-freeseak.jpg".length);
check("formatBytes scales", [512, 2048, 3 * 1024 * 1024].map(formatBytes), ["512 B", "2.0 KB", "3.00 MB"]);
check("dimsForMaxDim passes small images through", dimsForMaxDim(800, 600, 1000), { width: 800, height: 600 });
check("dimsForMaxDim caps the long side", dimsForMaxDim(4000, 2000, 1000), { width: 1000, height: 500 });

/* 5 — the EXIF byte parser against synthetic JPEG buffers */
function jpegWithExif(tiffBody: number[]): Uint8Array {
  const app1Payload = [..."Exif\0\0"].map((c) => c.charCodeAt(0)).concat(tiffBody);
  const segLen = app1Payload.length + 2;
  return new Uint8Array([
    0xff, 0xd8, 0xff, 0xe1, (segLen >> 8) & 0xff, segLen & 0xff, ...app1Payload,
    0xff, 0xda, 0x00, 0x02,
  ]);
}
const tiffBE = [
  0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // MM + IFD at +8
  0x00, 0x01, // one entry
  0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, 0x06, // orientation 6
  0x00, 0x00, 0x00, 0x00, // next IFD
];
const tiffLE = [
  0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, // II + IFD at +8
  0x01, 0x00, // one entry
  0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, 0x06, 0x00, // orientation 6
  0x00, 0x00, 0x00, 0x00, // next IFD
];
check("readJpegOrientation: big-endian EXIF orientation 6", readJpegOrientation(jpegWithExif(tiffBE)), 6);
check("readJpegOrientation: little-endian EXIF orientation 6", readJpegOrientation(jpegWithExif(tiffLE)), 6);
check("readJpegOrientation: plain JPEG → 1", readJpegOrientation(new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x04, 0x00, 0x00])), 1);
check("readJpegOrientation: garbage → 1", readJpegOrientation(new Uint8Array([1, 2, 3])), 1);

if (failures > 0) {
  console.error(`\n${failures} check(s) FAILED`);
  process.exit(1);
}
console.log("\nALL CHECKS PASSED");
