"use client";

/**
 * FreeSeak — the /image-tools deep-link mapper (v1.16.12).
 *
 * Old links spread across the web read /image-tools?tool=<id>&preset=…
 * (the doors' original deep-link contract). The studio workspace is
 * gone from that address — it is the image-tools category page now —
 * so this mapper sends those visitors straight to the tool's own page
 * with the preset parameters preserved, exactly one hop:
 *
 *   /image-tools?tool=compress-image&preset=kb-20&kb=50
 *     → /tools/compress-image?preset=kb-20&kb=50
 *
 * The listing page itself stays a normal 200 page for crawlers; only
 * browsers that arrive with a tool param are forwarded on.
 */

import { useEffect } from "react";
import { IMAGE_TOOL_IDS } from "@/image-studio/registry/tool-registry";

export function ImageToolsQueryMap() {
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const tool = sp.get("tool");
    if (!tool || !IMAGE_TOOL_IDS.includes(tool)) return;
    const out = new URLSearchParams();
    for (const [k, v] of sp.entries()) {
      if (k !== "tool" && v !== "") out.set(k, v);
    }
    const qs = out.toString();
    window.location.replace(qs ? `/tools/${tool}?${qs}` : `/tools/${tool}`);
  }, []);
  return null;
}
