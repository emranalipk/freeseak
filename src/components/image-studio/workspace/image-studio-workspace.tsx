"use client";

/**
 * FreeSeak Image Studio — the workspace shell (v1.14.0, unified workspace).
 *
 * Replaces the v1.10-1.13 provider host: ONE workspace, ONE document,
 * ONE consistent experience around a registry-driven tool collection
 * (the directive's sections 5-8). Structure:
 *
 *   header (identity · filename · undo/redo · export · exit)
 *   tool navigation (from the tool registry)
 *   [ left settings panel | central canvas | right layers/history ]
 *   status bar (zoom · dims · render status · file info)
 *
 * The shell never learns a tool's name — navigation and panels come
 * from the registries. Responsive: side panels collapse on tablet and
 * become stacked sections on phones; the canvas stays the primary
 * focus and is always rendered FIRST in the DOM order.
 *
 * The shell is the FULL-VIEWPORT app (v1.15.01 — Studios as entities):
 * the section stretches to fill the viewport below the studio page's
 * compact crawlable header. SEO copy stays OUT of this shell and never
 * sits below it — the crawlable block lives ABOVE the app, nothing
 * editorial follows the workspace (the owner's placement rule).
 */

import { useEffect, useRef } from "react";
import { ImageOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ImageDropZone } from "@/components/tools/image-drop";
import { useStudioDoc, studioRenderer } from "@/image-studio/document/document-store";
import { StudioHeader } from "./studio-header";
import { ToolNavigation } from "./tool-navigation";
import { SettingsPanel } from "./settings-panel";
import { CanvasArea } from "./canvas-area";
import { RightPanel } from "./right-panel";
import { StatusBar } from "./status-bar";
import { CloseDialog } from "./close-dialog";

export function ImageStudioWorkspace() {
  const status = useStudioDoc((s) => s.status);
  const document = useStudioDoc((s) => s.document);
  const asset = useStudioDoc((s) => s.asset);
  const drafts = useStudioDoc((s) => s.drafts);
  const compare = useStudioDoc((s) => s.compare);
  const leftOpen = useStudioDoc((s) => s.leftOpen);
  const rightOpen = useStudioDoc((s) => s.rightOpen);
  const lastCommandError = useStudioDoc((s) => s.lastCommandError);
  const renderError = useStudioDoc((s) => s.renderError);
  const openFile = useStudioDoc((s) => s.openFile);

  /* ---- the preview render loop --------------------------------------
     lives in the store action (renderPreviewInto): re-renders on
     document revision, draft changes and compare flips; stale async
     results are discarded by sequence number inside the store. */
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderPreviewInto = useStudioDoc((s) => s.renderPreviewInto);

  useEffect(() => {
    const canvas = canvasRef.current;
    void renderPreviewInto(canvas);
  }, [renderPreviewInto, document, drafts, compare]);

  /* the worker dies with the session (tab close / document close) */
  useEffect(() => () => studioRenderer().dispose(), []);

  if (status === "intake") {
    return (
      <section
        id="image-studio-workspace"
        aria-label="Image Studio workspace"
        className="flex min-h-[480px] flex-1 flex-col justify-center rounded-2xl border border-border bg-background p-5 sm:p-6"
        data-testid="studio-workspace"
      >
        <div data-testid="studio-intake" className="space-y-2">
          <ImageDropZone
            onFiles={(files) => {
              const image = files.find((f) => f.type.startsWith("image/"));
              if (image) void openFile(image);
              else
                toast.error("That file isn't an image", {
                  description: "JPG, PNG, WebP, GIF, BMP and iPhone HEIC photos are supported.",
                });
            }}
          />
          <p className="flex items-start gap-1.5 text-[12px] leading-relaxed text-muted-foreground">
            <ImageOff className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Drop one photo and the whole workspace opens around it — nothing
            is uploaded, the picture is read straight into this tab, and
            closing the tab erases every trace.
          </p>
        </div>
      </section>
    );
  }

  if (status === "loading" || !document || !asset) {
    return (
      <section
        id="image-studio-workspace"
        aria-label="Image Studio workspace"
        className="grid min-h-[480px] flex-1 place-items-center gap-2 rounded-2xl border border-border bg-background p-14"
        data-testid="studio-workspace"
      >
        <Loader2 className="size-6 animate-spin text-primary" aria-hidden />
        <p className="text-[13px] font-semibold text-muted-foreground">
          Reading your photo from the workspace…
        </p>
      </section>
    );
  }

  return (
    <section
      id="image-studio-workspace"
      aria-label="Image Studio workspace"
      className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-background"
      data-testid="studio-workspace"
    >
      <StudioHeader />
      <ToolNavigation />
      <div className="flex min-h-[420px] flex-1 items-stretch border-t border-border" data-testid="studio-stage">
        {/* the canvas is the primary focus — it takes the remaining space */}
        <CanvasArea canvasRef={canvasRef} renderError={renderError} />
        {leftOpen && (
          <div className="hidden md:block w-64 shrink-0 border-l border-border" data-testid="studio-left-panel">
            <SettingsPanel />
          </div>
        )}
        {rightOpen && (
          <div className="hidden md:block w-72 shrink-0 border-l border-border" data-testid="studio-right-panel">
            <RightPanel />
          </div>
        )}
      </div>
      <StatusBar />
      {/* phones: the side panels stack below the canvas as full sections */}
      <div className="border-t border-border md:hidden" data-testid="studio-mobile-settings">
        <SettingsPanel />
      </div>
      <div className="border-t border-border md:hidden" data-testid="studio-mobile-layers">
        <RightPanel />
      </div>
      <CloseDialog />
      <p aria-live="polite" className="sr-only" data-testid="studio-live-region">
        {lastCommandError ?? ""}
      </p>
    </section>
  );
}
