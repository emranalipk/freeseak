"use client";

/**
 * FreeSeak Image Studio — the APP header (v1.15.02, the reference
 * interface). The studio is an application frame: this header is its
 * own chrome, not the site's — brand mark, document chip (name,
 * dimensions, unexported dot), the privacy promise chip, labelled
 * Undo / Redo, Open photo, and the primary Export. One header for the
 * whole studio regardless of the selected tool (section 6.2).
 *
 * v1.16.0 (reliability plan): Undo and Redo are live from the first
 * change — a slider not applied yet counts, not only a committed layer
 * (task 4); the dot means "changes exist that are in no file you have",
 * no longer "the document has layers"; the export runs as a job the
 * person can stop (task 2) and the document name is renamed ONCE, on
 * commit, instead of on every keystroke.
 */

import { useRef, useState } from "react";
import { ChevronLeft, Download, Loader2, Redo2, Undo2, X } from "lucide-react";
import Link from "next/link";
import { useStudioDoc, type StudioStoreActions } from "@/image-studio/document/document-store";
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
  const undo = useStudioDoc((s) => s.undo);
  const redo = useStudioDoc((s) => s.redo);
  const openFile = useStudioDoc((s) => s.openFile);
  const cancelOpen = useStudioDoc((s) => s.cancelOpen);
  const runCommand = useStudioDoc((s) => s.runCommand);
  const exportDocument = useStudioDoc((s) => s.exportDocument);
  const cancelExport = useStudioDoc((s) => s.cancelExport);
  const openInputRef = useRef<HTMLInputElement | null>(null);

  /* the export is the store's job: its result, errors and notices all
     come back through the store (toast + live region in the workspace) */
  const doExport = () => {
    void exportDocument();
  };

  /* the document name is typed in a field of its own and committed
     once (one history step). The field is keyed by the committed name:
     a rename that lands — or an undo, or another photo — remounts it
     with the fresh name; a refused one bumps the key so the typed text
     gives way to the real name */
  const [nameAttempt, setNameAttempt] = useState(0);

  /* an unapplied adjustment is undoable — the button wakes with the first
     slider move, not only after Apply */
  const canUndo = Boolean(document && (historyDepth.past > 0 || draftsPending));
  const canRedo = Boolean(document && (historyDepth.future > 0 || draftRedo));

  const plan = document ? planRender(document) : null;

  return (
    <header
      className="flex h-[58px] flex-none items-center gap-2.5 border-b border-border bg-card px-3 shadow-[0_1px_10px_rgba(32,41,56,0.05)] sm:px-4"
      data-testid="studio-header"
    >
      {/* brand — the way out is the normal site, one click left */}
      <Link
        href="/"
        className="flex min-w-0 shrink-0 items-center gap-2 rounded-lg px-1 py-1 transition hover:opacity-80"
        aria-label="Leave the Studio — FreeSeak home"
      >
        <ChevronLeft className="size-4 text-muted-foreground" aria-hidden />
        <span className="grid size-[30px] place-items-center rounded-lg bg-primary font-display text-[15px] font-extrabold text-primary-foreground shadow-[0_4px_12px_rgba(34,106,229,0.32)]">
          F
        </span>
        <span className="hidden leading-[1.05] sm:block">
          <b className="block font-display text-[14px] font-extrabold tracking-[-0.2px] text-foreground">
            free<span className="text-primary">seak</span>
          </b>
          <small className="block font-mono text-[8.5px] uppercase tracking-[0.18em] text-muted-foreground">
            Image Studio
          </small>
        </span>
      </Link>

      {/* document chip: name, dimensions, unexported dot (editable name) */}
      {document && (
        <div
          className="flex min-w-0 items-center gap-2 rounded-full border border-border bg-secondary px-2 py-1 pr-2.5"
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
              {plan ? `${plan.outputW} × ${plan.outputH}` : "—"} · from {document.asset.width} × {document.asset.height}
            </span>
          </span>
          {unexported && (
            <span
              aria-label="This document has edits not exported yet"
              title="Edits not exported yet"
              className="size-[7px] shrink-0 rounded-full bg-primary shadow-[0_0_0_3px_rgba(34,106,229,0.18)]"
            />
          )}
        </div>
      )}

      <div className="flex-1" aria-hidden />

      {/* the privacy promise lives IN the app chrome (Rule 5) */}
      <span
        className="hidden items-center gap-1.5 rounded-full border border-emerald-700/40 bg-emerald-700/10 px-3 py-[7px] font-mono text-[10px] uppercase tracking-[0.08em] text-emerald-700 dark:text-emerald-400 md:flex"
        title="Files never leave your device"
        data-testid="studio-privacy-chip"
      >
        Nothing uploaded
      </span>

      <button
        type="button"
        onClick={undo}
        disabled={!canUndo}
        aria-label="Undo"
        title="Undo (Ctrl+Z)"
        data-testid="studio-undo"
        className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-border bg-secondary px-2.5 text-[12px] font-bold text-foreground/80 transition hover:border-primary/40 hover:text-foreground disabled:opacity-40 sm:px-3"
      >
        <Undo2 className="size-3.5" aria-hidden />
        <span className="hidden sm:inline">Undo</span>
      </button>
      <button
        type="button"
        onClick={redo}
        disabled={!canRedo}
        aria-label="Redo"
        title="Redo (Ctrl+Shift+Z)"
        data-testid="studio-redo"
        className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-border bg-secondary px-2.5 text-[12px] font-bold text-foreground/80 transition hover:border-primary/40 hover:text-foreground disabled:opacity-40 sm:px-3"
      >
        <Redo2 className="size-3.5" aria-hidden />
        <span className="hidden sm:inline">Redo</span>
      </button>

      {opening ? (
        <button
          type="button"
          onClick={cancelOpen}
          className="inline-flex h-9 items-center gap-1.5 rounded-[11px] border border-border bg-card px-3 text-[13px] font-semibold text-foreground transition hover:border-primary/40"
          data-testid="studio-cancel-open"
        >
          <X className="size-3.5" aria-hidden />
          Cancel
        </button>
      ) : (
        <button
          type="button"
          onClick={() => openInputRef.current?.click()}
          className="inline-flex h-9 items-center gap-1.5 rounded-[11px] border border-border bg-card px-3 text-[13px] font-semibold text-foreground transition hover:border-primary/40"
          data-testid="studio-open"
        >
          Open photo
        </button>
      )}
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

      {exporting ? (
        <button
          type="button"
          onClick={cancelExport}
          aria-label="Cancel export"
          title="Stop the export — nothing will be downloaded"
          className="inline-flex h-9 items-center gap-1.5 rounded-[11px] border border-border bg-secondary px-3.5 text-[13px] font-bold text-foreground transition hover:border-primary/40"
          data-testid="studio-cancel-export"
        >
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          Cancel export
        </button>
      ) : (
        <button
          type="button"
          onClick={doExport}
          disabled={!document}
          aria-busy={exporting}
          className="inline-flex h-9 items-center gap-1.5 rounded-[11px] bg-primary px-3.5 text-[13px] font-bold text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
          data-testid="studio-export"
        >
          <Download className="size-3.5" aria-hidden />
          Export
        </button>
      )}
    </header>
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
      className="block w-[150px] max-w-full truncate rounded text-[12.5px] font-semibold text-foreground outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary sm:w-[180px]"
    />
  );
}
