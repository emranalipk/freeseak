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
import { useSelectionStore } from "@/image-studio/selection/selection-store";
import { ellipseMask, lassoMask, rectangleMask, type GenerationOutcome } from "@/image-studio/selection/engine";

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
  const applyWhiteBalancePoint = useStudioDoc((s) => s.applyWhiteBalancePoint);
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
  /* the freehand lasso collects its own points while the drag runs */
  const [liveLasso, setLiveLasso] = useState<{ x: number; y: number }[] | null>(null);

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
    } else if (interaction.mode === "privacy-region") {
      rectRef.current = { anchor: p };
      setLiveRect({ x: p.x, y: p.y, w: 0, h: 0 });
    } else if (interaction.mode === "select") {
      if (interaction.selectionKind === "lasso") {
        strokeRef.current = { points: [p] };
        setLiveLasso([p]);
      } else {
        rectRef.current = { anchor: p };
        setLiveRect({ x: p.x, y: p.y, w: 0, h: 0 });
      }
    } else if (interaction.mode === "wb-pick") {
      /* the white-balance eyedropper: one tap samples the picture through
         a 5x5 average and disarms itself (v1.16.13b) */
      const canvas = canvasRef.current;
      if (canvas) {
        try {
          const px = Math.round(p.x * canvas.width);
          const py = Math.round(p.y * canvas.height);
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            const data = ctx.getImageData(Math.max(0, px - 2), Math.max(0, py - 2), 5, 5).data;
            let r = 0, g = 0, b = 0, n = 0;
            for (let i = 0; i < data.length; i += 4) {
              if (data[i + 3]! < 128) continue;
              r += data[i]!; g += data[i + 1]!; b += data[i + 2]!; n += 1;
            }
            if (n > 0) applyWhiteBalancePoint([Math.round(r / n), Math.round(g / n), Math.round(b / n)]);
          }
        } catch {
          /* a tainted canvas would be a cross-origin bug — never crashes the tool */
        }
        setInteraction({ mode: "none" });
      }
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const p = toNorm(e);
    if (!p) return;
    if (strokeRef.current && interaction.mode === "select" && interaction.selectionKind === "lasso") {
      const last = strokeRef.current.points[strokeRef.current.points.length - 1]!;
      if (Math.hypot(p.x - last.x, p.y - last.y) > 0.004) {
        strokeRef.current.points.push(p);
        setLiveLasso([...strokeRef.current.points]);
      }
    } else if (strokeRef.current) {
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
    const mode = interaction.mode;
    const activeStroke = strokeRef.current;
    if (activeStroke && mode === "select" && interaction.selectionKind === "lasso") {
      strokeRef.current = null;
      setLiveLasso(null);
      if (activeStroke.points.length >= 3) commitSelectionShape("lasso", null, activeStroke.points);
      return;
    }
    if (activeStroke) {
      const points = activeStroke.points;
      strokeRef.current = null;
      setLiveStroke(null);
      if (points.length >= 1 && mode === "retouch-brush") {
        const brush = interaction.retouchBrush;
        const stroke: RetouchStroke = {
          mode: brush.mode,
          size: brush.sizePct,
          strength: brush.strength,
          ...(brush.block != null ? { block: brush.block } : {}),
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
      if (mode === "select") {
        commitSelectionShape(interaction.selectionKind ?? "rectangle", rect, null);
        return;
      }
      if (mode === "privacy-region") {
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

  /* Part 3.3: the shared selection engine builds the mask; the marching
     ants render from the selection store, and every effect reads the same
     mask — rectangle, ellipse and lasso alike */
  const commitSelectionShape = (
    kind: "rectangle" | "ellipse" | "lasso",
    rect: NormRect | null,
    points: { x: number; y: number }[] | null,
  ) => {
    /* the mask lives in DOCUMENT pixels — the render engine blends the
       mask only when it matches the source frame exactly (a canvas-sized
       mask would be silently dropped on a fitted preview) */
    const doc = useStudioDoc.getState().document;
    const w = doc?.asset.width ?? 0;
    const h = doc?.asset.height ?? 0;
    if (!w || !h) return;
    let outcome: GenerationOutcome | null = null;
    if (kind === "rectangle" && rect) {
      outcome = rectangleMask(w, h, { x: rect.x * w, y: rect.y * h, w: rect.w * w, h: rect.h * h });
      /* the rectangle stays the retouch clip too (the marquee scope) */
      setSelection(rect);
    } else if (kind === "ellipse" && rect) {
      outcome = ellipseMask(w, h, { x: rect.x * w, y: rect.y * h, w: rect.w * w, h: rect.h * h });
      setSelection(null);
    } else if (kind === "lasso" && points) {
      outcome = lassoMask(
        w,
        h,
        points.map((pt) => ({ x: pt.x * w, y: pt.y * h })),
        useSelectionStore.getState().lassoSmoothing,
      );
      setSelection(null);
    }
    if (outcome && outcome.ok) {
      useSelectionStore.getState().commit(outcome, kind, undefined, "That selection could not be created — try a different shape.");
    }
  };

  /* the selection store is subscribed UNCONDITIONALLY — a hook behind a
     short-circuit would change the render's hook order when the mode
     arms and crash the tool (the audit's selection crash) */
  const selectionLive = useSelectionStore((s) => Boolean(s.active));
  const showOverlay = armed || selectionLive;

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
          {/* the in-flight ellipse */}
          {liveRect && interaction.mode === "select" && interaction.selectionKind === "ellipse" && (
            <div
              className="pointer-events-none absolute rounded-[50%] border-2 border-sky-400 bg-sky-400/20"
              style={{
                left: `${liveRect.x * 100}%`,
                top: `${liveRect.y * 100}%`,
                width: `${liveRect.w * 100}%`,
                height: `${liveRect.h * 100}%`,
              }}
              aria-hidden="true"
            />
          )}
          {/* the in-flight lasso: the freehand line so far */}
          {liveLasso && liveLasso.length > 1 && (
            <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
              <polyline
                points={liveLasso.map((pt) => `${pt.x * 100},${pt.y * 100}`).join(" ")}
                fill="rgba(56,189,248,0.16)"
                stroke="rgb(56,189,248)"
                strokeWidth="2"
                strokeDasharray="6 4"
              />
            </svg>
          )}
          {/* the in-flight rectangle */}
          {liveRect && interaction.mode !== "select" && (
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
