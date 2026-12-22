"use client";

/**
 * FreeSeak — the single-tool image stage (v1.16.12b).
 *
 * One shared host that runs ONE image tool standalone on /tools/<id>:
 * upload/drop → preview canvas → the tool's own settings panel →
 * export. It reuses the central engine unchanged — the document store,
 * the render engine's preview loop, the tool settings panels and the
 * export manager are the very same modules the workspace used; this
 * host only replaces the workspace SHELL: no tool switcher, no layers
 * panel, no project files, no tours — and no studio branding anywhere.
 *
 * UNIFORM UI (owner requirement): every tool gets the SAME frame —
 * tool bar with Download pinned, dark stage with the same start card,
 * canvas centre, right settings panel, status bar, mobile Adjust ·
 * Download bar. Only the panel contents differ per tool.
 *
 * FIT TO SCREEN (owner requirement): on desktop the whole tool
 * occupies the visible viewport below the site header — the frame's
 * height is measured from the real viewport (window.innerHeight minus
 * the frame's own document offset, via ResizeObserver + resize
 * listener; never a hard-coded resolution). The settings panel
 * scrolls INTERNALLY (thin scrollbar) while the tool bar, Download
 * and status bar stay pinned; the canvas scales to the remaining
 * space. The SEO reading content sits BELOW the frame, reached by
 * scrolling like any page. On mobile the frame is natural height —
 * canvas first, settings in the bottom sheet, Download at the thumb.
 *
 * Deep links keep working: the doors' query contract
 * (?preset=<id>&<key>=<value>, and the type-A ?kb=50 style) is applied
 * through the ordinary store paths on arrival, exactly as it arrived
 * before — only now it lands on the tool's own page. The feature gates
 * keep their meaning, and the owner's private preview (?open=<key>)
 * unlocks a gated tool the same way it unlocked the workspace.
 */

