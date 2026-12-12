"use client";

/**
 * FreeSeak — the histogram graph (v1.15.01, wave V1.16).
 *
 * Renders a pixel buffer's histogram (the tone engine's maths) as an
 * SVG: the luma curve bold, R/G/B channels faint behind it. Used by the
 * studio's Tone panel and the standalone Curves & Levels tool — one
 * component, one reading of the data, no duplicate implementations.
 * Parents that need the numbers call the engine's computeHistogram
 * themselves; this component only draws.
 */

import { useMemo } from "react";
import { computeHistogram } from "@/lib/tone-engine";

function channelPath(channel: number[]): string {
  const max = Math.max(1, ...channel.slice(0, 255));
  const pts: string[] = [];
  for (let v = 0; v <= 255; v += 1) {
    const x = (v / 255) * 100;
    const y = 100 - (channel[v]! / max) * 92;
    pts.push(`${v === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return pts.join(" ");
}

export function HistogramGraph({
  data,
  className,
}: {
  /** RGBA pixel buffer (a preview snapshot) — null renders the empty frame */
  data: Uint8ClampedArray | null;
  className?: string;
}) {
  const paths = useMemo(() => {
    if (!data || data.length === 0) return null;
    const hist = computeHistogram(data, data.length / 4, 1);
    return {
      r: channelPath(hist.r),
      g: channelPath(hist.g),
      b: channelPath(hist.b),
      l: channelPath(hist.l),
    };
  }, [data]);

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={`block h-20 w-full rounded-md border border-border bg-card ${className ?? ""}`}
      aria-label="Histogram of the current image"
      role="img"
    >
      {paths && (
        <>
          <path d={paths.r} fill="none" stroke="rgb(239,68,68)" strokeWidth={0.8} strokeOpacity={0.45} />
          <path d={paths.g} fill="none" stroke="rgb(34,197,94)" strokeWidth={0.8} strokeOpacity={0.45} />
          <path d={paths.b} fill="none" stroke="rgb(59,130,246)" strokeWidth={0.8} strokeOpacity={0.45} />
          <path d={paths.l} fill="none" stroke="currentColor" strokeWidth={1.1} className="text-foreground" />
        </>
      )}
    </svg>
  );
}
