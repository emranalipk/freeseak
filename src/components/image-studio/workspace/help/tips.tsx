"use client";

/**
 * FreeSeak Image Studio — the tips of the day (v1.16.02, the HELP.docx
 * specification §9.2).
 *
 * "Show a small optional tip when appropriate." One per session, a few
 * seconds after the studio settles, rotating with the calendar day so
 * it is not the same sentence every visit. Dismissed for the session by
 * its own button; switched off entirely (persisted) from the toast's
 * action or the Help Center's guidance settings. Never modal, never
 * over the canvas controls — a toast, bottom-left, the quietest
 * surface the studio has.
 */

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { IMAGE_STUDIO_HELP } from "@/image-studio/help";

export function TipOfTheDay() {
  const showTips = useStudioDoc((s) => s.helpPreferences.showTips);
  const setHelpPreference = useStudioDoc((s) => s.setHelpPreference);
  const shown = useRef(false);

  useEffect(() => {
    if (!showTips || shown.current || IMAGE_STUDIO_HELP.tips.length === 0) return;
    shown.current = true;
    const day = Math.floor(Date.now() / 86_400_000);
    const tip = IMAGE_STUDIO_HELP.tips[day % IMAGE_STUDIO_HELP.tips.length]!;
    const timer = setTimeout(() => {
      toast.message("Tip of the day", {
        description: tip.text,
        duration: 10_000,
        action: {
          label: "Turn tips off",
          onClick: () => setHelpPreference("showTips", false),
        },
      });
    }, 6_000);
    return () => clearTimeout(timer);
  }, [showTips, setHelpPreference]);

  return null;
}
