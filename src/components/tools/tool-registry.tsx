"use client";

import type { ComponentType } from "react";
import nextDynamic from "next/dynamic";

/**
 * The tool registry: one line per working tool.
 * Every catalogue entry (lib/tools.ts) MUST have a component here.
 *
 * v1.0.0: tool bodies load via next/dynamic — a tool page ships only its
 * own engine instead of one shared chunk containing all 22 (pdf-lib,
 * pdf.js glue, tesseract wiring, qrcode …). The tools are client
 * components with named exports, so each loader re-wraps the module as
 * the default export next/dynamic expects. Static export prerenders the
 * (null) loading shell; hydration pulls the tool's own chunk on demand.
 */

function tool(load: () => Promise<{ default: ComponentType }>): ComponentType {
  return nextDynamic(load, { loading: () => null, ssr: false });
}

export const TOOL_COMPONENTS: Record<string, ComponentType> = {
  "qr-generator": tool(() =>
    import("./qr-generator").then((m) => ({ default: m.QrGenerator })),
  ),
  "qr-scanner": tool(() =>
    import("./qr-scanner").then((m) => ({ default: m.QrScanner })),
  ),
  "word-counter": tool(() =>
    import("./word-counter").then((m) => ({ default: m.WordCounter })),
  ),
  "percentage-calculator": tool(() =>
    import("./percentage-calculator").then((m) => ({ default: m.PercentageCalculator })),
  ),
  "marla-kanal-converter": tool(() =>
    import("./marla-kanal-converter").then((m) => ({ default: m.MarlaKanalConverter })),
  ),
  "age-calculator": tool(() =>
    import("./age-calculator").then((m) => ({ default: m.AgeCalculator })),
  ),
  "calculator": tool(() =>
    import("./calculator").then((m) => ({ default: m.Calculator })),
  ),
  "merge-pdf": tool(() =>
    import("./merge-pdf").then((m) => ({ default: m.MergePdf })),
  ),
  "split-pdf": tool(() =>
    import("./split-pdf").then((m) => ({ default: m.SplitPdf })),
  ),
  "images-to-pdf": tool(() =>
    import("./images-to-pdf").then((m) => ({ default: m.ImagesToPdf })),
  ),
  "pdf-to-images": tool(() =>
    import("./pdf-to-images").then((m) => ({ default: m.PdfToImages })),
  ),
  "organize-pdf-pages": tool(() =>
    import("./organize-pages").then((m) => ({ default: m.OrganizePages })),
  ),
  "add-page-numbers": tool(() =>
    import("./add-page-numbers").then((m) => ({ default: m.AddPageNumbers })),
  ),
  "watermark-pdf": tool(() =>
    import("./watermark-pdf").then((m) => ({ default: m.WatermarkPdf })),
  ),
  "extract-pdf-text": tool(() =>
    import("./extract-pdf-text").then((m) => ({ default: m.ExtractPdfText })),
  ),
  "edit-pdf-metadata": tool(() =>
    import("./edit-pdf-metadata").then((m) => ({ default: m.EditPdfMetadata })),
  ),
  "compress-pdf": tool(() =>
    import("./compress-pdf").then((m) => ({ default: m.CompressPdf })),
  ),
  "edit-pdf": tool(() =>
    import("./pdf-editor").then((m) => ({ default: m.PdfEditor })),
  ),
  "punjab-registry-estimator": tool(() =>
    import("./punjab-registry-estimator").then((m) => ({ default: m.PunjabRegistryEstimator })),
  ),
  "compress-image": tool(() =>
    import("./image-standalone").then((m) => ({ default: m.CompressImageStandalone })),
  ),
  "resize-image": tool(() =>
    import("./image-standalone").then((m) => ({ default: m.ResizeImageStandalone })),
  ),
  "enhance-image": tool(() =>
    import("./image-standalone").then((m) => ({ default: m.EnhanceImageStandalone })),
  ),
  "convert-image": tool(() =>
    import("./image-standalone").then((m) => ({ default: m.ConvertImageStandalone })),
  ),
  "crop-image": tool(() =>
    import("./image-standalone").then((m) => ({ default: m.CropImageStandalone })),
  ),
  "favicon-generator": tool(() =>
    import("./image-standalone").then((m) => ({ default: m.FaviconGeneratorStandalone })),
  ),
  "tone-image": tool(() =>
    import("./image-standalone").then((m) => ({ default: m.ToneImageStandalone })),
  ),
  "retouch-image": tool(() =>
    import("./image-standalone").then((m) => ({ default: m.RetouchImageStandalone })),
  ),
  "privacy-guard": tool(() =>
    import("./image-standalone").then((m) => ({ default: m.PrivacyGuardStandalone })),
  ),
  "passport-photo": tool(() =>
    import("./image-standalone").then((m) => ({ default: m.PassportPhotoStandalone })),
  ),
  "batch-image": tool(() =>
    import("./image-standalone").then((m) => ({ default: m.BatchImageStandalone })),
  ),
};
