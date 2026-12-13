/**
 * FreeSeak Image Studio — memory and pixel budgets (v1.16.0, task 3 of
 * the reliability plan).
 *
 * A 256 MB Blob budget does not protect the tab: what actually exhausts
 * a browser is DECODED pixels. A 6000 × 4000 photo is 24,000,000 pixels —
 * 96,000,000 bytes (91.6 MiB) for one RGBA buffer — and a render pass
 * holds several such buffers at once. This module is the one place that answers "can this
 * tab afford it?" before the expensive allocation happens:
 *
 *   estimateRgbaBytes  the byte cost of w × h pixels (safe-integer safe)
 *   MemoryLimits       the conservative defaults for this device
 *   MemoryLedger       what is live right now, per class
 *   admit*             the gates: source at open, canvases at render
 *   MemoryBudgetError  the recoverable failure (the document is never
 *                      corrupted — the change is simply refused)
 *
 * The ledger is an ESTIMATE of what the Studio itself allocated; browsers
 * expose no exact figures. Every number here is bytes of RGBA pixels.
 * Pure TypeScript: no React, no DOM, fully unit-testable.
 */

import type { ImageDocument } from "@/image-studio/document/document-types";

export const BYTES_PER_PIXEL = 4;
const MIB = 1024 * 1024;

/** the largest pixel count whose RGBA byte size is still an exact integer */
export const MAX_SAFE_PIXELS = Math.floor(Number.MAX_SAFE_INTEGER / BYTES_PER_PIXEL);

/**
 * decoded RGBA bytes of a width × height image. Throws a RangeError for
 * dimensions that are not non-negative safe integers, or whose pixel
 * count cannot be addressed exactly — a NaN budget silently passes every
 * comparison, so invalid input must fail loudly here.
 */
export function estimateRgbaBytes(width: number, height: number): number {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 0 || height < 0) {
    throw new RangeError(`Invalid image dimensions: ${String(width)} × ${String(height)}`);
  }
  const pixels = width * height;
  if (!Number.isSafeInteger(pixels) || pixels > MAX_SAFE_PIXELS) {
    throw new RangeError(`Unsafe pixel count: ${width} × ${height}`);
  }
  return pixels * BYTES_PER_PIXEL;
}

