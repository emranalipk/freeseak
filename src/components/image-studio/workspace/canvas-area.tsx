"use client";

/**
 * FreeSeak Image Studio — the STAGE (v1.15.02, the reference interface;
 * v1.16.0, zoom + pan rebuilt; v1.16.01, the interface specification's
 * canvas controls §6).
 *
 * A dark navy surface (radial blue glow + 26px dot grid) with the photo
 * floating in a framed card, a floating bottom toolbar pill (zoom,
 * hand, fit, before/after, split) and the panel toggles pinned to the
 * top corners — the studio looks like an editor, not a webpage. Drop a
 * photo anywhere on the stage and the veil lights up; the file opens in
 * this tab only.
 *
 * ZOOM (v1.16.0 fix). The picture is sized by ONE number: at a percent
 * zoom its CSS width is outputW × pct and its height follows the bitmap's
 * own aspect ratio — never a second fixed number. The v1.15 stage set
 * width AND height in document units while a max-width rule clamped only
 * the width, so any zoom above the viewport stretched the photo upright.
 *
 * PAN (v1.16.0, the Hand tool). Dragging moves the picture when the
 * Hand is on (toolbar button, or Space held) — and ONLY then. Wheel:
 * Ctrl/⌘ + wheel zooms around the cursor, plain wheel pans when zoomed
 * in.
 *
 * v1.16.01 (the interface specification §6.1): the canvas gains its
 * view options — GRID (a composition grid over the picture), RULERS
 * (document-pixel rulers on the top and left edges), GUIDES (rule-of-
 * thirds lines), the transparency CHECKERBOARD toggle, FULL SCREEN,
 * and the SPLIT comparison: the original on the left of a draggable
 * divider, the current document on the right. None of these touches a
 * pixel of the document — they are viewports, not edits, and Reset
 * View (the header) restores the default fit without touching them.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Move,
  Columns2,
  Expand,
  Grid3x3,
  Hand,
  Maximize,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Ruler,
  Scan,
  SquareDashedBottom,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useSelectionStore } from "@/image-studio/selection/selection-store";
import { useStudioDoc, type ZoomState } from "@/image-studio/document/document-store";
import { liveSource } from "@/image-studio/assets/asset-manager";
import { planRender, type RenderPlan } from "@/image-studio/rendering/render-plan";
import { SelectionOverlay } from "./selection-overlay";
import { tooltipById } from "@/lib/help/help-registry";
import { IMAGE_STUDIO_HELP } from "@/image-studio/help";
import { HelpTooltip } from "@/components/help/help-tooltip";
import { CropOverlay } from "./crop-overlay";
import { InteractionOverlay } from "./canvas-overlay";
import { CompareToggle } from "./compare-toggle";

const ZOOM_LEVELS = [10, 25, 50, 75, 100, 150, 200, 300, 400];
const MIN_ZOOM = 10;
const MAX_ZOOM = 400;

/** the next ladder step above / below a percent */
function nextLevel(pct: number, direction: 1 | -1): number {
  if (direction === 1) return ZOOM_LEVELS.find((l) => l > pct) ?? MAX_ZOOM;
  return [...ZOOM_LEVELS].reverse().find((l) => l < pct) ?? MIN_ZOOM;
}

const clampPct = (pct: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(pct)));

/* the pan of a view nobody has moved yet */
const NO_PAN = { x: 0, y: 0 };

/** true when typing in a field — Space must stay a space there */
function typingIn(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return Boolean(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "BUTTON" || el.tagName === "SELECT" || el.isContentEditable));
}

