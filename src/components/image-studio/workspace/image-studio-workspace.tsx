"use client";

/**
 * FreeSeak Image Studio — the application frame (v1.15.02, the reference
 * interface). The studio IS the page: its own header and grouped tool
 * strip are always on, the dark stage owns the rest of the viewport, and
 * the settings/layers panels are side columns on desktop, slide-over
 * sheets on phones.
 *
 *   app header (brand · doc chip · privacy chip · undo/redo · open/export)
 *   tool navigation (grouped pills from the registry)
 *   [ settings | DARK STAGE (framed photo, floating pill) | layers/history ]
 *
 * Intake shows the start-card centred on the same stage — no second
 * layout. The SEO article lives BELOW the app (out of the user's
 * vision — the owner's placement rule), rendered by the studio page.
 *
 * v1.16.0 (reliability plan): the frame owns the session's LIFETIME. An
 * open can be cancelled, the store's notices reach the person as a
 * toast AND the live region, a failed open is explained on the intake
 * card it happened from, and leaving the studio suspends the stage
 * (jobs cancelled, pixels released) without destroying the document.
 */

import { useEffect, useRef } from "react";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { ImageDropZone } from "@/components/tools/image-drop";
import { previewEdgeForZoom, suspendStudioSession, useStudioDoc } from "@/image-studio/document/document-store";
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
  const zoom = useStudioDoc((s) => s.zoom);
  const leftOpen = useStudioDoc((s) => s.leftOpen);
  const rightOpen = useStudioDoc((s) => s.rightOpen);
  const toggleLeft = useStudioDoc((s) => s.toggleLeft);
  const toggleRight = useStudioDoc((s) => s.toggleRight);
  const lastCommandError = useStudioDoc((s) => s.lastCommandError);
  const renderError = useStudioDoc((s) => s.renderError);
  const notice = useStudioDoc((s) => s.notice);
  const openFile = useStudioDoc((s) => s.openFile);
  const cancelOpen = useStudioDoc((s) => s.cancelOpen);

  /* ---- the preview render loop --------------------------------------
     lives in the store action (renderPreviewInto): re-renders on
     document revision, draft changes, compare flips and zoom tier; it is
     a job — a newer preview cancels the older one, and a result is
     painted only while its job is still current. */
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderPreviewInto = useStudioDoc((s) => s.renderPreviewInto);
  /* a zoomed-in view asks for a sharper preview edge */
  const zoomEdge = previewEdgeForZoom(zoom);

  useEffect(() => {
    void renderPreviewInto(canvasRef.current, { maxEdge: zoomEdge });
  }, [renderPreviewInto, document, drafts, compare, zoomEdge]);

  /* leaving the studio: stop what feeds the stage and free the preview's
     memory. The document itself stays — coming straight back resumes. */
  useEffect(() => () => suspendStudioSession(), []);

  /* the store's notices (an open that failed, an export's result) reach
     the person twice: visible and announced */
  useEffect(() => {
    if (!notice) return;
    if (notice.kind === "success") toast.success("Export ready", { description: notice.text });
    else if (notice.kind === "info") toast.message(notice.text);
    else toast.error(notice.text);
  }, [notice]);

  /* keyboard: Undo / Redo / fit / 100% (Ctrl or ⌘). Never inside a field. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      const st = useStudioDoc.getState();
      const key = e.key.toLowerCase();
      if (key === "z") {
        if (!st.document) return;
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
      } else if (key === "y") {
        if (!st.document) return;
        e.preventDefault();
        st.redo();
      } else if (key === "0") {
        e.preventDefault();
        st.setZoom({ mode: "fit" });
      } else if (key === "1") {
        e.preventDefault();
        st.setZoom({ mode: "pct", pct: 100 });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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

  /* a failed open explains itself where it happened: on the intake card
     when nothing is open, as a toast over the current photo otherwise */
  const intakeError = status === "intake" && notice?.kind === "error" ? notice.text : null;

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
            <StartCard onFiles={acceptFile} error={intakeError} />
          </div>
        ) : status === "loading" || !document || !asset ? (
          <div className="grid min-w-0 flex-1 place-items-center" style={{ background: "#0E1626" }} data-testid="studio-loading">
            <div className="text-center">
              <Loader2 className="mx-auto size-6 animate-spin text-primary" aria-hidden />
              <p className="mt-2 text-[13px] font-semibold text-slate-300">Reading your photo…</p>
              <button
                type="button"
                onClick={cancelOpen}
                className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-[11px] border border-white/20 px-3 text-[13px] font-semibold text-slate-200 transition hover:bg-white/10"
                data-testid="studio-loading-cancel"
              >
                <X className="size-3.5" aria-hidden />
                Cancel
              </button>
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
        {lastCommandError ?? notice?.text ?? ""}
      </p>
    </section>
  );
}

/**
 * the intake card on the dark stage (the reference's start state):
 * serif headline, the drop/browse/paste surface, three honest feature
 * rows and the format footnote. A photo that failed to open is
 * explained right above the drop surface.
 */
function StartCard({ onFiles, error }: { onFiles: (_files: File[]) => void; error: string | null }) {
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

        {error && (
          <p
            className="mx-auto mt-4 max-w-[440px] rounded-[13px] border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-left text-[12.5px] leading-relaxed text-foreground"
            role="alert"
            data-testid="studio-open-error"
          >
            {error}
          </p>
        )}

        <div className="mt-5 text-left">
          <ImageDropZone onFiles={onFiles} />
        </div>

        <div className="mt-5 grid gap-2.5 text-left sm:grid-cols-3">
          <div className="rounded-[13px] border border-border bg-secondary px-3.5 py-3">
            <b className="block text-[12.5px] text-foreground">Drop or paste</b>
            <span className="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
              Drag a photo onto this card, or press Ctrl+V after copying one.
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
