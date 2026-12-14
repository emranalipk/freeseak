"use client";

/**
 * FreeSeak Image Studio — the HOME overview (v1.16.01, the interface
 * specification §3.2): document overview and quick access to common
 * operations, shown when the studio first opens or a new document is
 * created. The right panel hosts it while the Home tab is active.
 *
 * Everything here is real: the quick actions select working tools, the
 * suggestions read the actual document (what has an edit, what has
 * none), the open/new/save buttons do what they say. "Remove
 * background" is the specification's example and is included HONESTLY:
 * it selects the Background area's first operation, whose panel
 * explains that the engine is not built yet.
 */

import { useRef } from "react";
import { FilePlus2, FolderOpen, Save } from "lucide-react";
import { useStudioDoc, projectUnsaved } from "@/image-studio/document/document-store";
import { planRender } from "@/image-studio/rendering/render-plan";
import { imageToolById } from "@/image-studio/registry/tool-registry";
import { availableOnly } from "@/lib/help/help-registry";
import { IMAGE_STUDIO_HELP } from "@/image-studio/help";

const QUICK_ACTIONS: { toolId: string; label: string; note: string }[] = [
  { toolId: "enhance-image", label: "Auto Enhance", note: "Seven one-click fixes, each with a 0–100 strength" },
  { toolId: "plan:background:auto-removal", label: "Remove Background", note: "Not built yet — the interface is ready" },
  { toolId: "crop-image", label: "Crop Image", note: "Drag the box, straighten, square or any ratio" },
  { toolId: "resize-image", label: "Resize Image", note: "Percentage, exact size or a platform preset" },
  { toolId: "compress-image", label: "Compress Image", note: "Quality or an exact KB target" },
  { toolId: "enhance-image", label: "Improve Sharpness", note: "Detail and denoise, one reversible layer" },
  { toolId: "retouch-image", label: "Remove Objects", note: "Heal, clone and blur brushes" },
  { toolId: "privacy-guard", label: "Remove Metadata", note: "Inspect GPS/EXIF, redact before sharing" },
];

const GETTING_STARTED = [
  { step: "1", text: "Drop a photo on the stage — it opens in this tab and never leaves your device." },
  { step: "2", text: "Pick a tab above (Edit, Transform, Retouch…), then a tool in the left panel." },
  { step: "3", text: "Adjust in the right panel; every commit is a reversible layer in the Layers tab." },
  { step: "4", text: "Export from the top right, or save the whole editable project as a .fsproj file." },
];

