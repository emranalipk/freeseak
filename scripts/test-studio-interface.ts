/* Image Studio v1.16.01 — the interface specification suite
 * run with: bun scripts/test-studio-interface.ts
 * Covers: "Interface.docx" (Top Tabs, Left Panel and Right Panel) — the
 * five workspace areas, the eleven top tabs, the left panel's
 * behaviours (cross-tab search, favourites, recent, the hidden-planned
 * tools), the right panel's tool header + adaptive content, the header
 * controls, the canvas view options, the bottom status bar, the
 * responsive rules, the .fsproj project file, and the interface's own
 * honesty rules (never present an unavailable engine as working). */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { STUDIO_TABS } from "../src/image-studio/registry/studio-tabs";
import { IMAGE_TOOL_DEFINITIONS, imageToolById, imageToolsForTab } from "../src/image-studio/registry/tool-registry";
import { searchTools, tabForSelection, TOOL_SEARCH_ENTRIES } from "../src/image-studio/registry/tool-search";
import { createDocument } from "../src/image-studio/document/document-factory";
import { parseProjectFile, adoptProjectLayers, PROJECT_EXTENSION } from "../src/image-studio/document/project-file";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}
const src = (rel: string) => readFileSync(join(root, rel), "utf8");

/* 1 — the top tabs: v1.16.06 (F8) — only tabs with tools; the empty
   background/filters/effects/text-graphics definitions are gone and
   return the day their engines ship */
check("the empty tabs are gone (F8): the strip carries only tabs with tools", STUDIO_TABS.filter((t) => !["home", "edit", "transform", "retouch", "layers", "enhance", "deliver"].includes(t.id)).length, 0);
check("every remaining tab id is unique and described", [
  new Set(STUDIO_TABS.map((t) => t.id)).size === STUDIO_TABS.length,
  STUDIO_TABS.every((t) => t.label.length > 0 && t.description.length > 20 && t.icon.length > 0),
], [true, true]);
check("the seven-tab strip is exactly: Home, Edit, Transform, Retouch, Layers, Enhance, Deliver", STUDIO_TABS.map((t) => t.id), ["home", "edit", "transform", "retouch", "layers", "enhance", "deliver"]);

/* 2 — every real tool lives under a real tab, in a named left-panel group */
check("every registry tool maps to a real tab", IMAGE_TOOL_DEFINITIONS.every((t) => STUDIO_TABS.some((s) => s.id === t.tab)), true);
check("every registry tool has a left-panel group label", IMAGE_TOOL_DEFINITIONS.every((t) => t.panel.length > 2), true);
check("no two tools in one tab share a group by accident — groups are deliberate", imageToolsForTab("transform").map((t) => t.panel), ["Crop", "Resize"]);
check("the edit tab carries the selection generators + the tonal map", imageToolsForTab("edit").map((t) => t.id), ["selection-rectangle", "selection-ellipse", "selection-lasso", "selection-wand", "selection-brush", "tone-image"]);
check("the enhance tab's real tool is the auto engine", imageToolsForTab("enhance").map((t) => t.id), ["enhance-image"]);
check("the retouch tab holds both brush retouch and redaction", imageToolsForTab("retouch").map((t) => t.id).sort(), ["privacy-guard", "retouch-image"]);
check("the deliver tab holds every output and generator tool", imageToolsForTab("deliver").map((t) => t.id).sort(), ["batch-image", "compress-image", "convert-image", "favicon-generator", "passport-photo"]);

/* 3 — planned tools: HIDDEN (the master plan's W1 — "hide/collapse the
   planned tools, planned out of search"). The registry data is gone:
   no planned pseudo ids, no planned groups in any panel, the search
   index holds the real registry tools only, and a tab renders only
   when its area has at least one working tool. */
