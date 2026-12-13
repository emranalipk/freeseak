"use client";

/**
 * FreeSeak Image Studio — the STAGE (v1.15.02, the reference interface).
 *
 * A dark navy surface (radial blue glow + 26px dot grid) with the photo
 * floating in a framed card, a floating bottom toolbar pill (zoom,
 * fit, compare) and the panel toggles pinned to the top corners — the
 * studio looks like an editor, not a webpage. Drop a photo anywhere on
 * the stage and the veil lights up; the file opens in this tab only.
 */

import { useCallback, useMemo, useRef, useState } from "react";
import { Maximize, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, ZoomIn, ZoomOut } from "lucide-react";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { planRender, type RenderPlan } from "@/image-studio/rendering/render-plan";
import { CropOverlay } from "./crop-overlay";
import { InteractionOverlay } from "./canvas-overlay";
import { CompareToggle } from "./compare-toggle";

export function CanvasArea({
  canvasRef,
  renderError,
}: {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  renderError: string | null;
}) {
  const document = useStudioDoc((s) => s.document);
  const zoom = useStudioDoc((s) => s.zoom);
  const setZoom = useStudioDoc((s) => s.setZoom);
  const rendering = useStudioDoc((s) => s.rendering);
  const leftOpen = useStudioDoc((s) => s.leftOpen);
  const rightOpen = useStudioDoc((s) => s.rightOpen);
  const toggleLeft = useStudioDoc((s) => s.toggleLeft);
  const toggleRight = useStudioDoc((s) => s.toggleRight);
  const openFile = useStudioDoc((s) => s.openFile);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const panRef = useRef<{ startX: number; startY: number; baseX: number; baseY: number } | null>(null);
  const [dropping, setDropping] = useState(false);
  const dragDepth = useRef(0);

  const plan: RenderPlan | null = useMemo(
    () => (document ? planRender(document) : null),
    [document],
  );

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (zoom.mode !== "pct") return;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      panRef.current = { startX: e.clientX, startY: e.clientY, baseX: pan.x, baseY: pan.y };
    },
    [zoom.mode, pan],
  );

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const drag = panRef.current;
    if (!drag) return;
    setPan({ x: drag.baseX + (e.clientX - drag.startX), y: drag.baseY + (e.clientY - drag.startY) });
  }, []);

  const onPointerUp = useCallback(() => {
    panRef.current = null;
  }, []);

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

  /* display sizing: fit → contain within the viewport; pct → natural × pct.
     The CSS keeps the canvas element at its intrinsic preview size scaled
     to the display size — document-space math stays screen-independent. */
  const displayStyle = useMemo(() => {
    if (!plan) return undefined;
    if (zoom.mode === "fit") return { maxWidth: "100%", maxHeight: "100%", width: "auto", height: "auto" };
    return {
      width: plan.outputW * (zoom.pct / 100),
      height: plan.outputH * (zoom.pct / 100),
    };
  }, [plan, zoom]);

  const step = (delta: 1 | -1) => {
    const base = zoom.mode === "pct" ? zoom.pct : 100;
    setZoom({ mode: "pct", pct: Math.min(400, Math.max(10, base + delta * 25)) });
  };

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
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        data-testid="studio-viewport"
      >
        {document && plan && (
          <div
            className="relative"
            style={{ transform: zoom.mode === "pct" ? `translate(${pan.x}px, ${pan.y}px)` : undefined }}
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
                className="block max-w-full select-none"
                style={{ ...displayStyle, cursor: zoom.mode === "pct" ? "grab" : "default" }}
                aria-label="Image preview"
              />
              <InteractionOverlay />
              {renderError && (
                <p className="absolute inset-x-0 bottom-0 bg-destructive px-3 py-1.5 text-[11px] font-semibold text-destructive-foreground" role="alert">
                  {renderError}
                </p>
              )}
            </div>
            <CropOverlayHost plan={plan} />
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
          <span className="min-w-[44px] text-center font-mono text-[11.5px] text-white" aria-live="polite">
            {zoom.mode === "pct" ? `${zoom.pct}%` : "Fit"}
          </span>
          <PillButton onClick={() => step(1)} ariaLabel="Zoom in">
            <ZoomIn className="size-3.5" aria-hidden />
          </PillButton>
          <span className="mx-1 h-5 w-px bg-white/15" aria-hidden />
          <PillButton
            onClick={() => setZoom({ mode: "fit" })}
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
