"use client";

/**
 * FreeSeak Image Studio — the TOP HEADER (v1.16.01, the interface
 * specification §2): the permanent control strip of the workspace —
 * the same header whichever tab is selected, so document-level
 * operations and the global commands are reachable from anywhere.
 *
 * A. Left — studio identity and file operations: Open, Import, New
 *    Document, Save Project, Save As.
 * B. Centre — document information: name, dimensions, zoom, the
 *    modified indicator ("changes that are in no project file"), and
 *    the processing state.
 * C. Right — global editing controls: Undo, Redo, Before/After,
 *    Compare (split), Reset View, Help, Export.
 *
 * Honesty rules kept: Import stays visible but disabled with its
 * reason (compositing is not built); Undo/Redo ride the SHARED history
 * (a pending slider counts, not only committed layers — v1.16.0); the
 * export is a stoppable job; the "unsaved" dot says exactly what it
 * means.
 */

import { useRef, useState } from "react";
import {
  ChevronLeft,
  Columns2,
  Download,
  Eye,
  FilePlus2,
  FolderOpen,
  HelpCircle,
  Import,
  Loader2,
  Maximize,
  Redo2,
  Save,
  Undo2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useStudioDoc, projectUnsaved, type StudioStoreActions } from "@/image-studio/document/document-store";
import type { ImageDocument } from "@/image-studio/document/document-types";
import { renameDocument } from "@/image-studio/document/commands";
import { planRender } from "@/image-studio/rendering/render-plan";

