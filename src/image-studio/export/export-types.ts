/**
 * FreeSeak Image Studio — export format resolution (v1.14.0).
 *
 * Maps the document's exportSettings.format onto a real MIME the
 * shared pipeline can encode, honouring "keep" against the asset's
 * original type. AVIF follows the pipeline's runtime probe via the
 * classic FORMAT_OPTIONS semantics — keep it honest: an unencodable
 * keep falls back to PNG with a note surfaced by the UI.
 */

import type { OutputMime } from "@/lib/image-pipeline";
import type { ExportSettings } from "@/image-studio/document/document-types";

export interface ResolvedFormat {
  mime: OutputMime;
  ext: string;
  /** true when "keep" could not be honoured and PNG was used instead */
  fellBack: boolean;
}

const EXT: Record<OutputMime, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

const KEEPABLE: Record<string, OutputMime> = {
  "image/jpeg": "image/jpeg",
  "image/png": "image/png",
  "image/webp": "image/webp",
  "image/avif": "image/avif",
};

export function resolveMimeFor(
  assetMime: string,
  format: ExportSettings["format"],
): ResolvedFormat {
  if (format === "keep") {
    const keep = KEEPABLE[assetMime];
    if (keep) return { mime: keep, ext: EXT[keep], fellBack: false };
    return { mime: "image/png", ext: "png", fellBack: true };
  }
  const mime = `image/${format}` as OutputMime;
  return { mime, ext: EXT[mime], fellBack: false };
}
