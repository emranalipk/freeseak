/**
 * FreeSeak Image Studio — the AI provider seam (v1.15.01).
 *
 * THE DELIBERATE SEAM the owner ordered ("make it the way we can include
 * AI for our studios — for future"), built NOW so a future AI feature
 * plugs in without touching the workspace, the document model or any
 * tool. NOT RELEASED in 1.15.01: no shipped surface calls getAiProvider(),
 * and the capability gate (capability.ts → ai.released === false) keeps
 * it that way. The platform suite enforces both halves:
 *
 *   1. the seam compiles and its contract is pinned (this file's tests),
 *   2. NOTHING in src/ imports getAiProvider outside this module —
 *      when AI ships, flip ai.released in capability.ts, register a
 *      provider in the studio bootstrap, and add the surface. Three
 *      touch points, zero rework.
 *
 * Contract design: a provider receives pixels IN (ImageData) and returns
 * pixels OUT — it never sees the document, never touches the network
 * on its own, and must declare every operation it offers so the UI can
 * label honestly what runs where. A provider that sends pixels to a
 * cloud service MUST say so in its `processing` field — the privacy
 * promise is checked, not assumed.
 */


/** what a provider can do, named and bounded */
export type AiOperation =
  | "enhance"        // super-resolution / denoise on a working buffer
  | "retouch-assist" // suggest regions for the retouch brush
  | "bg-remove"      // subject mask → alpha
  | "describe";      // accessibility alt-text from pixels

/** where the pixels GO — the privacy-critical declaration */
export type AiProcessingLocation = "on-device" | "cloud";

export interface AiOpSpec {
  op: AiOperation;
  /** what it honestly costs (the UI shows this before running) */
  cost: "free" | "paid-key";
  /** max pixels per call the provider accepts (the caller downsizes) */
  maxPixels: number;
}

export interface StudioAiProvider {
  id: string;
  label: string;
  processing: AiProcessingLocation;
  ops: AiOpSpec[];
  /** pixels in, pixels out; the caller owns both buffers */
  run: (_op: AiOperation, _input: ImageData) => Promise<ImageData>;
  dispose?: () => void;
}

let registered: StudioAiProvider | null = null;

/**
 * Register (or replace) the studio's AI provider. Idle in 1.15.01 —
 * nothing calls this. The gate check is here so a future caller that
 * ignores the capability map still fails loudly instead of silently
 * shipping an unreleased feature.
 */
export function registerAiProvider(
  provider: StudioAiProvider,
  gate: { available: boolean; released: boolean; seam: string },
): void {
  if (!gate.released) {
    throw new Error("ai: the capability gate is closed — flip ai.released in capability.ts first");
  }
  registered = provider;
}

export function getAiProvider(): StudioAiProvider | null {
  return registered;
}

export function clearAiProvider(): void {
  if (registered?.dispose) registered.dispose();
  registered = null;
}
