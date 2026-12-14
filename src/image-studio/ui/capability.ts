"use client";

/**
 * FreeSeak Image Studio — the capability hook (v1.16.04, the master
 * plan's W1 "Mobile/Desktop views": "Breakpoint + capability (width,
 * pointer:coarse, memory), no UA sniffing").
 *
 * One hook answers every view decision the workspace makes: how wide
 * the viewport is, whether the primary pointer is coarse (a finger),
 * how much device memory the browser reports, and whether the person
 * asked for reduced motion. The same brain drives both shells — the
 * hook never decides what the studio can DO, only how it is ARRANGED
 * (the plan's principle 4: separate views, same brain).
 *
 * Studio-agnostic on purpose: the PDF, Audio and Video studios inherit
 * the same hook when they ship (the plan's "Future Studios inherit").
 */

import { useEffect, useState } from "react";

export interface StudioCapability {
  /** the viewport width in px, live */
  width: number;
  /** the workspace phone arrangement: narrow AND a coarse pointer (a
   *  finger), the plan's MobileShell precondition. Width alone is not
   *  enough — a narrow desktop window keeps the desktop shell. */
  mobileShell: boolean;
  /** pointer:coarse — touch-first (44px targets, thumb reach) */
  coarsePointer: boolean;
  /** navigator.deviceMemory in GB (undefined where unsupported) — the
   *  batch panel warns under 4 */
  deviceMemoryGB: number | null;
  /** the person asked for reduced motion (the motion guard's input) */
  reducedMotion: boolean;
  /** the SSR-safe default before the first effect (desktop shell) */
  ready: boolean;
}

const COARSE_QUERY = "(pointer: coarse)";
const MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function read(): StudioCapability {
  if (typeof window === "undefined") {
    return { width: 1280, mobileShell: false, coarsePointer: false, deviceMemoryGB: null, reducedMotion: false, ready: false };
  }
  const coarsePointer = window.matchMedia(COARSE_QUERY).matches;
  const width = window.innerWidth;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return {
    width,
    /* 900px: the point where the panels stop being side columns and the
       sheet arrangement takes over; a finger makes it the mobile shell */
    mobileShell: width < 900 && coarsePointer,
    coarsePointer,
    deviceMemoryGB: typeof memory === "number" ? memory : null,
    reducedMotion: window.matchMedia(MOTION_QUERY).matches,
    ready: true,
  };
}

export function useCapability(): StudioCapability {
  const [cap, setCap] = useState<StudioCapability>(read);
  useEffect(() => {
    const update = () => setCap(read());
    update();
    window.addEventListener("resize", update);
    const coarse = window.matchMedia(COARSE_QUERY);
    const motion = window.matchMedia(MOTION_QUERY);
    coarse.addEventListener?.("change", update);
    motion.addEventListener?.("change", update);
    return () => {
      window.removeEventListener("resize", update);
      coarse.removeEventListener?.("change", update);
      motion.removeEventListener?.("change", update);
    };
  }, []);
  return cap;
}
