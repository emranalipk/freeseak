"use client";

/**
 * FreeSeak — the service-worker registrar (v1.16.12).
 *
 * The PWA registration used to ride the studio bootstrap; the studio
 * shell is retired, so the registration moved to the site layout where
 * it always belonged. Production only, silent failure, never a prompt
 * storm — the same contract, one new home.
 */

import { useEffect } from "react";

export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* offline support is an enhancement, never a requirement */
      });
    }
  }, []);
  return null;
}