export function CanvasArea({
  canvasRef,
  renderError,
  /* v1.16.12: the standalone single-tool pages have no tool navigation,
     so they hide the stage's left-panel toggle (the settings toggle stays) */
  showLeftToggle = true,
}: {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  renderError: string | null;
  showLeftToggle?: boolean;
}) {
  const document = useStudioDoc((s) => s.document);
  const asset = useStudioDoc((s) => s.asset);
  const zoom = useStudioDoc((s) => s.zoom);
  const rendering = useStudioDoc((s) => s.rendering);
  const handActive = useStudioDoc((s) => s.handActive);
  const setHandActive = useStudioDoc((s) => s.setHandActive);
  const moveActive = useStudioDoc((s) => s.moveActive);
  const setMoveActive = useStudioDoc((s) => s.setMoveActive);
  const leftOpen = useStudioDoc((s) => s.leftOpen);
  const rightOpen = useStudioDoc((s) => s.rightOpen);
  const toggleLeft = useStudioDoc((s) => s.toggleLeft);
  const toggleRight = useStudioDoc((s) => s.toggleRight);
  const openFile = useStudioDoc((s) => s.openFile);
  const viewOptions = useStudioDoc((s) => s.viewOptions);
  const setViewOption = useStudioDoc((s) => s.setViewOption);
  const splitPct = useStudioDoc((s) => s.splitPct);
  const setSplitPct = useStudioDoc((s) => s.setSplitPct);
  const viewResetSeq = useStudioDoc((s) => s.viewResetSeq);
  /* the tooltip preferences (HELP §15): two plain fields, composed locally */
  const tooltipsEnabled = useStudioDoc((s) => s.helpPreferences.tooltipsEnabled);
  const tooltipDelayMs = useStudioDoc((s) => s.helpPreferences.tooltipDelayMs);
  const tipPrefs = { enabled: tooltipsEnabled, delayMs: tooltipDelayMs };
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLElement | null>(null);
  const splitCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);

  /* the pan belongs to ONE view — a picture AND a zoom mode. Another
     photo, or back to fit, is a new view whose pan is zero until the
     person moves it; so a reset needs no effect, only the key */
  const documentId = document?.id ?? null;
  const viewKey = `${documentId}:${zoom.mode}`;
  const [panBox, setPanBox] = useState({ key: viewKey, x: 0, y: 0 });
  const pan = panBox.key === viewKey ? panBox : NO_PAN;
  /* the latest view and pan for handlers that outlive a render (the
     native wheel listener, a drag) */
  const viewKeyRef = useRef(viewKey);
  const panRef = useRef(pan);
  useEffect(() => {
    viewKeyRef.current = viewKey;
    panRef.current = pan;
  }, [viewKey, pan]);
  const setPan = useCallback((next: { x: number; y: number }, key: string) => {
    viewKeyRef.current = key;
    panRef.current = next;
    setPanBox({ key, ...next });
  }, []);
  const panDrag = useRef<{ pointerId: number; startX: number; startY: number; baseX: number; baseY: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dropping, setDropping] = useState(false);
  const dragDepth = useRef(0);
  const [fullScreen, setFullScreen] = useState(false);

  const plan: RenderPlan | null = useMemo(
    () => (document ? planRender(document) : null),
    [document],
  );
  const planRef = useRef<RenderPlan | null>(plan);
  useEffect(() => {
    planRef.current = plan;
  }, [plan]);

  /* ---- zoom around a point ------------------------------------------
     The picture's centre sits at the viewport centre + pan. To keep the
     picture point under `anchor` (viewport-relative) still while the
     display width scales by k:  pan' = a − k × (a − pan). */
  const zoomTo = useCallback(
    (next: ZoomState, anchor?: { x: number; y: number }) => {
      const st = useStudioDoc.getState();
      const plan = planRef.current;
      /* the pan is written for the view this zoom creates */
      const nextKey = `${st.document?.id ?? null}:${next.mode}`;
      if (next.mode !== "pct" || !plan) {
        st.setZoom(next);
        setPan({ x: 0, y: 0 }, nextKey);
        return;
      }
      const viewport = viewportRef.current;
      const oldWidth = canvasRef.current?.getBoundingClientRect().width ?? 0;
      const k = oldWidth > 0 ? ((plan.outputW * next.pct) / 100) / oldWidth : 1;
      const base = st.zoom.mode === "pct" ? panRef.current : { x: 0, y: 0 };
      let a = { x: 0, y: 0 };
      if (anchor && viewport) {
        const box = viewport.getBoundingClientRect();
        a = { x: anchor.x - (box.left + box.width / 2), y: anchor.y - (box.top + box.height / 2) };
      }
      st.setZoom(next);
      setPan({ x: a.x - k * (a.x - base.x), y: a.y - k * (a.y - base.y) }, nextKey);
    },
    [canvasRef, setPan],
  );

  /* the percent a fitted picture is displayed at right now */
  const fittedPct = useCallback((): number => {
    const plan = planRef.current;
    const box = canvasRef.current?.getBoundingClientRect();
    if (!plan || !box || plan.outputW <= 0 || box.width <= 0) return 100;
    return (box.width / plan.outputW) * 100;
  }, [canvasRef]);

  /* the header and the status bar show the effective percent — report it
     whenever the view or the frame changes (a ResizeObserver catches
     panel resizes and window changes) */
  useEffect(() => {
    const report = () => {
      const st = useStudioDoc.getState();
      if (st.zoom.mode === "fit") st.setFittedPct(fittedPct());
    };
    report();
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(report);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [canvasRef, fittedPct, zoom, document, leftOpen, rightOpen]);

  const currentPct = (): number => {
    const st = useStudioDoc.getState();
    return st.zoom.mode === "pct" ? st.zoom.pct : fittedPct();
  };

  const step = (direction: 1 | -1) => {
    zoomTo({ mode: "pct", pct: nextLevel(currentPct(), direction) });
  };

  /* Reset View (the header) — the store bumps viewResetSeq; the pan is
     this component's, so it resets here. Image edits are untouched. */
  useEffect(() => {
    setPan({ x: 0, y: 0 }, viewKeyRef.current);
  }, [viewResetSeq, setPan]);

  /* ---- the Hand tool ------------------------------------------------- */
  const onPanDown = (e: React.PointerEvent) => {
    if (!handActive || useStudioDoc.getState().zoom.mode !== "pct") return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    panDrag.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, baseX: panRef.current.x, baseY: panRef.current.y };
    setDragging(true);
  };
  const onPanMove = (e: React.PointerEvent) => {
    const drag = panDrag.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    setPan({ x: drag.baseX + (e.clientX - drag.startX), y: drag.baseY + (e.clientY - drag.startY) }, viewKeyRef.current);
  };
  const onPanEnd = () => {
    panDrag.current = null;
    setDragging(false);
  };

  /* Space switches to the Hand while held (Photoshop's shortcut) */
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      /* v1.16.07 — the owner's report: "when I select any thing and press
         deleted button, nothing happened". Delete/Backspace now erases the
         selection's contents (one reversible pixelEdit layer), exactly the
         panel's Delete button. */
      if ((e.key === "Delete" || e.key === "Backspace") && !e.repeat && !typingIn(e.target)) {
        const st = useSelectionStore.getState();
        const sel = st.active;
        if (sel && sel.selectedPixels > 0) {
          e.preventDefault();
          useStudioDoc.getState().commitPixelEdit({ kind: "erase" }, { data: sel.data, width: sel.width, height: sel.height });
        }
        return;
      }
      if (e.code !== "Space" || e.repeat || typingIn(e.target)) return;
      e.preventDefault();
      useStudioDoc.getState().setHandActive(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") useStudioDoc.getState().setHandActive(false);
    };
    const off = () => useStudioDoc.getState().setHandActive(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", off);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", off);
      useStudioDoc.getState().setHandActive(false);
    };
  }, []);

  /* the wheel: Ctrl/⌘ zooms around the cursor, plain wheel pans a
     zoomed-in picture (native + non-passive: React's onWheel can't
     stop the browser's own pinch-zoom) */
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    /* pinch-to-zoom (the master plan's W1): two live pointers measure
       their span; the delta from the gesture's start span scales the
       zoom around the gesture's midpoint. It composes with the wheel
       zoom — same store path, same fit-reset — and never fights a
       single-pointer drag (this handler only acts on exactly two). */
    const active = new Map<number, { x: number; y: number }>();
    let pinchStart: { span: number; pct: number; cx: number; cy: number } | null = null;
    const spanOf = () => {
      const pts = [...active.values()];
      return { span: Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y), cx: (pts[0]!.x + pts[1]!.x) / 2, cy: (pts[0]!.y + pts[1]!.y) / 2 };
    };
    const onPointerDown = (e: PointerEvent) => {
      if (active.size >= 2) return;
      active.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (active.size === 2) {
        const { span, cx, cy } = spanOf();
        const st = useStudioDoc.getState();
        const pct = st.zoom.mode === "pct" ? st.zoom.pct : (st.fittedPct ?? 100);
        pinchStart = { span: Math.max(1, span), pct, cx, cy };
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!active.has(e.pointerId)) return;
      active.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (active.size === 2 && pinchStart) {
        const { span } = spanOf();
        const next = Math.min(3200, Math.max(10, Math.round((pinchStart.pct * span) / pinchStart.span)));
        const st = useStudioDoc.getState();
        st.setZoom({ mode: "pct", pct: next });
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      active.delete(e.pointerId);
      if (active.size < 2) pinchStart = null;
    };
    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerup", onPointerUp);
    el.addEventListener("pointercancel", onPointerUp);

    const onWheel = (e: WheelEvent) => {
      const st = useStudioDoc.getState();
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const pct = st.zoom.mode === "pct" ? st.zoom.pct : fittedPct();
        zoomTo({ mode: "pct", pct: clampPct(pct * Math.exp(-e.deltaY * 0.0025)) }, { x: e.clientX, y: e.clientY });
        return;
      }
      if (st.zoom.mode !== "pct") return;
      e.preventDefault();
      setPan(
        {
          x: panRef.current.x - (e.shiftKey ? e.deltaY : e.deltaX),
          y: panRef.current.y - (e.shiftKey ? 0 : e.deltaY),
        },
        viewKey,
      );
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerup", onPointerUp);
      el.removeEventListener("pointercancel", onPointerUp);
    };
  }, [fittedPct, zoomTo, setPan, viewKey]);

  /* ---- full screen (§6.1) ------------------------------------------- */
  /* (the component's `document` is the STORE's — the DOM one is reached
     through globalThis to stay unshadowed) */
  const domDocument = typeof globalThis.document === "object" ? globalThis.document : null;
  const toggleFullScreen = async () => {
    const stage = stageRef.current;
    if (!stage || !domDocument) return;
    try {
      if (domDocument.fullscreenElement === stage) await domDocument.exitFullscreen();
      else await stage.requestFullscreen();
    } catch {
      /* the browser refused (embedder, permission) — the stage stays as it is */
    }
  };
  useEffect(() => {
    if (!domDocument) return;
    const onChange = () => setFullScreen(domDocument.fullscreenElement === stageRef.current);
    domDocument.addEventListener("fullscreenchange", onChange);
    return () => domDocument.removeEventListener("fullscreenchange", onChange);
  }, [domDocument]);

  /* ---- the split comparison (§6.1) ------------------------------------
     The original (the source bitmap, no layers) is drawn into a second
     canvas that shares the preview's box, clipped to the left of the
     divider; the preview canvas shows the current document on the
     right. Cover-fit: when the document's framing differs from the
     source's, both stay centred and comparable. A ResizeObserver keeps
     the box in step with zoom, fit and panel resizes. */
  useEffect(() => {
    const draw = () => {
      const split = splitCanvasRef.current;
      const preview = canvasRef.current;
      const source = asset ? liveSource(asset) : null;
      if (!split || !preview || !source) return;
      const w = preview.width;
      const h = preview.height;
      if (w <= 0 || h <= 0) return;
      split.width = w;
      split.height = h;
      const ctx = split.getContext("2d");
      if (!ctx) return;
      const scale = Math.max(w / source.width, h / source.height);
      const sw = w / scale;
      const sh = h / scale;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(source, (source.width - sw) / 2, (source.height - sh) / 2, sw, sh, 0, 0, w, h);
    };
    draw();
    const preview = canvasRef.current;
    if (!preview || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(draw);
    ro.observe(preview);
    return () => ro.disconnect();
  }, [viewOptions.splitView, asset, canvasRef]);

  /* the divider drag — a pointer capture strip over the frame */
  const dividerDrag = useRef<{ pointerId: number; frameLeft: number; frameWidth: number } | null>(null);
  const onDividerDown = (e: React.PointerEvent) => {
    const frame = frameRef.current;
    if (!frame) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const box = frame.getBoundingClientRect();
    dividerDrag.current = { pointerId: e.pointerId, frameLeft: box.left, frameWidth: box.width };
  };
  const onDividerMove = (e: React.PointerEvent) => {
    const drag = dividerDrag.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const pct = ((e.clientX - drag.frameLeft) / drag.frameWidth) * 100;
    setSplitPct(pct);
  };
  const onDividerEnd = () => {
    dividerDrag.current = null;
  };

  /* drop a photo anywhere on the stage — the veil confirms the catch */
  const onStageDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepth.current += 1;
    setDropping(true);
  };
  const onStageDragLeave = () => {
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDropping(false);
  };
  const onStageDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepth.current = 0;
    setDropping(false);
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith("image/"));
    if (file) void openFile(file);
  };

  /* display sizing. fit → contain within the viewport (both limits).
     pct → ONE fixed number, the width; the height is the bitmap's own
     (same aspect ratio as the document) and nothing may clamp it. */
  const style: React.CSSProperties =
    zoom.mode === "pct" && plan
      ? { width: plan.outputW * (zoom.pct / 100), height: "auto" }
      : { maxWidth: "100%", maxHeight: "100%" };

  const cursor = handActive ? (dragging ? "grabbing" : "grab") : "default";
  const zoomed = zoom.mode === "pct";

  return (
    <main
      id="studio-stage"
      ref={stageRef}
      className={`relative min-w-0 flex-1 overflow-hidden${rendering ? " studio-shimmer" : ""}`}
      style={{
        background:
          "radial-gradient(900px 520px at 50% 38%, rgba(34,106,229,0.14), transparent 65%), radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1px), #0E1626",
        backgroundSize: "auto, 26px 26px, auto",
      }}
      data-testid="studio-stage"
      data-rendering={rendering ? "true" : undefined}
      onDragEnter={onStageDragEnter}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={onStageDragLeave}
      onDrop={onStageDrop}
    >
      {/* panel toggles — pinned to the stage's top corners */}
      {showLeftToggle && (
        <button
          type="button"
          onClick={toggleLeft}
          aria-label={leftOpen ? "Hide the tool navigation panel" : "Show the tool navigation panel"}
          aria-pressed={leftOpen}
          className="absolute left-4 top-4 z-20 hidden size-[38px] place-items-center rounded-[11px] border border-white/15 bg-[rgba(14,22,38,0.9)] text-slate-300 transition hover:text-white lg:grid"
          data-testid="studio-toggle-left"
        >
          {leftOpen ? <PanelLeftClose className="size-4" aria-hidden /> : <PanelLeftOpen className="size-4" aria-hidden />}
        </button>
      )}
      <button
        type="button"
        onClick={toggleRight}
        aria-label={rightOpen ? "Hide the tool settings panel" : "Show the tool settings panel"}
        aria-pressed={rightOpen}
        className="absolute right-4 top-4 z-20 hidden size-[38px] place-items-center rounded-[11px] border border-white/15 bg-[rgba(14,22,38,0.9)] text-slate-300 transition hover:text-white lg:grid"
        data-testid="studio-toggle-right"
      >
        {rightOpen ? <PanelRightClose className="size-4" aria-hidden /> : <PanelRightOpen className="size-4" aria-hidden />}
      </button>

      {/* the rulers (§6.1) — document-pixel scales on the top and left edges */}
      {viewOptions.rulers && document && plan && (
        <StageRulers plan={plan} canvasRef={canvasRef} zoom={zoom} leftOpen={leftOpen} />
      )}

      <div
        ref={viewportRef}
        className="absolute inset-0 grid place-items-center overflow-hidden p-11 pb-20"
        /* a drag on the picture must stay a drag — never a touch scroll */
        style={{ touchAction: "none" }}
        onPointerDown={onPanDown}
        onPointerMove={onPanMove}
        onPointerUp={onPanEnd}
        onPointerCancel={onPanEnd}
        onDoubleClick={() => zoomTo(zoomed ? { mode: "fit" } : { mode: "pct", pct: 100 })}
        data-testid="studio-viewport"
      >
        {document && plan && (
          <div
            className="relative"
            style={{ transform: zoomed ? `translate(${pan.x}px, ${pan.y}px)` : undefined }}
          >
            {/* the floating frame: the photo card on the dark stage */}
            <div
              ref={frameRef}
              className="relative overflow-hidden rounded-md shadow-[0_30px_70px_rgba(2,6,16,0.65),0_6px_22px_rgba(2,6,16,0.5)] ring-1 ring-white/15"
              style={{
                backgroundColor: "#0E1626",
                backgroundImage: viewOptions.checkerboard
                  ? "linear-gradient(45deg, rgba(255,255,255,0.05) 25%, transparent 25%, transparent 75%, rgba(255,255,255,0.05) 75%), linear-gradient(45deg, rgba(255,255,255,0.05) 25%, transparent 25%, transparent 75%, rgba(255,255,255,0.05) 75%)"
                  : undefined,
                backgroundSize: "20px 20px",
                backgroundPosition: "0 0, 10px 10px",
              }}
            >
              <canvas
                ref={canvasRef}
                /* no max-width at a percent zoom: the clamp that stretched the picture */
                className={zoomed ? "block select-none" : "block max-w-full select-none"}
                style={{ ...style, cursor, touchAction: "none" }}
                aria-label="Image preview"
              />
              {/* v1.16.05: the selection overlay — marching ants + the
                  generator gestures, in document coordinates */}
              <SelectionOverlay bitmapRef={canvasRef} />
              {/* the split: the original, clipped to the divider's left */}
              {viewOptions.splitView && (
                <>
                  <canvas
                    ref={splitCanvasRef}
                    className="pointer-events-none absolute inset-0 block h-full w-full select-none"
                    style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                    aria-hidden
                    data-testid="studio-split-original"
                  />
                  <span className="pointer-events-none absolute left-2 top-2 z-10 rounded-full bg-[rgba(14,22,38,0.85)] px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wide text-slate-200">
                    Original
                  </span>
                  <span className="pointer-events-none absolute right-2 top-2 z-10 rounded-full bg-primary px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wide text-white">
                    Current
                  </span>
                  {/* the divider and its drag handle */}
                  <div
                    className="absolute inset-y-0 z-10 w-6 -translate-x-1/2 cursor-col-resize"
                    style={{ left: `${splitPct}%` }}
                    onPointerDown={onDividerDown}
                    onPointerMove={onDividerMove}
                    onPointerUp={onDividerEnd}
                    onPointerCancel={onDividerEnd}
                    role="separator"
                    aria-label="Comparison divider — drag to move"
                    aria-valuenow={splitPct}
                    data-testid="studio-split-divider"
                  >
                    <div className="pointer-events-none absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-white/70 shadow-[0_0_6px_rgba(2,6,16,0.8)]" />
                    <div className="pointer-events-none absolute left-1/2 top-1/2 grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/40 bg-[rgba(14,22,38,0.95)] text-white shadow-[0_2px_10px_rgba(2,6,16,0.9)]">
                      <Columns2 className="size-3.5" aria-hidden />
                    </div>
                  </div>
                </>
              )}
              {/* the composition grid (§6.1) — a viewport over the picture */}
              {viewOptions.grid && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    backgroundImage:
                      "linear-gradient(to right, rgba(255,255,255,0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.14) 1px, transparent 1px)",
                    backgroundSize: `${100 / 12}% ${100 / 8}%`,
                  }}
                  data-testid="studio-grid-overlay"
                  aria-hidden
                />
              )}
              {/* the guides (§6.1) — rule of thirds + centre */}
              {viewOptions.guides && (
                <div className="pointer-events-none absolute inset-0" data-testid="studio-guides-overlay" aria-hidden>
                  <div className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
                  <div className="absolute inset-y-0 left-2/3 w-px bg-white/25" />
                  <div className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
                  <div className="absolute inset-x-0 top-2/3 h-px bg-white/25" />
                  <div className="absolute left-1/2 top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary/70" />
                </div>
              )}
              <InteractionOverlay canvasRef={canvasRef} handActive={handActive} />
              {renderError && (
                <p className="absolute inset-x-0 bottom-0 bg-destructive px-3 py-1.5 text-[11px] font-semibold text-destructive-foreground" role="alert">
                  {renderError}
                </p>
              )}
            </div>
            {/* the crop box hides while the Hand is moving the picture */}
            {!handActive && <CropOverlayHost plan={plan} />}
          </div>
        )}
      </div>

      {/* the floating toolbar pill */}
      {document && (
        <div
          className="absolute bottom-[18px] left-1/2 z-10 flex max-w-[96%] -translate-x-1/2 flex-wrap items-center justify-center gap-0.5 rounded-full border border-white/15 bg-[rgba(14,22,38,0.92)] p-1 shadow-[0_14px_34px_rgba(2,6,16,0.55)] backdrop-blur"
          role="toolbar"
          aria-label="Canvas tools"
          data-testid="studio-stage-tools"
        >
          <PillButton onClick={() => step(-1)} ariaLabel="Zoom out">
            <ZoomOut className="size-3.5" aria-hidden />
          </PillButton>
          <button
            type="button"
            onClick={() => zoomTo(zoomed ? { mode: "fit" } : { mode: "pct", pct: 100 })}
            className="min-w-[44px] rounded-full px-1.5 py-[7px] text-center font-mono text-[11.5px] font-semibold text-white transition hover:bg-white/10"
            aria-label={zoomed ? "Fit the picture to the stage" : "Show the picture at 100%"}
            data-testid="studio-zoom-label"
          >
            <span aria-live="polite">{zoomed ? `${zoom.pct}%` : "Fit"}</span>
          </button>
          <PillButton onClick={() => step(1)} ariaLabel="Zoom in">
            <ZoomIn className="size-3.5" aria-hidden />
          </PillButton>
          <span className="mx-1 h-5 w-px bg-white/15" aria-hidden />
          <PillButton
            onClick={() => setHandActive(!handActive)}
            ariaLabel="Hand tool — drag to move the picture (or hold Space)"
            active={handActive}
          >
            <Hand className="size-3.5" aria-hidden />
            Hand
          </PillButton>
          {/* v1.16.07 — the Move tool: drags the SELECTED REGION's contents
              (Photoshop's Move on a flat document). Needs a selection. */}
          <PillButton
            onClick={() => {
              setMoveActive(!moveActive);
              if (!moveActive) setHandActive(false);
            }}
            ariaLabel="Move tool — drag to move the selected area's contents"
            active={moveActive}
          >
            <Move className="size-3.5" aria-hidden />
            Move
          </PillButton>
          <PillButton
            onClick={() => zoomTo({ mode: "fit" })}
            ariaLabel="Fit the picture to the stage"
            active={zoom.mode === "fit"}
          >
            <Maximize className="size-3.5" aria-hidden />
            Fit
          </PillButton>
          <span className="mx-1 h-5 w-px bg-white/15" aria-hidden />
          {/* Part 3.3: Selection — rectangle, ellipse, freehand lasso.
              The marching-ants outline and the dimmed outside render while
              the shape is drawn; every effect then reads the same mask. */}
          <SelectPill />
          <span className="mx-1 h-5 w-px bg-white/15" aria-hidden />
          <CompareToggle dark />
          {/* the view options (§6.1): grid, rulers, guides, checkerboard, split,
              full screen — each carries its registry tooltip (HELP §5), opening
              above the pill so it never covers the control it explains */}
          <PillButton
            onClick={() => setViewOption("grid", !viewOptions.grid)}
            ariaLabel="Composition grid over the picture"
            active={viewOptions.grid}
            tip={tooltipFor("grid")}
            tipPrefs={tipPrefs}
          >
            <Grid3x3 className="size-3.5" aria-hidden />
          </PillButton>
          <PillButton
            onClick={() => setViewOption("rulers", !viewOptions.rulers)}
            ariaLabel="Rulers — document-pixel scales on the edges"
            active={viewOptions.rulers}
            tip={tooltipFor("rulers")}
            tipPrefs={tipPrefs}
          >
            <Ruler className="size-3.5" aria-hidden />
          </PillButton>
          <PillButton
            onClick={() => setViewOption("guides", !viewOptions.guides)}
            ariaLabel="Rule-of-thirds guides over the picture"
            active={viewOptions.guides}
            tip={tooltipFor("guides")}
            tipPrefs={tipPrefs}
          >
            <Scan className="size-3.5" aria-hidden />
          </PillButton>
          <PillButton
            onClick={() => setViewOption("checkerboard", !viewOptions.checkerboard)}
            ariaLabel="Transparency checkerboard background"
            active={viewOptions.checkerboard}
            tip={tooltipFor("checkerboard")}
            tipPrefs={tipPrefs}
          >
            <SquareDashedBottom className="size-3.5" aria-hidden />
          </PillButton>
          <PillButton
            onClick={() => setViewOption("splitView", !viewOptions.splitView)}
            ariaLabel="Split comparison — original left, current right"
            active={viewOptions.splitView}
            tip={tooltipFor("compare-split")}
            tipPrefs={tipPrefs}
          >
            <Columns2 className="size-3.5" aria-hidden />
          </PillButton>
          <PillButton
            onClick={() => void toggleFullScreen()}
            ariaLabel="Full screen canvas"
            active={fullScreen}
            tip={tooltipFor("fullscreen")}
            tipPrefs={tipPrefs}
          >
            <Expand className="size-3.5" aria-hidden />
          </PillButton>
          <span className="ml-1.5 pr-1.5 font-mono text-[10.5px] text-slate-400" data-testid="studio-render-state">
            {rendering ? "Rendering…" : "Ready"}
          </span>
        </div>
      )}

      {/* the drop veil — a photo dragged anywhere on the stage */}
      {dropping && (
        <div className="absolute inset-[14px] z-30 grid place-items-center rounded-[20px] border-2 border-dashed border-primary bg-[rgba(14,22,38,0.92)] text-center" data-testid="studio-drop-veil">
          <div>
            <h3 className="font-display text-[30px] font-semibold text-white">Drop it here.</h3>
            <p className="mt-1 text-[13.5px] text-slate-300">It opens in this tab only. Nothing is uploaded — that is the whole point.</p>
          </div>
        </div>
      )}

    </main>
  );
}

