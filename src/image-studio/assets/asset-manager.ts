/**
 * FreeSeak Image Studio — the asset manager (v1.16.0, task 1 of the
 * reliability plan).
 *
 * The runtime owner of PIXELS: the document model holds asset METADATA
 * only; this manager holds the decoded sources and their whole
 * lifecycle — registration, ownership, replacement, disposal and error
 * recovery. One image per document; nothing is persisted anywhere.
 *
 * Ownership is counted. The open document holds one reference; every
 * render job that reads the pixels takes one more (a lease) and gives it
 * back when it finishes or is cancelled. The pixels are disposed the
 * moment the last reference goes — so a document can be closed or
 * replaced while a render is still running without either leaking the
 * old image or pulling it out from under the job.
 *
 * Atomic replacement lives with the caller (the document store): the new
 * asset is decoded, validated and registered first; only then does the
 * previous document's reference go back. A failed or superseded open
 * releases its pending asset and leaves the current document untouched.
 *
 * Disposal is idempotent: releasing an asset twice does nothing, and a
 * disposed asset can never be read again (`liveSource` returns null).
 */

import { loadImageFile } from "@/lib/image-pipeline";
import { probeImageDimensions } from "@/lib/image-size";
import { throwIfAborted } from "@/lib/cancel";
import {
  studioMemory,
  studioMemoryLimits,
  admitSource,
  type MemoryLedger,
  type MemoryLimits,
} from "../core/memory-budget";

export interface StudioAsset {
  id: string;
  file: File;
  /** the decoded, orientation-correct source every render starts from — null once released */
  img: HTMLImageElement | null;
  width: number;
  height: number;
  /** an object URL created for this asset — revoked on release, never leaked */
  url: string | null;
  /** holders still needing the pixels (the open document, running render jobs) */
  refs: number;
  /** true once disposed; release() is a no-op afterwards */
  released: boolean;
  /** the RGBA byte cost this asset registered in the memory ledger */
  bytes: number;
}

export interface DecodedSource {
  img: HTMLImageElement;
  width: number;
  height: number;
}

export type AssetDecoder = (_file: File, _signal?: AbortSignal) => Promise<DecodedSource>;

/**
 * the production decoder. The file header says how large the decoded
 * image will be, so an oversized photo is refused BEFORE the browser
 * allocates for it; the decoded dimensions are then checked again
 * because the header can be absent (HEIC) or wrong.
 */
const defaultDecoder: AssetDecoder = async (file, signal) => {
  const probed = await probeImageDimensions(file);
  if (probed) admitSource(probed.width, probed.height, studioMemory(), studioMemoryLimits());
  const decoded = await loadImageFile(file, signal);
  admitSource(decoded.width, decoded.height, studioMemory(), studioMemoryLimits());
  return decoded;
};

function isUsableSource(decoded: DecodedSource): boolean {
  return (
    Boolean(decoded?.img) &&
    Number.isSafeInteger(decoded.width) &&
    Number.isSafeInteger(decoded.height) &&
    decoded.width >= 1 &&
    decoded.height >= 1
  );
}

export interface AssetManagerOptions {
  decoder?: AssetDecoder;
  limits?: () => MemoryLimits;
}

export class AssetManager {
  private assets = new Map<string, StudioAsset>();
  private decoder: AssetDecoder;
  private limits: () => MemoryLimits;
  private idSeq = 0;
  /** how many assets this manager has disposed in its life (a growth test reads it) */
  releasedCount = 0;

  constructor(options: AssetManagerOptions = {}) {
    this.decoder = options.decoder ?? defaultDecoder;
    this.limits = options.limits ?? (() => studioMemoryLimits());
  }

  /** the studio's books: every asset registers and returns its pixel bytes here */
  ledger(): MemoryLedger {
    return studioMemory();
  }

  /**
   * decode → validate → register. Returns an asset carrying ONE
   * reference (the caller's). Throws an AbortError when `signal` fires
   * while the decode runs — nothing is registered in that case — and a
   * MemoryBudgetError when the image is too large for this device.
   */
  async open(file: File, signal?: AbortSignal): Promise<StudioAsset> {
    throwIfAborted(signal);
    const decoded = await this.decoder(file, signal);
    /* superseded or cancelled while decoding: do not register */
    throwIfAborted(signal);
    if (!isUsableSource(decoded)) throw new Error("decode-failed");
    const bytes = admitSource(decoded.width, decoded.height, this.ledger(), this.limits());
    const asset: StudioAsset = {
      id: `asset-${Date.now().toString(36)}-${(this.idSeq += 1)}`,
      file,
      img: decoded.img,
      width: decoded.width,
      height: decoded.height,
      url: null,
      refs: 1,
      released: false,
      bytes,
    };
    this.ledger().reserve("source", bytes);
    this.assets.set(asset.id, asset);
    return asset;
  }

  /** take one more reference (a render job about to read the pixels) */
  acquire(asset: StudioAsset | null | undefined): void {
    if (asset && !asset.released) asset.refs += 1;
  }

  /**
   * give one reference back; the asset is disposed when none remain.
   * Safe to call on null, on a foreign asset and twice.
   */
  release(asset: StudioAsset | null | undefined): void {
    if (!asset || asset.released) return;
    asset.refs -= 1;
    if (asset.refs > 0) return;
    this.dispose(asset);
  }

  /** hand over every reference at once — teardown only */
  releaseAll(): void {
    for (const asset of [...this.assets.values()]) {
      asset.refs = 0;
      this.dispose(asset);
    }
  }

  get(id: string): StudioAsset | null {
    return this.assets.get(id) ?? null;
  }

  /** the assets still holding pixels */
  live(): StudioAsset[] {
    return [...this.assets.values()];
  }

  private dispose(asset: StudioAsset): void {
    if (asset.url) {
      URL.revokeObjectURL(asset.url);
      asset.url = null;
    }
    asset.img = null;
    asset.released = true;
    this.assets.delete(asset.id);
    this.ledger().release("source", asset.bytes);
    this.releasedCount += 1;
  }
}

let manager: AssetManager | null = null;

export function studioAssets(): AssetManager {
  if (!manager) manager = new AssetManager();
  return manager;
}

/**
 * swap the decoder (tests inject a fake browser) and rebuild the
 * singleton so no earlier asset survives the swap.
 */
export function bindStudioAssetDecoder(decoder: AssetDecoder | null): void {
  manager = decoder ? new AssetManager({ decoder }) : null;
}

/** the decoded source of an asset, or null once it was released */
export function liveSource(asset: StudioAsset | null | undefined): HTMLImageElement | null {
  return asset && !asset.released ? asset.img : null;
}