/** the non-throwing twin: null when the size cannot be expressed safely */
export function rgbaBytesOrNull(width: number, height: number): number | null {
  try {
    return estimateRgbaBytes(width, height);
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* limits                                                              */
/* ------------------------------------------------------------------ */

export interface MemoryLimits {
  /** decoded source pixels the Studio admits for one document */
  sourceBytes: number;
  /** one render's working set: pixel copies, ImageData buffers, intermediates */
  workingBytes: number;
  /** the preview cache canvas */
  previewBytes: number;
  /** everything live at once across the Studio */
  sessionBytes: number;
  /** history: parameter snapshots only (an estimate, never pixels) */
  historyBytes: number;
  /** simultaneous renders per lane (a lane = preview or export) */
  maxRenderJobs: number;
}

export interface DeviceProfile {
  /** navigator.deviceMemory in GiB (Chromium only, capped at 8) — null when unknown */
  deviceMemoryGiB: number | null;
}

export function detectDeviceProfile(scope: { navigator?: unknown } = {}): DeviceProfile {
  const nav = scope.navigator as { deviceMemory?: unknown } | undefined;
  const raw = nav?.deviceMemory;
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return { deviceMemoryGiB: Math.min(8, raw) };
  }
  return { deviceMemoryGiB: null };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * conservative defaults. A known device-memory figure (Chrome, Android)
 * scales the budget with the machine; without one (Safari, Firefox) the
 * middle values apply — a 48 MP photo opens, a 108 MP one is refused
 * rather than allowed to crash the tab. The working budget covers one
 * full-size (16.7 MP) export stage: three RGBA buffers of 64 MiB each.
 */
export function defaultMemoryLimits(profile: DeviceProfile = detectDeviceProfile()): MemoryLimits {
  const gib = profile.deviceMemoryGiB;
  const perGib = gib == null ? 0 : clamp(gib * 128 * MIB, 128 * MIB, 1024 * MIB);
  const sourceBytes = gib == null ? 384 * MIB : perGib;
  const workingBytes = gib == null ? 384 * MIB : perGib;
  return {
    sourceBytes,
    workingBytes,
    previewBytes: 32 * MIB,
    sessionBytes: sourceBytes + workingBytes + 64 * MIB,
    historyBytes: 8 * MIB,
    maxRenderJobs: 1,
  };
}

/* ------------------------------------------------------------------ */
/* the ledger                                                          */
/* ------------------------------------------------------------------ */

/** M_total = source + working + preview + intermediate + cache (+ history, export) */
export type MemoryClass = "source" | "working" | "preview" | "intermediate" | "cache" | "history" | "export";

export const MEMORY_CLASSES: MemoryClass[] = ["source", "working", "preview", "intermediate", "cache", "history", "export"];

export type MemorySnapshot = Record<MemoryClass, number> & { total: number };

export class MemoryLedger {
  private byClass: Record<MemoryClass, number> = {
    source: 0,
    working: 0,
    preview: 0,
    intermediate: 0,
    cache: 0,
    history: 0,
    export: 0,
  };
  private listeners = new Set<(_snapshot: MemorySnapshot) => void>();

  /** note `bytes` as live; invalid input is refused (a NaN must never enter the books) */
  reserve(kind: MemoryClass, bytes: number): void {
    if (!Number.isFinite(bytes) || bytes < 0) throw new RangeError("MemoryLedger: invalid byte count");
    this.byClass[kind] += bytes;
    this.emit();
  }

  /** give `bytes` back; a class can never go below zero */
  release(kind: MemoryClass, bytes: number): void {
    if (!Number.isFinite(bytes) || bytes < 0) throw new RangeError("MemoryLedger: invalid byte count");
    this.byClass[kind] = Math.max(0, this.byClass[kind] - bytes);
    this.emit();
  }

  releaseAll(kind?: MemoryClass): void {
    for (const k of kind ? [kind] : MEMORY_CLASSES) this.byClass[k] = 0;
    this.emit();
  }

  used(kind: MemoryClass): number {
    return this.byClass[kind];
  }

  total(): number {
    let total = 0;
    for (const k of MEMORY_CLASSES) total += this.byClass[k];
    return total;
  }

  snapshot(): MemorySnapshot {
    return { ...this.byClass, total: this.total() };
  }

  subscribe(listener: (_snapshot: MemorySnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snapshot = this.snapshot();
    for (const listener of [...this.listeners]) {
      try {
        listener(snapshot);
      } catch {
        /* a broken subscriber never breaks the books */
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* admission                                                           */
/* ------------------------------------------------------------------ */

export type BudgetCode = "source" | "session" | "working" | "preview" | "history";

export class MemoryBudgetError extends Error {
  readonly code: BudgetCode;
  /** what was requested and what the limit was (bytes) */
  readonly bytes: number;
  readonly limit: number;
  readonly dimensions: { width: number; height: number } | null;

  constructor(code: BudgetCode, message: string, bytes: number, limit: number, dimensions: { width: number; height: number } | null = null) {
    super(message);
    this.name = "MemoryBudgetError";
    this.code = code;
    this.bytes = bytes;
    this.limit = limit;
    this.dimensions = dimensions;
  }
}

/**
 * may a w × h source be decoded in this tab? Returns its byte cost.
 * Called BEFORE the decode (from the file header) and again after it.
 */
export function admitSource(
  width: number,
  height: number,
  ledger: MemoryLedger,
  limits: MemoryLimits,
): number {
  const bytes = estimateRgbaBytes(width, height);
  if (!(width >= 1 && height >= 1)) {
    throw new MemoryBudgetError("source", "The image has no pixels.", bytes, limits.sourceBytes, { width, height });
  }
  /* two rules: one source can never exceed the per-device source budget,
     and every live byte plus the new source must fit the session budget —
     that second rule is what makes an atomic replacement honest (the
     previous document's pixels are still leased while the new one decodes) */
  if (bytes > limits.sourceBytes) {
    throw new MemoryBudgetError("source", sourceTooLargeMessage(width, height, bytes, limits.sourceBytes), bytes, limits.sourceBytes, {
      width,
      height,
    });
  }
  if (ledger.total() + bytes > limits.sessionBytes) {
    throw new MemoryBudgetError("session", sourceTooLargeMessage(width, height, bytes, limits.sessionBytes), bytes, limits.sessionBytes, {
      width,
      height,
    });
  }
  return bytes;
}

/** the per-render allowance: a working-set gate on top of the session gate */
export interface RenderScope {
  /** bytes this render has reserved so far (working + intermediate + preview) */
  reserved: number;
}

/**
 * gate one canvas/pixel-buffer allocation of a render. `kind` is the
 * ledger class; working-set kinds are additionally capped by
 * limits.workingBytes so a single render can never pin the whole budget.
 */
export function admitRenderAllocation(
  kind: "working" | "intermediate",
  width: number,
  height: number,
  ledger: MemoryLedger,
  limits: MemoryLimits,
  scope: RenderScope,
): number {
  return admitRenderBytes(kind, estimateRgbaBytes(width, height), ledger, limits, scope, { width, height });
}

/** the byte-level gate (pixel buffers such as ImageData have no canvas) */
export function admitRenderBytes(
  kind: "working" | "intermediate",
  bytes: number,
  ledger: MemoryLedger,
  limits: MemoryLimits,
  scope: RenderScope,
  dims: { width: number; height: number },
): number {
  if (!(dims.width >= 1 && dims.height >= 1)) {
    throw new MemoryBudgetError("working", "The render needs a canvas with no pixels.", bytes, limits.workingBytes, dims);
  }
  if (scope.reserved + bytes > limits.workingBytes) {
    throw new MemoryBudgetError("working", TOO_LARGE_EDITING_MESSAGE, bytes, limits.workingBytes, dims);
  }
  if (ledger.total() + bytes > limits.sessionBytes) {
    throw new MemoryBudgetError("session", TOO_LARGE_EDITING_MESSAGE, bytes, limits.sessionBytes, dims);
  }
  ledger.reserve(kind, bytes);
  scope.reserved += bytes;
  return bytes;
}

/* ------------------------------------------------------------------ */
/* adaptive preview                                                    */
/* ------------------------------------------------------------------ */

/**
 * pick the longest preview edge whose full render cost still fits the
 * allowance; the smallest candidate when even that does not fit (the
 * caller then decides whether to refuse or warn).
 */
export function choosePreviewEdge(
  candidates: readonly number[],
  costAt: (_edge: number) => number,
  allowanceBytes: number,
): number {
  /* nothing fits: the SMALLEST rung, so the render is attempted small
     rather than refused on an estimate (the real allocations are gated
     one by one anyway) */
  let best = candidates[candidates.length - 1]!;
  for (const edge of candidates) {
    if (costAt(edge) <= allowanceBytes) {
      best = edge;
      break;
    }
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* messages                                                            */
/* ------------------------------------------------------------------ */

/** the plan's defined copy, shown whenever a render is refused for memory */
export const TOO_LARGE_EDITING_MESSAGE =
  "This image is too large for the current editing mode. Try a smaller image or use reduced-resolution preview.";

export function formatMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  const mb = bytes / MIB;
  /* whole mebibytes from 10 MB up; below that a rounded figure could
     claim a refused photo and its limit are the same size */
  if (mb < 1) return `${mb.toFixed(2)} MB`;
  if (mb < 10) return `${mb.toFixed(1)} MB`;
  return `${Math.round(mb)} MB`;
}

export function sourceTooLargeMessage(width: number, height: number, bytes: number, limitBytes: number): string {
  const mp = ((width * height) / 1_000_000).toFixed(width * height >= 10_000_000 ? 0 : 1);
  return (
    `This photo is ${width} × ${height} (${mp} MP) — about ${formatMb(bytes)} of memory once decoded, ` +
    `more than this browser tab can safely hold (${formatMb(limitBytes)}). Try a smaller image.`
  );
}

/** true for allocation failures the browsers raise instead of returning null */
export function isAllocationError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.name === "RangeError" || err.name === "InvalidStateError" || err.name === "IndexSizeError";
}

/**
 * the honest text for a failed render/open; null when the failure was a
 * cancellation (nothing to tell the person).
 */
export function memoryFailureMessage(err: unknown): string | null {
  if (!(err instanceof Error) || err.name === "AbortError") return null;
  if (err instanceof MemoryBudgetError) return err.message;
  if (isAllocationError(err)) return TOO_LARGE_EDITING_MESSAGE;
  return null;
}

/* ------------------------------------------------------------------ */
/* history estimate                                                    */
/* ------------------------------------------------------------------ */

const BASE_LAYER_BYTES = 192;
const POINT_BYTES = 24;
const REGION_BYTES = 80;
const TONE_BYTES = 1024;

/**
 * a rough byte figure for a document's instructions (history snapshots
 * hold parameters only, never pixels). Deliberately an upper-ish
 * estimate: it keeps the history class honest without stringifying.
 */
export function estimateDocumentBytes(doc: ImageDocument): number {
  let bytes = 256;
  for (const layer of doc.layers) {
    bytes += BASE_LAYER_BYTES;
    if (layer.type === "retouch") {
      for (const stroke of layer.strokes) bytes += 96 + POINT_BYTES * (stroke.points?.length ?? 0);
    } else if (layer.type === "privacy") {
      bytes += REGION_BYTES * layer.regions.length;
    } else if (layer.type === "tone") {
      bytes += TONE_BYTES;
    } else if (layer.type === "enhance") {
      bytes += 256;
    }
  }
  return bytes;
}

/* ------------------------------------------------------------------ */
/* the studio singletons                                               */
/* ------------------------------------------------------------------ */

let ledgerInstance: MemoryLedger | null = null;
let limitsInstance: MemoryLimits | null = null;

export function studioMemory(): MemoryLedger {
  if (!ledgerInstance) ledgerInstance = new MemoryLedger();
  return ledgerInstance;
}

/** the limits in force: bound ones (tests, a low-memory event) or the device defaults */
export function studioMemoryLimits(): MemoryLimits {
  if (!limitsInstance) limitsInstance = defaultMemoryLimits();
  return limitsInstance;
}

export function bindMemoryLimits(limits: MemoryLimits | null): void {
  limitsInstance = limits;
}

/** tests and teardown: forget both singletons */
export function resetMemoryServices(): void {
  ledgerInstance = null;
  limitsInstance = null;
}
