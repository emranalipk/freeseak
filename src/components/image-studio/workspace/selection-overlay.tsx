"use client";

/**
 * FreeSeak Image Studio — the SELECTION OVERLAY (v1.16.05).
 *
 * The canvas-side half of the Selection System: a separate overlay
 * canvas above the bitmap draws the marching-ants outline and the soft
 * tint of the active selection, and — while a selection tool is
 * selected — captures the pointer for the five generators. All geometry
 * lives in DOCUMENT coordinates: every pointer position is converted
 * through the bitmap's on-screen box before it touches the engine, so
 * zoom and pan can never shift a selection (the plan's §3.2).
 *
 * The overlay is pointer-transparent unless a selection tool is active,
 * so pan / pinch / the Hand keep working everywhere else. Reduced-motion
 * turns the ant march into a steady dashed line (§8).
 */

import { useCallback, useEffect, useRef } from "react";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { planRender } from "@/image-studio/rendering/render-plan";
import { useSelectionStore } from "@/image-studio/selection/selection-store";
import {
  ellipseMask,
  lassoMask,
  rectangleMask,
  wandMask,
  type Point,
} from "@/image-studio/selection/engine";

const ANT_COLOR = "rgba(255,255,255,0.95)";
const ANT_COLOR_DARK = "rgba(10,16,28,0.9)";