/** a view control's registry tooltip (HELP §5), if it has one */
function tooltipFor(id: string): { term: string; definition: string; articleId?: string } | undefined {
  const entry = tooltipById(IMAGE_STUDIO_HELP, id);
  return entry ? { term: entry.term, definition: entry.definition, articleId: entry.articleId } : undefined;
}

function PillButton({
  onClick,
  ariaLabel,
  active = false,
  children,
  tip,
  tipPrefs,
}: {
  onClick: () => void;
  ariaLabel: string;
  active?: boolean;
  children: React.ReactNode;
  /** the registry tooltip (HELP §5), if this control has one */
  tip?: { term: string; definition: string; articleId?: string };
  tipPrefs?: { enabled: boolean; delayMs: number };
}) {
  const button = (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      aria-pressed={active || undefined}
      title={ariaLabel}
      className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-[7px] text-[12px] font-semibold transition ${
        active ? "bg-primary text-white" : "text-slate-300 hover:bg-white/10 hover:text-white"
      }`}
    >
      {children}
    </button>
  );
  if (!tip) return button;
  return (
    <HelpTooltip
      term={tip.term}
      definition={tip.definition}
      side="top"
      enabled={tipPrefs?.enabled ?? true}
      delayMs={tipPrefs?.delayMs ?? 350}
      {...(tip.articleId ? { onOpenArticle: () => useStudioDoc.getState().openHelpCenter(tip.articleId!) } : {})}
    >
      {button}
    </HelpTooltip>
  );
}

/** the crop overlay mounts inside the frame's coordinate space */
function CropOverlayHost({ plan }: { plan: RenderPlan }) {
  const selectedToolId = useStudioDoc((s) => s.selectedToolId);
  if (selectedToolId !== "crop-image") return null;
  return <CropOverlay plan={plan} />;
}

/**
 * the stage rulers (§6.1): document-pixel scales along the top and left
 * edges of the stage. The ticks are computed from the REAL displayed
 * size of the preview canvas, so they track zoom, fit and panel resizes.
 */
function StageRulers({
  plan,
  canvasRef,
  zoom,
  leftOpen,
}: {
  plan: RenderPlan;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  zoom: ZoomState;
  leftOpen: boolean;
}) {
  const [scale, setScale] = useState<{ cssPerDoc: number; canvasLeft: number; canvasTop: number } | null>(null);

  useEffect(() => {
    const measure = () => {
      const box = canvasRef.current?.getBoundingClientRect();
      const stage = (canvasRef.current?.closest("#studio-stage") as HTMLElement | null)?.getBoundingClientRect();
      if (!box || !stage || box.width <= 0) return;
      setScale({ cssPerDoc: box.width / plan.outputW, canvasLeft: box.left - stage.left, canvasTop: box.top - stage.top });
    };
    measure();
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(canvas);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [canvasRef, plan.outputW, zoom, leftOpen]);

  if (!scale) return null;

  /* a "nice" document-px step whose on-screen distance stays 60-140px */
  const niceStep = (): number => {
    const candidates = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000];
    return candidates.find((c) => c * scale.cssPerDoc >= 60) ?? 10000;
  };
  const stepDoc = niceStep();
  const stepCss = stepDoc * scale.cssPerDoc;

  const ticks: number[] = [];
  for (let i = 0; i * stepCss + scale.canvasLeft < 4000; i += 1) {
    ticks.push(i);
    if (i > 200) break;
  }

  return (
    <div data-testid="studio-rulers" aria-hidden className="pointer-events-none absolute inset-0 z-10">
      {/* the top scale */}
      <div className="absolute left-0 right-0 top-0 h-5 bg-[rgba(10,16,28,0.88)] text-slate-400">
        <div className="relative h-full" style={{ marginLeft: scale.canvasLeft }}>
          {ticks.map((i) => (
            <div key={i} className="absolute top-0 h-full" style={{ left: i * stepCss }}>
              <div className="h-1.5 w-px bg-white/25" />
              {i % 2 === 0 && (
                <span className="absolute left-1 top-1 font-mono text-[8px] leading-none text-slate-400">{i * stepDoc}</span>
              )}
            </div>
          ))}
        </div>
      </div>
      {/* the left scale */}
      <div className="absolute bottom-0 left-0 top-5 w-5 bg-[rgba(10,16,28,0.88)] text-slate-400">
        <div className="relative h-full w-full" style={{ marginTop: scale.canvasTop }}>
          {ticks.map((i) => (
            <div key={i} className="absolute left-0 w-full" style={{ top: i * stepCss }}>
              <div className="h-px w-1.5 bg-white/25" />
              {i % 2 === 0 && (
                <span className="absolute left-1.5 top-0.5 font-mono text-[8px] leading-none text-slate-400">{i * stepDoc}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}


/** Part 3.3 — the Selection pill: opens the three shapes and deselect. */
function SelectPill() {
  const interaction = useStudioDoc((s) => s.interaction);
  const setInteraction = useStudioDoc((s) => s.setInteraction);
  const setSelection = useStudioDoc((s) => s.setSelection);
  const selectionActive = useSelectionStore((s) => Boolean(s.active));
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      useSelectionStore.getState().clear("Selection cleared");
      setSelection(null);
      setInteraction({ mode: "none" });
      setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setSelection, setInteraction]);

  const KINDS: { kind: "rectangle" | "ellipse" | "lasso"; label: string }[] = [
    { kind: "rectangle", label: "Rectangle" },
    { kind: "ellipse", label: "Ellipse" },
    { kind: "lasso", label: "Lasso" },
  ];
  const activeKind = interaction.mode === "select" ? interaction.selectionKind : null;

  return (
    <span className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-1 rounded-full px-2.5 py-[7px] text-[11.5px] font-semibold text-white transition hover:bg-white/10"
        style={activeKind ? { background: "rgba(56,189,248,0.28)" } : undefined}
        data-testid="stage-select"
      >
        <Scan className="size-3.5" aria-hidden />
        Select
      </button>
      {open && (
        <span
          className="absolute bottom-[42px] left-1/2 z-20 flex -translate-x-1/2 flex-col gap-1 rounded-[12px] border border-border bg-card p-1.5 shadow-[0_14px_34px_rgba(2,6,16,0.55)]"
          role="menu"
          data-testid="stage-select-menu"
        >
          {KINDS.map((k) => (
            <button
              key={k.kind}
              type="button"
              role="menuitem"
              onClick={() => {
                setInteraction({ mode: "select", selectionKind: k.kind });
                setOpen(false);
              }}
              className={`flex h-8 min-w-[130px] items-center gap-2 rounded-[9px] px-2.5 text-left text-[12px] font-semibold transition ${
                activeKind === k.kind ? "bg-primary/10 text-primary" : "text-foreground hover:bg-secondary"
              }`}
              data-testid={`stage-select-${k.kind}`}
            >
              {k.label}
            </button>
          ))}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              useSelectionStore.getState().clear("Selection cleared");
              setSelection(null);
              setInteraction({ mode: "none" });
              setOpen(false);
            }}
            className="flex h-8 min-w-[130px] items-center gap-2 rounded-[9px] px-2.5 text-left text-[12px] font-semibold text-muted-foreground transition hover:bg-secondary"
            data-testid="stage-select-deselect"
          >
            Deselect
          </button>
        </span>
      )}
      {selectionActive && <span className="sr-only">A selection is active — it scopes the effects</span>}
    </span>
  );
}
