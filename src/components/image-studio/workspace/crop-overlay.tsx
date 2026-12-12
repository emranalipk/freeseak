"use client";

/**
 * FreeSeak Image Studio — the crop overlay (v1.14.0).
 *
 * The interactive crop box over the preview canvas, in DOCUMENT-SPACE
 * coordinates (section 11.3): drag moves, corners resize, the opposite
 * corner stays fixed — the same interaction contract as the classic
 * tool, driven by the shared crop-straighten maths and the render
 * plan's coordinate spaces. The rect lives in the store as a DRAFT;
 * Apply commits it as one history entry.
 *
 * The overlay maps display pixels ↔ document space through the canvas
 * element's rendered size — screen size never leaks into stored state.
 */

import { useCallback, useRef } from "react";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { clampRect, cropWorkspace } from "@/image-studio/rendering/render-plan";
import { MIN_CROP, type CropRect } from "@/lib/crop-straighten";
import type { RenderPlan } from "@/image-studio/rendering/render-plan";

type DragMode = "move" | "nw" | "ne" | "sw" | "se";

export function CropOverlay({ plan }: { plan: RenderPlan }) {
  const document = useStudioDoc((s) => s.document)!;
  const rect = useStudioDoc((s) => s.cropDraftRect);
  const setRect = useStudioDoc((s) => s.setCropDraftRect);
  const selectedLayerId = useStudioDoc((s) => s.selectedLayerId);
  const selectLayer = useStudioDoc((s) => s.selectLayer);

  /* the overlay edits the TOPMOST crop layer's rect (or starts a draft
     over the whole working area when no crop layer exists yet) */
  const cropLayer = [...document.layers].reverse().find((l) => l.type === "crop");
  const working = cropLayer
    ? cropWorkspaceOf(document, cropLayer.id)
    : { w: plan.sourceW, h: plan.sourceH };
  const current: CropRect = rect ?? cropLayer?.rect ?? { x: 0, y: 0, w: working.w, h: working.h };

  const canvasEl = window.document.querySelector<HTMLCanvasElement>("[aria-label='Image preview']");
  const canvasRect = canvasEl?.getBoundingClientRect();
  const scaleX = canvasRect && working.w > 0 ? canvasRect.width / working.w : 0;
  const scaleY = canvasRect && working.h > 0 ? canvasRect.height / working.h : 0;

  const dragRef = useRef<{ mode: DragMode; startX: number; startY: number; orig: CropRect } | null>(null);

  const startDrag = useCallback(
    (e: React.PointerEvent, mode: DragMode) => {
      e.preventDefault();
      e.stopPropagation();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      dragRef.current = { mode, startX: e.clientX, startY: e.clientY, orig: { ...current } };
      if (cropLayer && selectedLayerId !== cropLayer.id) selectLayer(cropLayer.id);
    },
    [current, cropLayer, selectedLayerId, selectLayer],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || scaleX <= 0 || scaleY <= 0) return;
      const dx = (e.clientX - drag.startX) / scaleX;
      const dy = (e.clientY - drag.startY) / scaleY;
      const orig = drag.orig;
      if (drag.mode === "move") {
        setRect(
          clampRect(
            { ...orig, x: Math.min(Math.max(0, orig.x + dx), working.w - orig.w), y: Math.min(Math.max(0, orig.y + dy), working.h - orig.h) },
            working.w,
            working.h,
          ),
        );
        return;
      }
      let x1 = orig.x;
      let y1 = orig.y;
      let x2 = orig.x + orig.w;
      let y2 = orig.y + orig.h;
      if (drag.mode === "nw") {
        x1 = Math.min(Math.max(0, orig.x + dx), x2 - MIN_CROP);
        y1 = Math.min(Math.max(0, orig.y + dy), y2 - MIN_CROP);
      } else if (drag.mode === "ne") {
        x2 = Math.max(Math.min(working.w, orig.x + orig.w + dx), x1 + MIN_CROP);
        y1 = Math.min(Math.max(0, orig.y + dy), y2 - MIN_CROP);
      } else if (drag.mode === "sw") {
        x1 = Math.min(Math.max(0, orig.x + dx), x2 - MIN_CROP);
        y2 = Math.max(Math.min(working.h, orig.y + orig.h + dy), y1 + MIN_CROP);
      } else {
        x2 = Math.max(Math.min(working.w, orig.x + orig.w + dx), x1 + MIN_CROP);
        y2 = Math.max(Math.min(working.h, orig.y + orig.h + dy), y1 + MIN_CROP);
      }
      setRect(clampRect({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 }, working.w, working.h));
    },
    [scaleX, scaleY, setRect, working],
  );

  const onPointerUp = useCallback(() => {
    dragRef.current = null;
  }, []);

  if (scaleX <= 0 || scaleY <= 0) return null;
  const box = {
    left: current.x * scaleX,
    top: current.y * scaleY,
    width: current.w * scaleX,
    height: current.h * scaleY,
  };

  return (
    <div className="absolute inset-0" data-testid="studio-crop-overlay">
      {/* dim everything outside the selection */}
      <div
        className="absolute inset-0 bg-black/45"
        style={{
          clipPath: `polygon(0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${box.left}px ${box.top}px, ${box.left}px ${box.top + box.height}px, ${box.left + box.width}px ${box.top + box.height}px, ${box.left + box.width}px ${box.top}px, ${box.left}px ${box.top}px)`,
        }}
      />
      <div
        className="absolute cursor-move outline-2 outline-mint"
        style={box}
        role="group"
        aria-label="Crop selection"
        onPointerDown={(e) => startDrag(e, "move")}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        {(["nw", "ne", "sw", "se"] as DragMode[]).map((corner) => (
          <span
            key={corner}
            role="presentation"
            onPointerDown={(e) => startDrag(e, corner)}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            className={`absolute size-4 rounded-sm border-2 border-mint bg-white ${
              corner === "nw"
                ? "-left-2 -top-2 cursor-nwse-resize"
                : corner === "ne"
                  ? "-right-2 -top-2 cursor-nesw-resize"
                  : corner === "sw"
                    ? "-bottom-2 -left-2 cursor-nesw-resize"
                    : "-bottom-2 -right-2 cursor-nwse-resize"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

/** the crop layer's coordinate space — computed through the render plan */
function cropWorkspaceOf(
  doc: NonNullable<ReturnType<typeof useStudioDoc.getState>["document"]>,
  layerId: string,
): { w: number; h: number } {
  return cropWorkspace(doc, layerId) ?? { w: doc.asset.width, h: doc.asset.height };
}