export function SelectionOverlay({ bitmapRef }: { bitmapRef: React.RefObject<HTMLCanvasElement | null> }) {
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const doc = useStudioDoc((s) => s.document);
  const selectedToolId = useStudioDoc((s) => s.selectedToolId);
  const zoom = useStudioDoc((s) => s.zoom);
  const compare = useStudioDoc((s) => s.compare);
  const active = useSelectionStore((s) => s.active);
  const revision = useSelectionStore((s) => s.revision);
  const draft = useSelectionStore((s) => s.draft);

  /* v1.16.06 fix: the ACTIVE generator comes from the document store's
     selectedToolId — the same field the left panel sets. (V1.16.05
     branched on the selection store's own tool field, which nothing
     synced, so every tool behaved as a rectangle and the wand/brush
     never fired — the owner's report.) */
  const isSelectionTool = selectedToolId.startsWith("selection-");
  const selTool = isSelectionTool ? selectedToolId : null;
  const plan = doc ? planRender(doc) : null;

  /* document point from a pointer event, through the bitmap's box */
  const toDoc = useCallback(
    (e: PointerEvent | React.PointerEvent): Point | null => {
      const bmp = bitmapRef.current;
      if (!bmp || !plan) return null;
      const box = bmp.getBoundingClientRect();
      if (box.width < 1 || box.height < 1) return null;
      return {
        x: ((e.clientX - box.left) / box.width) * plan.outputW,
        y: ((e.clientY - box.top) / box.height) * plan.outputH,
      };
    },
    [bitmapRef, plan],
  );

  /* ---- drawing ---- */
  const draw = useCallback(() => {
    const overlay = overlayRef.current;
    const bmp = bitmapRef.current;
    if (!overlay || !bmp) return;
    const box = bmp.getBoundingClientRect();
    const w = Math.max(1, Math.round(box.width));
    const h = Math.max(1, Math.round(box.height));
    if (overlay.width !== w || overlay.height !== h) {
      overlay.width = w;
      overlay.height = h;
    }
    const ctx = overlay.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    if (!plan || !doc) return;

    const sx = w / plan.outputW; /* document → overlay scale */
    const sy = h / plan.outputH;

    /* the soft tint: the mask itself, painted faintly so partial values show */
    const paintMask = (mask: { data: Uint8Array; width: number; height: number }) => {
      const m = document.createElement("canvas");
      m.width = mask.width;
      m.height = mask.height;
      const mctx = m.getContext("2d");
      if (!mctx) return;
      const md = mctx.createImageData(mask.width, mask.height);
      for (let p = 0; p < mask.data.length; p += 1) {
        md.data[p * 4] = 120;
        md.data[p * 4 + 1] = 190;
        md.data[p * 4 + 2] = 255;
        md.data[p * 4 + 3] = Math.round(mask.data[p]! * 0.28);
      }
      mctx.putImageData(md, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(m, 0, 0, w, h);
    };

    const ants = (build: (_antPath: Path2D) => void) => {
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      const phase = reduced ? 0 : (performance.now() / 50) % 16;
      const path = new Path2D();
      build(path);
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 5]);
      ctx.lineDashOffset = -phase;
      ctx.strokeStyle = ANT_COLOR_DARK;
      ctx.stroke(path);
      ctx.strokeStyle = ANT_COLOR;
      ctx.lineDashOffset = -phase + 5.5;
      ctx.stroke(path);
      ctx.setLineDash([]);
    };

    /* the committed selection */
    if (active && active.selectedPixels > 0) {
      paintMask({ data: active.data, width: active.width, height: active.height });
      const b = active.bounds;
      ants((path) => {
        if (active.source === "rectangle" || active.source === "all" || active.source === "inverse") {
          path.rect(b.x * sx, b.y * sy, b.w * sx, b.h * sy);
        } else if (active.source === "ellipse") {
          path.ellipse((b.x + b.w / 2) * sx, (b.y + b.h / 2) * sy, (b.w / 2) * sx, (b.h / 2) * sy, 0, 0, Math.PI * 2);
        } else {
          /* lasso / wand / brush: the honest bounds box */
          path.rect(b.x * sx, b.y * sy, b.w * sx, b.h * sy);
        }
      });
    }

    /* the in-progress draft */
    if (draft) {
      if (draft.kind === "rectangle" || draft.kind === "ellipse") {
        const r = draft.rect;
        if (r && r.w > 0 && r.h > 0) {
          ants((path) => {
            if (draft.kind === "rectangle") path.rect(r.x * sx, r.y * sy, r.w * sx, r.h * sy);
            else path.ellipse((r.x + r.w / 2) * sx, (r.y + r.h / 2) * sy, (r.w / 2) * sx, (r.h / 2) * sy, 0, 0, Math.PI * 2);
          });
        }
      } else if (draft.kind === "lasso" && draft.points && draft.points.length > 1) {
        ants((path) => {
          draft.points!.forEach((p, i) => {
            const x = p.x * sx;
            const y = p.y * sy;
            if (i === 0) path.moveTo(x, y);
            else path.lineTo(x, y);
          });
          path.closePath();
        });
      }
    }
  }, [active, draft, bitmapRef, plan, doc]);

  /* draw now + march while a selection exists */
  useEffect(() => {
    draw();
    if (!active && !draft) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    let raf = 0;
    const tick = () => {
      draw();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [draw, active, draft]);

  /* redraw when the zoom or the document moves under us */
  useEffect(() => {
    draw();
  }, [draw, zoom, doc, compare, revision]);

  /* ---- pointer interaction (only while a selection tool is active) ---- */
  const drag = useRef<{ start: Point; add: boolean } | null>(null);
  const lassoActive = useRef(false);

  const modeShift = (e: React.PointerEvent): "add" | "subtract" | null => {
    if (e.altKey) return "subtract";
    if (e.shiftKey) return "add";
    return null;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isSelectionTool || !plan || !doc) return;
    const p = toDoc(e);
    if (!p) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const st = useSelectionStore.getState();
    const shiftMode = modeShift(e);
    if (shiftMode) st.setMode(shiftMode);

    if (selTool === "selection-wand") {
      const bmp = bitmapRef.current;
      if (!bmp) return;
      const bctx = bmp.getContext("2d", { willReadFrequently: true });
      if (!bctx) return;
      const bw = bmp.width;
      const bh = bmp.height;
      const img = bctx.getImageData(0, 0, bw, bh);
      const seedLocal = { x: (p.x / plan.outputW) * bw, y: (p.y / plan.outputH) * bh };
      const generated = wandMask({ data: img.data, width: bw, height: bh }, seedLocal, st.wandTolerance, st.wandContiguous);
      if (!generated.ok) {
        st.commit(null, "wand", undefined, generated.reason);
        return;
      }
      /* the preview-resolution mask upscales (nearest) to document dims */
      const mask = new Uint8Array(plan.outputW * plan.outputH);
      const fx = plan.outputW / bw;
      const fy = plan.outputH / bh;
      for (let y = 0; y < plan.outputH; y += 1) {
        const srcY = Math.min(bh - 1, Math.floor(y / fy));
        for (let x = 0; x < plan.outputW; x += 1) {
          const srcX = Math.min(bw - 1, Math.floor(x / fx));
          mask[y * plan.outputW + x] = generated.mask[srcY * bw + srcX]!;
        }
      }
      st.commit({ mask, width: plan.outputW, height: plan.outputH }, "wand", `Wand selection · tolerance ${st.wandTolerance}${st.wandContiguous ? "" : " · non-contiguous"}`);
      return;
    }

    if (selTool === "selection-brush") {
      st.ensureFrame(plan.outputW, plan.outputH);
      st.paintLive([p]);
      lassoActive.current = false;
      drag.current = null;
      return;
    }

    drag.current = { start: p, add: Boolean(shiftMode) };
    if (selTool === "selection-lasso") {
      lassoActive.current = true;
      st.beginDraft({ kind: "lasso", points: [p] });
    } else {
      st.beginDraft({ kind: selTool === "selection-ellipse" ? "ellipse" : "rectangle", rect: { x: p.x, y: p.y, w: 0, h: 0 } });
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isSelectionTool || !plan) return;
    const st = useSelectionStore.getState();
    if (selTool === "selection-brush") {
      if (e.buttons === 0) return;
      const p = toDoc(e);
      if (p) st.paintLive([p]);
      return;
    }
    if (!drag.current) return;
    const p = toDoc(e);
    if (!p) return;
    if (selTool === "selection-lasso") {
      st.updateDraft({ points: [...(st.draft?.points ?? []), p] });
      return;
    }
    const s = drag.current.start;
    st.updateDraft({
      rect: { x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) },
    });
  };

  const onPointerUp = (_e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isSelectionTool || !plan) return;
    const st = useSelectionStore.getState();
    if (selTool === "selection-brush") {
      st.commitBrush();
      return;
    }
    if (!drag.current) return;
    const d = st.draft;
    drag.current = null;
    if (selTool === "selection-lasso") {
      const points = d?.points ?? [];
      if (points.length < 3) {
        st.cancelDraft();
        return;
      }
      const generated = lassoMask(plan.outputW, plan.outputH, points, st.lassoSmoothing);
      st.commit(generated.ok ? { mask: generated.mask, width: generated.width, height: generated.height } : null, "lasso", generated.ok ? `Lasso selection · ${points.length} points` : undefined, generated.ok ? undefined : generated.reason);
      return;
    }
    const r = d?.rect;
    if (!r || r.w < 1 || r.h < 1) {
      st.cancelDraft();
      return;
    }
    const generated =
      selTool === "selection-ellipse"
        ? ellipseMask(plan.outputW, plan.outputH, r)
        : rectangleMask(plan.outputW, plan.outputH, r);
    st.commit(
      generated.ok ? { mask: generated.mask, width: generated.width, height: generated.height } : null,
      selTool === "selection-ellipse" ? "ellipse" : "rectangle",
      generated.ok ? `${selTool === "selection-ellipse" ? "Ellipse" : "Rectangle"} · ${Math.round(r.w)} × ${Math.round(r.h)} px` : undefined,
      generated.ok ? undefined : generated.reason,
    );
  };

  /* Esc cancels a draft (the plan's §4.3) */
  useEffect(() => {
    if (!draft) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") useSelectionStore.getState().cancelDraft();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [draft]);

  const cursor = selTool === "selection-wand" ? "cell" : selTool ? "crosshair" : "default";

  return (
    <canvas
      ref={overlayRef}
      className={`absolute inset-0 block h-full w-full select-none ${isSelectionTool ? "" : "pointer-events-none"}`}
      style={{ cursor, touchAction: "none" }}
      aria-hidden={!isSelectionTool}
      data-testid="studio-selection-overlay"
      onPointerDown={isSelectionTool ? onPointerDown : undefined}
      onPointerMove={isSelectionTool ? onPointerMove : undefined}
      onPointerUp={isSelectionTool ? onPointerUp : undefined}
      onPointerCancel={isSelectionTool ? onPointerUp : undefined}
    />
  );
}
