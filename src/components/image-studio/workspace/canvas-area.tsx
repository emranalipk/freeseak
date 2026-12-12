"use client";

/**
 * FreeSeak Image Studio — the central canvas (v1.14.0).
 *
 * The workspace's primary focus (section 7): the current preview on a
 * neutral workspace surface, checkerboard under transparent pixels,
 * fit/percent zoom with drag-panning, the compare flip, the crop
 * overlay when the Crop tool is selected, and a live render status —
 * without ever freezing the interface (async renders, seq-guarded).
 */

import { useCallback, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { planRender, type RenderPlan } from "@/image-studio/rendering/render-plan";
import { CropOverlay } from "./crop-overlay";
import { InteractionOverlay, SelectAreaButton } from "./canvas-overlay";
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
  const rendering = useStudioDoc((s) => s.rendering);
  const compare = useStudioDoc((s) => s.compare);
  const selectedToolId = useStudioDoc((s) => s.selectedToolId);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const panRef = useRef<{ startX: number; startY: number; baseX: number; baseY: number } | null>(null);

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

  if (!document || !plan) return null;
  const cropToolActive = selectedToolId === "crop-image";

  return (
    <div className="relative flex min-w-0 flex-1 flex-col" data-testid="studio-canvas-area">
      {/* toolbar: compare + zoom readout live with the canvas */}
      <div className="flex items-center gap-2 border-b border-border px-3 py-1.5">
        <CompareToggle />
        <SelectAreaButton />
        <span className="ml-auto font-mono text-[11px] text-muted-foreground" data-testid="studio-canvas-dims">
          {plan.outputW} × {plan.outputH} px
        </span>
      </div>

      <div
        ref={viewportRef}
        className="grid min-h-[320px] flex-1 place-items-center overflow-auto bg-muted/40 p-4 sm:min-h-[420px]"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        data-testid="studio-viewport"
      >
        <div className="relative" style={{ transform: zoom.mode === "pct" ? `translate(${pan.x}px, ${pan.y}px)` : undefined }}>
          {/* checkerboard shows through transparent pixels */}
          <div
            className="relative"
            style={{
              backgroundImage:
                "repeating-conic-gradient(rgba(148,163,184,.25) 0% 25%, transparent 0% 50%)",
              backgroundSize: "16px 16px",
            }}
          >
            <canvas
              ref={canvasRef}
              className="block max-w-full select-none"
              style={{ ...displayStyle, cursor: zoom.mode === "pct" ? "grab" : "default" }}
              aria-label="Image preview"
            />
            <InteractionOverlay />
            {cropToolActive && <CropOverlay plan={plan} />}
          </div>
        </div>

        {rendering && (
          <p className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-background/90 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground" data-testid="studio-rendering">
            <Loader2 className="size-3 animate-spin" aria-hidden />
            Rendering…
          </p>
        )}
        {renderError && (
          <p className="absolute left-3 top-3 max-w-xs rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-200" role="status">
            {renderError}
          </p>
        )}
        {compare && (
          <p className="absolute right-3 top-3 rounded-full border border-primary/40 bg-secondary px-2.5 py-1 text-[11px] font-bold text-secondary-foreground" data-testid="studio-comparing">
            Original — all layers bypassed
          </p>
        )}
      </div>

      {plan.warnings.length > 0 && (
        <p className="border-t border-border px-3 py-1.5 text-[11.5px] text-muted-foreground" role="status">
          {plan.warnings.map((w) => w.message).join(" ")}
        </p>
      )}
    </div>
  );
}