check("the planned registry is deleted (no planned pseudo tools anywhere)", /PLANNED_TAB_CATEGORIES|plannedToolById/.test(src("src/image-studio/registry/studio-tabs.ts")) || /plannedToolById/.test(src("src/image-studio/registry/tool-search.ts")), false);
check("tabs render only when their area has real tools (the planned wall is gone)", /STUDIO_TABS\.filter\(\(tab\) => tab\.id === "home" \|\| tab\.id === "layers" \|\| imageToolsForTab\(tab\.id\)\.length > 0\)/.test(src("src/components/image-studio/workspace/top-tabs.tsx")), true);
check("the specification's own example is searchable: Brightness belongs to the Enhance tool, and it WORKS", searchTools("Brightness").map((r) => [r.tab, r.available]).slice(0, 1), [["enhance", true]]);
check("the empty area tabs are deleted (F8): nothing to render, nothing to hide", STUDIO_TABS.filter((t) => !["home", "edit", "transform", "retouch", "layers", "enhance", "deliver"].includes(t.id)).length, 0);
check("search reaches real tools across tabs (crop on any tab)", searchTools("crop").some((r) => r.id === "crop-image" && r.tab === "transform"), true);
check("search matches the description words too", searchTools("clone").some((r) => r.id === "retouch-image"), true);
check("every search entry is a working registry tool (planned out of search)", [TOOL_SEARCH_ENTRIES.length, TOOL_SEARCH_ENTRIES.every((e) => e.available && imageToolById(e.id) !== null)], [IMAGE_TOOL_DEFINITIONS.length, true]);
check("selection routing: pseudo panels answer, unknown ids answer null (nothing planned can be selected)", [tabForSelection("home"), tabForSelection("layer-properties"), tabForSelection("plan:effects:glitch")], ["home", "layers", null]);
check("selection routing: a real tool goes to its tab", tabForSelection("tone-image"), "edit");
check("an unknown selection has no tab (the store keeps the current one)", tabForSelection("no-such-tool"), null);

/* 4 — the tab strip + left panel sources */
const tabs = src("src/components/image-studio/workspace/top-tabs.tsx");
check("the tab strip renders STUDIO_TABS (content tabs only) with icons, the keyboard strip and the CSS indicator", [/STUDIO_TABS\.filter/.test(tabs), /StudioTabIcon/.test(tabs), /aria-current/.test(tabs), /ArrowRight/.test(tabs), /studio-tab-grow/.test(src("src/app/globals.css"))], [true, true, true, true, true]);
check("the tab strip scrolls horizontally when narrow (the responsive rule)", /overflow-x-auto/.test(tabs), true);

