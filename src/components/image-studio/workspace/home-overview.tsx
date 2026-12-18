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

import { useRef, useState } from "react";
import { FilePlus2, FolderOpen, Save } from "lucide-react";
import { useStudioDoc, projectUnsaved } from "@/image-studio/document/document-store";
import { planRender } from "@/image-studio/rendering/render-plan";
import { availableOnly } from "@/lib/help/help-registry";
import { IMAGE_STUDIO_HELP } from "@/image-studio/help";
import { doorById, liveDoors } from "@/lib/doors";
import { applyDoor } from "@/image-studio/doors/apply-door";
import { gateAllows, gateLabel, studioToolGate } from "@/lib/feature-gates";
import { useOwnerMode } from "@/image-studio/ui/owner-mode";
import { clearStudioData } from "@/image-studio/persistence/autosave";
import { toast } from "sonner";
import { searchTools } from "@/image-studio/registry/tool-search";
import { STUDIO_TABS } from "@/image-studio/registry/studio-tabs";
import { imageToolsForTab } from "@/image-studio/registry/tool-registry";

/* quick actions are JOB DOORS now (the Doors plan's §11 D0: "Home
 * quick actions become job doors"): the title is the job in the user's
 * words, the note is the honest one-liner, and clicking applies the
 * door's preset through the ordinary studio paths. The planned-tool
 * card is gone — §12: "not doors to planned features", and D0's
 * "hide planned-tool wall". */
