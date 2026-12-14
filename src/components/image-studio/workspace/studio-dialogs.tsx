"use client";

/**
 * FreeSeak Image Studio — the header dialogs (v1.16.01, the interface
 * specification §2): Help, New Document and Save As. One file, the same
 * hand-rolled modal shell as the close confirmation (alertdialog,
 * Escape closes, no portal dependencies) — the studio's own chrome,
 * not the site's.
 *
 * Everything a dialog offers is real: New Document builds a blank
 * canvas on this device and opens it through the ordinary (cancellable,
 * atomic) open path; Save As renames as one undoable step and saves the
 * .fsproj project file; Help lists the real shortcuts and the honest
 * capability map — what works, and which areas are interface-only.
 */

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { renameDocument } from "@/image-studio/document/commands";
import { IMAGE_TOOL_DEFINITIONS } from "@/image-studio/registry/tool-registry";
import { STUDIO_TABS } from "@/image-studio/registry/studio-tabs";

/* ------------------------------------------------------------------ */
/* the shared shell                                                    */
/* ------------------------------------------------------------------ */

function DialogShell({
  label,
  wide = false,
  onClose,
  children,
  testId,
}: {
  label: string;
  wide?: boolean;
  onClose: () => void;
  children: React.ReactNode;
  testId: string;
}) {
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
      data-testid={testId}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className={`max-h-[86vh] w-full overflow-y-auto rounded-2xl border border-border bg-card p-5 ${wide ? "max-w-lg" : "max-w-sm"}`}>
        {children}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Help                                                                 */
/* ------------------------------------------------------------------ */

const SHORTCUTS: [string, string][] = [
  ["Ctrl/⌘ + Z", "Undo (works across every tab — the shared history)"],
  ["Ctrl/⌘ + Shift + Z or Ctrl/⌘ + Y", "Redo"],
  ["Ctrl/⌘ + 0", "Fit the picture to the stage"],
  ["Ctrl/⌘ + 1", "Show the picture at 100%"],
  ["Space (hold)", "Hand tool — drag to pan"],
  ["Ctrl/⌘ + wheel", "Zoom around the cursor"],
  ["Double-click the picture", "Toggle between fit and 100%"],
];

export function HelpDialog() {
  const helpOpen = useStudioDoc((s) => s.helpOpen);
  const setHelpOpen = useStudioDoc((s) => s.setHelpOpen);
  if (!helpOpen) return null;

  const interfaceOnly = STUDIO_TABS.filter((t) => ["background", "filters", "effects", "text-graphics"].includes(t.id));

  return (
    <DialogShell label="FreeSeak Image Studio help" wide onClose={() => setHelpOpen(false)} testId="studio-help-dialog">
      <h2 className="text-[15px] font-bold">Image Studio help</h2>

      <p className="mt-3 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Keyboard</p>
      <dl className="mt-1.5 flex flex-col gap-1">
        {SHORTCUTS.map(([k, d]) => (
          <div key={k} className="flex items-baseline justify-between gap-3">
            <dt className="shrink-0 font-mono text-[10.5px] font-bold text-foreground">{k}</dt>
            <dd className="text-right text-[11.5px] leading-relaxed text-muted-foreground">{d}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-3.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">What works today</p>
      <ul className="mt-1.5 flex flex-col gap-0.5">
        {IMAGE_TOOL_DEFINITIONS.map((t) => (
          <li key={t.id} className="text-[11.5px] leading-relaxed text-muted-foreground">
            <b className="text-foreground">{t.name}</b> — {t.description}
          </li>
        ))}
      </ul>

      <p className="mt-3.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Interface-only areas</p>
      <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
        {interfaceOnly.map((t) => t.label).join(", ")} are navigable and searchable, but their
        engines are not built yet — their tools are marked “planned” and never pretend to work.
      </p>

      <p className="mt-3.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Saving vs exporting</p>
      <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
        Export downloads the finished picture (JPG, PNG, WebP, AVIF…). Save Project downloads a
        .fsproj file — your photo plus every layer, reopenable here to continue editing. Both stay
        on your device.
      </p>

      <div className="mt-4 flex justify-end">
        <Button type="button" size="sm" onClick={() => setHelpOpen(false)}>
          Close
        </Button>
      </div>
    </DialogShell>
  );
}

/* ------------------------------------------------------------------ */
/* New Document                                                         */
/* ------------------------------------------------------------------ */

const PRESETS: { label: string; w: number; h: number }[] = [
  { label: "HD 1920 × 1080", w: 1920, h: 1080 },
  { label: "Square 1080 × 1080", w: 1080, h: 1080 },
  { label: "Web 800 × 600", w: 800, h: 600 },
];

let untitledSeq = 0;

export function NewDocumentDialog() {
  const newDocPrompt = useStudioDoc((s) => s.newDocPrompt);
  const setNewDocPrompt = useStudioDoc((s) => s.setNewDocPrompt);
  const openFile = useStudioDoc((s) => s.openFile);
  const unexported = useStudioDoc((s) => s.unexported);
  const hasDocument = useStudioDoc((s) => Boolean(s.document));
  const [width, setWidth] = useState(1920);
  const [height, setHeight] = useState(1080);
  const [transparent, setTransparent] = useState(false);
  const [creating, setCreating] = useState(false);
  const projectUnsaved = useStudioDoc((s) => Boolean(s.document) && s.draftsPending);

  if (!newDocPrompt) return null;

  const clampSide = (v: number): number => Math.min(6000, Math.max(16, Math.round(v) || 16));

  const create = async () => {
    const w = clampSide(width);
    const h = clampSide(height);
    setCreating(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Your browser blocked the canvas.");
      if (!transparent) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, w, h);
      }
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
      if (!blob) throw new Error("Your browser could not encode the blank canvas.");
      untitledSeq += 1;
      const name = `Untitled-${String(untitledSeq).padStart(2, "0")}.png`;
      setNewDocPrompt(false);
      await openFile(new File([blob], name, { type: "image/png" }));
    } catch (err) {
      toast.error(`The blank document could not be created. ${err instanceof Error ? err.message : ""}`);
    } finally {
      setCreating(false);
    }
  };

  return (
    <DialogShell label="New document" onClose={() => setNewDocPrompt(false)} testId="studio-new-document-dialog">
      <h2 className="text-[15px] font-bold">New document</h2>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">
        A blank canvas, created on your device. It becomes the working document — the tools of
        every tab then operate on it.
      </p>

      <div className="mt-3.5 grid grid-cols-2 gap-2">
        <label className="block">
          <span className="text-[12px] font-semibold text-foreground">Width (px)</span>
          <Input
            type="number"
            min={16}
            max={6000}
            value={width}
            onChange={(e) => setWidth(Number(e.target.value))}
            className="mt-1 h-8 text-[12.5px]"
            data-testid="studio-new-doc-width"
          />
        </label>
        <label className="block">
          <span className="text-[12px] font-semibold text-foreground">Height (px)</span>
          <Input
            type="number"
            min={16}
            max={6000}
            value={height}
            onChange={(e) => setHeight(Number(e.target.value))}
            className="mt-1 h-8 text-[12.5px]"
            data-testid="studio-new-doc-height"
          />
        </label>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setWidth(p.w);
              setHeight(p.h);
            }}
            className="rounded-[10px] border border-border bg-secondary px-2.5 py-1.5 text-[11.5px] font-semibold text-foreground/80 transition hover:border-primary/40"
            data-testid="studio-new-doc-preset"
          >
            {p.label}
          </button>
        ))}
      </div>

      <label className="mt-3 flex items-center gap-2">
        <input
          type="checkbox"
          checked={transparent}
          onChange={(e) => setTransparent(e.target.checked)}
          className="size-3.5 accent-primary"
        />
        <span className="text-[12px] font-semibold text-foreground">Transparent background</span>
      </label>

      {(hasDocument && (unexported || projectUnsaved)) && (
        <p
          className="mt-3 rounded-[11px] border border-destructive/30 bg-destructive/10 px-3 py-2 text-[11.5px] leading-relaxed text-foreground"
          role="alert"
        >
          The current document has work in no file you hold — creating the blank document replaces
          it. Export or save the project first if you want to keep it.
        </p>
      )}

      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setNewDocPrompt(false)}>
          Cancel
        </Button>
        <Button type="button" size="sm" onClick={() => void create()} disabled={creating} data-testid="studio-new-doc-create">
          {creating ? "Creating…" : "Create document"}
        </Button>
      </div>
    </DialogShell>
  );
}

