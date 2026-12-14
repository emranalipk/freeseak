"use client";

/**
 * FreeSeak Image Studio — the application frame (v1.16.01, the
 * interface specification "Interface.docx": Top Tabs, Left Panel and
 * Right Panel).
 *
 * The five areas of the specification's §1, one workspace, one document:
 *
 *   top header (identity, file ops, document info, global controls)
 *   top tabs (the functional areas: Home, Edit, Transform, …)
 *   [ tool navigation | DARK STAGE (framed photo) | tool settings ]
 *   bottom status bar (dimensions, zoom, tool, processing, memory)
 *
 * The left panel helps the person choose WHAT to do; the right panel
 * controls HOW. Switching a tab changes the left panel's contents —
 * never the document, never the edits (the specification's core rule;
 * the store's design enforces it: tabs are UI state only).
 *
 * RESPONSIVE (§9): desktop keeps both panels as resizable columns; a
 * tablet collapses them; a phone turns the left panel into a drawer and
 * the right panel into a bottom sheet, the stage stays the focus.
 *
 * WORKSPACE MEMORY (§8): the layout (panels, widths, favourites, recent
 * tools, the last tab) persists between sessions through
 * workspace-prefs — the ONLY storage the studio touches; the document,
 * its history and every photo stay in-tab and unrecorded, as always.
 *
 * Intake shows the start-card centred on the same stage — no second
 * layout. The SEO article lives BELOW the app (out of the user's
 * vision — the owner's placement rule), rendered by the studio page.
 */

import { useEffect, useRef } from "react";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { ImageDropZone } from "@/components/tools/image-drop";
import { previewEdgeForZoom, suspendStudioSession, useStudioDoc } from "@/image-studio/document/document-store";
import { StudioHeader } from "./studio-header";
import { TopTabs } from "./top-tabs";
import { LeftPanel } from "./left-panel";
import { RightPanel } from "./right-panel";
import { CanvasArea } from "./canvas-area";
import { StatusBar } from "./status-bar";
import { CloseDialog } from "./close-dialog";
import { NewDocumentDialog, SaveAsDialog } from "./studio-dialogs";
import { loadWorkspacePrefs, saveWorkspacePrefs } from "./workspace-prefs";
import { HelpCenter } from "./help/help-center";
import { WelcomeDialog } from "./help/welcome-dialog";
import { TourController } from "./help/tour-controller";
import { TipOfTheDay } from "./help/tips";
import { articleForNotice } from "./help/error-help";

