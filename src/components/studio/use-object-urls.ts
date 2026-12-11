/**
 * FreeSeak Image Studio — the shared preview-URL lifecycle.
 *
 * v1.12.0 (Image Studio R3, Phase 4): one primitive owns every object
 * URL a tool creates — queue thumbnails, result previews, the session
 * photo's src — and revokes them all on unmount. Before this hook the
 * four workspace tools each hand-rolled their revoke paths and NONE of
 * them cleaned up on unmount: navigating away with a loaded queue
 * leaked every blob. The Set guard makes double-revoke impossible, and
 * URLs created outside the hook (engine outputs, pipeline previews) are
 * adopted with `track` so the unmount sweep still sees them.
 */
import { useCallback, useEffect, useRef } from "react";

export function useObjectUrls() {
  const urlsRef = useRef<Set<string>>(new Set());

  /** create a tracked URL for a blob (thumbnails, result previews) */
  const create = useCallback((blob: Blob): string => {
    const url = URL.createObjectURL(blob);
    urlsRef.current.add(url);
    return url;
  }, []);

  /** adopt a URL created elsewhere (engine `srcUrl`, pipeline
   * `canvasToObjectUrl`) so the unmount sweep revokes it too */
  const track = useCallback((url: string): string => {
    urlsRef.current.add(url);
    return url;
  }, []);

  /** revoke one URL — safe to call with null, safe to call twice */
  const revoke = useCallback((url: string | null | undefined): void => {
    if (!url) return;
    if (urlsRef.current.delete(url)) URL.revokeObjectURL(url);
  }, []);

  const revokeAll = useCallback((): void => {
    for (const url of urlsRef.current) URL.revokeObjectURL(url);
    urlsRef.current.clear();
  }, []);

  /* unmount safety: every tracked URL dies with the component */
  useEffect(() => () => revokeAll(), [revokeAll]);

  return { create, track, revoke, revokeAll };
}