export function StudioHeader() {
  const document = useStudioDoc((s) => s.document);
  const historyDepth = useStudioDoc((s) => s.historyDepth);
  const draftsPending = useStudioDoc((s) => s.draftsPending);
  const draftRedo = useStudioDoc((s) => s.draftRedo);
  const unexported = useStudioDoc((s) => s.unexported);
  const exporting = useStudioDoc((s) => s.exporting);
  const opening = useStudioDoc((s) => s.opening);
  const projectSaving = useStudioDoc((s) => s.projectSaving);
  const zoom = useStudioDoc((s) => s.zoom);
  const fittedPct = useStudioDoc((s) => s.fittedPct);
  const compare = useStudioDoc((s) => s.compare);
  const setCompare = useStudioDoc((s) => s.setCompare);
  const viewOptions = useStudioDoc((s) => s.viewOptions);
  const setViewOption = useStudioDoc((s) => s.setViewOption);
  const undo = useStudioDoc((s) => s.undo);
  const redo = useStudioDoc((s) => s.redo);
  const requestClose = useStudioDoc((s) => s.requestClose);
  const hasDocument = useStudioDoc((s) => Boolean(s.document));
  const resetView = useStudioDoc((s) => s.resetView);
  const openFile = useStudioDoc((s) => s.openFile);
  const cancelOpen = useStudioDoc((s) => s.cancelOpen);
  const runCommand = useStudioDoc((s) => s.runCommand);
  const exportDocument = useStudioDoc((s) => s.exportDocument);
  const cancelExport = useStudioDoc((s) => s.cancelExport);
  const saveProjectFile = useStudioDoc((s) => s.saveProjectFile);
  const setNewDocPrompt = useStudioDoc((s) => s.setNewDocPrompt);
  const setSaveAsPrompt = useStudioDoc((s) => s.setSaveAsPrompt);
  const openHelpCenter = useStudioDoc((s) => s.openHelpCenter);
  const job = useStudioDoc((s) => s.job);
  const dismissJob = useStudioDoc((s) => s.dismissJob);
  const unsavedProject = useStudioDoc(projectUnsaved);
  const openInputRef = useRef<HTMLInputElement | null>(null);

  /* an unapplied adjustment is undoable — the button wakes with the first
     slider move, not only after Apply */
  const canUndo = Boolean(document && (historyDepth.past > 0 || draftsPending));
  const canRedo = Boolean(document && (historyDepth.future > 0 || draftRedo));
  const hasLayers = Boolean(document && document.layers.length > 0);

  const plan = document ? planRender(document) : null;
  const zoomLabel = zoom.mode === "pct" ? `${zoom.pct}%` : fittedPct ? `${Math.max(1, Math.round(fittedPct))}%` : "—";
  const busy = projectSaving ? "Saving project…" : exporting ? "Exporting…" : null;

  /* the document name is typed in a field of its own and committed
     once (one history step). The field is keyed by the committed name:
     a rename that lands — or an undo, or another photo — remounts it
     with the fresh name; a refused one bumps the key so the typed text
     gives way to the real name */
  const [nameAttempt, setNameAttempt] = useState(0);

  return (
    <header
      className="flex h-[60px] flex-none items-center gap-1.5 overflow-x-auto border-b border-border bg-card px-2.5 shadow-[0_1px_10px_rgba(32,41,56,0.05)] [scrollbar-width:none] sm:gap-2 sm:px-4 [&::-webkit-scrollbar]:hidden"
      data-testid="studio-header"
    >
      {/* A. left — identity + file operations */}
      <Link
        href="/"
        className="flex min-w-0 shrink-0 items-center gap-1.5 rounded-lg px-1 py-1 transition hover:opacity-80"
        aria-label="Leave the Studio — FreeSeak home"
      >
        <ChevronLeft className="size-4 text-muted-foreground" aria-hidden />
        <span className="grid size-[30px] place-items-center rounded-lg bg-primary font-display text-[15px] font-extrabold text-primary-foreground shadow-[0_4px_12px_rgba(34,106,229,0.32)]">
          F
        </span>
        <span className="hidden leading-[1.05] xl:block">
          <b className="block font-display text-[14px] font-extrabold tracking-[-0.2px] text-foreground">
            free<span className="text-primary">seak</span>
          </b>
          <small className="block font-mono text-[8.5px] uppercase tracking-[0.18em] text-muted-foreground">
            Image Studio
          </small>
        </span>
      </Link>

      <span className="mx-1 hidden h-6 w-px bg-border lg:block" aria-hidden />

      <HeaderButton onClick={() => openInputRef.current?.click()} testId="studio-open" label="Open image" showLabel="sm">
        <FolderOpen className="size-3.5" aria-hidden />
        <span className="hidden sm:inline">Open</span>
      </HeaderButton>
      <input
        ref={openInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Open a photo into the Studio"
        data-testid="studio-open-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void openFile(file);
          e.target.value = "";
        }}
      />

      {/* Import: visible, honest, not built — compositing is a later wave */}
      <button
        type="button"
        disabled
        aria-disabled="true"
        title="Adding more images into the current document arrives with the compositing tools — a document holds one source photo today."
        data-testid="studio-import"
        className="inline-flex h-9 cursor-not-allowed items-center gap-1.5 rounded-[10px] border border-border bg-secondary px-2.5 text-[12.5px] font-semibold text-muted-foreground/60 sm:px-3"
      >
        <Import className="size-3.5" aria-hidden />
        <span className="hidden md:inline">Import</span>
        <span className="sr-only">Not available yet: adding images to the current document arrives with the compositing tools.</span>
      </button>

      <HeaderButton onClick={() => setNewDocPrompt(true)} testId="studio-new-document" label="New document (blank canvas)" showLabel="md">
        <FilePlus2 className="size-3.5" aria-hidden />
        <span className="hidden md:inline">New</span>
      </HeaderButton>

      <HeaderButton
        onClick={() => void saveProjectFile()}
        disabled={!document || projectSaving}
        testId="studio-save-project"
        label="Save the editable project as a .fsproj file"
        showLabel="md"
      >
        {projectSaving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Save className="size-3.5" aria-hidden />}
        <span className="hidden md:inline">Save</span>
      </HeaderButton>

      <HeaderButton
        onClick={() => setSaveAsPrompt(true)}
        disabled={!document || projectSaving}
        testId="studio-save-as"
        label="Save the project under a new name"
        showLabel="xl"
      >
        <Save className="size-3.5" aria-hidden />
        <span className="hidden xl:inline">Save As</span>
      </HeaderButton>

      {/* B. centre — document information */}
      {document && (
        <div
          className="mx-auto flex min-w-0 items-center gap-2 rounded-full border border-border bg-secondary px-2 py-1 pr-2.5"
          data-testid="studio-doc-chip"
          title="Current document"
        >
          <span
            className="grid size-[24px] shrink-0 place-items-center rounded-full bg-primary-foreground/70 font-mono text-[9px] font-bold uppercase text-foreground"
            aria-hidden
          >
            {document.asset.mimeType.replace("image/", "").slice(0, 4)}
          </span>
          <span className="min-w-0">
            <NameField
              key={`${document.id}:${document.name}:${nameAttempt}`}
              document={document}
              runCommand={runCommand}
              onRefused={() => setNameAttempt((n) => n + 1)}
            />
            <span className="block font-mono text-[9.5px] text-muted-foreground" data-testid="studio-doc-dims">
              {plan ? `${plan.outputW} × ${plan.outputH}` : "—"} px · <span data-testid="studio-doc-zoom">{zoomLabel}</span>
              {unsavedProject ? " · Unsaved changes" : ""}
            </span>
          </span>
          {unexported && (
            <span
              aria-label="Edits not exported yet"
              title="Edits not exported yet — export or save the project to keep them"
              className="size-[7px] shrink-0 rounded-full bg-primary shadow-[0_0_0_3px_rgba(34,106,229,0.18)]"
              data-testid="studio-unexported-dot"
            />
          )}
          {unsavedProject && (
            <span
              aria-label="Changes exist that are in no project file yet"
              title="Changes exist that are in no project file yet — save the project or export"
              className="size-[7px] shrink-0 rounded-full bg-amber-500 shadow-[0_0_0_3px_rgba(245,158,11,0.2)]"
              data-testid="studio-unsaved-dot"
            />
          )}
        </div>
      )}
      {/* the job chip (the Doors plan's §6 arrival state): the job a door
          opened the studio with, in the header so the person knows they
          are in the right place — and dismissible, because a door is an
          entrance, not a cage */}
      {job && (
        <div
          className="studio-job-chip-in mx-auto flex min-w-0 items-center gap-1.5 rounded-full border border-primary/45 bg-primary/10 px-2.5 py-1"
          data-testid="studio-job-chip"
          title={`Job: ${job.title} — opened by a door link; dismiss it any time`}
        >
          <span className="grid size-[18px] shrink-0 place-items-center rounded-full bg-primary font-mono text-[9px] font-bold uppercase text-primary-foreground" aria-hidden>
            J
          </span>
          <span className="min-w-0 max-w-[220px] truncate text-[11px] font-semibold text-foreground">{job.title}</span>
          <button
            type="button"
            onClick={() => dismissJob()}
            aria-label="Leave the job and use the full studio"
            title="Leave the job and use the full studio"
            className="grid size-[18px] shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            data-testid="studio-job-dismiss"
          >
            <X className="size-3" aria-hidden />
          </button>
        </div>
      )}
      {busy && (
        <span className="ml-auto hidden items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-primary lg:flex" data-testid="studio-busy-state">
          <Loader2 className="size-3 animate-spin" aria-hidden />
          {busy}
        </span>
      )}

      <div className="flex-1" aria-hidden />

      {/* the privacy promise lives IN the app chrome (Rule 5) */}
      <span
        className="hidden items-center gap-1.5 rounded-full border border-emerald-700/40 bg-emerald-700/10 px-3 py-[7px] font-mono text-[10px] uppercase tracking-[0.08em] text-emerald-700 dark:text-emerald-400 xl:flex"
        title="Files never leave your device"
        data-testid="studio-privacy-chip"
      >
        Nothing uploaded
      </span>

      {/* C. right — global editing controls */}
      <button
        type="button"
        onClick={undo}
        disabled={!canUndo}
        aria-label="Undo"
        title="Undo (Ctrl+Z)"
        data-testid="studio-undo"
        className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-border bg-secondary px-2.5 text-[12.5px] font-semibold text-foreground/80 transition hover:border-primary/40 hover:text-foreground disabled:opacity-40 sm:px-3"
      >
        <Undo2 className="size-4" aria-hidden />
        <span className="hidden sm:inline">Undo</span>
      </button>
      <button
        type="button"
        onClick={redo}
        disabled={!canRedo}
        aria-label="Redo"
        title="Redo (Ctrl+Shift+Z)"
        data-testid="studio-redo"
        className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-border bg-secondary px-2.5 text-[12.5px] font-semibold text-foreground/80 transition hover:border-primary/40 hover:text-foreground disabled:opacity-40 sm:px-3"
      >
        <Redo2 className="size-4" aria-hidden />
        <span className="hidden sm:inline">Redo</span>
      </button>

      {/* Before/After: the whole picture flips to the original */}
      <HeaderIconButton
        onClick={() => setCompare(!compare)}
        disabled={!hasLayers || viewOptions.splitView}
        active={compare}
        testId="studio-before-after"
        label="Before/After"
        title="Before/After — show the original picture (bypasses every layer)"
      >
        <Eye className="size-4" aria-hidden />
        <span className="hidden lg:inline">Before</span>
      </HeaderIconButton>

      {/* Compare: the split slider over the picture */}
      <HeaderIconButton
        onClick={() => setViewOption("splitView", !viewOptions.splitView)}
        disabled={!hasLayers || compare}
        active={viewOptions.splitView}
        testId="studio-compare-split"
        label="Compare (split view)"
        title="Compare — split the picture: original on the left, result on the right"
      >
        <Columns2 className="size-4" aria-hidden />
        <span className="hidden lg:inline">Compare</span>
      </HeaderIconButton>

      <HeaderIconButton
        onClick={resetView}
        testId="studio-reset-view"
        label="Reset view"
        title="Reset the view — fit and centred, image edits untouched"
      >
        <Maximize className="size-4" aria-hidden />
        <span className="hidden lg:inline">Reset view</span>
      </HeaderIconButton>

      {/* v1.16.07 — the owner: "one who want to close file, dont have any
          option visible and easy to access". The close flow always existed
          (requestClose + the confirm dialog) — now it has a button. */}
      <HeaderIconButton
        onClick={() => requestClose()}
        disabled={!hasDocument}
        testId="studio-close-document"
        label="Close file"
        title="Close this file — asks before discarding unexported work"
      >
        <X className="size-4" aria-hidden />
        <span className="hidden lg:inline">Close</span>
      </HeaderIconButton>

      <HeaderIconButton onClick={() => openHelpCenter()} testId="studio-help" label="Help" title="Help — the Help Center (F1)">
        <HelpCircle className="size-4" aria-hidden />
      </HeaderIconButton>

      {opening && (
        <button
          type="button"
          onClick={cancelOpen}
          className="inline-flex h-9 items-center gap-1.5 rounded-[11px] border border-border bg-card px-2.5 text-[13px] font-semibold text-foreground transition hover:border-primary/40 sm:px-3"
          data-testid="studio-cancel-open"
        >
          <X className="size-3.5" aria-hidden />
          <span className="hidden sm:inline">Cancel</span>
        </button>
      )}

      {exporting ? (
        <button
          type="button"
          onClick={cancelExport}
          aria-label="Cancel export"
          title="Stop the export — nothing will be downloaded"
          className="inline-flex h-9 items-center gap-1.5 rounded-[11px] border border-border bg-secondary px-3 text-[13px] font-bold text-foreground transition hover:border-primary/40"
          data-testid="studio-cancel-export"
        >
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          <span className="hidden sm:inline">Cancel export</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void exportDocument()}
          disabled={!document}
          aria-busy={exporting}
          className="inline-flex h-9 items-center gap-1.5 rounded-[11px] bg-primary px-3 text-[13px] font-bold text-primary-foreground transition hover:opacity-90 disabled:opacity-50 sm:px-3.5"
          data-testid="studio-export"
        >
          <Download className="size-3.5" aria-hidden />
          Export
        </button>
      )}
    </header>
  );
}