export function HomeOverview() {
  const document = useStudioDoc((s) => s.document);
  const asset = useStudioDoc((s) => s.asset);
  const selectTool = useStudioDoc((s) => s.selectTool);
  const openFile = useStudioDoc((s) => s.openFile);
  const saveProjectFile = useStudioDoc((s) => s.saveProjectFile);
  const openProjectFile = useStudioDoc((s) => s.openProjectFile);
  const openHelpCenter = useStudioDoc((s) => s.openHelpCenter);
  const startTour = useStudioDoc((s) => s.startTour);
  const showRecommended = useStudioDoc((s) => s.helpPreferences.showRecommendedTutorials);
  const historyDepth = useStudioDoc((s) => s.historyDepth);
  const layers = document?.layers ?? [];
  const unsaved = useStudioDoc(projectUnsaved);
  const plan = document ? planRender(document) : null;
  const openInputRef = useRef<HTMLInputElement | null>(null);
  const projectInputRef = useRef<HTMLInputElement | null>(null);
  const recommendedTutorials = availableOnly(IMAGE_STUDIO_HELP.tours).filter((t) => t.kind === "tutorial").slice(0, 4);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto px-4 pb-6 pt-3.5" data-testid="studio-home-overview">
      <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-primary">Home</p>
      <h3 className="mt-1 font-serif text-[21px] font-semibold leading-[1.1] text-foreground">Document overview</h3>

      {/* document information + the file operations */}
      <div className="mt-3 rounded-[13px] border border-border bg-secondary px-3.5 py-3" data-testid="studio-home-docinfo">
        {document && plan ? (
          <>
            <p className="truncate text-[13px] font-semibold text-foreground">{document.name}</p>
            <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[11.5px]">
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">Source</dt>
                <dd className="font-mono text-foreground">{document.asset.width} × {document.asset.height}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">Output</dt>
                <dd className="font-mono text-foreground">{plan.outputW} × {plan.outputH}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">Layers</dt>
                <dd className="font-mono text-foreground">{layers.length}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">Edits</dt>
                <dd className="font-mono text-foreground">{historyDepth.past}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">Format</dt>
                <dd className="font-mono text-foreground">{document.asset.mimeType.replace("image/", "").toUpperCase()}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">File</dt>
                <dd className="font-mono text-foreground">{Math.max(1, Math.round((asset?.file.size ?? document.asset.fileSize) / 1024))} KB</dd>
              </div>
            </dl>
            <p className="mt-2 text-[11.5px] font-semibold text-primary" data-testid="studio-home-saved-state">
              {unsaved ? "Changes exist that are in no project file yet" : "Everything you see is saved in a file you hold"}
            </p>
          </>
        ) : (
          <p className="text-[12.5px] leading-relaxed text-muted-foreground">
            No document open. A photo you drop on the stage becomes the document; every tool in
            every tab then works on it.
          </p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => openInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-[10px] border border-border bg-card px-3 py-2 text-[12px] font-semibold text-foreground transition hover:border-primary/40"
          data-testid="studio-home-open"
        >
          <FolderOpen className="size-3.5" aria-hidden />
          Open image
        </button>
        <input
          ref={openInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label="Open a photo into the Studio"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void openFile(file);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => projectInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-[10px] border border-border bg-card px-3 py-2 text-[12px] font-semibold text-foreground transition hover:border-primary/40"
          data-testid="studio-home-open-project"
        >
          <FolderOpen className="size-3.5" aria-hidden />
          Open project (.fsproj)
        </button>
        <input
          ref={projectInputRef}
          type="file"
          accept=".fsproj,application/json"
          className="hidden"
          aria-label="Open a saved FreeSeak project"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void openProjectFile(file);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => void saveProjectFile()}
          disabled={!document}
          className="inline-flex items-center gap-1.5 rounded-[10px] border border-border bg-card px-3 py-2 text-[12px] font-semibold text-foreground transition hover:border-primary/40 disabled:opacity-40"
          data-testid="studio-home-save-project"
        >
          <Save className="size-3.5" aria-hidden />
          Save project
        </button>
        <button
          type="button"
          onClick={() => useStudioDoc.getState().setNewDocPrompt(true)}
          className="inline-flex items-center gap-1.5 rounded-[10px] border border-border bg-card px-3 py-2 text-[12px] font-semibold text-foreground transition hover:border-primary/40"
          aria-label="Create a new blank document"
          data-testid="studio-home-new-document"
        >
          <FilePlus2 className="size-3.5" aria-hidden />
          New document
        </button>
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
        A new blank document replaces the current one — the header's New Document asks first when
        work would be lost, and Save As keeps the editable project under a new name.
      </p>

      {/* quick actions */}
      <p className="mt-4 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Quick actions</p>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5" data-testid="studio-home-quick-actions">
        {QUICK_ACTIONS.map((a) => {
          const real = Boolean(imageToolById(a.toolId));
          return (
            <button
              key={a.label}
              type="button"
              onClick={() => selectTool(a.toolId)}
              className={`rounded-[11px] border px-2.5 py-2 text-left transition ${
                real ? "border-border bg-card hover:border-primary/40" : "border-dashed border-border bg-muted/40 hover:border-primary/30"
              }`}
              aria-label={`${a.label} — ${a.note}`}
            >
              <span className={`block text-[12px] font-semibold ${real ? "text-foreground" : "text-muted-foreground"}`}>{a.label}</span>
              <span className="mt-0.5 block text-[10.5px] leading-snug text-muted-foreground">{a.note}</span>
            </button>
          );
        })}
      </div>

      {/* suggested operations — read from the real document */}
      {document && (
        <>
          <p className="mt-4 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Suggested for this photo</p>
          <ul className="mt-1.5 flex flex-col gap-1" data-testid="studio-home-suggestions">
            {!layers.some((l) => l.type === "enhance") && (
              <Suggestion text="No enhancement yet — Auto Enhance is the fastest first move." onClick={() => selectTool("enhance-image")} />
            )}
            {!layers.some((l) => l.type === "crop") && (
              <Suggestion text="The full frame is still in — a tighter crop often improves it." onClick={() => selectTool("crop-image")} />
            )}
            {!layers.some((l) => l.type === "privacy") && (
              <Suggestion text="Sharing it? Check what its metadata reveals first." onClick={() => selectTool("privacy-guard")} />
            )}
            {layers.length > 0 && (
              <Suggestion text="Every edit is a layer — revisit or reorder them in the Layers tab." onClick={() => selectTool("layer-properties")} />
            )}
          </ul>
        </>
      )}

      {/* getting started */}
      <p className="mt-4 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Getting started</p>
      <ol className="mt-1.5 flex flex-col gap-1.5" data-testid="studio-home-getting-started">
        {GETTING_STARTED.map((g) => (
          <li key={g.step} className="flex gap-2 text-[12px] leading-relaxed text-muted-foreground">
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-secondary font-mono text-[10px] font-bold text-primary" aria-hidden>
              {g.step}
            </span>
            <span className="text-foreground/90">{g.text}</span>
          </li>
        ))}
      </ol>

      {/* Learn Image Studio (§12.4): the tour, the docs, and the
          recommended tutorials, honest about what exists today */}
      <p className="mt-4 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Learn Image Studio</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5" data-testid="studio-home-learn">
        <button
          type="button"
          onClick={() => startTour("tour-workspace")}
          className="rounded-[10px] border border-border bg-card px-3 py-2 text-[12px] font-semibold text-foreground transition hover:border-primary/40"
          data-testid="studio-home-tour"
        >
          Take the workspace tour (3 min)
        </button>
        <button
          type="button"
          onClick={() => openHelpCenter()}
          className="rounded-[10px] border border-border bg-card px-3 py-2 text-[12px] font-semibold text-foreground transition hover:border-primary/40"
          data-testid="studio-home-help"
        >
          Open the Help Center (F1)
        </button>
      </div>
      {showRecommended && recommendedTutorials.length > 0 && (
        <ul className="mt-1.5 flex flex-col gap-1" data-testid="studio-home-tutorials">
          {recommendedTutorials.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => startTour(t.id)}
                className="flex w-full items-center justify-between gap-2 rounded-[10px] border border-border bg-card px-2.5 py-2 text-left transition hover:border-primary/40"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[12px] font-semibold text-foreground">{t.title}</span>
                  <span className="block truncate text-[10.5px] text-muted-foreground">{t.short}</span>
                </span>
                <span className="shrink-0 font-mono text-[9.5px] text-muted-foreground">{t.minutes}m</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Suggestion({ text, onClick }: { text: string; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="w-full rounded-[10px] border border-border bg-card px-2.5 py-2 text-left text-[12px] leading-relaxed text-foreground transition hover:border-primary/40"
      >
        {text}
      </button>
    </li>
  );
}
