"use client";

/**
 * FreeSeak Image Studio — the STAGE (v1.15.02, the reference interface;
 * v1.16.0, zoom + pan rebuilt).
 *
 * A dark navy surface (radial blue glow + 26px dot grid) with the photo
 * floating in a framed card, a floating bottom toolbar pill (zoom,
 * hand, fit, compare) and the panel toggles pinned to the top corners —
 * the studio looks like an editor, not a webpage. Drop a photo anywhere
 * on the stage and the veil lights up; the file opens in this tab only.
 *
 * ZOOM (v1.16.0 fix). The picture is sized by ONE number: at a percent
 * zoom its CSS width is outputW × pct and its height follows the bitmap's
 * own aspect ratio — never a second fixed number. The v1.15 stage set
 * width AND height in document units while a max-width rule clamped only
 * the width, so any zoom above the viewport stretched the photo upright.
 *
 * PAN (v1.16.0, the Hand tool). Dragging moves the picture when the
 * Hand is on (toolbar button, or Space held) — and ONLY then. The old
 * stage captured every pointer drag itself whenever the zoom was above
 * fit, which stole drags from the crop box and the retouch brushes.
 * Wheel: Ctrl/⌘ + wheel zooms around the cursor, plain wheel pans when
 * zoomed in.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Hand, Maximize, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, ZoomIn, ZoomOut } from "lucide-react";
import { useStudioDoc, type ZoomState } from "@/image-studio/document/document-store";
import { planRender, type RenderPlan } from "@/image-studio/rendering/render-plan";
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
}: {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  renderError: string | null;
}) {
  const document = useStudioDoc((s) => s.document);
  const zoom = useStudioDoc((s) => s.zoom);
  const rendering = useStudioDoc((s) => s.rendering);
  const handActive = useStudioDoc((s) => s.handActive);
  const setHandActive = useStudioDoc((s) => s.setHandActive);
  const leftOpen = useStudioDoc((s) => s.leftOpen);
  const rightOpen = useStudioDoc((s) => s.rightOpen);
  const toggleLeft = useStudioDoc((s) => s.toggleLeft);
  const toggleRight = useStudioDoc((s) => s.toggleRight);
  const openFile = useStudioDoc((s) => s.openFile);
  const viewportRef = useRef<HTMLDivElement | null>(null);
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

  const currentPct = (): number => {
    const st = useStudioDoc.getState();
    return st.zoom.mode === "pct" ? st.zoom.pct : fittedPct();
  };

  const step = (direction: 1 | -1) => {
    zoomTo({ mode: "pct", pct: nextLevel(currentPct(), direction) });
  };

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
    return () => el.removeEventListener("wheel", onWheel);
  }, [fittedPct, zoomTo, setPan, viewKey]);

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
      className="relative min-w-0 flex-1 overflow-hidden"
      style={{
        background:
          "radial-gradient(900px 520px at 50% 38%, rgba(34,106,229,0.14), transparent 65%), radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1px), #0E1626",
        backgroundSize: "auto, 26px 26px, auto",
      }}
      data-testid="studio-stage"
      onDragEnter={onStageDragEnter}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={onStageDragLeave}
      onDrop={onStageDrop}
    >
      {/* panel toggles — pinned to the stage's top corners */}
      <button
        type="button"
        onClick={toggleLeft}
        aria-label={leftOpen ? "Hide the tool settings panel" : "Show the tool settings panel"}
        aria-pressed={leftOpen}
        className="absolute left-4 top-4 z-20 hidden size-[38px] place-items-center rounded-[11px] border border-white/15 bg-[rgba(14,22,38,0.9)] text-slate-300 transition hover:text-white lg:grid"
        data-testid="studio-toggle-left"
      >
        {leftOpen ? <PanelLeftClose className="size-4" aria-hidden /> : <PanelLeftOpen className="size-4" aria-hidden />}
      </button>
      <button
        type="button"
        onClick={toggleRight}
        aria-label={rightOpen ? "Hide the layers panel" : "Show the layers panel"}
        aria-pressed={rightOpen}
        className="absolute right-4 top-4 z-20 hidden size-[38px] place-items-center rounded-[11px] border border-white/15 bg-[rgba(14,22,38,0.9)] text-slate-300 transition hover:text-white lg:grid"
        data-testid="studio-toggle-right"
      >
        {rightOpen ? <PanelRightClose className="size-4" aria-hidden /> : <PanelRightOpen className="size-4" aria-hidden />}
      </button>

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
              className="relative overflow-hidden rounded-md shadow-[0_30px_70px_rgba(2,6,16,0.65),0_6px_22px_rgba(2,6,16,0.5)] ring-1 ring-white/15"
              style={{
                backgroundColor: "#0E1626",
                backgroundImage:
                  "linear-gradient(45deg, rgba(255,255,255,0.05) 25%, transparent 25%, transparent 75%, rgba(255,255,255,0.05) 75%), linear-gradient(45deg, rgba(255,255,255,0.05) 25%, transparent 25%, transparent 75%, rgba(255,255,255,0.05) 75%)",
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
          className="absolute bottom-[18px] left-1/2 z-10 flex max-w-[96%] -translate-x-1/2 items-center gap-0.5 rounded-full border border-white/15 bg-[rgba(14,22,38,0.92)] p-1 shadow-[0_14px_34px_rgba(2,6,16,0.55)] backdrop-blur"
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
          <PillButton
            onClick={() => zoomTo({ mode: "fit" })}
            ariaLabel="Fit the picture to the stage"
            active={zoom.mode === "fit"}
          >
            <Maximize className="size-3.5" aria-hidden />
            Fit
          </PillButton>
          <span className="mx-1 h-5 w-px bg-white/15" aria-hidden />
          <CompareToggle dark />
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

function PillButton({
  onClick,
  ariaLabel,
  active = false,
  children,
}: {
  onClick: () => void;
  ariaLabel: string;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      aria-pressed={active || undefined}
      className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-[7px] text-[12px] font-semibold transition ${
        active ? "bg-primary text-white" : "text-slate-300 hover:bg-white/10 hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}

/** the crop overlay mounts inside the frame's coordinate space */
function CropOverlayHost({ plan }: { plan: RenderPlan }) {
  const selectedToolId = useStudioDoc((s) => s.selectedToolId);
  if (selectedToolId !== "crop-image") return null;
  return <CropOverlay plan={plan} />;
}
