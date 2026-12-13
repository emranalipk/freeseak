"use client";

/**
 * FreeSeak Image Studio — the application frame (v1.15.02, the
 * reference interface). The studio IS the page: its own header and
 * grouped tool strip are always on, the dark stage owns the rest of
 * the viewport, and the settings/layers panels are side columns on
 * desktop, slide-over sheets on phones.
 *
 *   app header (brand · doc chip · privacy chip · undo/redo · open/export)
 *   tool navigation (grouped pills from the registry)
 *   [ settings | DARK STAGE (framed photo, floating pill) | layers/history ]
 *
 * Intake shows the start-card centred on the same stage — no second
 * layout. The SEO article lives BELOW the app (out of the user's
 * vision — the owner's placement rule), rendered by the studio page.
 */

import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ImageDropZone } from "@/components/tools/image-drop";
import { useStudioDoc, studioRenderer } from "@/image-studio/document/document-store";
import { StudioHeader } from "./studio-header";
import { ToolNavigation } from "./tool-navigation";
import { SettingsPanel } from "./settings-panel";
import { CanvasArea } from "./canvas-area";
import { RightPanel } from "./right-panel";
import { CloseDialog } from "./close-dialog";

export function ImageStudioWorkspace() {
  const status = useStudioDoc((s) => s.status);
  const document = useStudioDoc((s) => s.document);
  const asset = useStudioDoc((s) => s.asset);
  const drafts = useStudioDoc((s) => s.drafts);
  const compare = useStudioDoc((s) => s.compare);
  const leftOpen = useStudioDoc((s) => s.leftOpen);
  const rightOpen = useStudioDoc((s) => s.rightOpen);
  const toggleLeft = useStudioDoc((s) => s.toggleLeft);
  const toggleRight = useStudioDoc((s) => s.toggleRight);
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

  /* phones start with both sheets closed — the stage is the screen */
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      if (useStudioDoc.getState().leftOpen) toggleLeft();
      if (useStudioDoc.getState().rightOpen) toggleRight();
    }
    // run once on mount
  }, []);

  const acceptFile = (files: File[]) => {
    const image = files.find((f) => f.type.startsWith("image/"));
    if (image) void openFile(image);
    else
      toast.error("That file isn't an image", {
        description: "JPG, PNG, WebP, GIF, BMP and iPhone HEIC photos are supported.",
      });
  };

  return (
    <section
      id="image-studio-workspace"
      aria-label="Image Studio"
      className="flex h-full flex-col overflow-hidden bg-background"
      data-testid="studio-workspace"
    >
      <StudioHeader />
      <ToolNavigation />
      <div className="relative flex min-h-0 flex-1 items-stretch" data-testid="studio-stage-row">
        {/* left settings column (desktop) / slide-over sheet (phones) */}
        {status === "ready" && leftOpen && (
          <aside
            aria-label="Tool settings"
            className="absolute inset-y-0 left-0 z-30 w-[88%] max-w-[340px] overflow-y-auto border-r border-border bg-card shadow-2xl lg:static lg:z-auto lg:w-[306px] lg:max-w-none lg:shrink-0 lg:shadow-none"
            data-testid="studio-left-panel"
          >
            <button
              type="button"
              onClick={toggleLeft}
              aria-label="Close settings"
              className="absolute right-2 top-2 grid size-8 place-items-center rounded-lg text-muted-foreground hover:text-foreground lg:hidden"
            >
              ×
            </button>
            <SettingsPanel />
          </aside>
        )}

        {/* the dark stage — intake card, loading state or the framed photo */}
        {status === "intake" ? (
          <div className="relative min-w-0 flex-1" data-testid="studio-intake">
            <StartCard onFiles={acceptFile} />
          </div>
        ) : status === "loading" || !document || !asset ? (
          <div className="grid min-w-0 flex-1 place-items-center" style={{ background: "#0E1626" }} data-testid="studio-loading">
            <div className="text-center">
              <Loader2 className="mx-auto size-6 animate-spin text-primary" aria-hidden />
              <p className="mt-2 text-[13px] font-semibold text-slate-300">Reading your photo…</p>
            </div>
          </div>
        ) : (
          <CanvasArea canvasRef={canvasRef} renderError={renderError} />
        )}

        {/* right layers/history column (desktop) / slide-over sheet (phones) */}
        {status === "ready" && rightOpen && (
          <aside
            aria-label="Layers and history"
            className="absolute inset-y-0 right-0 z-30 flex w-[88%] max-w-[340px] flex-col overflow-y-auto border-l border-border bg-card shadow-2xl lg:static lg:z-auto lg:w-[294px] lg:max-w-none lg:shrink-0 lg:shadow-none"
            data-testid="studio-right-panel"
          >
            <button
              type="button"
              onClick={toggleRight}
              aria-label="Close layers"
              className="absolute right-2 top-2 z-10 grid size-8 place-items-center rounded-lg text-muted-foreground hover:text-foreground lg:hidden"
            >
              ×
            </button>
            <RightPanel />
          </aside>
        )}
      </div>
      <CloseDialog />
      <p aria-live="polite" className="sr-only" data-testid="studio-live-region">
        {lastCommandError ?? ""}
      </p>
    </section>
  );
}

