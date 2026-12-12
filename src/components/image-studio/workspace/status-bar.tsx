"use client";

/**
 * FreeSeak Image Studio — the status bar (v1.14.0).
 *
 * Zoom (fit / 100% / steps), the document-space output dimensions, the
 * render status and the file info line (section 6.1's bottom strip).
 */

import { Maximize, Percent } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { planRender } from "@/image-studio/rendering/render-plan";

export function StatusBar() {
  const document = useStudioDoc((s) => s.document);
  const zoom = useStudioDoc((s) => s.zoom);
  const setZoom = useStudioDoc((s) => s.setZoom);
  const rendering = useStudioDoc((s) => s.rendering);
  const asset = useStudioDoc((s) => s.asset);

  if (!document) return null;
  const plan = planRender(document);
  const step = (delta: 1 | -1) => {
    const base = zoom.mode === "pct" ? zoom.pct : 100;
    setZoom({ mode: "pct", pct: Math.min(400, Math.max(10, base + delta * 25)) });
  };

  return (
    <footer
      className="flex flex-wrap items-center gap-1.5 border-t border-border px-3 py-1.5"
      data-testid="studio-status-bar"
      aria-label="Workspace status"
    >
      <div className="flex items-center gap-1" role="group" aria-label="Zoom">
        <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-[11.5px]" onClick={() => setZoom({ mode: "fit" })} aria-pressed={zoom.mode === "fit"}>
          <Maximize className="size-3" aria-hidden />
          Fit
        </Button>
        <Button type="button" variant="ghost" size="sm" className="h-6 px-1.5" onClick={() => step(-1)} aria-label="Zoom out">
          −
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-6 px-2 font-mono text-[11.5px]"
          onClick={() => setZoom({ mode: "pct", pct: 100 })}
          aria-label="Zoom to 100 percent"
        >
          {zoom.mode === "pct" ? `${zoom.pct}%` : "Fit"}
        </Button>
        <Button type="button" variant="ghost" size="sm" className="h-6 px-1.5" onClick={() => step(1)} aria-label="Zoom in">
          +
        </Button>
      </div>

      <span className="font-mono text-[11px] text-muted-foreground" aria-label="Output dimensions">
        {plan.outputW} × {plan.outputH} px
      </span>

      <span className="ml-auto text-[11.5px] text-muted-foreground" data-testid="studio-status-state">
        {rendering ? "Rendering…" : "Ready"}
      </span>
      <span className="text-[11.5px] text-muted-foreground" aria-label="Original file info">
        {asset?.file.name} · {document.asset.width} × {document.asset.height} px source
        {document.asset.fileSize ? ` · ${(document.asset.fileSize / 1024).toFixed(0)} KB` : ""}
      </span>
      {zoom.mode === "pct" && (
        <span className="sr-only">
          <Percent aria-hidden />
        </span>
      )}
    </footer>
  );
}