import { useEffect, useRef, useState } from "react";
import { CircleHelp, Download, ImagePlus, Loader2, Redo2, SlidersHorizontal, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { ImageDropZone } from "@/components/tools/image-drop";
import {
  previewEdgeForZoom,
  suspendStudioSession,
  useStudioDoc,
} from "@/image-studio/document/document-store";
import { CanvasArea } from "@/components/image-studio/workspace/canvas-area";
import { useSelectionStore } from "@/image-studio/selection/selection-store";
import { RightPanel } from "@/components/image-studio/workspace/right-panel";
import { StatusBar } from "@/components/image-studio/workspace/status-bar";
import { CompareToggle } from "@/components/image-studio/workspace/compare-toggle";
import { imageToolById } from "@/image-studio/registry/tool-registry";
import { applyJobToStudio } from "@/image-studio/doors/apply-door";
import { StudioCoreProvider } from "@/image-studio/core/bridge";
import { recordDoorEvent } from "@/lib/door-events";
import { useFileHandoff } from "@/lib/file-handoff";
import { ToolErrorBoundary } from "@/components/image-studio/standalone/tool-error-boundary";
import { gateAllows, isOwnerKey, ownerQueryAction, searchWithoutOwnerParam, studioToolGate } from "@/lib/feature-gates";
import { useOwnerMode, readStoredOwnerFlag, writeStoredOwnerFlag, clearStoredOwnerFlag } from "@/image-studio/ui/owner-mode";
import { useCapability } from "@/image-studio/ui/capability";
import { useBatchSession } from "@/components/image-studio/workspace/tools/batch-session";
import { BatchStage } from "@/components/image-studio/workspace/tools/batch-stage";
import { CompressLive } from "@/components/image-studio/workspace/tools/compress-live";
import { ResizeLive } from "@/components/image-studio/workspace/tools/resize-live";

export interface StandaloneHostProps {
  /** the image-tool registry id this page runs (e.g. "compress-image") */
  toolId: string;
}

export function StandaloneImageToolHost({ toolId }: StandaloneHostProps) {
  const tool = imageToolById(toolId);

  const status = useStudioDoc((s) => s.status);
  const document = useStudioDoc((s) => s.document);
  const asset = useStudioDoc((s) => s.asset);
  const compare = useStudioDoc((s) => s.compare);
  const zoom = useStudioDoc((s) => s.zoom);
  const rightOpen = useStudioDoc((s) => s.rightOpen);
  const rightSheetExpanded = useStudioDoc((s) => s.rightSheetExpanded);
  const setRightSheetExpanded = useStudioDoc((s) => s.setRightSheetExpanded);
  const toggleRight = useStudioDoc((s) => s.toggleRight);
  const drafts = useStudioDoc((s) => s.drafts);
  const openFile = useStudioDoc((s) => s.openFile);
  const cancelOpen = useStudioDoc((s) => s.cancelOpen);
  const exportDocument = useStudioDoc((s) => s.exportDocument);
  const cancelExport = useStudioDoc((s) => s.cancelExport);
  const exporting = useStudioDoc((s) => s.exporting);
  const lastCommandError = useStudioDoc((s) => s.lastCommandError);
  const unexported = useStudioDoc((s) => s.unexported);
  /* the batch stage previews the queue's selected image (Part 1B) */
  const batchCount = useBatchSession((s) => (toolId === "batch-image" ? s.entries.length : 0));
  const draftsPending = useStudioDoc((s) => s.draftsPending);
  const closeDocument = useStudioDoc((s) => s.closeDocument);
  const historyDepth = useStudioDoc((s) => s.historyDepth);
  const undo = useStudioDoc((s) => s.undo);
  const redo = useStudioDoc((s) => s.redo);
  const renderError = useStudioDoc((s) => s.renderError);
  const notice = useStudioDoc((s) => s.notice);

  /* the preview render loop — the store's own job machinery, exactly
     as the workspace ran it (preview = export, never a separate path) */
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderPreviewInto = useStudioDoc((s) => s.renderPreviewInto);
  const zoomEdge = previewEdgeForZoom(zoom);

  /* ---- mount: owner preview resolution, the tool lock, the arrival ---- */
  const ownerResolved = useOwnerMode((s) => s.resolved);
  const ownerUnlockedFlag = useOwnerMode((s) => s.unlocked);
  const locked = ownerResolved && !gateAllows(studioToolGate(toolId), ownerUnlockedFlag);
  const cap = useCapability();
  const mobile = cap.mobileShell;
  const arrivalRan = useRef(false);

  /* the tool lock happens at FIRST RENDER, not in an effect: the settings
     panel must show THIS tool from the very first paint — and the SSR pass
     must render it too — never a flash of the workspace default */
  useState(() => {
    useStudioDoc.getState().selectTool(toolId);
  });

  useEffect(() => {
    /* the owner's private preview (?open=<key> + stored flag), resolved
       before anything gate-dependent renders — the workspace bootstrap's
       contract, kept verbatim */
    void (async () => {
      const owner = useOwnerMode.getState();
      const stored = readStoredOwnerFlag();
      if (stored) owner.unlock();
      const action = ownerQueryAction(window.location.search);
      if (action === "off") {
        clearStoredOwnerFlag();
        owner.lock();
      } else if (action === "attempt") {
        const candidate = new URLSearchParams(window.location.search).get("open");
        if (await isOwnerKey(candidate)) {
          writeStoredOwnerFlag();
          owner.unlock();
        } else {
          owner.lock();
        }
      } else if (!stored) {
        owner.lock();
      }
      const cleaned = searchWithoutOwnerParam(window.location.search);
      if (cleaned !== window.location.search && typeof window.history.replaceState === "function") {
        window.history.replaceState(null, "", window.location.pathname + cleaned + window.location.hash);
      }
    })();
  }, []);

  useEffect(() => {
    if (!ownerResolved) return;
    /* this page IS the tool: lock the selection on every mount */
    useStudioDoc.getState().selectTool(toolId);
    /* the session rule (v1.16.13b): a photo belongs to the tool that
       opened it. Arriving here with ANOTHER tool's image open starts
       clean — unless an explicit hand-off targets this tool (the
       homepage's drop router, or the panel's "open in" action), which
       is the only carry-over path. */
    const handoff = useFileHandoff.getState();
    const handed = handoff.takeFor(toolId);
    if (handed) {
      void openFile(handed);
    } else {
      const st = useStudioDoc.getState();
      if (st.document && st.openedByToolId !== toolId) st.closeDocument();
    }
    /* the doors' deep-link contract, applied to THIS page's params:
       /tools/<id>?preset=…&key=value and the type-A ?kb=50 style */
    if (arrivalRan.current) return;
    arrivalRan.current = true;
    const sp = new URLSearchParams(window.location.search);
    const preset = sp.get("preset");
    const params: Record<string, string> = {};
    for (const [k, v] of sp.entries()) {
      if (k !== "preset" && k !== "open" && v !== "") params[k] = v;
    }
    if (!preset && Object.keys(params).length === 0) return;
    const result = applyJobToStudio({
      doorId: `standalone:${toolId}`,
      title: tool?.name ?? toolId,
      toolId,
      presetId: preset,
      params,
    });
    if (!result.ok) {
      toast.message(
        result.reason === "preset"
          ? "That link's preset isn't available — the tool opened with its standard settings."
          : result.reason === "gate"
            ? "That feature is still in the workshop — what's ready today is on the page."
            : "That link's settings weren't recognised — the tool opened with its standard settings.",
      );
    }
  }, [ownerResolved, toolId, tool?.name]);

  /* the selection's revision is part of the loop: a committed selection
     re-scopes every effect, so the preview must re-render (the cache is
     already dropped by the store's subscription — this fires the render) */
  const selectionRevision = useSelectionStore((s) => s.revision);
  useEffect(() => {
    void renderPreviewInto(canvasRef.current, { maxEdge: zoomEdge });
  }, [renderPreviewInto, document, drafts, compare, zoomEdge, selectionRevision]);

  /* ---- FIT TO SCREEN: measure the real viewport, never a fixed size ----
     the frame's height = viewport height − the frame's own document
     offset (which is the site header's height, wherever it wraps).
     Desktop only; mobile keeps a natural height with the canvas first. */
  const rootRef = useRef<HTMLDivElement | null>(null);
  const openNewRef = useRef<HTMLInputElement | null>(null);
  const [fitHeight, setFitHeight] = useState<number | null>(null);
  const [shortScreen, setShortScreen] = useState(false);
  useEffect(() => {
    const measure = () => {
      const el = rootRef.current;
      if (!el || typeof window === "undefined") return;
      const wide = window.innerWidth >= 1024;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      setShortScreen(vh < 760);
      if (!wide) {
        setFitHeight(null);
        return;
      }
      const top = el.getBoundingClientRect().top + window.scrollY;
      setFitHeight(Math.max(420, Math.round(vh - top)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (rootRef.current) ro.observe(rootRef.current);
    ro.observe(window.document.body);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, []);

  /* Before/After opens BY DEFAULT with every photo (Part 3.3) — the
     ORIGINAL|CURRENT split view with its draggable divider, except on
     the Converter (no picture preview). The "Compare original" toggle
     stays a manual bypass; defaulting THAT on would blank the preview
     (the audit's finding: the render request strips every layer when
     compare is on, so sliders looked like they did nothing). */
  const docId = document?.id;
  useEffect(() => {
    if (!docId) return;
    if (toolId !== "convert-image" && !useStudioDoc.getState().viewOptions.splitView) {
      useStudioDoc.getState().setViewOption("splitView", true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId]);

  /* leaving the page: stop what feeds the stage and free the preview's
     memory. The document itself stays — coming straight back resumes. */
  useEffect(() => () => suspendStudioSession(), []);

  /* ---- the door funnel (the measurement that already existed) -------- */
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("tool") || sp.get("preset") || sp.get("kb")) {
      recordDoorEvent(`${window.location.pathname}${window.location.search}`, 0);
    }
    const unsub = useStudioDoc.subscribe((s, prev) => {
      if (s.job && s.job !== prev.job) recordDoorEvent(`/tools/${s.job.toolId}`, 1);
      if (s.notice?.kind === "success" && s.notice !== prev.notice && s.job) {
        recordDoorEvent(`/tools/${s.job.toolId}`, 2);
      }
    });
    return unsub;
  }, []);

  /* the store's notices reach the person as toasts (no help-system
     action here — the standalone page keeps the explanation in its
     catalogue copy instead) */
  useEffect(() => {
    if (!notice) return;
    if (notice.kind === "success") toast.success("Export ready", { description: notice.text });
    else if (notice.kind === "info") toast.message(notice.text);
    else toast.error(notice.text);
  }, [notice]);

  /* the browser-level unsaved-work guard, same honest rule as before */
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      const st = useStudioDoc.getState();
      if (!st.document || !(st.unexported || st.draftsPending)) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, []);

  /* keyboard: Undo / Redo / fit / 100% (Ctrl or ⌘). Never inside a field. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const inField = Boolean(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable));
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

  /* phones start with the settings sheet closed — the picture is the screen */
  useEffect(() => {
    if (window.innerWidth < 1024 && useStudioDoc.getState().rightOpen) {
      useStudioDoc.getState().toggleRight();
    }
  }, []);

  const acceptFile = (files: File[]) => {
    const image = files.find((f) => f.type.startsWith("image/"));
    if (image) void openFile(image);
    else
      toast.error("That file isn't an image", {
        description: "JPG, PNG, WebP, GIF, BMP and iPhone HEIC photos are supported.",
      });
  };

  if (!tool) {
    return (
      <section className="mx-auto max-w-[880px] px-4 py-10" data-testid="standalone-unknown">
        <p className="text-[13.5px] text-muted-foreground">This tool is not available right now.</p>
      </section>
    );
  }

  if (locked) {
    return (
      <section className="mx-auto max-w-[880px] px-4 py-10" data-testid="standalone-gated">
        <div className="rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
          <h2 className="font-display text-[18px] font-bold text-foreground">{tool.name} is still in the workshop</h2>
          <p className="mx-auto mt-2 max-w-[520px] text-[13px] leading-relaxed text-muted-foreground">
            This tool is being finished right now — it opens here the day it passes its audit.
          </p>
        </div>
      </section>
    );
  }

  const intakeError = status === "intake" && notice?.kind === "error" ? notice.text : null;

  /* the image session actions (v1.16.13b): unsaved edits ask first */
  const hasUnsaved = Boolean(document) && (unexported || draftsPending);
  const requestCloseSession = () => {
    if (hasUnsaved && !window.confirm("Close this image? The edits you haven't downloaded will be lost.")) return;
    closeDocument();
  };
  const requestOpenNew = (file: File) => {
    if (hasUnsaved && !window.confirm("Replace this image? The edits you haven't downloaded will be lost.")) return;
    void openFile(file);
  };

  return (
    <StudioCoreProvider>
      <ToolErrorBoundary toolName={tool.name}>
        <section
          ref={rootRef}
          className={`flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm ${
            fitHeight === null ? "min-h-[440px]" : ""
          }`}
          style={fitHeight !== null ? { height: `${fitHeight}px` } : undefined}
          aria-label={`${tool.name} tool`}
          data-testid="standalone-tool"
          data-tool={toolId}
          data-short={shortScreen ? "true" : undefined}
        >
          {/* the tool bar: name + privacy truth on the left, Download pinned
              on the right — visible no matter how far the panel scrolls */}
          <div
            className={`flex flex-none items-center gap-2 border-b border-border px-3 sm:px-4 ${
              shortScreen ? "py-1.5" : "py-2"
            }`}
            data-testid="standalone-toolbar"
          >
            <span className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-primary">{tool.panel}</span>
            <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-foreground">{tool.name}</span>
            {/* the image session: close this image / open a new one — visible
                whenever a photo is open (v1.16.13b) */}
            {document && (
              <>
                <input
                  ref={openNewRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) requestOpenNew(file);
                    e.target.value = "";
                  }}
                  data-testid="standalone-open-new-input"
                />
                <button
                  type="button"
                  onClick={() => openNewRef.current?.click()}
                  aria-label="Open a new image"
                  title="Open a new image"
                  className="inline-flex size-9 items-center justify-center rounded-[11px] text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                  data-testid="standalone-open-new"
                >
                  <ImagePlus className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={requestCloseSession}
                  aria-label="Close this image"
                  title="Close this image"
                  className="inline-flex size-9 items-center justify-center rounded-[11px] text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                  data-testid="standalone-close-image"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </>
            )}
            {/* history: the last adjustments step back and forward —
                disabled honestly when there is nothing to reach */}
            <button
              type="button"
              onClick={undo}
              disabled={!document || (historyDepth.past === 0 && !draftsPending)}
              aria-label="Undo the last adjustment"
              title="Undo"
              className="inline-flex size-9 items-center justify-center rounded-[11px] text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:opacity-35"
              data-testid="standalone-undo"
            >
              <Undo2 className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!document || (historyDepth.future === 0)}
              aria-label="Redo the undone adjustment"
              title="Redo"
              className="inline-flex size-9 items-center justify-center rounded-[11px] text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:opacity-35"
              data-testid="standalone-redo"
            >
              <Redo2 className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => window.document.querySelector('[data-testid="studio-tool-help"]')?.scrollIntoView({ behavior: "smooth", block: "start" })}
              aria-label="Help and explanation"
              title="Help and explanation"
              className="inline-flex size-9 items-center justify-center rounded-[11px] text-muted-foreground transition hover:bg-secondary hover:text-foreground"
              data-testid="standalone-help"
            >
              <CircleHelp className="size-4" aria-hidden />
            </button>
          </div>

          <div className="relative flex min-h-0 flex-1 items-stretch" data-testid="standalone-stage-row">
            {/* the Before/After compare (the studio look's stage control):
                a toggle, never a hold; renders only while a photo is open */}
            {document && asset && (
              <div className="absolute left-4 top-4 z-20 flex gap-1.5" data-testid="standalone-stage-controls">
                <CompareToggle dark />
              </div>
            )}
            {/* the stage — the batch preview, the intake card, the loading
                state, or the framed picture */}
            {toolId === "batch-image" && batchCount > 0 ? (
              <BatchStage />
            ) : toolId === "compress-image" && document ? (
              /* the live compressed result + the size line (v1.16.15) */
              <CompressLive />
            ) : toolId === "resize-image" && document ? (
              /* the true-size Before/After (v1.16.15) */
              <ResizeLive />
            ) : status === "intake" ? (
              <div className="relative min-w-0 flex-1" data-testid="standalone-intake">
                <StandaloneStartCard name={tool.name} tagline={tool.description} onFiles={acceptFile} error={intakeError} />
              </div>
            ) : status === "loading" || !document || !asset ? (
              <div className="grid min-w-0 flex-1 place-items-center" style={{ background: "#0E1626" }} data-testid="standalone-loading">
                <div className="text-center">
                  <Loader2 className="mx-auto size-6 animate-spin text-primary" aria-hidden />
                  <p className="mt-2 text-[13px] font-semibold text-slate-300">Reading your photo…</p>
                  <button
                    type="button"
                    onClick={cancelOpen}
                    className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-[11px] border border-white/20 px-3 text-[13px] font-semibold text-slate-200 transition hover:bg-white/10"
                    data-testid="standalone-loading-cancel"
                  >
                    <X className="size-3.5" aria-hidden />
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <CanvasArea canvasRef={canvasRef} renderError={renderError} showLeftToggle={false} />
            )}

            {/* the settings panel: desktop column (clamped 300–360px, thin
                internal scrollbar) / phone bottom sheet — the tool's own
                panel component, unchanged */}
            {rightOpen && (
              <aside
                aria-label="Tool settings"
                className={`absolute inset-x-0 bottom-0 z-30 overflow-hidden rounded-t-[20px] border-t border-border bg-card shadow-[0_-18px_50px_rgba(2,6,16,0.5)] studio-sheet-in lg:static lg:inset-auto lg:w-[clamp(300px,24vw,360px)] lg:shrink-0 lg:rounded-none lg:border-l lg:border-t-0 lg:shadow-none ${
                  rightSheetExpanded
                    ? "flex max-h-[76%] flex-col lg:max-h-none lg:h-full"
                    : "flex h-[68px] flex-col lg:h-full lg:max-h-none"
                }`}
                data-testid="standalone-settings"
                data-sheet={rightSheetExpanded ? "expanded" : "peek"}
              >
                <button
                  type="button"
                  onClick={() => setRightSheetExpanded(!rightSheetExpanded)}
                  aria-expanded={rightSheetExpanded}
                  aria-label={rightSheetExpanded ? "Collapse the settings sheet" : "Expand the settings sheet"}
                  className="flex w-full flex-none items-center gap-2 px-4 pb-1.5 pt-2 text-left lg:hidden"
                  data-testid="standalone-sheet-peek"
                >
                  <div className="mx-auto h-1 w-10 rounded-full bg-border" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-foreground">{tool.name}</span>
                  <span className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                    {rightSheetExpanded ? "collapse" : "adjust"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={toggleRight}
                  aria-label="Collapse the settings panel"
                  className="absolute right-2 top-2 z-10 hidden size-8 place-items-center rounded-lg text-muted-foreground hover:text-foreground lg:grid"
                >
                  ×
                </button>
                {(rightSheetExpanded || !mobile) && (
                  /* the panel's own scroll area: the tool bar above and the
                     status bar below stay pinned; the panel's header and
                     controls scroll together inside this thin-scrollbar
                     region (the owner's fit rule: the PANEL scrolls, the
                     page does not) */
                  <div className="studio-panel-container flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-width:thin]">
                    <RightPanel />
                  </div>
                )}
              </aside>
            )}
          </div>

          <StatusBar />

          {/* the phone bar: Adjust opens the settings sheet, Download is the
              primary action at the thumb's reach (no tool switcher here) */}
          <div className="flex flex-none items-stretch gap-1.5 border-t border-border bg-card px-2.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] pt-1.5 lg:hidden" data-testid="standalone-mobile-bar">
            <button
              type="button"
              onClick={() => {
                if (!rightOpen) toggleRight();
                setRightSheetExpanded(true);
              }}
              aria-pressed={rightOpen}
              className="flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[12px] border border-border bg-secondary px-2 text-[11px] font-semibold text-foreground/80"
              data-testid="standalone-mobile-adjust"
            >
              <SlidersHorizontal className="size-4" aria-hidden />
              Adjust
            </button>
            {exporting ? (
              <button
                type="button"
                onClick={cancelExport}
                className="flex min-h-[44px] flex-[1.4] flex-col items-center justify-center gap-0.5 rounded-[12px] border border-border bg-secondary px-2 text-[11px] font-semibold text-foreground/80"
                data-testid="standalone-mobile-export"
              >
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Cancel
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void exportDocument()}
                disabled={!document}
                aria-label="Download the result"
                className="flex min-h-[44px] flex-[1.4] flex-col items-center justify-center gap-0.5 rounded-[12px] bg-primary px-3 text-[11px] font-bold text-primary-foreground disabled:opacity-50"
                data-testid="standalone-mobile-export"
              >
                <Download className="size-4" aria-hidden />
                Download
              </button>
            )}
          </div>

          {/* a forgotten photo leaves honestly — same rule as always */}
          <p aria-live="polite" className="sr-only" data-testid="standalone-live-region">
            {lastCommandError ?? notice?.text ?? ""}
          </p>
        </section>
      </ToolErrorBoundary>
    </StudioCoreProvider>
  );
}

