/**
 * FreeSeak — tool-layer facade for the shared image pipeline.
 *
 * v1.12.0 (Image Studio R3, Phase 1): every primitive here was PROMOTED
 * to the platform layer at `src/lib/image-pipeline.ts` — the one module
 * for prepare (decode upright, EXIF/HEIC), encode (canvas → Blob,
 * target-size search) and export (branded names, download, zip). This
 * file is now a pure re-export so the existing tool imports keep
 * working unchanged; new code should import from `@/lib/image-pipeline`
 * directly. No logic lives here (and none may): the platform suite
 * fails the build if this file stops matching the pipeline's surface.
 */

export {
  FORMAT_OPTIONS,
  MAX_CANVAS_PIXELS,
  loadImageFile,
  resolveMime,
  readJpegOrientation,
  imageErrorMessage,
  encodeImage,
  dimsForMaxDim,
  encodeToTarget,
  detectWebpEncode,
  formatBytes,
  extForMime,
  outputFilename,
  brandFilename,
  downloadBlob,
  loadJsZip,
  zipAndDownload,
} from "@/lib/image-pipeline";

export type {
  OutputMime,
  FormatChoice,
  LoadedImage,
  FitMode,
  DrawOptions,
  EncodedImage,
  TargetResult,
} from "@/lib/image-pipeline";
