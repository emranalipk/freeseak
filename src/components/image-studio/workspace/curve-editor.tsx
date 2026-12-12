"use client";

/**
 * FreeSeak — the curve editor (v1.15.01, wave V1.16).
 *
 * The interactive per-channel curve surface: click to add a point, drag
 * to move, double-click a point to remove. Pure UI — it edits a
 * CurvePoint[] (the tone engine's type) and hands every change back
 * through onChange; the tone engine owns the maths. Shared by the
 * studio's Tone panel and the standalone Curves & Levels tool.
 */

import { useCallback, useRef, useState } from "react";
import type { CurvePoint } from "@/lib/tone-engine";

export type CurveChannel = "master" | "r" | "g" | "b";

const CHANNEL_COLOR: Record<CurveChannel, string> = {
  master: "currentColor",
  r: "rgb(239,68,68)",
  g: "rgb(34,197,94)",
  b: "rgb(59,130,246)",
};

export function CurveEditor({
  points,
  channel,
  onChange,
}: {
  points: CurvePoint[];
  channel: CurveChannel;
  /** called with the updated point list for THIS channel */
  onChange: (_points: CurvePoint[]) => void;
}) {
  const surfaceRef = useRef<SVGSVGElement | null>(null);
  const dragIndex = useRef<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);

  const toLocal = useCallback((e: React.PointerEvent | React.MouseEvent): CurvePoint => {
    const rect = surfaceRef.current!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, 1 - (e.clientY - rect.top) / rect.height)),
    };
  }, []);

  const sorted = useMemoSorted(points);

  const onSurfacePointerDown = (e: React.PointerEvent) => {
    const p = toLocal(e);
    /* near an existing point? start dragging it */
    const near = sorted.findIndex(
      (pt) => Math.abs(pt.x - p.x) < 0.04 && Math.abs(pt.y - p.y) < 0.08,
    );
    if (near >= 0) {
      dragIndex.current = near;
      setDragging(true);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }
    /* otherwise add a point here (sorted insert) */
    const next = [...sorted, p].sort((a, b) => a.x - b.x);
    dragIndex.current = next.findIndex((pt) => pt === p);
    setDragging(true);
    onChange(next);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onSurfacePointerMove = (e: React.PointerEvent) => {
    setHover(toLocal(e));
    const i = dragIndex.current;
    if (i == null) return;
    const p = toLocal(e);
    const next = [...sorted];
    next[i] = p;
    onChange(next.sort((a, b) => a.x - b.x));
  };

  const onSurfacePointerUp = () => {
    dragIndex.current = null;
    setDragging(false);
  };

  const onDoubleClickPoint = (e: React.MouseEvent, index: number) => {
    e.stopPropagation();
    onChange(sorted.filter((_, i) => i !== index));
  };

  /* the SVG polyline through the current points (plus the corners) */
  const line = (() => {
    const pts = [...sorted];
    if (pts.length === 0) return "M0,100 L100,0";
    const pieces = ["M0,100"];
    for (const p of pts) pieces.push(`L${(p.x * 100).toFixed(2)},${((1 - p.y) * 100).toFixed(2)}`);
    pieces.push("L100,0");
    return pieces.join(" ");
  })();

  return (
    <div className="relative">
      <svg
        ref={surfaceRef}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="block h-40 w-full cursor-crosshair touch-none rounded-md border border-border bg-card"
        aria-label={`${channel} curve editor — click to add a point, drag to move, double-click to remove`}
        role="application"
        onPointerDown={onSurfacePointerDown}
        onPointerMove={onSurfacePointerMove}
        onPointerUp={onSurfacePointerUp}
        onPointerLeave={() => setHover(null)}
      >
        {/* diagonals + quarters */}
        <line x1={0} y1={100} x2={100} y2={0} stroke="currentColor" strokeOpacity={0.15} className="text-foreground" />
        <line x1={25} y1={0} x2={25} y2={100} stroke="currentColor" strokeOpacity={0.08} className="text-foreground" />
        <line x1={50} y1={0} x2={50} y2={100} stroke="currentColor" strokeOpacity={0.08} className="text-foreground" />
        <line x1={75} y1={0} x2={75} y2={100} stroke="currentColor" strokeOpacity={0.08} className="text-foreground" />
        <line x1={0} y1={25} x2={100} y2={25} stroke="currentColor" strokeOpacity={0.08} className="text-foreground" />
        <line x1={0} y1={50} x2={100} y2={50} stroke="currentColor" strokeOpacity={0.08} className="text-foreground" />
        <line x1={0} y1={75} x2={100} y2={75} stroke="currentColor" strokeOpacity={0.08} className="text-foreground" />
        <path d={line} fill="none" stroke={CHANNEL_COLOR[channel]} strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
        {sorted.map((p, i) => (
          <circle
            key={`${p.x}-${i}`}
            cx={p.x * 100}
            cy={(1 - p.y) * 100}
            r={1.6}
            fill={CHANNEL_COLOR[channel]}
            className="cursor-move"
            style={{ vectorEffect: "non-scaling-stroke" }}
            onDoubleClick={(e) => onDoubleClickPoint(e, i)}
          />
        ))}
        {hover && !dragging && (
          <circle cx={hover.x * 100} cy={(1 - hover.y) * 100} r={1.2} fill="currentColor" opacity={0.4} className="text-foreground" />
        )}
      </svg>
    </div>
  );
}

/** points must stay sorted by x for the engine's monotone interpolation */
function useMemoSorted(points: CurvePoint[]): CurvePoint[] {
  return [...points].sort((a, b) => a.x - b.x);
}
