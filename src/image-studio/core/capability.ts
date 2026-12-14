/**
 * FreeSeak Image Studio — the platform capability service (v1.15.01, Core completion).
 *
 * ONE place answers "can this browser do X?": canvas limits, optional
 * browser APIs (FaceDetector, OffscreenCanvas, File System Access),
 * encode probes. Tools and panels read the service instead of sniffing
 * `navigator` ad hoc — the honest-support matrix lives here, and the
 * tests pin the fallbacks.
 *
 * AI IS PART OF THIS MAP but SHIPPED OFF (released: false): the provider
 * may read getAiProvider() while the gate is closed — the platform suite
 * scans for violations. Flipping AI on later is a one-line change HERE
 * plus a registered provider, never a rewrite.
 */

export interface PlatformCapabilities {
  /** FaceDetector is Chromium-only — privacy tools fall back to manual regions */
  faceDetector: boolean;
  /** OffscreenCanvas — batch runs fine without it, faster with it */
  offscreenCanvas: boolean;
  /** File System Access (folder pick) — batch offers it when present */
  fileSystemAccess: boolean;
}

/**
 * Detect with injected globals so tests can simulate browsers. Every
 * probe is defensive: a missing or throwing API degrades to false.
 */
export function detectPlatformCapabilities(scope: {
  navigator?: unknown;
  window?: unknown;
} = {}): PlatformCapabilities {
  const nav = scope.navigator as Record<string, unknown> | undefined;
  const win = scope.window as Record<string, unknown> | undefined;
  const has = (obj: Record<string, unknown> | undefined, key: string): boolean => {
    try {
      return Boolean(obj && key in obj);
    } catch {
      return false;
    }
  };
  return {
    faceDetector: has(nav, "FaceDetector"),
    offscreenCanvas: has(win, "OffscreenCanvas"),
    fileSystemAccess: has(win, "showOpenFilePicker"),
  };
}

/** the singleton the bridge hands out (browser only; tests build their own) */
let detected: PlatformCapabilities | null = null;
export function platformCapabilities(): PlatformCapabilities {
  if (!detected) {
    detected = detectPlatformCapabilities({
      navigator: typeof navigator === "undefined" ? undefined : navigator,
      window: typeof window === "undefined" ? undefined : window,
    });
  }
  return detected;
}