const left = src("src/components/image-studio/workspace/left-panel.tsx");
check("the left panel header: area name, search, collapse control", /studio-left-panel-header/.test(left) && /Search all tools/.test(left), true);
check("the left panel searches across ALL tabs (not only the active one)", /searchTools\(query\)/.test(left), true);
check("search results carry the tab they belong to", /studio-search-results/.test(left) && /tab\.label/.test(left), true);
check("categories are expandable and collapsible", /aria-expanded/.test(left) && /ChevronRight/.test(left), true);
check("favourites and recently used sections exist", /Favourites/.test(left) && /Recently used/.test(left), true);
check("favourites are star-toggles with pressed state", /studio-favourite-toggle|aria-pressed=\{starred/.test(left), true);
check("no planned rows, no disabled tool rows, no planned badge", [/aria-disabled/.test(left), /studio-planned-badge/.test(left), /not built yet/i.test(left)], [false, false, false]);
check("the Layers tab body holds the layer list + history", /LayersTabBody/.test(left) && /HistoryPanel/.test(left), true);
check("picking a layer opens its property sheet", /selectTool\("layer-properties"\)/.test(left), true);

/* 5 — the right panel sources */
const right = src("src/components/image-studio/workspace/right-panel.tsx");
check("the right panel adapts to the selection (tool, home, layer — never a planned panel)", [/ToolSettingsHost/.test(right), /HomeOverview/.test(right), /LayerPropertiesPanel/.test(right), /PlannedToolPanel/.test(right)], [true, true, true, false]);
check("the tool header: name, description, Reset, Close", /studio-tool-header/.test(right) && /studio-tool-reset/.test(right) && /studio-tool-close/.test(right), true);
check("the Reset discards only the SELECTED tool's draft (store action)", /resetToolDraft/.test(right) && /disabled=\{!draftsPending\}/.test(right), true);


const home = src("src/components/image-studio/workspace/home-overview.tsx");
check("the Home overview: doc info, quick actions, suggestions, getting started", [/studio-home-docinfo/.test(home), /Quick actions/.test(home), /studio-home-suggestions/.test(home), /studio-home-getting-started/.test(home)], [true, true, true, true]);
/* v1.16.03 (the Doors plan): the quick actions are JOB DOORS from the
   door registry — job titles in the user's words, presets applied on
   click. The planned-tool card is gone (§12: no doors to planned
   features; D0: hide the planned-tool wall). */
check("the quick actions are job doors from the registry", [/QUICK_DOOR_IDS/.test(home), /applyDoor\(door\)/.test(home), /doorById\(id\)/.test(home)], [true, true, true]);
check("the common jobs are one click: compress-to-KB, DGIP, CNIC, HEIC, Daraz, dark photo", ["compress-to-kb", "dgip-passport-photo", "hide-cnic", "heic-to-jpg", "daraz-product-image", "enhance-dark-photo"].every((id) => home.includes(id)), true);
check("no quick action points at a planned tool any more (the Doors plan's §12)", /plan:background:auto-removal/.test(home) || /Not built yet/.test(home), false);
check("the home tab opens .fsproj projects too", /studio-home-open-project/.test(home) && /openProjectFile/.test(home), true);

const layerProps = src("src/components/image-studio/workspace/layer-properties.tsx");
check("the layer property sheet shows real facts and honest limits", [/layerSummary/.test(layerProps), /Edit with the/.test(layerProps), /not supported by this layer kind yet/.test(layerProps)], [true, true, true]);

/* 6 — the header: file operations, document information, global controls */
const header = src("src/components/image-studio/workspace/studio-header.tsx");
check("file operations: Open, Import, New, Save, Save As", [/studio-open"/.test(header), /studio-import/.test(header), /studio-new-document/.test(header), /studio-save-project/.test(header), /studio-save-as/.test(header)], [true, true, true, true, true]);
check("Import is visible but honestly unavailable (disabled + reason)", /disabled[^>]*aria-disabled="true"/.test(header) && /compositing tools/.test(header), true);
check("the document information line: dims, zoom, the modified indicator", [/studio-doc-dims/.test(header), /studio-doc-zoom/.test(header), /Unsaved changes/.test(header)], [true, true, true]);
check("two separate dirty dots: unexported edits and unsaved project", [/studio-unexported-dot/.test(header), /studio-unsaved-dot/.test(header)], [true, true]);
check("global controls: Undo, Redo, Before/After, Compare, Reset View, Help, Export", [/aria-label="Undo"/.test(header), /aria-label="Redo"/.test(header), /studio-before-after/.test(header), /studio-compare-split/.test(header), /studio-reset-view/.test(header), /studio-help/.test(header), /studio-export/.test(header)], [true, true, true, true, true, true, true]);
check("Undo/Redo ride the SHARED history (a pending draft counts)", /historyDepth\.past\s*>\s*0\s*\|\|\s*draftsPending/.test(header), true);

/* 7 — the canvas: the specification's view options */
const canvas = src("src/components/image-studio/workspace/canvas-area.tsx");
check("canvas controls: grid, rulers, guides, checkerboard, split, full screen", [/studio-grid-overlay/.test(canvas), /studio-rulers/.test(canvas), /studio-guides-overlay/.test(canvas), /checkerboard/.test(canvas), /studio-split-divider/.test(canvas), /requestFullscreen/.test(canvas)], [true, true, true, true, true, true]);
check("the split shows the ORIGINAL (the source bitmap, no layers)", /liveSource/.test(canvas) && /Original/.test(canvas), true);
check("the split divider is a labelled, draggable separator", /role="separator"/.test(canvas) && /aria-valuenow/.test(canvas), true);
check("the rulers measure in document pixels against the real displayed size", /cssPerDoc/.test(canvas) && /ResizeObserver/.test(canvas), true);
check("the zoom + pan fixes stay: one width number, hand tool, space", [/zoom\.mode === "pct"/.test(canvas), /Hand/.test(canvas), /e\.code !== "Space"/.test(canvas)], [true, true, true]);
check("Reset View zeroes the pan without touching edits", /viewResetSeq/.test(canvas) && /setPan\(\{ x: 0, y: 0 \}/.test(canvas), true);
check("view options never touch the document (store UI slice only)", /runCommand/.test(canvas), false);

/* 8 — the status bar */
const status = src("src/components/image-studio/workspace/status-bar.tsx");
check("the status bar: dims, zoom, tool, processing, memory, the receipt", [/studio-status-dims/.test(status), /studio-status-zoom/.test(status), /studio-status-tool/.test(status), /studio-status-processing/.test(status), /studio-status-memory/.test(status), /Uploaded to servers: 0 files/.test(status)], [true, true, true, true, true, true]);

/* 9 — the workspace: five areas, responsive, layout memory, dialogs */
const ws = src("src/components/image-studio/workspace/image-studio-workspace.tsx");
check("the five areas + the status bar are the frame", [/StudioHeader/.test(ws), /TopTabs/.test(ws), /LeftPanel/.test(ws), /CanvasArea/.test(ws), /RightPanel/.test(ws), /StatusBar/.test(ws)], [true, true, true, true, true, true]);
check("desktop: both panels are resizable columns with drag handles", [/studio-left-resizer/.test(ws), /studio-right-resizer/.test(ws), /startPanelResize/.test(ws)], [true, true, true]);
check("mobile: the left panel is a drawer, the right panel a bottom sheet", /w-\[88%\]/.test(ws) && /rounded-t-\[20px\]/.test(ws), true);
check("phones start with the sheets closed, the stage is the screen", /window\.innerWidth < 1024/.test(ws), true);
check("the MobileShell's bottom bar: Tools · Adjust · Download at thumb reach", [/studio-mobile-bar/.test(ws), /studio-mobile-tools/.test(ws), /studio-mobile-adjust/.test(ws), /studio-mobile-export/.test(ws), /Download/.test(ws)], [true, true, true, true, true]);
check("the settings sheet peeks and expands (peek/expand bottom sheet)", [/studio-sheet-peek/.test(ws), /setRightSheetExpanded/.test(ws), /data-sheet=/.test(ws)], [true, true, true]);
check("the layout is remembered between sessions (the prefs module)", /loadWorkspacePrefs/.test(ws) && /saveWorkspacePrefs/.test(ws), true);
check("the skip link is the first Tab stop (a11y)", /studio-skip-link/.test(ws) && /Skip to the editor/.test(ws), true);
check("pinch-to-zoom drives the store's zoom (two-pointer span)", /pinchStart/.test(src("src/components/image-studio/workspace/canvas-area.tsx")), true);
check("the progress ring is honest-only: the store publishes, the bar renders", [/jobProgress/.test(src("src/image-studio/document/document-store.ts")), /ProgressRing/.test(src("src/components/image-studio/workspace/status-bar.tsx")), /studio-progress-ring/.test(src("src/components/image-studio/workspace/progress-ring.tsx"))], [true, true, true]);
check("the canvas shimmers while recompositing (render state)", /studio-shimmer/.test(src("src/components/image-studio/workspace/canvas-area.tsx")), true);
check("beforeunload guards unsaved work at the browser's exit", /beforeunload/.test(ws), true);
check("the export receipt prints (mint check + receipt print)", [/studio-receipt/.test(ws), /printReceipt/.test(ws), /studio-receipt/.test(src("src/app/globals.css"))], [true, true, true]);
check("the dialogs and the help overlays: close, help center, welcome, tour, tips, new document, save as", [/CloseDialog/.test(ws), /HelpCenter/.test(ws), /WelcomeDialog/.test(ws), /TourController/.test(ws), /TipOfTheDay/.test(ws), /NewDocumentDialog/.test(ws), /SaveAsDialog/.test(ws)], [true, true, true, true, true, true, true]);
check("no fake coming-soon in the workspace", /coming soon/i.test(ws), false);

/* 10 — the project file (.fsproj): Save Project / Save As / Open Project */
const dialogs = src("src/components/image-studio/workspace/studio-dialogs.tsx");
check("New Document builds a real blank canvas through the ordinary open path", /createElement\("canvas"\)/.test(dialogs) && /openFile\(/.test(dialogs) && /Untitled-/.test(dialogs), true);
check("New Document warns when the current document would be replaced with unsaved work", /role="alert"/.test(dialogs) && /replaces\s+it/.test(dialogs), true);
check("Save As renames as one undoable step, then saves", /renameDocument/.test(dialogs) && /saveProjectFile\(\)/.test(dialogs), true);
check("the help replaces the old dialog: the header opens the Help Center (F1)", /openHelpCenter\(\)/.test(src("src/components/image-studio/workspace/studio-header.tsx")) && /F1/.test(ws), true);
/* v1.16.03 — the Doors contract's studio wiring */
check("the workspace parses the arrival once (the Doors contract, §6)", /arriveFromLocation\(window\.location\.search\)/.test(ws) && /Job loaded/.test(ws), true);
check("an unknown link is gentle, never a broken page (§6)", /opened normally/.test(ws) && /toast\.message/.test(ws), true);
check("the header shows the job chip, dismissible — an entrance, not a cage", [/studio-job-chip/.test(header), /studio-job-dismiss/.test(header), /dismissJob\(\)/.test(header)], [true, true, true]);
check("an export offers the continuation door (§3.5)", /Next: /.test(ws) && /doorsForTool/.test(ws), true);
check("the store holds the job and applies its pending patches at open", [/job: StudioJob \| null/.test(src("src/image-studio/document/document-store.ts")), /applyPendingJobPatches/.test(src("src/image-studio/document/document-store.ts")), /dismissJob: /.test(src("src/image-studio/document/document-store.ts"))], [true, true, true]);
check("the passport and batch panels consume a door's seed once", [/consumeJobSeed\("passport-photo"\)/.test(src("src/components/image-studio/workspace/tools/passport-settings.tsx")), /consumeJobSeed\("batch-image"\)/.test(src("src/components/image-studio/workspace/tools/batch-settings.tsx"))], [true, true]);
check("the homepage carries the job-cards grid, PK and global variants", [/DoorsGrid/.test(src("src/components/site/home-page.tsx")), /audience=\{region === "pk" \? "pk" : "global"\}/.test(src("src/components/site/home-page.tsx")), /<HomePage region="pk" \/>/.test(src("src/app/(site)/pk/page.tsx"))], [true, true, true]);

const projectSrc = src("src/image-studio/document/project-file.ts");
check("a project file embeds the source photo (nothing is uploaded to reopen)", /dataUrl/.test(projectSrc) && /readAsDataURL/.test(projectSrc), true);
check("a damaged project refuses with a sentence, never a half-load", /not valid JSON/.test(projectSrc) && /is not a FreeSeak project/.test(projectSrc), true);
check("the project's layers are validated against the real photo at adopt time", /adoptProjectLayers/.test(projectSrc) && /validateDocument/.test(projectSrc), true);
check("the file extension is .fsproj", PROJECT_EXTENSION, ".fsproj");

/* 11 — the project file's pure behaviour (parse + adopt) */
const doc = createDocument({
  id: "asset-1",
  fileName: "holiday.jpg",
  mimeType: "image/jpeg",
  fileSize: 1024,
  width: 4000,
  height: 3000,
});
const goodProject = JSON.stringify({
  kind: "freeseak-project",
  version: 1,
  savedAt: "2026-12-13T00:00:00.000Z",
  document: {
    schemaVersion: 1,
    name: "Holiday edit",
    layers: [
      {
        id: "l-1",
        name: "Rotate 90",
        enabled: true,
        visible: true,
        locked: false,
        type: "transform",
        rotation: 90,
        flipH: false,
        flipV: false,
      },
    ],
    exportSettings: { format: "png", qualityPct: null, targetKB: null },
  },
  source: { fileName: "holiday.jpg", mimeType: "image/jpeg", dataUrl: "data:image/jpeg;base64,aGk=" },
});
const parsed = parseProjectFile(goodProject);
check("a well-formed project parses", parsed.ok, true);
if (parsed.ok) {
  const adopted = adoptProjectLayers(doc, parsed.project);
  check("the saved layers fold into the fresh document", [adopted.layers.length, adopted.layers[0]?.name, adopted.name], [1, "Rotate 90", "Holiday edit"]);
  check("the saved export settings travel with it", adopted.exportSettings.format, "png");
}
check("not JSON refuses", parseProjectFile("{oops").ok, false);
check("a non-project JSON refuses", parseProjectFile("{}").ok, false);
check("a newer file version refuses honestly", parseProjectFile(JSON.stringify({ kind: "freeseak-project", version: 2, document: { name: "x", layers: [] }, source: { fileName: "x.jpg", dataUrl: "data:image/jpeg;base64,aGk=" } })).ok, false);
check("an unknown layer kind refuses", (() => {
  const bad = JSON.parse(goodProject) as { document: { layers: unknown[] } };
  bad.document.layers = [{ id: "l-9", name: "Mystery", enabled: true, visible: true, locked: false, type: "ai-magic" }];
  return parseProjectFile(JSON.stringify(bad)).ok;
})(), false);
check("a layer that does not fit this photo refuses at adopt time (never half-applies)", (() => {
  const cropped = JSON.parse(goodProject) as {
    document: {
      layers: { id: string; name: string; enabled: boolean; visible: boolean; locked: boolean; type: string; rect: { x: number; y: number; w: number; h: number }; straightenDeg: number }[];
    };
  };
  cropped.document.layers = [
    { id: "l-2", name: "Off the frame", enabled: true, visible: true, locked: false, type: "crop", rect: { x: 0, y: 0, w: 99999, h: 1 }, straightenDeg: 0 },
  ];
  const p = parseProjectFile(JSON.stringify(cropped));
  if (!p.ok) return "parse refused";
  try {
    adoptProjectLayers(doc, p.project);
    return "adopted a crop that reaches outside the image";
  } catch (err) {
    return err instanceof Error ? "refused" : "wrong error";
  }
})(), "refused");

/* 12 — the interface's honesty rules, repo-wide */
const offenders: string[] = [];
const scan = (dir: string) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) scan(p);
    else if (/\.(tsx?)$/.test(name)) {
      const text = readFileSync(p, "utf8");
      if (/localStorage|sessionStorage|indexedDB/.test(text)) offenders.push(p.replace(root + "/", ""));
    }
  }
};
scan(join(root, "src/components/image-studio"));
check("the studio UI's only browser storage in the component tree is the layout prefs module", offenders, ["src/components/image-studio/workspace/workspace-prefs.ts"]);
/* v1.16.08: the owner-session module (the feature gates' private
   preview) is the storage home OUTSIDE the component tree — one scan
   over src/image-studio pins it the same way */
const gateOffenders: string[] = [];
{
  const uiDir = join(root, "src/image-studio");
  const gateScan = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      const s = statSync(p);
      if (s.isDirectory()) gateScan(p);
      else if (/\.(tsx?)$/.test(name)) {
        const text = readFileSync(p, "utf8");
        if (/localStorage|sessionStorage|indexedDB/.test(text)) gateOffenders.push(p.replace(root + "/", ""));
      }
    }
  };
  gateScan(uiDir);
}
check("the studio lib layer's browser storage is exactly the four established modules (settings, core storage, autosave, and v1.16.08's owner-session flag)", [...gateOffenders].sort(), ["src/image-studio/ui/owner-mode.ts", "src/image-studio/persistence/autosave.ts", "src/image-studio/core/storage.ts", "src/image-studio/core/settings.ts"].sort());
check("the layout prefs store layout and guidance facts only (never the document or photos)", (() => {
  const prefs = src("src/components/image-studio/workspace/workspace-prefs.ts");
  /* the FIELD names of the persisted shape — the privacy contract */
  const fields = [...prefs.matchAll(/^\s{2}(\w+):/gm)].map((m) => m[1] ?? "");
  return /leftOpen/.test(prefs) && fields.length > 8 && fields.every((f) => !/document|layer|asset|photo/i.test(f));
})(), true);
check("the onboarding facts persisted are the specification's own list", (() => {
  const prefs = src("src/components/image-studio/workspace/workspace-prefs.ts");
  return ["welcomeDone", "tourDone", "tourSkipped", "lastTourStep"].every((f) => prefs.includes(f));
})(), true);
check("the document store still persists nothing", /localStorage|sessionStorage|indexedDB/.test(src("src/image-studio/document/document-store.ts")), false);

/* 13 — the reduced-motion fix (the v1.16.0 axe finding) */
check("the reduced-motion rule starts no transitions (0s duration + 0s delay)", /transition-duration: 0s !important;/.test(src("src/app/globals.css")) && /transition-delay: 0s !important;/.test(src("src/app/globals.css")), true);

/* 14 — the browser audit learned the v1.16.0 lesson */
const audit = src("scripts/browser-audit.mjs");
check("axe measures the SETTLED page (waits for animations and transitions)", /waitForFunction[\s\S]*?getAnimations\(\)/.test(audit), true);
check("the wordmark exception is adjudicated PER NODE — other nodes fail the gate", /wordmark\.length/.test(audit) && /others\.length > 0/.test(audit), true);

console.log(failures === 0 ? "\nALL INTERFACE TESTS PASSED" : `\n${failures} INTERFACE TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