/**
 * the standalone intake card: the same dark stage and drop surface,
 * the tool's own job in the headline — no workspace branding, no
 * multi-tool promises.
 */
function StandaloneStartCard({
  name,
  tagline,
  onFiles,
  error,
}: {
  name: string;
  tagline: string;
  onFiles: (_files: File[]) => void;
  error: string | null;
}) {
  return (
    <div
      className="absolute inset-0 grid place-items-center overflow-y-auto p-5"
      style={{
        background:
          "radial-gradient(900px 520px at 50% 38%, rgba(34,106,229,0.14), transparent 65%), radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1px), #0E1626",
        backgroundSize: "auto, 26px 26px, auto",
      }}
      data-testid="standalone-start-state"
    >
      <div className="my-auto w-full max-w-[560px] rounded-[22px] bg-card px-6 py-8 text-center shadow-[0_30px_80px_rgba(2,6,16,0.55)] sm:px-8">
        <p className="font-mono text-[9.5px] uppercase tracking-[0.22em] text-primary">
          Free forever · Runs on your device
        </p>
        <h2 className="mt-3 font-serif text-[clamp(22px,4.5vw,32px)] font-semibold leading-[1.12] text-foreground">
          {name},{" "}
          <em className="text-primary">without the upload.</em>
        </h2>
        <p className="mx-auto mt-2.5 max-w-[440px] text-[13px] leading-relaxed text-muted-foreground">{tagline}</p>

        {error && (
          <p
            className="mx-auto mt-4 max-w-[440px] rounded-[13px] border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-left text-[12.5px] leading-relaxed text-foreground"
            role="alert"
            data-testid="standalone-open-error"
          >
            {error}
          </p>
        )}

        <div className="mt-5 text-left">
          <ImageDropZone onFiles={onFiles} />
        </div>

        <p className="mt-5 font-mono text-[9.5px] uppercase leading-[1.9] tracking-[0.12em] text-muted-foreground">
          JPG · PNG · WebP · GIF · BMP · AVIF in — iPhone HEIC opens directly
        </p>
      </div>
    </div>
  );
}
