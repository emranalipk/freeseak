"use client";

/**
 * FreeSeak — the standalone image tools (v1.16.12).
 *
 * One line per tool: the catalogue id → the shared single-tool host.
 * There is deliberately nothing else here — every tool's real UI is its
 * own settings panel plus the shared canvas/export stage inside the
 * host, so the engines stay exactly one implementation.
 */

import { StandaloneImageToolHost } from "@/components/image-studio/standalone/standalone-host";

export function CompressImageStandalone() {
  return <StandaloneImageToolHost toolId="compress-image" />;
}

export function ResizeImageStandalone() {
  return <StandaloneImageToolHost toolId="resize-image" />;
}

export function EnhanceImageStandalone() {
  return <StandaloneImageToolHost toolId="enhance-image" />;
}

export function ConvertImageStandalone() {
  return <StandaloneImageToolHost toolId="convert-image" />;
}

export function CropImageStandalone() {
  return <StandaloneImageToolHost toolId="crop-image" />;
}

export function FaviconGeneratorStandalone() {
  return <StandaloneImageToolHost toolId="favicon-generator" />;
}

export function ToneImageStandalone() {
  return <StandaloneImageToolHost toolId="tone-image" />;
}

export function RetouchImageStandalone() {
  return <StandaloneImageToolHost toolId="retouch-image" />;
}

export function PrivacyGuardStandalone() {
  return <StandaloneImageToolHost toolId="privacy-guard" />;
}

export function PassportPhotoStandalone() {
  return <StandaloneImageToolHost toolId="passport-photo" />;
}

export function BatchImageStandalone() {
  return <StandaloneImageToolHost toolId="batch-image" />;
}