/**
 * the intake card on the dark stage (the reference's start state):
 * serif headline, the drop/browse/paste surface, three honest feature
 * rows and the format footnote. Drop anywhere on the stage works too —
 * the stage itself is a drop target.
 */
function StartCard({ onFiles }: { onFiles: (_files: File[]) => void }) {
  return (
    <div
      className="absolute inset-0 grid place-items-center overflow-y-auto p-5"
      style={{
        background:
          "radial-gradient(900px 520px at 50% 38%, rgba(34,106,229,0.14), transparent 65%), radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1px), #0E1626",
        backgroundSize: "auto, 26px 26px, auto",
      }}
      data-testid="studio-start-state"
    >
      <div className="my-auto w-full max-w-[640px] rounded-[22px] bg-card px-6 py-8 text-center shadow-[0_30px_80px_rgba(2,6,16,0.55)] sm:px-8">
        <p className="font-mono text-[9.5px] uppercase tracking-[0.22em] text-primary">
          Free forever · Runs on your device
        </p>
        <h2 className="mt-3 font-serif text-[clamp(26px,5.5vw,38px)] font-semibold leading-[1.08] text-foreground">
          Your photo studio,
          <br />
          <em className="text-primary">without the upload.</em>
        </h2>
        <p className="mx-auto mt-2.5 max-w-[440px] text-[13px] leading-relaxed text-muted-foreground">
          Enhance, retouch, redact, compose and export — eleven tools around one
          document, all processed in this tab. Nothing is ever uploaded.
        </p>

        <div className="mt-5 text-left">
          <ImageDropZone onFiles={onFiles} />
        </div>

        <div className="mt-5 grid gap-2.5 text-left sm:grid-cols-3">
          <div className="rounded-[13px] border border-border bg-secondary px-3.5 py-3">
            <b className="block text-[12.5px] text-foreground">Drop or paste</b>
            <span className="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
              Drag a photo anywhere on this stage, or press Ctrl+V after copying one.
            </span>
          </div>
          <div className="rounded-[13px] border border-border bg-secondary px-3.5 py-3">
            <b className="block text-[12.5px] text-foreground">Real tools</b>
            <span className="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
              Curves, clone stamp, redaction, social presets — classic editing, honestly named.
            </span>
          </div>
          <div className="rounded-[13px] border border-border bg-secondary px-3.5 py-3">
            <b className="block text-[12.5px] text-foreground">Jobs done</b>
            <span className="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
              Passport sheets, exact-KB compression, clean-metadata exports, batch zip runs.
            </span>
          </div>
        </div>

        <p className="mt-5 font-mono text-[9.5px] uppercase leading-[1.9] tracking-[0.12em] text-muted-foreground">
          JPG · PNG · WebP · GIF · BMP · AVIF in — iPhone HEIC opens directly
        </p>
      </div>
    </div>
  );
}
