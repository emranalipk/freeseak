"use client";

/**
 * FreeSeak — the owner-mode bootstrap (v1.16.13).
 *
 * The ?open=<key> private preview used to be resolved by the studio
 * bootstrap; the studio shell is retired, so the resolution moved to the
 * SITE layout where it always belonged: every page (tool pages, the
 * category pages, the homepage) resolves the key, unlocks for this
 * browser only, and cleans the address bar so an unlock link is never
 * left there to be copied into a chat. Idempotent with the tool pages'
 * own resolution — same rules, same order.
 */

import { useEffect } from "react";
import { useOwnerMode, readStoredOwnerFlag, writeStoredOwnerFlag, clearStoredOwnerFlag } from "@/image-studio/ui/owner-mode";
import { isOwnerKey, ownerQueryAction, searchWithoutOwnerParam } from "@/lib/feature-gates";

export function OwnerModeBootstrap() {
  useEffect(() => {
    void (async () => {
      const owner = useOwnerMode.getState();
      const stored = readStoredOwnerFlag();
      if (stored) owner.unlock();
      const action = ownerQueryAction(window.location.search);
      if (action === "off") {
        clearStoredOwnerFlag();
        owner.lock();
      } else if (action === "attempt") {
        const candidate = new URLSearchParams(window.location.search).get("open");
        if (await isOwnerKey(candidate)) {
          writeStoredOwnerFlag();
          owner.unlock();
        } else {
          owner.lock();
        }
      } else if (!stored) {
        owner.lock();
      }
      /* the address bar never carries the unlock param onward */
      const search = window.location.search;
      const cleaned = searchWithoutOwnerParam(search);
      if (cleaned !== search && typeof window.history.replaceState === "function") {
        window.history.replaceState(null, "", window.location.pathname + cleaned + window.location.hash);
      }
    })();
  }, []);
  return null;
}