const QUICK_DOOR_IDS = [
  "compress-to-kb",
  "dgip-passport-photo",
  "hide-cnic",
  "heic-to-jpg",
  "daraz-product-image",
  "enhance-dark-photo",
  "pk-form-photo",
  "batch-sellers",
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
  /* the feature gates (v1.16.08): one subscription for the whole home —
     the owner's preview opens the gated entrances */
  const ownerOk = useOwnerMode((s) => s.unlocked);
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
      {/* the mobile home arrangement (the master plan's W1): a STICKY
          job search first — people arrive for jobs, not tool names —
          searching both the door registry (the jobs) and the tools.
          Desktop keeps its own arrangement; this block is phone-only. */}
      <div className="sticky top-0 z-10 -mx-4 mb-2 bg-background/95 px-4 pb-2 pt-1 backdrop-blur lg:hidden" data-testid="studio-home-search">
        <HomeJobSearch />
      </div>
      <p className="font-mono text-[12px] uppercase tracking-[0.22em] text-primary">Home</p>
      <h3 className="mt-1 font-serif text-[21px] font-semibold leading-[1.1] text-foreground">Document overview</h3>

      {/* document information + the file operations */}
      <div className="mt-3 rounded-[13px] border border-border bg-secondary px-3.5 py-3" data-testid="studio-home-docinfo">
        {document && plan ? (
          <>
            <p className="truncate text-[13px] font-semibold text-foreground">{document.name}</p>
            <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[12px]">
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
            <p className="mt-2 text-[12px] font-semibold text-primary" data-testid="studio-home-saved-state">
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
      <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
        A new blank document replaces the current one — the header's New Document asks first when
        work would be lost, and Save As keeps the editable project under a new name.
      </p>

      {/* the clear-data control (the master plan's W2): one honest
          button — the autosaved session and every studio preference on
          this device, gone together */}
      <div className="mt-3 flex items-center justify-between gap-2 rounded-[11px] border border-border bg-card px-3 py-2">
        <span className="min-w-0 text-[12px] leading-snug text-muted-foreground">
          Autosave keeps your last session on this device (IndexedDB). Clear it and every studio preference.
        </span>
        <button
          type="button"
          onClick={() => {
            void clearStudioData().then(() => {
              toast.success("Studio data cleared", { description: "The autosaved session, recents and preferences are gone from this device." });
            });
          }}
          className="shrink-0 rounded-[10px] border border-border bg-secondary px-2.5 py-1.5 text-[12px] font-semibold text-foreground/80 transition hover:border-destructive/40 hover:text-foreground"
          data-testid="studio-clear-data"
        >
          Clear studio data
        </button>
      </div>

      {/* quick actions — the job doors (each click applies the door's
          preset and shows the job chip in the header) */}
      <p className="mt-4 text-[12px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Quick actions — common jobs</p>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5" data-testid="studio-home-quick-actions">
        {QUICK_DOOR_IDS.map((id) => {
          const door = doorById(id);
          if (!door) return null;
          /* the feature gates (v1.16.08): a quick action whose job is
             still "soon" shows the badge and waits — never a dead end */
          const gate = studioToolGate(door.tool);
          const open = gateAllows(gate, ownerOk);
          return (
            <button
              key={door.id}
              type="button"
              onClick={() => (open ? applyDoor(door) : undefined)}
              disabled={!open}
              title={!open ? `${door.title} is still in the workshop — coming soon.` : undefined}
              className={`rounded-[11px] border border-border bg-card px-2.5 py-2 text-left transition ${open ? "hover:border-primary/40" : "cursor-not-allowed opacity-60"}`}
              aria-label={`${door.title} — ${door.short}`}
            >
              <span className="flex items-center justify-between gap-1.5">
                <span className="block truncate text-[12px] font-semibold text-foreground" title={door.title}>
                  {door.title}
                </span>
                {gateLabel(gate) && (
                  <span className="shrink-0 rounded-full bg-secondary px-1.5 py-px font-mono text-[8.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground" data-gate={gate}>
                    {gateLabel(gate)}
                  </span>
                )}
              </span>
              <span className="mt-0.5 block text-[12px] leading-snug text-muted-foreground">{door.short.slice(0, 74)}{door.short.length > 74 ? "…" : ""}</span>
            </button>
          );
        })}
      </div>

      {/* the compact catalogue (the mobile home's last block): every
          working tool in dense rows, grouped by area — the full studio
          is one tap away, nothing hidden, nothing removed */}
      <div className="mt-5 lg:hidden" data-testid="studio-home-catalogue">
        <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Every tool</p>
        <div className="mt-1.5 flex flex-col gap-1">
          {STUDIO_TABS.filter((t) => t.id !== "home" && t.id !== "layers").flatMap((t) =>
            imageToolsForTab(t.id).map((tool) => {
              /* the feature gates (v1.16.08): gated tools stay listed with
                 their badge; a soon tool refuses to open for a visitor */
              const gate = studioToolGate(tool.id);
              const open = gateAllows(gate, ownerOk);
              const badge = gateLabel(gate);
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => (open ? selectTool(tool.id) : undefined)}
                  disabled={!open}
                  title={!open ? `${tool.name} is still in the workshop — coming soon.` : undefined}
                  className={`flex min-h-[44px] items-center justify-between rounded-[11px] border border-border bg-card px-3 text-left ${open ? "" : "cursor-not-allowed opacity-60"}`}
                >
                  <span className="text-[12px] font-semibold text-foreground">{tool.name}</span>
                  <span className="flex items-center gap-1.5">
                    {badge && (
                      <span className="rounded-full bg-secondary px-1.5 py-px font-mono text-[8.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground" data-gate={gate}>
                        {badge}
                      </span>
                    )}
                    <span className="font-mono text-[12px] uppercase text-muted-foreground">{t.label}</span>
                  </span>
                </button>
              );
            }),
          )}
        </div>
      </div>

      {/* suggested operations — read from the real document */}
      {document && (
        <>
          <p className="mt-4 text-[12px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Suggested for this photo</p>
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
      <p className="mt-4 text-[12px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Getting started</p>
      <ol className="mt-1.5 flex flex-col gap-1.5" data-testid="studio-home-getting-started">
        {GETTING_STARTED.map((g) => (
          <li key={g.step} className="flex gap-2 text-[12px] leading-relaxed text-muted-foreground">
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-secondary font-mono text-[12px] font-bold text-primary" aria-hidden>
              {g.step}
            </span>
            <span className="text-foreground/90">{g.text}</span>
          </li>
        ))}
      </ol>

      {/* Learn Image Studio (§12.4): the tour, the docs, and the
          recommended tutorials, honest about what exists today */}
      <p className="mt-4 text-[12px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Learn Image Studio</p>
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
                  <span className="block truncate text-[12px] text-muted-foreground">{t.short}</span>
                </span>
                <span className="shrink-0 font-mono text-[12px] text-muted-foreground">{t.minutes}m</span>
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

/* the mobile sticky job search: doors (the jobs) AND tools, in the
   user's words — picking a job applies its preset; picking a tool
   selects it. The input is 44px tall on touch, labelled, and clears
   with the × when it holds text. */
function HomeJobSearch() {
  const selectTool = useStudioDoc((s) => s.selectTool);
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const tools = needle ? searchTools(q).slice(0, 5) : [];
  const doors = needle
    ? liveDoors().filter((d) => d.studio === "image" && `${d.title} ${d.short}`.toLowerCase().includes(needle)).slice(0, 3)
    : [];
  const empty = needle.length > 0 && tools.length === 0 && doors.length === 0;

  return (
    <div>
      <label htmlFor="studio-home-job-search" className="sr-only">
        Search for a job or a tool
      </label>
      <div className="relative">
        <input
          id="studio-home-job-search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search a job — passport, 20 KB, HEIC…"
          className="h-[44px] w-full rounded-[12px] border border-border bg-card pl-3.5 pr-3 text-[12px] text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
        />
      </div>
      {(tools.length > 0 || doors.length > 0 || empty) && (
        <ul className="mt-1.5 flex flex-col gap-1 rounded-[12px] border border-border bg-card p-1.5" data-testid="studio-home-search-results">
          {doors.map((d) => (
            <li key={d.id}>
              <button
                type="button"
                onClick={() => applyDoor(d)}
                className="flex min-h-[44px] w-full flex-col items-start rounded-[10px] px-2.5 py-1.5 text-left transition hover:bg-secondary"
              >
                <span className="text-[12px] font-semibold text-foreground">{d.title}</span>
                <span className="font-mono text-[12px] uppercase text-primary">job · {d.preset ?? "tool"}</span>
              </button>
            </li>
          ))}
          {tools.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => selectTool(t.id)}
                className="flex min-h-[44px] w-full items-center justify-between rounded-[10px] px-2.5 py-1.5 text-left transition hover:bg-secondary"
              >
                <span className="text-[12px] font-semibold text-foreground">{t.name}</span>
                <span className="font-mono text-[12px] uppercase text-muted-foreground">{t.category}</span>
              </button>
            </li>
          ))}
          {empty && (
            <li className="px-2.5 py-2 text-[12px] text-muted-foreground">
              Nothing matches “{q}” — try the tool names in the list below.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
