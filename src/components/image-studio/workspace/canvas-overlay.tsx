"use client";

/**
 * FreeSeak Image Studio — the canvas interaction overlay (v1.15.01,
 * waves V1.17-V1.20).
 *
 * The pointer layer over the preview canvas for the tools that DRAW on
 * the picture: the retouch brushes (stroke → draft store → the real
 * engine replays it), the privacy redaction rectangles (drag → region →
 * live preview) and the marquee selection that scopes both. Coordinates
 * are NORMALIZED to the displayed canvas (0..1 of the output frame) —
 * screen pixels never enter stored state, the same contract the crop
 * overlay's document-space mapping follows.
 *
 * While a stroke or rect is being dragged it renders as a cheap SVG
 * shape; on release the store takes over and the render pipeline draws
 * the REAL effect (engine output, not the placeholder).
 */

import { useCallback, useRef, useState } from "react";
import { SquareDashed } from "lucide-react";
import { useStudioDoc } from "@/image-studio/document/document-store";
import type { RetouchStroke } from "@/lib/retouch-engine";

type NormRect = { x: number; y: number; w: number; h: number };

export function InteractionOverlay({
  canvasRef,
  handActive,
}: {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  /* the Hand is moving the picture — this layer keeps its hands off */
  handActive: boolean;
}) {
  const interaction = useStudioDoc((s) => s.interaction);
  const setInteraction = useStudioDoc((s) => s.setInteraction);
  const selection = useStudioDoc((s) => s.selection);
  const appendRetouchStroke = useStudioDoc((s) => s.appendRetouchStroke);
  const addPrivacyRegion = useStudioDoc((s) => s.addPrivacyRegion);
  const setSelection = useStudioDoc((s) => s.setSelection);

  /* the picture this layer sits on is read from the stage's own ref —
     a page-wide query could pick up another canvas. It is read in the
     pointer handlers only; the in-flight stroke is drawn from the
     picture's displayed size, recorded when the stroke begins */
  const [stage, setStage] = useState<{ w: number; h: number } | null>(null);

  const strokeRef = useRef<{ points: { x: number; y: number }[] } | null>(null);
  const rectRef = useRef<{ anchor: { x: number; y: number } } | null>(null);
  const [liveStroke, setLiveStroke] = useState<{ points: { x: number; y: number }[]; sizePct: number } | null>(null);
  const [liveRect, setLiveRect] = useState<NormRect | null>(null);

  /* a tool draws only while its mode is on and the Hand is not */
  const armed = interaction.mode !== "none" && !handActive;

  const toNorm = useCallback(
    (e: React.PointerEvent): { x: number; y: number } | null => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return null;
      return {
        x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
        y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
      };
    },
    [canvasRef],
  );

  const onPointerDown = (e: React.PointerEvent) => {
    const p = toNorm(e);
    if (!p) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (interaction.mode === "retouch-brush") {
      const box = canvasRef.current?.getBoundingClientRect();
      if (box) setStage({ w: box.width, h: box.height });
      strokeRef.current = { points: [p] };
      setLiveStroke({ points: [p], sizePct: interaction.retouchBrush.sizePct });
    } else if (interaction.mode === "privacy-region" || interaction.mode === "select") {
      rectRef.current = { anchor: p };
      setLiveRect({ x: p.x, y: p.y, w: 0, h: 0 });
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const p = toNorm(e);
    if (!p) return;
    if (strokeRef.current) {
      const last = strokeRef.current.points[strokeRef.current.points.length - 1]!;
      if (Math.hypot(p.x - last.x, p.y - last.y) > 0.004) {
        strokeRef.current.points.push(p);
        setLiveStroke({ points: [...strokeRef.current.points], sizePct: interaction.retouchBrush.sizePct });
      }
    } else if (rectRef.current) {
      const a = rectRef.current.anchor;
      setLiveRect({
        x: Math.min(a.x, p.x),
        y: Math.min(a.y, p.y),
        w: Math.abs(p.x - a.x),
        h: Math.abs(p.y - a.y),
      });
    }
  };

  const onPointerUp = () => {
    if (strokeRef.current) {
      const points = strokeRef.current.points;
      strokeRef.current = null;
      setLiveStroke(null);
      if (points.length >= 1 && interaction.mode === "retouch-brush") {
        const brush = interaction.retouchBrush;
        const stroke: RetouchStroke = {
          mode: brush.mode,
          size: brush.sizePct,
          strength: brush.strength,
          points,
          ...(brush.mode === "clone" ? { cloneOffset: brush.cloneOffset } : {}),
          ...(selection ? { clip: selection } : {}),
        };
        appendRetouchStroke(stroke);
      }
      return;
    }
    if (rectRef.current) {
      const rect = liveRect;
      rectRef.current = null;
      setLiveRect(null);
      if (!rect || rect.w < 0.01 || rect.h < 0.01) return;
      if (interaction.mode === "privacy-region") {
        addPrivacyRegion({
          kind: interaction.privacyBrush.kind,
          x: rect.x,
          y: rect.y,
          w: rect.w,
          h: rect.h,
          strength: interaction.privacyBrush.strength,
        });
      } else if (interaction.mode === "select") {
        setSelection(rect);
        /* selection is an input, not a mode — hand the pointer back */
        setInteraction({ mode: "none" });
      }
    }
  };

  const showOverlay = armed || Boolean(selection);

  return (
    <>
      {showOverlay && (
        <div
          className="absolute inset-0"
          style={{ cursor: armed ? "crosshair" : "default" }}
          data-testid="studio-interaction-overlay"
          onPointerDown={armed ? onPointerDown : undefined}
          onPointerMove={armed ? onPointerMove : undefined}
          onPointerUp={armed ? onPointerUp : undefined}
        >
          {/* the active selection outline (dashed) */}
          {selection && (
            <div
              className="pointer-events-none absolute border-2 border-dashed border-primary/80"
              style={{
                left: `${selection.x * 100}%`,
                top: `${selection.y * 100}%`,
                width: `${selection.w * 100}%`,
                height: `${selection.h * 100}%`,
              }}
              aria-label="Active selection"
            />
          )}
          {/* the in-flight stroke — a placeholder polyline, replaced by the
              real engine render on release */}
          {liveStroke && stage && (
            <svg
              className="pointer-events-none absolute inset-0 h-full w-full"
              viewBox={`0 0 ${stage.w} ${stage.h}`}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <polyline
                points={liveStroke.points.map((p) => `${(p.x * stage.w).toFixed(1)},${(p.y * stage.h).toFixed(1)}`).join(" ")}
                fill="none"
                stroke="rgba(56,189,248,0.85)"
                strokeWidth={Math.max(2, liveStroke.sizePct * stage.w)}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.9}
              />
            </svg>
          )}
          {/* the in-flight rectangle */}
          {liveRect && (
            <div
              className="pointer-events-none absolute border-2 border-sky-400 bg-sky-400/20"
              style={{
                left: `${liveRect.x * 100}%`,
                top: `${liveRect.y * 100}%`,
                width: `${liveRect.w * 100}%`,
                height: `${liveRect.h * 100}%`,
              }}
              aria-hidden="true"
            />
          )}
        </div>
      )}
    </>
  );
}

/** the canvas toolbar's Select-area toggle (the selection lives in the store) */
export function SelectAreaButton() {
  const interaction = useStudioDoc((s) => s.interaction);
  const setInteraction = useStudioDoc((s) => s.setInteraction);
  const selection = useStudioDoc((s) => s.selection);
  const setSelection = useStudioDoc((s) => s.setSelection);
  const active = interaction.mode === "select";

  return (
    <span className="flex items-center gap-1.5">
      <button
        type="button"
        aria-pressed={active}
        onClick={() => setInteraction({ mode: active ? "none" : "select" })}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
          active
            ? "border-primary bg-secondary text-secondary-foreground"
            : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"
        }`}
        data-testid="studio-select-area"
      >
        <SquareDashed className="size-3" aria-hidden />
        {active ? "Drawing selection…" : "Select area"}
      </button>
      {selection && (
        <button
          type="button"
          onClick={() => setSelection(null)}
          className="text-[11px] font-semibold text-muted-foreground underline-offset-2 hover:underline"
        >
          Clear
        </button>
      )}
    </span>
  );
}
