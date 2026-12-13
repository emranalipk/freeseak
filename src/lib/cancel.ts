/**
 * FreeSeak — cancellation primitives (v1.16.0, reliability plan task 2).
 *
 * One vocabulary for every cancellable operation in the Studio: decode,
 * preview render, export. A job carries an AbortSignal; runners check it
 * between stages (`throwIfAborted`); the browser's own AbortController
 * raises a DOMException that `instanceof Error` misses in some engines,
 * so the helpers normalise on `err.name === "AbortError"` — the same
 * contract the enhance worker client already uses.
 *
 * Pure TypeScript: no React, no DOM, fully unit-testable.
 */

export function createAbortError(message = "Cancelled — nothing was kept."): Error {
  const err = new Error(message) as Error & { name: string };
  err.name = "AbortError";
  return err;
}

/** true for the error a cancelled job rejects with */
export function isAbortError(err: unknown): boolean {
  return !!err && typeof err === "object" && (err as { name?: unknown }).name === "AbortError";
}

/** the cooperative-cancel check: call it between stages and at chunk boundaries */
export function throwIfAborted(signal?: AbortSignal | null): void {
  if (signal?.aborted) throw createAbortError();
}
