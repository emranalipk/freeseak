"use client";

import { MessageCircle } from "lucide-react";
import { recordDoorEvent } from "@/lib/door-events";

/**
 * FreeSeak — the WhatsApp share button (v1.16.04, the master plan's W1:
 * "WhatsApp share button on doors"). One honest job: open WhatsApp with
 * the door's title and its URL — a wa.me link, no share dialog, no
 * trackers, no JavaScript API. The message the person sends is exactly
 * what they saw.
 */

export function DoorShareButton({ title, path, testId }: { title: string; path: string; testId?: string }) {
  const url = typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
  const href = `https://wa.me/?text=${encodeURIComponent(`${title} — ${url}`)}`;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Share "${title}" on WhatsApp`}
      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[11px] border border-[#0d7c67]/40 bg-[#0d7c67]/10 px-3.5 text-[13px] font-semibold text-[#0d7c67] transition hover:bg-[#0d7c67]/20"
      data-testid={testId ?? "door-share"}
      onClick={() => recordDoorEvent(path, 3)}
    >
      <MessageCircle className="size-4" aria-hidden />
      Share on WhatsApp
    </a>
  );
}