export function ImageStudioWorkspace() {
  const status = useStudioDoc((s) => s.status);
  const document = useStudioDoc((s) => s.document);
  const asset = useStudioDoc((s) => s.asset);
  const drafts = useStudioDoc((s) => s.drafts);
  const compare = useStudioDoc((s) => s.compare);
  const zoom = useStudioDoc((s) => s.zoom);
  const leftOpen = useStudioDoc((s) => s.leftOpen);
  const rightOpen = useStudioDoc((s) => s.rightOpen);
  const leftWidth = useStudioDoc((s) => s.leftWidth);
  const rightWidth = useStudioDoc((s) => s.rightWidth);
  const resetWorkspaceLayout = useStudioDoc((s) => s.resetWorkspaceLayout);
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

  /* ---- the workspace layout memory (§8) + the guidance memory --------
     hydrate once on mount, persist on every change. This is the only
     place the studio reads or writes browser storage. */
  useEffect(() => {
    const prefs = loadWorkspacePrefs();
    useStudioDoc.setState({
      leftOpen: prefs.leftOpen,
      rightOpen: prefs.rightOpen,
      leftWidth: prefs.leftWidth,
      rightWidth: prefs.rightWidth,
      favouriteToolIds: prefs.favouriteToolIds,
      recentToolIds: prefs.recentToolIds,
      activeTab: prefs.activeTab,
      guidanceLevel: prefs.guidanceLevel,
      helpPreferences: prefs.helpPreferences,
      onboarding: prefs.onboarding,
    });
    /* phones start with both sheets closed — the stage is the screen */
    if (window.innerWidth < 1024) {
      const st = useStudioDoc.getState();
      if (st.leftOpen) st.toggleLeft();
      if (st.rightOpen) st.toggleRight();
    }
    /* the first-time welcome (the HELP spec's §3): once, ever — the
       onboarding facts say when; replayable from the Help Center */
    if (!prefs.onboarding.welcomeDone) {
      useStudioDoc.setState({ welcomeOpen: true });
    }
    const save = (s: ReturnType<typeof useStudioDoc.getState>) => {
      saveWorkspacePrefs({
        leftOpen: s.leftOpen,
        rightOpen: s.rightOpen,
        leftWidth: s.leftWidth,
        rightWidth: s.rightWidth,
        favouriteToolIds: s.favouriteToolIds,
        recentToolIds: s.recentToolIds,
        activeTab: s.activeTab,
        guidanceLevel: s.guidanceLevel,
        helpPreferences: s.helpPreferences,
        onboarding: s.onboarding,
      });
    };
    useStudioDoc.subscribe(save);
    return () => undefined;
  }, []);

  /* leaving the studio: stop what feeds the stage and free the preview's
     memory. The document itself stays — coming straight back resumes. */
  useEffect(() => () => suspendStudioSession(), []);

  /* the store's notices (an open that failed, an export's result) reach
     the person twice: visible and announced. An error whose cause the
     help system KNOWS gets a "Get help" action that lands on the real
     explanation (the HELP spec's §10.4) — an unknown error simply has
     no button, never an invented cause. */
  useEffect(() => {
    if (!notice) return;
    if (notice.kind === "success") toast.success("Export ready", { description: notice.text });
    else if (notice.kind === "info") toast.message(notice.text);
    else {
      const article = articleForNotice(notice);
      toast.error(notice.text, {
        ...(article
          ? {
              action: {
                label: "Get help",
                onClick: () => useStudioDoc.getState().openHelpCenter(article),
              },
            }
          : {}),
      });
    }
  }, [notice]);

  /* keyboard: Undo / Redo / fit / 100% (Ctrl or ⌘). Never inside a field. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const inField = Boolean(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable));
      /* F1 opens the Help Center from anywhere (the HELP spec's §12.6) */
      if (e.key === "F1") {
        e.preventDefault();
        useStudioDoc.getState().openHelpCenter();
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || e.altKey || inField) return;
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
      <TopTabs />
      <div className="relative flex min-h-0 flex-1 items-stretch" data-testid="studio-stage-row">
        {/* the LEFT PANEL: tool navigation (desktop column / phone drawer) */}
        {leftOpen && (
          <>
            <aside
              aria-label="Tools"
              className="absolute inset-y-0 left-0 z-30 w-[88%] max-w-[340px] overflow-y-auto border-r border-border bg-card shadow-2xl lg:static lg:z-auto lg:w-[var(--panel-left)] lg:max-w-none lg:shrink-0 lg:overflow-hidden lg:shadow-none"
              style={{ "--panel-left": `${leftWidth}px` } as React.CSSProperties}
              data-testid="studio-left-panel"
            >
              <button
                type="button"
                onClick={toggleLeft}
                aria-label="Close the tools panel"
                className="absolute right-2 top-2 z-10 grid size-8 place-items-center rounded-lg text-muted-foreground hover:text-foreground lg:hidden"
              >
                ×
              </button>
              <LeftPanel />
            </aside>
            {/* the desktop resize handle — dragging never interrupts an
                operation (it only changes this column's width) */}
            <div
              className="absolute inset-y-0 z-30 hidden w-1 cursor-col-resize bg-transparent transition hover:bg-primary/30 lg:block"
              aria-hidden
              onPointerDown={(e) => startPanelResize(e, "left", leftWidth)}
              data-testid="studio-left-resizer"
              style={{ left: `${leftWidth - 2}px` }}
            />
          </>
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

        {/* the RIGHT PANEL: the selected tool's settings (desktop column /
            phone bottom sheet) */}
        {rightOpen && (
          <>
            {/* the desktop resize handle on the panel's left edge */}
            <div
              className="absolute inset-y-0 z-30 hidden w-1 cursor-col-resize bg-transparent transition hover:bg-primary/30 lg:block"
              aria-hidden
              onPointerDown={(e) => startPanelResize(e, "right", rightWidth)}
              data-testid="studio-right-resizer"
              style={{ right: `${rightWidth - 2}px` }}
            />
            <aside
              aria-label="Tool settings"
              className="absolute inset-x-0 bottom-0 z-30 max-h-[76%] overflow-y-auto rounded-t-[20px] border-t border-border bg-card shadow-[0_-18px_50px_rgba(2,6,16,0.5)] lg:static lg:inset-auto lg:max-h-none lg:w-[var(--panel-right)] lg:shrink-0 lg:overflow-hidden lg:rounded-none lg:border-l lg:border-t-0 lg:shadow-none"
              style={{ "--panel-right": `${rightWidth}px` } as React.CSSProperties}
              data-testid="studio-right-panel"
            >
              <button
                type="button"
                onClick={toggleRight}
                aria-label="Close the settings panel"
                className="absolute right-2 top-2 z-10 grid size-8 place-items-center rounded-lg text-muted-foreground hover:text-foreground lg:hidden"
              >
                ×
              </button>
              <div className="mx-auto h-1 w-10 rounded-full bg-border lg:hidden" aria-hidden />
              <RightPanel />
            </aside>
          </>
        )}
      </div>
      <StatusBar />
      <div className="flex flex-none items-center justify-end gap-2 border-t border-border bg-card px-3 pb-1 pt-1 lg:hidden" data-testid="studio-mobile-bar">
        <button
          type="button"
          onClick={toggleLeft}
          aria-pressed={leftOpen}
          className="rounded-[10px] border border-border bg-secondary px-3 py-1.5 text-[11.5px] font-semibold text-foreground/80"
        >
          Tools
        </button>
        <button
          type="button"
          onClick={resetWorkspaceLayout}
          className="rounded-[10px] border border-border bg-secondary px-3 py-1.5 text-[11.5px] font-semibold text-foreground/80"
        >
          Reset layout
        </button>
        <button
          type="button"
          onClick={toggleRight}
          aria-pressed={rightOpen}
          className="rounded-[10px] border border-border bg-secondary px-3 py-1.5 text-[11.5px] font-semibold text-foreground/80"
        >
          Settings
        </button>
      </div>
      <CloseDialog />
      <NewDocumentDialog />
      <SaveAsDialog />
      {/* the Help & Guidance system (the HELP spec's §2): a separate
          support subsystem, reachable from anywhere, never a tab */}
      <HelpCenter />
      <WelcomeDialog />
      <TourController />
      <TipOfTheDay />
      <p aria-live="polite" className="sr-only" data-testid="studio-live-region">
        {lastCommandError ?? notice?.text ?? ""}
      </p>
    </section>
  );
}

/* the panel resize: a plain pointer drag on the 1px strip — the width
   is written to the store, the canvas reflows, and nothing about the
   document or any running job changes (the specification's §10 rule) */
function startPanelResize(e: React.PointerEvent, side: "left" | "right", baseWidth: number) {
  const startX = e.clientX;
  const set = (ev: PointerEvent) => {
    const delta = side === "left" ? ev.clientX - startX : startX - ev.clientX;
    useStudioDoc.getState().setPanelWidth(side, baseWidth + delta);
  };
  const finish = () => {
    window.removeEventListener("pointermove", set);
    window.removeEventListener("pointerup", finish);
  };
  window.addEventListener("pointermove", set);
  window.addEventListener("pointerup", finish);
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
          Eleven tools around one document — pick a tab, pick a tool, adjust on the right. Every
          edit is a reversible layer, all processed in this tab. Nothing is ever uploaded.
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
