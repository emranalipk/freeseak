/**
 * FreeSeak Image Studio — the asset manager (v1.14.0, foundation phase).
 *
 * The runtime owner of PIXELS: the document model holds asset METADATA
 * only, this manager holds the decoded source and its lifecycle (the
 * directive's section 15). One image per document; the source stays
 * recoverable until the document is closed; every object URL it creates
 * is revoked on release; nothing is persisted anywhere.
 */

import { loadImageFile } from "@/lib/image-pipeline";

export interface StudioAsset {
  id: string;
  file: File;
  /** the decoded, orientation-correct source every render starts from */
  img: HTMLImageElement;
  width: number;
  height: number;
  /** the intake preview URL — revoked on release, never leaked */
  url: string | null;
}

export interface AssetOpenResult {
  asset: StudioAsset;
  mimeType: string;
  fileSize: number;
}

export async function openAsset(file: File): Promise<AssetOpenResult> {
  const res = await loadImageFile(file);
  return {
    asset: {
      id: `asset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      img: res.img,
      width: res.width,
      height: res.height,
      url: null,
    },
    mimeType: file.type || "image/png",
    fileSize: file.size,
  };
}

/** drop every reference + revoke the URL — the tab's GC reclaims the rest */
export function releaseAsset(asset: StudioAsset): void {
  if (asset.url) {
    URL.revokeObjectURL(asset.url);
    asset.url = null;
  }
  asset.img = null as unknown as HTMLImageElement;
}