/* small header button primitives — one visual language */

function HeaderButton({
  onClick,
  disabled,
  testId,
  label,
  title,
  showLabel = "sm",
  className = "",
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  testId: string;
  label: string;
  title?: string;
  showLabel?: "sm" | "md" | "xl" | "never";
  className?: string;
  children: React.ReactNode;
}) {
  const hide = showLabel === "md" ? "md:inline-flex" : showLabel === "xl" ? "xl:inline-flex" : showLabel === "never" ? "" : "sm:inline-flex";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={title ?? label}
      data-testid={testId}
      className={`inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-border bg-card px-2.5 text-[12.5px] font-semibold text-foreground/85 transition hover:border-primary/40 hover:text-foreground disabled:opacity-40 sm:px-3 ${hide} ${className}`}
    >
      {children}
    </button>
  );
}

function HeaderIconButton({
  onClick,
  disabled,
  active,
  testId,
  label,
  title,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  testId: string;
  label: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active || undefined}
      title={title}
      data-testid={testId}
      className={`inline-flex h-9 items-center gap-1.5 rounded-[10px] border px-2.5 text-[12.5px] font-semibold transition disabled:opacity-40 sm:px-2.5 ${
        active ? "border-primary/60 bg-secondary text-primary" : "border-border bg-secondary text-foreground/80 hover:border-primary/40 hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

/**
 * the document-name field. It holds the text being typed and commits it
 * ONCE (blur or Enter) as a single history step. Its parent keys it by
 * the committed name, so it starts from the real name on every remount
 * and needs no effect to stay in step with the document.
 */
function NameField({
  document,
  runCommand,
  onRefused,
}: {
  document: ImageDocument;
  runCommand: StudioStoreActions["runCommand"];
  onRefused: () => void;
}) {
  const [draft, setDraft] = useState(document.name);

  const commit = () => {
    const next = draft.trim();
    /* an empty or unchanged name leaves the document alone */
    if (!next || next === document.name) {
      setDraft(document.name);
      return;
    }
    if (!runCommand((doc) => renameDocument(doc, next), `Rename document to “${next}”`)) onRefused();
  };

  return (
    <input
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit();
        }
      }}
      aria-label="Document name"
      className="block w-[130px] max-w-full truncate rounded text-[12.5px] font-semibold text-foreground outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary sm:w-[160px]"
    />
  );
}