/* ------------------------------------------------------------------ */
/* Save As                                                              */
/* ------------------------------------------------------------------ */

export function SaveAsDialog() {
  const saveAsPrompt = useStudioDoc((s) => s.saveAsPrompt);
  const document = useStudioDoc((s) => s.document);
  if (!saveAsPrompt || !document) return null;
  /* the inner form is KEYED by the open and the committed name: every
     open starts from the real document name, and the field keeps what
     is typed while the name does not change — the NameField pattern,
     no effect needed */
  return <SaveAsDialogInner key={`${saveAsPrompt}:${document.name}`} />;
}

function SaveAsDialogInner() {
  const document = useStudioDoc((s) => s.document)!;
  const setSaveAsPrompt = useStudioDoc((s) => s.setSaveAsPrompt);
  const runCommand = useStudioDoc((s) => s.runCommand);
  const saveProjectFile = useStudioDoc((s) => s.saveProjectFile);
  const projectSaving = useStudioDoc((s) => s.projectSaving);
  const [name, setName] = useState(document.name);

  const save = async () => {
    const next = name.trim();
    if (!next) return;
    if (next !== document.name) {
      const ok = runCommand((doc) => renameDocument(doc, next), `Rename document to “${next}”`);
      if (!ok) {
        const err = useStudioDoc.getState().lastCommandError;
        if (err) toast.error(err);
        return;
      }
    }
    setSaveAsPrompt(false);
    await saveProjectFile();
  };

  return (
    <DialogShell label="Save project as" onClose={() => setSaveAsPrompt(false)} testId="studio-save-as-dialog">
      <h2 className="text-[15px] font-bold">Save project as</h2>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">
        The whole editable project — this photo plus every layer — under a new name, as a .fsproj
        file on your device.
      </p>
      <label className="mt-3 block">
        <span className="text-[12px] font-semibold text-foreground">Project name</span>
        <Input
          value={name}
          autoFocus
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void save();
          }}
          className="mt-1 h-8 text-[12.5px]"
          data-testid="studio-save-as-name"
          aria-label="Project name"
        />
      </label>
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setSaveAsPrompt(false)}>
          Cancel
        </Button>
        <Button type="button" size="sm" onClick={() => void save()} disabled={projectSaving || !name.trim()} data-testid="studio-save-as-confirm">
          {projectSaving ? "Saving…" : "Save .fsproj"}
        </Button>
      </div>
    </DialogShell>
  );
}
