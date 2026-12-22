"use client";

/**
 * FreeSeak Image Studio — the document store (v1.14.0, foundation phase;
 * v1.16.0 rebuilt around the reliability plan, tasks 1, 2, 4 and 5).
 *
 * The single owner of session state, with the directive's concerns kept
 * separate (section 9.2): DOCUMENT state (the ImageDocument + its
 * history) vs UI state (panels, zoom, selection, drafts) vs the runtime
 * asset (pixels — the asset manager owns them, the store holds the
 * reference). Nothing here touches browser storage: closing the tab
 * erases the session, exactly like the intake contract before it.
 *
 * History: the shared ValueHistory primitive (src/lib/history.ts) owns
 * document snapshots — lightweight by design, because documents hold
 * instructions and references, never pixels (section 14).
 *
 * What v1.16.0 adds to the store itself:
 *
 * ATOMIC OPEN (task 1). A photo is decoded, validated and registered
 * BEFORE it replaces anything. While it decodes the current document
 * stays on screen and stays editable; a failed, cancelled or superseded
 * open leaves it exactly as it was. Every open is a cancellable decode
 * job; a newer open stops the older one.
 *
 * TRANSACTIONAL COMMANDS (task 5). A command's RESULT is validated
 * (validate.ts) before it may replace the document; a malformed result,
 * a thrown error or an illegal transition changes nothing.
 *
 * DIRTY STATE (task 4). Three separate facts, never one flag:
 *   dirty        the document differs from the state it was opened in
 *                (nothing is ever "saved" — there is no project file);
 *   unexported   changes exist that are not in any file the person has
 *                (committed since the last export, or drafted only);
 *   draftsPending a tool holds uncommitted adjustments.
 * An export records its revision; it never marks the project saved.
 *
 * JOBS (task 2). The preview and the export run as jobs with policies:
 * a slider cancels the previous preview only, an export is stopped by the
 * person alone, and nothing paints or downloads after its job was
 * cancelled. Every render takes a LEASE on the asset, so closing or
 * replacing a document mid-render can neither leak the old pixels nor
 * pull them out from under the running job.
 *
 * The renderer (StudioRenderer) lives beside the store as a module
 * singleton: one enhance worker pool for the whole studio, disposed with
 * the document.
 */

import { create } from "zustand";
import {
  initValueHistory,
  pushValue,
  undoValue,
  redoValue,
  DEFAULT_HISTORY_CAP,
  type ValueHistory,
} from "@/lib/history";
import { isAbortError, throwIfAborted } from "@/lib/cancel";
import { imageErrorMessage } from "@/lib/image-pipeline";
import { inscribedRect, type CropRect } from "@/lib/crop-straighten";
import { PREVIEW_EDGE_LADDER, StudioRenderer, type RenderOutput } from "@/image-studio/rendering/render-engine";
import { encodeRleMask } from "@/image-studio/engines/pixel-edit-engine";
import { useSelectionStore } from "@/image-studio/selection/selection-store";
import { fitCropRect, workingDimsBefore } from "@/image-studio/rendering/render-plan";
import { PRESETS } from "@/lib/enhance-image";
import { liveSource, studioAssets, type StudioAsset } from "@/image-studio/assets/asset-manager";
import {
  estimateDocumentBytes,
  MemoryBudgetError,
  memoryFailureMessage,
  studioMemory,
  studioMemoryLimits,
} from "@/image-studio/core/memory-budget";
import { studioJobs } from "@/image-studio/core/jobs";
import { createDocument } from "@/image-studio/document/document-factory";
import {
  addLayer,
  updateLayerSettings,
  setExportSettings as exportSettingsCommand,
} from "@/image-studio/document/commands";
import { refusalFor } from "@/image-studio/document/validate";
import { documentWithDrafts, type StudioDrafts } from "@/image-studio/document/drafts";
import { layerRank } from "@/image-studio/registry/layer-registry";
import { imageToolById } from "@/image-studio/registry/tool-registry";
import { tabForSelection } from "@/image-studio/registry/tool-search";
import type { StudioTabId } from "@/image-studio/registry/studio-tabs";
import {
  adoptProjectLayers,
  parseProjectFile,
  projectSourceFile,
  ProjectRestoreError,
  serializeProject,
  PROJECT_EXTENSION,
  PROJECT_MEDIA_TYPE,
} from "@/image-studio/document/project-file";
import { downloadBlob } from "@/lib/image-pipeline";
import { exportDocument as exportFile, exportFailureMessage, type ExportResult } from "@/image-studio/export/export-manager";
import type {
  CommandResult,
  CropLayer,
  EnhanceLayer,
  ExportSettings,
  ImageDocument,
  ImageLayer,
  PrivacyLayer,
  ResizeLayer,
  ResizeSettings,
  RetouchLayer,
  ToneLayer,
} from "@/image-studio/document/document-types";
import type { EnhanceSettings } from "@/lib/enhance-image";
import type { RetouchMode, RetouchStroke } from "@/lib/retouch-engine";
import type { PrivacyKind, PrivacyRegion } from "@/lib/privacy-engine";

/** the canvas interaction slice: what pointer drags DO right now */
export interface CanvasInteraction {
  mode: "none" | "retouch-brush" | "select" | "privacy-region" | "wb-pick";
  /** v1.16.13b (Part 3.3): which selection tool the canvas drag draws —
      rectangle, ellipse or freehand lasso (the wand stays retired) */
  selectionKind: "rectangle" | "ellipse" | "lasso";
  retouchBrush: { mode: RetouchMode; sizePct: number; strength: number; cloneOffset: { x: number; y: number }; block?: number };
  /** v1.16.13b: the white-balance eyedropper's last sample, 0-255 RGB —
      the panel shows the swatch; null until a point is picked */
  wbSample: [number, number, number] | null;
  privacyBrush: { kind: PrivacyKind; strength: number };
}

export const DEFAULT_CANVAS_INTERACTION: CanvasInteraction = {
  mode: "none",
  retouchBrush: { mode: "blur", sizePct: 0.08, strength: 60, cloneOffset: { x: -0.12, y: 0 } },
  wbSample: null,
  selectionKind: "rectangle",
  privacyBrush: { kind: "blur", strength: 60 },
};

export type ZoomState = { mode: "fit" } | { mode: "pct"; pct: number };

/**
 * the canvas view options (v1.16.01, the interface specification §6.1):
 * grid, rulers, guides, the transparency checkerboard and the split
 * comparison. Pure UI state — none of them touches a pixel of the
 * document, and every one is reversible with one click.
 */
export interface CanvasViewOptions {
  grid: boolean;
  rulers: boolean;
  guides: boolean;
  checkerboard: boolean;
  splitView: boolean;
}

export const DEFAULT_CANVAS_VIEW_OPTIONS: CanvasViewOptions = {
  grid: false,
  rulers: false,
  guides: false,
  checkerboard: true,
  splitView: false,
};

/** the workspace layout's desktop defaults (resizable within these bounds) */
export const PANEL_WIDTH_BOUNDS = { min: 248, max: 460, defaultLeft: 288, defaultRight: 330 } as const;

/** something the studio must tell the person: shown as a toast and announced */
export interface StudioNotice {
  kind: "error" | "info" | "success";
  text: string;
  /** a new number per notice, so the same sentence twice still re-announces */
  seq: number;
}

/** the three dirty-state facts, always derived together */
export interface DirtyState {
  dirty: boolean;
  unexported: boolean;
  draftsPending: boolean;
}

export interface StudioStoreState extends DirtyState {
  status: "intake" | "loading" | "ready";
  /** a photo is being decoded; until it is ready the current document stays */
  opening: boolean;
  document: ImageDocument | null;
  asset: StudioAsset | null;
  selectedToolId: string;
  selectedLayerId: string | null;
  leftOpen: boolean;
  rightOpen: boolean;
  rightTab: "layers" | "history";
  zoom: ZoomState;
  compare: boolean;
  /* ---- the interface specification (v1.16.01) ---- */
  /** the active functional area of the top tab strip */
  activeTab: StudioTabId;
  /** the tools the person used most recently (registry ids, newest first) */
  recentToolIds: string[];
  /** the tools the person starred in the left panel */
  favouriteToolIds: string[];
  /** desktop panel widths in px (drag-resizable within PANEL_WIDTH_BOUNDS) */
  leftWidth: number;
  rightWidth: number;
  /** canvas view options — grid, rulers, guides, checkerboard, split */
  viewOptions: CanvasViewOptions;
  /** where the split-comparison divider sits, 0-100 (% of the frame width) */
  splitPct: number;
  /** the percent a FITTED picture is displayed at right now (null = no picture) */
  fittedPct: number | null;
  /** bumps on Reset View — the canvas zeroes its pan and re-fits */
  viewResetSeq: number;
  /** the revision the last .fsproj project file was saved from (null = never) */
  projectSavedRevision: number | null;
  /** the draft counter of that save — drafted adjustments in the file too */
  projectSavedDraftRev: number | null;
  /** a project save is in flight (the header shows its state) */
  projectSaving: boolean;
  drafts: StudioDrafts;
  /** bumps with every draft change that alters the preview — the cache key uses it */
  draftRev: number;
  /** the crop overlay's live rect (document space) — overlay-only until applied */
  cropDraftRect: CropRect | null;
  /** the marquee selection (normalized 0..1 to the output frame) — UI state
      that retouch strokes and privacy regions bake in when drawn */
  selection: { x: number; y: number; w: number; h: number } | null;
  /** what a pointer drag on the canvas does (set by the tool panels) */
  interaction: CanvasInteraction;
  /** history shape for the header buttons (the stack lives in the module ref) */
  historyDepth: { past: number; future: number };
  /** labels aligned with the snapshot chain (index i = the state after change i) */
  historyLabels: string[];
  /** the last refused command's accessible reason (aria-live) */
  lastCommandError: string | null;
  /** open/close confirmation for unexported work (section 15) */
  closePrompt: boolean;
  /* the interface specification's header dialogs (v1.16.01) */
  /** the New Document dialog (blank canvas) */
  newDocPrompt: boolean;
  /** the Save As dialog (project file under a new name) */
  saveAsPrompt: boolean;
  /** the revision the document was opened in — the "pristine" mark, never moved by an export */
  checkpointRevision: number | null;
  /** the revision of the last file the person received */
  exportedRevision: number | null;
  /** the draft counter of the last export — the adjustments that were
   * still in draft (shown in the preview) went into that file too */
  exportedDraftRev: number | null;
  /** a draft was reverted with Undo and Redo can bring it back */
  draftRedo: boolean;
  exporting: boolean;
  notice: StudioNotice | null;
  /** the Hand tool is on (button or held Space): drags pan the picture */
  handActive: boolean;
  /** v1.16.07 — the Move tool (the bottom bar, next to the Hand) */
  moveActive: boolean;
  rendering: boolean;
  previewSeq: number;
  renderError: string | null;
  /* ---- the Help & Guidance system (v1.16.02, the HELP.docx spec) ---- */
  /** the Help Center drawer is open; the article it should land on, if any */
  helpOpen: boolean;
  helpArticleId: string | null;
  /** the first-time welcome dialog (shown once, replayable from Help) */
  welcomeOpen: boolean;
  /** the running tour/tutorial: id, step, and whether it runs on a demo document */
  tour: { activeTourId: string | null; stepIndex: number; demo: boolean };
  /** explanation depth — affects wording, NEVER tool access (the spec's §9.3) */
  guidanceLevel: "beginner" | "standard" | "advanced";
  helpPreferences: StudioHelpPreferences;
  /** the onboarding facts that persist between visits (the spec's §3.4) */
  onboarding: StudioOnboardingState;
  /* ---- the Doors system (v1.16.03) ---- */
  /** the job a door opened the studio with (null = no job arrived) */
  job: StudioJob | null;
  /** which tool's page opened the current image (v1.16.13b — the session
      rule: a photo belongs to the tool that opened it; other tool pages
      start clean unless the person explicitly carries it over) */
  openedByToolId: string | null;
  /* ---- the progress system (v1.16.04, the master plan): the status
     bar's ring renders ONLY from this — a real number when a job has
     one, indeterminate when it does not, absent for instant work */
  jobProgress: { label: string; percent: number | null; cancel?: () => void } | null;
  /** the mobile bottom sheet's peek/expand state (the MobileShell) */
  rightSheetExpanded: boolean;
}

/** the Help & Guidance preference switches (the spec's §15) */
export interface StudioHelpPreferences {
  showTips: boolean;
  showRecommendedTutorials: boolean;
  showNewFeatureIntros: boolean;
  tooltipsEnabled: boolean;
  tooltipDelayMs: number;
}

export const DEFAULT_HELP_PREFERENCES: StudioHelpPreferences = {
  showTips: true,
  showRecommendedTutorials: true,
  showNewFeatureIntros: true,
  tooltipsEnabled: true,
  tooltipDelayMs: 400,
};

/** what the studio remembers about the first-time experience (§3.4) */
export interface StudioOnboardingState {
  welcomeDone: boolean;
  tourDone: boolean;
  tourSkipped: boolean;
  /** an interrupted workspace tour resumes from here */
  lastTourStep: { tourId: string; step: number } | null;
}

/* ---- the Doors system (v1.16.03, the Doors plan's §6 contract) ---- */

/** the preset patches a door may carry — applied when a document exists
 *  at arrival, or right after the photo opens when it does not */
export interface JobPatches {
  export?: Partial<Pick<ExportSettings, "format" | "qualityPct" | "targetKB">>;
  drafts?: { enhance?: EnhanceSettings; resize?: ResizeSettings };
  privacyBrush?: { kind: PrivacyKind; strength: number };
}

/** the job a door opened the studio with: the header chip, its seed for
 *  panels with local state, and the patches still waiting for a photo */
export interface StudioJob {
  doorId: string;
  title: string;
  toolId: string;
  presetId: string | null;
  /** patches applied already (a document was open at arrival)? */
  applied: boolean;
  /** patches waiting for the photo to open */
  pending: JobPatches;
  /** seeds a tool panel with LOCAL state consumes once (passport, batch) */
  seed: Record<string, unknown> | null;
}

export interface StudioStoreActions {
  /** decode, validate and register — atomically replaces the document.
   * `adopt` (project restore) folds saved layers into the fresh document
   * inside the open's success path, after the decode and before history. */
  openFile: (_file: File, _adopt?: (_doc: ImageDocument) => ImageDocument) => Promise<void>;
  /** stop the open in flight; the current document (if any) stays */
  cancelOpen: () => void;
  requestClose: () => void;
  /** v1.16.07 — the selection actions: erase / fill / gradient / move,
   *  committed as a reversible pixelEdit layer over the masked region */
  commitPixelEdit: (
    _action:
      | { kind: "erase" }
      | { kind: "fill"; fill: { kind: "solid" | "gradient"; color: string; colorTo?: string; direction?: "h" | "v" | "diag" | "radial" } }
      | { kind: "move"; dx: number; dy: number },
    _mask: { data: Uint8Array; width: number; height: number },
  ) => void;
  setMoveActive: (_active: boolean) => void;
  confirmClose: () => void;
  cancelClose: () => void;
  closeDocument: () => void;
  selectTool: (_id: string) => void;
  selectLayer: (_id: string | null) => void;
  toggleLeft: () => void;
  toggleRight: () => void;
  setRightTab: (_tab: "layers" | "history") => void;
  setZoom: (_zoom: ZoomState) => void;
  setCompare: (_compare: boolean) => void;
  /* ---- the interface specification (v1.16.01) ---- */
  /** switch the active functional area (never touches the document) */
  setActiveTab: (_tab: StudioTabId) => void;
  /** star or unstar a tool in the left panel */
  toggleFavourite: (_toolId: string) => void;
  /** one canvas view option at a time */
  setViewOption: (_option: keyof CanvasViewOptions, _value: boolean) => void;
  /** move the split-comparison divider (0-100) */
  setSplitPct: (_pct: number) => void;
  /** the canvas reports the percent a fitted picture occupies */
  setFittedPct: (_pct: number | null) => void;
  /** restore the default viewport: fit + zero pan, image edits untouched */
  resetView: () => void;
  /** resize a side panel (desktop) */
  setPanelWidth: (_side: "left" | "right", _px: number) => void;
  /** panels, widths and view options back to the defaults */
  /** save the editable project as a .fsproj file (source photo + layers) */
  saveProjectFile: () => Promise<void>;
  /** open a .fsproj back into the studio (validate first, then the open path) */
  openProjectFile: (_file: File) => Promise<void>;
  /** discard the SELECTED tool's uncommitted adjustments (the right panel's Reset) */
  resetToolDraft: () => void;
  /* the interface specification's header dialogs (v1.16.01) */
  setNewDocPrompt: (_open: boolean) => void;
  setSaveAsPrompt: (_open: boolean) => void;
  /* ---- the Help & Guidance system (v1.16.02) ---- */
  /** open the Help Center, optionally landing on one article */
  openHelpCenter: (_articleId?: string) => void;
  closeHelpCenter: () => void;
  /** the first-time welcome dialog */
  setWelcomeOpen: (_open: boolean) => void;
  /** the welcome is done (completed or skipped) — persisted */
  completeWelcome: () => void;
  /** start a tour/tutorial (demo = run it on a generated demonstration photo) */
  startTour: (_tourId: string, _demo?: boolean) => void;
  /** set the running tour's position (the controller applies each step's focus) */
  setTourState: (_activeTourId: string | null, _stepIndex: number, _demo?: boolean) => void;
  /** end the running tour; the workspace tour's completion is remembered */
  endTour: (_outcome: "finished" | "skipped") => void;
  /** beginner / standard / advanced — explanation depth only */
  setGuidanceLevel: (_level: "beginner" | "standard" | "advanced") => void;
  /** one Help & Guidance preference switch */
  setHelpPreference: (_key: keyof StudioHelpPreferences, _value: boolean | number) => void;
  /* ---- the Doors system (v1.16.03, the §6 contract) ---- */
  /** record the job a door opened (the orchestrator in image-studio/doors/apply-door) */
  setJob: (_job: StudioJob | null) => void;
  /** the user leaves the job — the door was an entrance, not a cage (§6) */
  dismissJob: () => void;
  /** a tool panel with local state consumed the job's seed, once */
  consumeJobSeed: (_toolId: string) => void;
  /* ---- the progress system (v1.16.04) ---- */
  /** a running job publishes its honest progress here (null = idle) */
  setJobProgress: (_progress: { label: string; percent: number | null; cancel?: () => void } | null) => void;
  /** the mobile sheet: peek or expanded */
  setRightSheetExpanded: (_expanded: boolean) => void;
  setDrafts: (_patch: Partial<StudioDrafts>) => void;
  clearDrafts: () => void;
  setCropDraftRect: (_rect: CropRect | null) => void;
  setSelection: (_rect: { x: number; y: number; w: number; h: number } | null) => void;
  setInteraction: (_patch: Partial<CanvasInteraction>) => void;
  /** v1.16.13b: the white-balance eyedropper (the Enhance tool's picker) */
  applyWhiteBalancePoint: (_rgb: [number, number, number]) => void;
  /** v1.16.13b: the current image WITH its pending adjustments as a File —
      the "open this image in another tool" hand-off (never downloads) */
  renderEditedToBlob: () => Promise<{ file: File; bytes: number } | null>;
  setHandActive: (_active: boolean) => void;
  /**
   * run a document command TRANSACTIONALLY: the result is validated, and
   * only a whole result that advances the same document enters history.
   * True when the command was accepted (including an honest no-change).
   */
  runCommand: (_fn: (_doc: ImageDocument) => CommandResult, _label: string) => boolean;
  applyEnhanceDraft: () => void;
  applyCropDraft: (_rect?: { x: number; y: number; w: number; h: number }) => void;
  applyResizeDraft: () => void;
  applyToneDraft: () => void;
  appendRetouchStroke: (_stroke: RetouchStroke) => void;
  undoRetouchStroke: () => void;
  applyRetouchDraft: () => void;
  clearRetouchDraft: () => void;
  addPrivacyRegion: (_region: PrivacyRegion) => void;
  removePrivacyRegion: (_index: number) => void;
  applyPrivacyDraft: () => void;
  clearPrivacyDraft: () => void;
  updateExportSettings: (_patch: Partial<ImageDocument["exportSettings"]>) => void;
  /** the active tool's pending adjustment first, then the document history */
  undo: () => void;
  redo: () => void;
  /** step the DOCUMENT history alone — the History panel's jumps */
  historyStep: (_direction: "undo" | "redo") => void;
  /** the export as a job the person can stop; resolves to the result or null */
  exportDocument: () => Promise<ExportResult | null>;
  cancelExport: () => void;
  clearNotice: () => void;
  /**
   * the preview loop: render the current document into a canvas element.
   * `maxEdge` raises the preview's long edge when the picture is viewed
   * zoomed in (the default ladder suits the fitted view).
   */
  renderPreviewInto: (_canvas: HTMLCanvasElement | null, _options?: { maxEdge?: number }) => Promise<void>;
}

export type StudioStore = StudioStoreState & StudioStoreActions;

/* ---- non-reactive runtime singletons (renderer + history stack) ---- */
let renderer: StudioRenderer | null = null;
let history: ValueHistory<ImageDocument> | null = null;

export function studioRenderer(): StudioRenderer {
  if (!renderer) {
    renderer = new StudioRenderer();
    /* v1.16.05: the live selection feeds every render (preview, export
       and the one-off generator renders — the same mask everywhere), and
       a selection change re-renders even though the document did not
       move (the cache key carries the selection revision, but the
       cache-entry canvas is dropped here as the belt to the braces).
       The wiring is guarded: a test double that replaces the renderer
       module (test-studio-store) may not carry the selection seam, and
       an open must never fail because of it. */
    try {
      renderer.setSelectionProvider(() => {
        const active = useSelectionStore.getState().active;
        if (!active || active.width < 1 || active.height < 1) return null;
        return { data: active.data, width: active.width, height: active.height, revision: useSelectionStore.getState().revision };
      });
      let lastSelRevision = useSelectionStore.getState().revision;
      useSelectionStore.subscribe((selState) => {
        if (selState.revision !== lastSelRevision) {
          lastSelRevision = selState.revision;
          renderer?.dropCache();
        }
      });
    } catch {
      /* the selection seam is optional at runtime — the store works without it */
    }
  }
  return renderer;
}

/**
 * the session is over: the renderer lets go of the stage (its cache and
 * worker pool). An export still running holds its own pixels and
 * finishes on them — only the full teardown (endStudioSession) takes
 * those too.
 */
function disposeSession(): void {
  renderer?.dispose();
  renderer = null;
  history = null;
}

function historyDepth(): { past: number; future: number } {
  if (!history) return { past: 0, future: 0 };
  return { past: history.past.length, future: history.future.length };
}

const NO_HISTORY: { past: number; future: number } = { past: 0, future: 0 };
const OPENED_LABELS: string[] = ["Document opened"];

/** the label chain starts with the opened document */
let historyLabels: string[] = ["Document opened"];

/**
 * the labels of the snapshot chain after a push. Index i must always name
 * state i — so when the history cap drops the OLDEST state, its label goes
 * with it (the v1.14.0 store kept the label and the list drifted by one
 * after the hundredth change).
 */
function labelsAfterPush(labels: string[], pastBefore: number, label: string, capped: boolean): string[] {
  /* the states up to the old present keep their labels; a discarded future loses its labels */
  const next = [...labels.slice(0, pastBefore + 1), label];
  return capped ? next.slice(1) : next;
}

/* ---- notices ------------------------------------------------------- */

let noticeSeq = 0;
const makeNotice = (kind: StudioNotice["kind"], text: string): StudioNotice => ({ kind, text, seq: ++noticeSeq });

/* ---- the open in flight -------------------------------------------- */

/** every open gets a number; a late result from an older open is ignored */
let openGeneration = 0;

/* ---- drafts that are "pending" ------------------------------------ */

type DraftKind = "crop" | "enhance" | "tone" | "resize" | "retouch" | "privacy";

/** the draft a tool owns */
const TOOL_KIND: Record<string, DraftKind> = {
  "enhance-image": "enhance",
  "tone-image": "tone",
  "resize-image": "resize",
  "crop-image": "crop",
  "retouch-image": "retouch",
  "privacy-guard": "privacy",
};

const DRAFT_ORDER: DraftKind[] = ["crop", "enhance", "tone", "resize", "retouch", "privacy"];

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

const sameRect = (a: CropRect, b: CropRect): boolean =>
  Math.round(a.x) === Math.round(b.x) &&
  Math.round(a.y) === Math.round(b.y) &&
  Math.round(a.w) === Math.round(b.w) &&
  Math.round(a.h) === Math.round(b.h);

/** the rank position a NEW crop layer takes (after every layer of rank ≤ crop) */
function cropInsertionIndex(doc: ImageDocument): number {
  const index = doc.layers.findIndex((l) => layerRank(l.type) > 1);
  return index === -1 ? doc.layers.length : index;
}

/** the area a NEW crop would cut, with a tilt applied */
function newCropArea(doc: ImageDocument, straightenDeg: number): { w: number; h: number } {
  const space = workingDimsBefore(doc, cropInsertionIndex(doc));
  const insc = inscribedRect(space.w, space.h, straightenDeg);
  return { w: Math.max(1, Math.floor(insc.w)), h: Math.max(1, Math.floor(insc.h)) };
}

/**
 * which drafts are real pending changes. A draft that equals what is
 * already committed is not a change (panels keep a working copy while
 * browsing), so "dirty" is no longer "the document has layers".
 */
export function pendingKinds(drafts: StudioDrafts, doc: ImageDocument, cropRect: CropRect | null): DraftKind[] {
  const out: DraftKind[] = [];
  const layer = (type: ImageLayer["type"]) => doc.layers.find((l) => l.type === type);

  if (drafts.retouchStrokes && drafts.retouchStrokes.length > 0) out.push("retouch");
  if (drafts.privacyRegions && drafts.privacyRegions.length > 0) out.push("privacy");

  const enhance = layer("enhance");
  if (drafts.enhance && (enhance?.type !== "enhance" || !same(enhance.settings, drafts.enhance))) out.push("enhance");

  const tone = layer("tone");
  if (drafts.tone && (tone?.type !== "tone" || !same(tone.settings, drafts.tone))) out.push("tone");

  const resize = layer("resize");
  if (drafts.resize && (resize?.type !== "resize" || !same(resize.settings, drafts.resize))) out.push("resize");

  const crop = layer("crop");
  const committedStraighten = crop?.type === "crop" ? crop.straightenDeg : 0;
  const straighten = drafts.cropStraighten;
  if (typeof straighten === "number" && straighten !== committedStraighten) out.push("crop");
  if (cropRect) {
    if (crop?.type !== "crop") {
      /* a selection that covers the whole area crops nothing */
      const area = newCropArea(doc, typeof straighten === "number" ? straighten : 0);
      if (!(cropRect.x <= 0.5 && cropRect.y <= 0.5 && cropRect.w >= area.w - 1 && cropRect.h >= area.h - 1)) out.push("crop");
    } else if (!sameRect(cropRect, crop.rect)) {
      out.push("crop");
    }
  }
  return out;
}

export function draftsPendingIn(drafts: StudioDrafts, doc: ImageDocument, cropRect: CropRect | null): boolean {
  return pendingKinds(drafts, doc, cropRect).length > 0;
}

/** the three dirty-state facts, derived — never stored by hand */
function dirtyState(s: StudioStoreState): DirtyState {
  const doc = s.document;
  if (!doc) return { dirty: false, unexported: false, draftsPending: false };
  const draftsPending = draftsPendingIn(s.drafts, doc, s.cropDraftRect);
  const dirty = doc.revision !== s.checkpointRevision;
  /* what an export contains: the committed document plus every drafted
     adjustment the preview shows — everything except the crop rectangle,
     which is drawn over the picture, not baked into it */
  const viewPending = draftsPendingIn(s.drafts, doc, null);
  const rectPending = draftsPending && !viewPending;
  const unexported =
    (dirty && doc.revision !== s.exportedRevision) ||
    (viewPending && s.draftRev !== s.exportedDraftRev) ||
    rectPending;
  return { dirty, unexported, draftsPending };
}

/** a cheap fingerprint of every tool's working copy */
function draftStamps(drafts: StudioDrafts, rect: CropRect | null): Record<DraftKind, string> {
  const strokes = drafts.retouchStrokes ?? [];
  const regions = drafts.privacyRegions ?? [];
  return {
    crop: `${typeof drafts.cropStraighten === "number" ? drafts.cropStraighten : "x"}|${
      rect ? `${Math.round(rect.x)},${Math.round(rect.y)},${Math.round(rect.w)},${Math.round(rect.h)}` : "n"
    }`,
    enhance: JSON.stringify(drafts.enhance ?? null),
    tone: JSON.stringify(drafts.tone ?? null),
    resize: JSON.stringify(drafts.resize ?? null),
    retouch: `${strokes.length}/${strokes[strokes.length - 1]?.points.length ?? 0}`,
    privacy: `${regions.length}`,
  };
}

/**
 * every state change that can move the dirty facts recomputes them. A
 * tool whose working copy changed becomes the most recent one and loses
 * its own redo — a stale adjustment must never come back over a newer one.
 */
function withDirty(s: StudioStoreState, patch: Partial<StudioStoreState>): Partial<StudioStoreState> {
  const next: StudioStoreState = { ...s, ...patch };
  if (patch.drafts !== undefined || patch.cropDraftRect !== undefined) {
    const before = draftStamps(s.drafts, s.cropDraftRect);
    const after = draftStamps(next.drafts, next.cropDraftRect);
    for (const kind of DRAFT_ORDER) {
      if (before[kind] === after[kind]) continue;
      draftRecency = [kind, ...draftRecency.filter((k) => k !== kind)];
      redoStack = redoStack.filter((unit) => unit.kind !== kind);
    }
  }
  return { ...patch, ...dirtyState(next), draftRedo: draftRedoAvailable() };
}

/**
 * drafts and selections that a document change left pointing at nothing:
 * when the LAST committed layer of a kind disappears (delete, undo of
 * its "add", history jump), that tool's working copy goes with it — the
 * preview must not keep showing a layer the person just removed.
 */
function orphanCleanup(
  s: StudioStoreState,
  prev: ImageDocument | null,
  next: ImageDocument,
): Pick<StudioStoreState, "drafts" | "cropDraftRect" | "draftRev" | "selectedLayerId"> {
  const gone = new Set<ImageLayer["type"]>();
  if (prev) {
    for (const layer of prev.layers) {
      if (!next.layers.some((l) => l.type === layer.type)) gone.add(layer.type);
    }
  }
  let drafts = s.drafts;
  let cropDraftRect = s.cropDraftRect;
  if (gone.has("crop")) {
    drafts = { ...drafts, cropStraighten: undefined };
    cropDraftRect = null;
  }
  for (const key of ["enhance", "tone", "resize"] as const) {
    if (gone.has(key)) drafts = { ...drafts, [key]: undefined };
  }
  return {
    drafts,
    cropDraftRect,
    draftRev: drafts === s.drafts ? s.draftRev : s.draftRev + 1,
    selectedLayerId: s.selectedLayerId && next.layers.some((l) => l.id === s.selectedLayerId) ? s.selectedLayerId : null,
  };
}

/* ---- undo / redo units --------------------------------------------- */

interface RevertedDraft {
  /** the tool whose working copy this unit takes back and restores */
  kind: DraftKind;
  revert: (_drafts: StudioDrafts) => StudioDrafts;
  restore: (_drafts: StudioDrafts) => StudioDrafts;
  /** the crop overlay rect to show after the revert / the restore */
  rect: { revert: CropRect | null; restore: CropRect | null } | null;
}

/** one step of undoable work: an applied change (a step of the document
    history) or a drafted adjustment that was never applied */
type UndoUnit = RevertedDraft | { kind: "history" };

/** the work Undo took back, in redo order — the LAST entry is the next
    redo. Un-applied adjustments are taken back first (the most recently
    changed tool before the others), then the applied history; Redo
    mirrors the exact reverse order */
let redoStack: UndoUnit[] = [];

/** which tool's working copy changed last — most recent first */
let draftRecency: DraftKind[] = [];

/** the redo flag the header and the History panel read: a drafted
    adjustment can come back */
const draftRedoAvailable = (): boolean => redoStack.some((unit) => unit.kind !== "history");

/** forget every redo: a new applied change, a new photo, teardown */
const clearRedo = (): void => {
  redoStack = [];
};

const without = (drafts: StudioDrafts, key: "enhance" | "tone" | "resize" | "cropStraighten"): StudioDrafts => {
  const next = { ...drafts };
  delete next[key];
  return next;
};

/** the pending change a tool holds; `kind` null takes the first pending one */
function draftUnitFor(s: StudioStoreState, kind: DraftKind | null): RevertedDraft | null {
  const doc = s.document;
  if (!doc) return null;
  const pending = pendingKinds(s.drafts, doc, s.cropDraftRect);
  const picked = kind
    ? pending.includes(kind)
      ? kind
      : null
    : (draftRecency.find((k) => pending.includes(k)) ?? DRAFT_ORDER.find((k) => pending.includes(k)) ?? null);
  if (!picked) return null;
  const d = s.drafts;
  switch (picked) {
    case "enhance":
    case "tone":
    case "resize": {
      const saved = d[picked];
      return {
        revert: (cur) => without(cur, picked),
        kind: picked,
        restore: (cur) => ({ ...cur, [picked]: saved }),
        rect: null,
      };
    }
    case "crop": {
      const savedStraighten = d.cropStraighten;
      const savedRect = s.cropDraftRect;
      return {
        kind: "crop",
        revert: (cur) => without(cur, "cropStraighten"),
        restore: (cur) => (typeof savedStraighten === "number" ? { ...cur, cropStraighten: savedStraighten } : cur),
        rect: { revert: null, restore: savedRect },
      };
    }
    case "retouch": {
      const strokes = d.retouchStrokes ?? [];
      const saved = strokes[strokes.length - 1];
      if (!saved) return null;
      return {
        kind: "retouch",
                revert: (cur) => ({ ...cur, retouchStrokes: (cur.retouchStrokes ?? []).slice(0, -1) }),
        restore: (cur) => ({ ...cur, retouchStrokes: [...(cur.retouchStrokes ?? []), saved] }),
        rect: null,
      };
    }
    case "privacy": {
      const regions = d.privacyRegions ?? [];
      const saved = regions[regions.length - 1];
      if (!saved) return null;
      return {
        kind: "privacy",
                revert: (cur) => ({ ...cur, privacyRegions: (cur.privacyRegions ?? []).slice(0, -1) }),
        restore: (cur) => ({ ...cur, privacyRegions: [...(cur.privacyRegions ?? []), saved] }),
        rect: null,
      };
    }
    default:
      return null;
  }
}

/* ---- history bookkeeping ------------------------------------------ */

/** how many snapshots the history may hold for this document */
function historyCap(doc: ImageDocument): number {
  const bytes = estimateDocumentBytes(doc);
  return Math.max(1, Math.min(DEFAULT_HISTORY_CAP, Math.floor(studioMemoryLimits().historyBytes / Math.max(1, bytes))));
}

/** the history's byte estimate in the ledger (parameters only — never pixels) */
function reconcileHistoryBytes(): void {
  if (!history) return;
  const ledger = studioMemory();
  const bytes = [...history.past, history.present, ...history.future].reduce((sum, doc) => sum + estimateDocumentBytes(doc), 0);
  const booked = ledger.used("history");
  if (bytes > booked) ledger.reserve("history", bytes - booked);
  else if (bytes < booked) ledger.release("history", booked - bytes);
}

/* ---- messages ------------------------------------------------------ */

function openFailureMessage(err: unknown): string {
  if (err instanceof ProjectRestoreError) return `The project could not be restored: ${err.message}`;
  const memory = memoryFailureMessage(err);
  if (memory) return memory;
  return `That photo couldn't be opened. ${imageErrorMessage(err)}`;
}

function previewFailureMessage(err: unknown): string {
  const memory = memoryFailureMessage(err);
  if (memory) return memory;
  if (err instanceof Error && err.message === "canvas-unsupported") return "Your browser blocked the canvas — try a smaller image.";
  return "The preview couldn't be rendered. Adjust the layers or reload.";
}

function notesLine(result: ExportResult): string {
  return result.notes.length ? ` ${result.notes.join(" ")}` : "";
}

const KB = (bytes: number): number => Math.max(1, Math.round(bytes / 1024));

/* ---- the Doors slice helpers ---------------------------------------- */

/** a door's preset patches, applied the moment the photo they were
 *  waiting for opens (or immediately at arrival when a document is
 *  already open). Through the ordinary paths — drafts the panels show
 *  and Undo reaches, the export settings, the privacy brush's
 *  interaction defaults — so a door never injects anything a panel
 *  could not have written itself. */
function applyPendingJobPatches(get: () => StudioStore, set: (_partial: Partial<StudioStore>) => void): void {
  const job = get().job;
  if (!job || job.applied || !get().document) return;
  set({ job: { ...job, applied: true } });
  const st = get();
  if (job.pending.drafts?.enhance) st.setDrafts({ enhance: job.pending.drafts.enhance });
  if (job.pending.drafts?.resize) st.setDrafts({ resize: job.pending.drafts.resize });
  if (job.pending.privacyBrush) {
    st.setInteraction({ privacyBrush: { ...st.interaction.privacyBrush, ...job.pending.privacyBrush } });
  }
  if (job.pending.export) st.updateExportSettings(job.pending.export);
}

/* ---- the idle UI slice --------------------------------------------- */

const idleUi: Pick<
  StudioStoreState,
  "drafts" | "draftRev" | "cropDraftRect" | "zoom" | "compare" | "selection" | "interaction" | "renderError" | "rendering" | "opening" | "handActive" | "moveActive"
> = {
  drafts: {},
  draftRev: 0,
  cropDraftRect: null,
  zoom: { mode: "fit" },
  compare: false,
  selection: null,
  interaction: DEFAULT_CANVAS_INTERACTION,
  renderError: null,
  rendering: false,
  opening: false,
  handActive: false,
  moveActive: false,
};

const noDocument: Pick<
  StudioStoreState,
  "status" | "document" | "asset" | "checkpointRevision" | "exportedRevision" | "exportedDraftRev" | "dirty" | "unexported" | "draftsPending"
> = {
  status: "intake",
  document: null,
  asset: null,
  checkpointRevision: null,
  exportedRevision: null,
  exportedDraftRev: null,
  dirty: false,
  unexported: false,
  draftsPending: false,
};

/** forget the whole session — teardown and tests. Safe to call twice. */
export function endStudioSession(): void {
  const instance = renderer;
  openGeneration += 1;
  clearRedo();
  draftRecency = [];
  historyLabels = OPENED_LABELS.slice();
  studioJobs().reset();
  studioAssets().releaseAll();
  instance?.disposeForced();
  disposeSession();
  studioMemory().releaseAll();
  useStudioDoc.setState({
    ...noDocument,
    ...idleUi,
    openedByToolId: null,
    selectedLayerId: null,
    draftRedo: false,
    exporting: false,
    closePrompt: false,
    notice: null,
    lastCommandError: null,
    historyDepth: NO_HISTORY,
    historyLabels: OPENED_LABELS.slice(),
  });
}

/**
 * the workspace unmounted (the person navigated within the site): stop
 * what feeds the stage and free the preview's memory, but keep the
 * document itself — coming straight back resumes where they were. An
 * export already running is left to finish and download.
 */
export function suspendStudioSession(): void {
  const s = useStudioDoc.getState();
  if (s.document) studioJobs().cancelWhere("document-closed", { documentId: s.document.id });
  if (s.opening) s.cancelOpen();
  renderer?.dispose();
  useStudioDoc.setState({ rendering: false });
}

/** the preview render's sequence guard (stale async renders discarded) */
const previewSeqRef = { current: 0 };

/** the preview cache key the workspace renders with */
export function previewCacheKey(s: Pick<StudioStoreState, "document" | "draftRev" | "compare">): string {
  /* the document id is part of the key: two freshly opened, unedited
     photos must never share one cached frame */
  return `${s.document?.id ?? "none"}:${s.document?.revision ?? 0}:${s.draftRev}:${s.compare ? 1 : 0}`;
}

/** the preview's long edge for a zoomed view — a sharper picture when the
    person works up close; the memory ladder lowers it when needed */
const ZOOMED_PREVIEW_EDGE = 2100;
const CLOSEUP_PREVIEW_EDGE = 2800;

export function previewEdgeForZoom(zoom: ZoomState): number | undefined {
  if (zoom.mode !== "pct" || zoom.pct < 150) return undefined;
  return zoom.pct >= 300 ? CLOSEUP_PREVIEW_EDGE : ZOOMED_PREVIEW_EDGE;
}

/** tool helper for panels */
export function activeToolDefinition(id: string) {
  return imageToolById(id);
}

/** a side panel never shrinks under its floor or grows past its ceiling */
function clampPanelWidth(px: number): number {
  return Math.min(PANEL_WIDTH_BOUNDS.max, Math.max(PANEL_WIDTH_BOUNDS.min, Math.round(px)));
}

/**
 * "changes exist that are in no project file the person holds" — the
 * header's modified indicator (the interface specification §2.1B).
 * Mirrors `unexported`'s three-part honesty: committed since the last
 * save, drafted only, or a crop rectangle still waiting to be applied.
 * Never saved (null) falls back to the never-exported shape, because a
 * freshly opened photo with no edits is clean either way.
 */
export function projectUnsaved(s: Pick<StudioStoreState, "document" | "drafts" | "draftRev" | "cropDraftRect" | "projectSavedRevision" | "projectSavedDraftRev" | "checkpointRevision">): boolean {
  const doc = s.document;
  if (!doc) return false;
  const dirty = doc.revision !== s.checkpointRevision;
  const draftsPending = draftsPendingIn(s.drafts, doc, s.cropDraftRect);
  const viewPending = draftsPendingIn(s.drafts, doc, null);
  const rectPending = draftsPending && !viewPending;
  return (
    (dirty && doc.revision !== s.projectSavedRevision) ||
    (viewPending && s.draftRev !== s.projectSavedDraftRev) ||
    rectPending
  );
}

export const useStudioDoc = create<StudioStore>((set, get) => {
  /** step the DOCUMENT history to a neighbouring snapshot */
  const applyHistory = (next: ValueHistory<ImageDocument>): void => {
    const s = get();
    history = next;
    reconcileHistoryBytes();
    set((st) =>
      withDirty(st, {
        document: next.present,
        historyDepth: historyDepth(),
        lastCommandError: null,
        ...orphanCleanup(st, s.document, next.present),
      }),
    );
  };

  /** one step of the document history; the stack records which way it went */
  const stepHistory = (direction: "undo" | "redo"): void => {
    if (!history) return;
    if (direction === "undo") {
      const prev = undoValue(history);
      if (!prev) return;
      applyHistory(prev);
      redoStack.push({ kind: "history" });
      return;
    }
    const next = redoValue(history);
    if (!next) return;
    /* the most recently undone history step: the history unit nearest
       the stack's top */
    for (let i = redoStack.length - 1; i >= 0; i -= 1) {
      if (redoStack[i]!.kind === "history") {
        redoStack.splice(i, 1);
        break;
      }
    }
    applyHistory(next);
  };

  return {
    ...noDocument,
    openedByToolId: null,
    selectedToolId: "home",
    selectedLayerId: null,
    leftOpen: true,
    rightOpen: true,
    rightTab: "layers",
    activeTab: "home",
    recentToolIds: [],
    favouriteToolIds: [],
    leftWidth: PANEL_WIDTH_BOUNDS.defaultLeft,
    rightWidth: PANEL_WIDTH_BOUNDS.defaultRight,
    viewOptions: { ...DEFAULT_CANVAS_VIEW_OPTIONS },
    splitPct: 50,
    fittedPct: null,
    viewResetSeq: 0,
    projectSavedRevision: null,
    projectSavedDraftRev: null,
    projectSaving: false,
    historyDepth: NO_HISTORY,
    historyLabels: OPENED_LABELS.slice(),
    lastCommandError: null,
    closePrompt: false,
    newDocPrompt: false,
    helpOpen: false,
    helpArticleId: null,
    welcomeOpen: false,
    tour: { activeTourId: null, stepIndex: 0, demo: false },
    guidanceLevel: "standard",
    helpPreferences: { ...DEFAULT_HELP_PREFERENCES },
    onboarding: { welcomeDone: false, tourDone: false, tourSkipped: false, lastTourStep: null },
    job: null,
    jobProgress: null,
    rightSheetExpanded: false,
    saveAsPrompt: false,
    draftRedo: false,
    exporting: false,
    notice: null,
    previewSeq: 0,
    ...idleUi,

    openFile: async (file, adopt) => {
      const jobs = studioJobs();
      const generation = ++openGeneration;
      const before = get();
      const hadDocument = Boolean(before.document);

      /* the newest open owns the slot: the previous decode job stops here */
      jobs.clearFinished();
      jobs.cancelWhere("document-replaced", { type: "decode" });
      const job = jobs.create("Reading photo", 1, { type: "decode", policy: "decode" });
      set({
        status: hadDocument ? before.status : "loading",
        opening: true,
        jobProgress: { label: "Opening your photo", percent: null, cancel: () => get().cancelOpen() },
        notice: null,
        closePrompt: false,
        lastCommandError: null,
      });

      let asset: StudioAsset | null = null;
      try {
        asset = await studioAssets().open(file, job.signal);

        /* cancelled while decoding, or a newer open took the slot: this
           photo is not registered — the current document is untouched */
        if (generation !== openGeneration || job.signal.aborted) {
          studioAssets().release(asset);
          return;
        }

        let doc = createDocument({
          id: asset.id,
          fileName: asset.file.name,
          mimeType: file.type || "image/png",
          fileSize: asset.file.size,
          width: asset.width,
          height: asset.height,
        });

        /* a project restore folds its saved layers in HERE — the decode is
           done, so the layer geometry is validated against the real photo;
           a refusal fails the whole open, never half of it */
        if (adopt) doc = adopt(doc);

        /* the new document is whole: NOW the old one may go */
        const previous = before.asset;
        if (previous) studioAssets().release(previous);
        if (before.document) jobs.cancelWhere("document-replaced", { documentId: before.document.id });
        studioRenderer().dropCache();

        history = initValueHistory(doc);
        historyLabels = OPENED_LABELS.slice();
        clearRedo();
        draftRecency = [];
        reconcileHistoryBytes();
        job.complete(`${asset.width} × ${asset.height} px`);
        set({
          status: "ready",
          document: doc,
          asset,
          openedByToolId: get().selectedToolId,
          selectedLayerId: null,
          checkpointRevision: doc.revision,
          exportedRevision: null,
          exportedDraftRev: null,
          projectSavedRevision: null,
          projectSavedDraftRev: null,
          dirty: false,
          unexported: false,
          draftsPending: false,
          draftRedo: false,
          historyDepth: historyDepth(),
          historyLabels,
          ...idleUi,
          /* an armed brush/region mode SURVIVES the photo swap — the panels
             own this mode and disarm on unmount; the open must not silently
             disarm what the person is holding (v1.16.13b) */
          interaction: get().interaction,
          jobProgress: null,
        });
        /* a door arrived before the photo: its preset patches apply now,
         * through the ordinary paths (drafts the panels show, the export
         * settings, the privacy brush) — labelled, undoable, honest */
        applyPendingJobPatches(get, set);
      } catch (err) {
        /* the photo never became the document — its pixels go back */
        if (asset) studioAssets().release(asset);
        /* superseded or cancelled: a newer open (or cancelOpen) owns the state */
        if (generation !== openGeneration || job.signal.aborted || isAbortError(err)) return;
        job.fail(openFailureMessage(err));
        set({
          opening: false,
          jobProgress: null,
          status: get().document ? "ready" : "intake",
          notice: makeNotice("error", openFailureMessage(err)),
        });
      }
    },

    cancelOpen: () => {
      const jobs = studioJobs();
      openGeneration += 1;
      jobs.cancelWhere("user-request", { type: "decode" });
      set((s) => ({
        opening: false,
        status: s.document ? "ready" : "intake",
      }));
    },

    requestClose: () => {
      const s = get();
      if (!s.document) {
        /* nothing open: an open in flight can still be stopped */
        if (s.opening) get().cancelOpen();
        return;
      }
      /* only work that is in no file yet needs the question */
      if (s.unexported) {
        set({ closePrompt: true });
        return;
      }
      get().closeDocument();
    },

    confirmClose: () => {
      set({ closePrompt: false });
      get().closeDocument();
    },

    cancelClose: () => set({ closePrompt: false }),

    moveActive: false,
    setMoveActive: (moveActive) => set({ moveActive }),

    commitPixelEdit: (action, mask) => {
      if (!get().document) return;
      const { runCommand } = get();
      if (!mask.width || !mask.height) return;
      let layer: Record<string, unknown>;
      let label: string;
      if (action.kind === "erase") {
        layer = { op: "erase", mask: encodeRleMask(mask.data, mask.width, mask.height) };
        label = "Delete selection contents";
      } else if (action.kind === "fill") {
        layer = { op: "fill", mask: encodeRleMask(mask.data, mask.width, mask.height), fill: action.fill };
        label = action.fill.kind === "gradient" ? "Fill selection with gradient" : "Fill selection with colour";
      } else {
        if (action.dx === 0 && action.dy === 0) return;
        layer = { op: "move", mask: encodeRleMask(mask.data, mask.width, mask.height), dx: action.dx, dy: action.dy };
        label = `Move selection ${action.dx > 0 ? "+" : ""}${Math.round(action.dx)}, ${action.dy > 0 ? "+" : ""}${Math.round(action.dy)} px`;
      }
      const ok = runCommand((doc) => addLayer(doc, "pixelEdit", layer), label);
      if (ok) {
        useSelectionStore.getState().clear("after-pixel-edit");
        set({
          notice: {
            kind: "info" as const,
            text: `${label} — one reversible layer. Undo reaches it.`,
            seq: Date.now(),
          },
        });
      }
    },

    closeDocument: () => {
      const s = get();
      get().cancelOpen();
      /* what the document feeds stops; an export the person asked for
         finishes on its own lease */
      if (s.document) studioJobs().cancelWhere("document-closed", { documentId: s.document.id });
      if (s.asset) studioAssets().release(s.asset);
      disposeSession();
      clearRedo();
      draftRecency = [];
      historyLabels = OPENED_LABELS.slice();
      studioMemory().releaseAll("history");
      set({
        ...noDocument,
        ...idleUi,
        /* the closed image's pending adjustments go with it — a draft must
           never resurrect for the next photo (v1.16.13b, the session rule) */
        drafts: {},
        cropDraftRect: null,
        draftRev: s.draftRev + 1,
        openedByToolId: null,
        job: null,
        draftRedo: false,
        selectedLayerId: null,
        closePrompt: false,
        notice: null,
        lastCommandError: null,
        historyDepth: NO_HISTORY,
        historyLabels,
      });
    },

    selectTool: (id) =>
      set((s) => {
        /* a registry tool becomes the most recently used one; pseudo
           selections (Home, layer properties, planned tools) never pollute
           the list. Selecting a tool from search or cross-tab navigation
           moves the active tab with it — the specification's §4.2 rule. */
        const isRegistryTool = Boolean(imageToolById(id));
        const tab = tabForSelection(id);
        return {
          selectedToolId: id,
          lastCommandError: null,
          recentToolIds: isRegistryTool ? [id, ...s.recentToolIds.filter((t) => t !== id)].slice(0, 8) : s.recentToolIds,
          activeTab: tab ?? s.activeTab,
        };
      }),
    selectLayer: (id) => set({ selectedLayerId: id }),
    toggleLeft: () => set((s) => ({ leftOpen: !s.leftOpen })),
    toggleRight: () => set((s) => ({ rightOpen: !s.rightOpen })),
    setRightTab: (tab) => set({ rightTab: tab }),
    setZoom: (zoom) => set({ zoom }),
    setCompare: (compare) => set({ compare }),

    /* ---- the interface specification (v1.16.01) ---- */
    setActiveTab: (tab) => set({ activeTab: tab }),
    toggleFavourite: (toolId) =>
      set((s) => ({
        favouriteToolIds: s.favouriteToolIds.includes(toolId)
          ? s.favouriteToolIds.filter((t) => t !== toolId)
          : [...s.favouriteToolIds, toolId],
      })),
    setViewOption: (option, value) => set((s) => ({ viewOptions: { ...s.viewOptions, [option]: value } })),
    setSplitPct: (pct) => set({ splitPct: Math.min(100, Math.max(0, Math.round(pct))) }),
    setFittedPct: (pct) => set({ fittedPct: pct }),
    resetView: () =>
      set((s) => ({
        zoom: { mode: "fit" as const },
        viewResetSeq: s.viewResetSeq + 1,
        compare: false,
        viewOptions: { ...s.viewOptions, splitView: false },
      })),
    setPanelWidth: (side, px) =>
      set((s) => ({
        leftWidth: side === "left" ? clampPanelWidth(px) : s.leftWidth,
        rightWidth: side === "right" ? clampPanelWidth(px) : s.rightWidth,
      })),

    saveProjectFile: async () => {
      const s = get();
      const doc = s.document;
      const asset = s.asset;
      if (!doc || !asset) return;
      set({ projectSaving: true });
      try {
        /* what the person sees is what the file holds: the drafted
           adjustments the preview shows are folded in as layers, exactly
           the way an export treats them */
        const whole = documentWithDrafts(doc, s.drafts);
        const text = await serializeProject(whole, asset);
        const safe = doc.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").trim() || "freeseak-project";
        downloadBlob(new Blob([text], { type: PROJECT_MEDIA_TYPE }), `${safe}${PROJECT_EXTENSION}`);
        set({
          projectSaving: false,
          projectSavedRevision: doc.revision,
          projectSavedDraftRev: s.draftRev,
          notice: makeNotice("success", "Project saved — the .fsproj file holds the photo and every layer, ready to reopen."),
        });
      } catch (err) {
        set({
          projectSaving: false,
          notice: makeNotice("error", `The project could not be saved. ${imageErrorMessage(err)}`),
        });
      }
    },
    openProjectFile: async (file) => {
      let text: string;
      try {
        text = await file.text();
      } catch {
        set({ notice: makeNotice("error", "The project file could not be read.") });
        return;
      }
      const parsed = parseProjectFile(text);
      if (!parsed.ok) {
        set({ notice: makeNotice("error", parsed.reason) });
        return;
      }
      try {
        const source = await projectSourceFile(parsed.project);
        /* the ordinary open path does the rest — decode job, atomic
           replacement, the reliability guarantees — with the saved layers
           folded in after the decode */
        await get().openFile(source, (doc) => adoptProjectLayers(doc, parsed.project));
        const now = get();
        /* a freshly restored project IS its file: nothing unsaved yet */
        if (now.document) {
          set({ projectSavedRevision: now.document.revision, projectSavedDraftRev: now.draftRev });
        }
      } catch (err) {
        set({ notice: makeNotice("error", `The project could not be opened. ${imageErrorMessage(err)}`) });
      }
    },

    resetToolDraft: () =>
      set((s) => {
        if (!s.document) return {};
        const kind = TOOL_KIND[s.selectedToolId];        if (!kind) return {};
        if (kind === "crop") {
          return withDirty(s, { drafts: { ...s.drafts, cropStraighten: undefined }, cropDraftRect: null, draftRev: s.draftRev + 1 });
        }
        if (kind === "retouch") {
          return withDirty(s, { drafts: { ...s.drafts, retouchStrokes: [] }, draftRev: s.draftRev + 1 });
        }
        if (kind === "privacy") {
          return withDirty(s, { drafts: { ...s.drafts, privacyRegions: [] }, draftRev: s.draftRev + 1 });
        }
        return withDirty(s, { drafts: { ...s.drafts, [kind]: undefined }, draftRev: s.draftRev + 1 });
      }),
    setNewDocPrompt: (open) => set({ newDocPrompt: open }),
    setSaveAsPrompt: (open) => set({ saveAsPrompt: open }),

    /* ---- the Help & Guidance system (v1.16.02) ---- */
    openHelpCenter: (articleId) => set({ helpOpen: true, helpArticleId: articleId ?? null }),
    closeHelpCenter: () => set({ helpOpen: false, helpArticleId: null }),
    setWelcomeOpen: (open) => set({ welcomeOpen: open }),
    completeWelcome: () =>
      set((s) => ({ welcomeOpen: false, onboarding: { ...s.onboarding, welcomeDone: true } })),
    startTour: (tourId, demo = false) => set({ tour: { activeTourId: tourId, stepIndex: 0, demo } }),
    setTourState: (activeTourId, stepIndex, demo) =>
      set((s) => ({ tour: { activeTourId, stepIndex, demo: demo ?? s.tour.demo } })),
    endTour: (outcome) =>
      set((s) => {
        const wasWorkspaceTour = s.tour.activeTourId === "tour-workspace";
        return {
          tour: { activeTourId: null, stepIndex: 0, demo: false },
          onboarding: {
            ...s.onboarding,
            tourDone: wasWorkspaceTour ? outcome === "finished" : s.onboarding.tourDone,
            tourSkipped: wasWorkspaceTour ? outcome === "skipped" : s.onboarding.tourSkipped,
            lastTourStep: wasWorkspaceTour ? null : s.onboarding.lastTourStep,
          },
        };
      }),
    setGuidanceLevel: (level) => set({ guidanceLevel: level }),
    setHelpPreference: (key, value) =>
      set((s) => ({ helpPreferences: { ...s.helpPreferences, [key]: value } as StudioHelpPreferences })),

    /* ---- the Doors system (v1.16.03) ---- */
    setJob: (job) => set({ job }),
    dismissJob: () => set({ job: null }),
    consumeJobSeed: (toolId) =>
      set((s) => (s.job && s.job.toolId === toolId && s.job.seed ? { job: { ...s.job, seed: null } } : {})),
    setJobProgress: (progress) => set({ jobProgress: progress }),
    setRightSheetExpanded: (expanded) => set({ rightSheetExpanded: expanded }),
    setDrafts: (patch) => {
      set((s) => withDirty(s, { drafts: { ...s.drafts, ...patch }, draftRev: s.draftRev + 1 }));
    },
    clearDrafts: () => {
      set((s) => withDirty(s, { drafts: {}, cropDraftRect: null, draftRev: s.draftRev + 1 }));
    },
    setCropDraftRect: (rect) => {
      /* the rect is overlay-only — the preview pixels do not change, so
         the cache key stays valid */
      set((s) => withDirty(s, { cropDraftRect: rect }));
    },
    setSelection: (rect) => set({ selection: rect }),
    setInteraction: (patch) => set((s) => ({ interaction: { ...s.interaction, ...patch } })),
    /** v1.16.13b (the white-balance picker): turn a sampled grey/white
        point into channel gains (green anchored, clamped to a sane range)
        and patch the Enhance draft's temperature/tint. A sample that is
        too dark or too colourful to trust is refused with an honest note. */
    renderEditedToBlob: async () => {
      const started = get();
      const doc = started.document;
      const asset = started.asset;
      const source = asset ? liveSource(asset) : null;
      if (!doc || !asset || !source) return null;
      try {
        const exported = documentWithDrafts(doc, started.drafts);
        const result = await exportFile(exported, studioRenderer(), source, { download: false });
        const ext = result.fileName.match(/\.[a-z0-9]+$/i)?.[0] ?? ".png";
        const base = doc.name.replace(/\.[a-z0-9]+$/i, "") || "image";
        return { file: new File([result.blob], `${base}${ext}`, { type: result.blob.type }), bytes: result.bytes };
      } catch {
        return null;
      }
    },
    applyWhiteBalancePoint: (rgb) => {
      const [r, g, b] = rgb;
      const max = Math.max(r, g, b);
      const sat = max === 0 ? 1 : (max - Math.min(r, g, b)) / max;
      if (max < 40 || sat > 0.72) {
        set({
          interaction: { ...get().interaction, wbSample: rgb },
          notice: {
            kind: "error" as const,
            text: "That spot is too dark or too colourful to read as a neutral — pick a brighter grey or white area (a wall, a shirt, a paper).",
            seq: Date.now(),
          },
        });
        return;
      }
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const clampGain = (v: number) => Math.min(2, Math.max(0.5, lum / Math.max(1, v)));
      const gR = clampGain(r), gG = clampGain(g), gB = clampGain(b);
      const temperature = Math.round(Math.min(50, Math.max(-50, (gR - gB) * 60)));
      const tint = Math.round(Math.min(50, Math.max(-50, ((gR + gB) / 2 - gG) * 60)));
      /* no draft yet? seed one from the photo's enhance layer (or the
         photo preset) so the picked white balance always lands */
      const doc = get().document;
      const existing = get().drafts.enhance ?? doc?.layers.find((l): l is Extract<(typeof doc.layers)[number], { type: "enhance" }> => l.type === "enhance")?.settings ?? null;
      const base = existing ?? { ...PRESETS.photo };
      set((s) => ({
        interaction: { ...s.interaction, wbSample: rgb },
        drafts: { ...s.drafts, enhance: { ...base, temperature, tint } },
        draftRev: s.draftRev + 1,
        notice: { kind: "info" as const, text: "White balance set from your picked point — adjust Temperature and Tint further if you like.", seq: Date.now() },
      }));
    },
    setHandActive: (active) => set({ handActive: active }),

    runCommand: (fn, label) => {
      const s = get();
      if (!s.document || !history) return false;

      let result: CommandResult;
      try {
        result = fn(s.document);
      } catch {
        /* a command that threw changed nothing — and must change nothing */
        set({ lastCommandError: "That change couldn't be applied — nothing was modified." });
        return false;
      }
      if (!result.ok) {
        set({ lastCommandError: result.reason });
        return false;
      }
      /* the gate: a result enters history only when it is whole, is the
         SAME document and source, and moves the revision forward */
      const refusal = refusalFor(result.document, s.document);
      if (refusal) {
        set({ lastCommandError: refusal });
        return false;
      }
      /* an honest no-change: nothing to commit, nothing to undo */
      if (result.document === s.document) return true;

      /* a new applied change closes the redo branch, as any history does */
      clearRedo();
      const next = result.document;
      /* v1.16.05: a geometry change (crop / transform / resize) clears the
         selection LOUDLY — a mask pinned to the old frame would silently
         misalign (the selection plan's §3.1). */
      const geometryChanged = (() => {
        const kinds = new Set(["transform", "crop", "resize"]);
        const before = new Map(s.document.layers.filter((l) => kinds.has(l.type)).map((l) => [l.id, JSON.stringify(l)]));
        const after = next.layers.filter((l) => kinds.has(l.type));
        if (after.length !== before.size) return true;
        return after.some((l) => before.get(l.id) !== JSON.stringify(l));
      })();
      if (geometryChanged) useSelectionStore.getState().invalidateForGeometryChange();
      const pastBefore = history.past.length;
      history = pushValue(history, next, historyCap(next));
      historyLabels = labelsAfterPush(historyLabels, pastBefore, label, history.past.length < pastBefore + 1);
      reconcileHistoryBytes();
      set((st) =>
        withDirty(st, {
          document: next,
          historyDepth: historyDepth(),
          historyLabels,
          lastCommandError: null,
          ...orphanCleanup(st, s.document, next),
        }),
      );
      return true;
    },

    applyEnhanceDraft: () => {
      const { drafts, runCommand, document } = get();
      const draft = drafts.enhance;
      if (!draft || !document) return;
      const existing = document.layers.find((l): l is EnhanceLayer => l.type === "enhance");
      const ok = existing
        ? runCommand((doc) => updateLayerSettings(doc, existing.id, { settings: draft }), "Update Enhance layer")
        : runCommand((doc) => addLayer(doc, "enhance", { settings: draft }), "Add Enhance layer");
      if (ok) set((s) => withDirty(s, { drafts: { ...s.drafts, enhance: undefined }, draftRev: s.draftRev + 1 }));
    },

    applyCropDraft: (rect) => {
      const { drafts, runCommand, document } = get();
      if (!document) return;
      const existing = document.layers.find((l): l is CropLayer => l.type === "crop");
      const straighten = drafts.cropStraighten ?? existing?.straightenDeg ?? 0;
      const wanted = rect ?? get().cropDraftRect ?? existing?.rect;
      if (!wanted) return;
      /* the selection must fit the area it really cuts (with its tilt) —
         stored honestly instead of being clamped silently by the renderer */
      const space = workingDimsBefore(
        document,
        existing ? document.layers.indexOf(existing) : cropInsertionIndex(document),
      );
      const fitted = fitCropRect(wanted, space.w, space.h, straighten);
      const ok = existing
        ? runCommand((doc) => updateLayerSettings(doc, existing.id, { rect: fitted, straightenDeg: straighten }), "Update Crop layer")
        : runCommand((doc) => addLayer(doc, "crop", { rect: fitted, straightenDeg: straighten }), "Add Crop layer");
      if (ok) set((s) => withDirty(s, { drafts: { ...s.drafts, cropStraighten: undefined }, draftRev: s.draftRev + 1, cropDraftRect: null }));
    },

    applyResizeDraft: () => {
      const { drafts, runCommand, document } = get();
      const draft = drafts.resize;
      if (!draft || !document) return;
      const existing = document.layers.find((l): l is ResizeLayer => l.type === "resize");
      const ok = existing
        ? runCommand((doc) => updateLayerSettings(doc, existing.id, { settings: draft }), "Update Resize layer")
        : runCommand((doc) => addLayer(doc, "resize", { settings: draft }), "Add Resize layer");
      if (ok) set((s) => withDirty(s, { drafts: { ...s.drafts, resize: undefined }, draftRev: s.draftRev + 1 }));
    },

    applyToneDraft: () => {
      const { drafts, runCommand, document } = get();
      const draft = drafts.tone;
      if (!draft || !document) return;
      const existing = document.layers.find((l): l is ToneLayer => l.type === "tone");
      const ok = existing
        ? runCommand((doc) => updateLayerSettings(doc, existing.id, { settings: draft }), "Update Tone layer")
        : runCommand((doc) => addLayer(doc, "tone", { settings: draft }), "Add Tone layer");
      if (ok) set((s) => withDirty(s, { drafts: { ...s.drafts, tone: undefined }, draftRev: s.draftRev + 1 }));
    },

    appendRetouchStroke: (stroke) => {
      set((s) =>
        withDirty(s, {
          drafts: { ...s.drafts, retouchStrokes: [...(s.drafts.retouchStrokes ?? []), stroke] },
          draftRev: s.draftRev + 1,
        }),
      );
    },

    undoRetouchStroke: () => {
      set((s) =>
        withDirty(s, {
          drafts: { ...s.drafts, retouchStrokes: (s.drafts.retouchStrokes ?? []).slice(0, -1) },
          draftRev: s.draftRev + 1,
        }),
      );
    },

    applyRetouchDraft: () => {
      const { drafts, runCommand, document } = get();
      const strokes = drafts.retouchStrokes ?? [];
      if (strokes.length === 0 || !document) return;
      const existing = document.layers.find((l): l is RetouchLayer => l.type === "retouch");
      const label = `Add ${strokes.length} retouch stroke${strokes.length === 1 ? "" : "s"}`;
      const ok = existing
        ? runCommand((doc) => updateLayerSettings(doc, existing.id, { strokes: [...existing.strokes, ...strokes] }), label)
        : runCommand((doc) => addLayer(doc, "retouch", { strokes }), label);
      if (ok) set((s) => withDirty(s, { drafts: { ...s.drafts, retouchStrokes: [] }, draftRev: s.draftRev + 1 }));
    },

    clearRetouchDraft: () => {
      set((s) => withDirty(s, { drafts: { ...s.drafts, retouchStrokes: [] }, draftRev: s.draftRev + 1 }));
    },

    addPrivacyRegion: (region) => {
      set((s) =>
        withDirty(s, {
          drafts: { ...s.drafts, privacyRegions: [...(s.drafts.privacyRegions ?? []), region] },
          draftRev: s.draftRev + 1,
        }),
      );
    },

    removePrivacyRegion: (index) => {
      set((s) =>
        withDirty(s, {
          drafts: { ...s.drafts, privacyRegions: (s.drafts.privacyRegions ?? []).filter((_, i) => i !== index) },
          draftRev: s.draftRev + 1,
        }),
      );
    },

    applyPrivacyDraft: () => {
      const { drafts, runCommand, document } = get();
      const regions = drafts.privacyRegions ?? [];
      if (regions.length === 0 || !document) return;
      const existing = document.layers.find((l): l is PrivacyLayer => l.type === "privacy");
      const label = `Redact ${regions.length} region${regions.length === 1 ? "" : "s"}`;
      const ok = existing
        ? runCommand((doc) => updateLayerSettings(doc, existing.id, { regions: [...existing.regions, ...regions] }), label)
        : runCommand((doc) => addLayer(doc, "privacy", { regions }), label);
      if (ok) set((s) => withDirty(s, { drafts: { ...s.drafts, privacyRegions: [] }, draftRev: s.draftRev + 1 }));
    },

    clearPrivacyDraft: () => {
      set((s) => withDirty(s, { drafts: { ...s.drafts, privacyRegions: [] }, draftRev: s.draftRev + 1 }));
    },

    updateExportSettings: (patch) => {
      get().runCommand((doc) => exportSettingsCommand(doc, patch), "Update export settings");
    },

    undo: () => {
      const s = get();
      if (!s.document) return;
      /* 1 — un-applied adjustments first: the active tool's own, else the
         most recently changed tool's; then the others */
      const own = TOOL_KIND[s.selectedToolId] ?? null;
      const unit = (own ? draftUnitFor(s, own) : null) ?? draftUnitFor(s, null);
      if (unit) {
        set((st) =>
          withDirty(st, {
            drafts: unit.revert(st.drafts),
            cropDraftRect: unit.rect ? unit.rect.revert : st.cropDraftRect,
            draftRev: st.draftRev + 1,
            lastCommandError: null,
          }),
        );
        /* after the state change: withDirty clears this tool's older redo */
        redoStack.push(unit);
        set({ draftRedo: draftRedoAvailable() });
        return;
      }
      /* 2 — the applied history */
      stepHistory("undo");
    },

    redo: () => {
      if (!get().document) return;
      const unit = redoStack[redoStack.length - 1];
      if (!unit) return;
      if (unit.kind === "history") {
        stepHistory("redo");
        return;
      }
      /* a drafted adjustment Undo took back */
      redoStack.pop();
      set((st) =>
        withDirty(st, {
          drafts: unit.restore(st.drafts),
          cropDraftRect: unit.rect ? unit.rect.restore : st.cropDraftRect,
          draftRev: st.draftRev + 1,
        }),
      );
    },

    historyStep: (direction) => stepHistory(direction),

    exportDocument: async () => {
      const started = get();
      const doc = started.document;
      const asset = started.asset;
      const source = asset ? liveSource(asset) : null;
      if (!doc || !asset || !source || started.exporting) return null;

      const jobs = studioJobs();
      jobs.clearFinished({ type: "export" });
      /* stops on the person's request alone — no slider, replacement or
         close reaches this job */
      const job = jobs.create("Export", 1, {
        type: "export",
        policy: "full-export",
        documentId: doc.id,
        documentRevision: doc.revision,
      });
      /* the lease: the pixels stay alive for this export even if the
         document is closed or replaced meanwhile */
      studioAssets().acquire(asset);
      set({ exporting: true });
      /* what the person SEES is what the file holds: the committed
         document plus the adjustments still in draft. (The crop
         rectangle is an overlay drawn over the picture, not part of
         it, so it alone never counts as exported.) */
      const exported = documentWithDrafts(doc, started.drafts);
      try {
        const result = await exportFile(exported, studioRenderer(), source, { signal: job.signal });
        /* a job the person stopped while its last encode ran (toBlob
           offers no stop) commits nothing — no revision, no notice */
        throwIfAborted(job.signal);
        job.complete(`Exported ${result.fileName} — ${KB(result.bytes)} KB`);
        /* only the SAME document, still open, counts as exported; the
           checkpoint never moves — the editable project is never "saved" */
        set((s) =>
          withDirty(s, {
            /* another export the person started meanwhile keeps the flag on */
            exporting: studioJobs().running().some((j) => j.type === "export"),
            exportedRevision: s.document?.id === doc.id ? doc.revision : s.exportedRevision,
            exportedDraftRev: s.document?.id === doc.id ? started.draftRev : s.exportedDraftRev,
            notice: makeNotice("success", `${result.fileName} · ${KB(result.bytes)} KB.${notesLine(result)}`),
          }),
        );
        return result;
      } catch (err) {
        /* cancelled by the person: nothing to explain */
        if (job.signal.aborted || isAbortError(err)) {
          /* its own job is already final — a newer export still runs */
          set({ exporting: studioJobs().running().some((j) => j.type === "export") });
          return null;
        }
        const message =
          exportFailureMessage(err) ?? "The export couldn't be completed. Try a different format or a smaller selection.";
        job.fail(message);
        set((s) =>
          withDirty(s, {
            exporting: studioJobs().running().some((j) => j.type === "export"),
            notice: makeNotice("error", message),
          }),
        );
        return null;
      } finally {
        studioAssets().release(asset);
      }
    },

    cancelExport: () => {
      studioJobs().cancelWhere("user-request", { type: "export" });
      set({ exporting: false });
    },

    clearNotice: () => set({ notice: null }),

    renderPreviewInto: async (canvas, options = {}) => {
      const started = get();
      const doc = started.document;
      const asset = started.asset;
      const source = asset ? liveSource(asset) : null;
      if (!canvas || !doc || !asset || !source) return;

      /* a zoomed view asks for a sharper preview (a bigger long edge) */
      const maxEdge = typeof options.maxEdge === "number" && options.maxEdge >= 1 ? Math.round(options.maxEdge) : undefined;

      const jobs = studioJobs();
      /* the newer preview supersedes every older one — their work stops here */
      jobs.clearFinished({ type: "preview" });
      jobs.cancelWhere("preview-superseded", { type: "preview" });
      const job = jobs.create("Preview", 1, {
        type: "preview",
        policy: "live-preview",
        documentId: doc.id,
        documentRevision: doc.revision,
      });
      /* the lease: the pixels stay alive for this job even if the document
         is closed or replaced meanwhile */
      studioAssets().acquire(asset);
      set({ rendering: true });
      const seq = previewSeqRef.current + 1;
      previewSeqRef.current = seq;
      /* the edge tier is part of the key: a preview rendered for the
         fitted view is not the one a zoomed view needs */
      const request = {
        source,
        doc: documentWithDrafts(doc, started.drafts),
        mode: "preview" as const,
        compare: started.compare,
        cacheKey: `${previewCacheKey(started)}:${maxEdge ?? 0}`,
      };
      try {
        let out: RenderOutput | null = null;
        let failure: unknown = null;
        try {
          out = await studioRenderer().render(request, { signal: job.signal, maxEdge });
        } catch (err) {
          failure = err;
          /* a memory refusal walks the preview ladder down — a smaller
             preview beats no preview (task 3) */
          if (!(err instanceof MemoryBudgetError) || job.signal.aborted) throw err;
          for (const edge of PREVIEW_EDGE_LADDER.slice(1)) {
            try {
              out = await studioRenderer().render(request, { signal: job.signal, maxEdge: edge });
              failure = null;
              break;
            } catch (retry) {
              failure = retry;
              if (!(retry instanceof MemoryBudgetError) || job.signal.aborted) throw retry;
            }
          }
        }
        if (!out) throw failure ?? new MemoryBudgetError("working", "The preview needs more memory than this tab can spare.", 0, 0);

        /* the commit guard: only a job still running may paint, and only
           for the state it was started from */
        const current = jobs.get(job.id);
        if (job.signal.aborted || !current || current.status !== "running") {
          out.release();
          return;
        }
        const now = get();
        /* the same document, at the same revision, with the same
           adjustments and view — anything else is a frame for a state
           that no longer exists */
        if (
          now.document?.id !== doc.id ||
          now.document.revision !== doc.revision ||
          now.drafts !== started.drafts ||
          now.compare !== started.compare
        ) {
          /* finished between a state change and its replacement render */
          jobs.cancelJob(job.id, "preview-superseded");
          out.release();
          /* the spinner follows the preview jobs still running — it is
             never left on by a frame nobody wants */
          set({ rendering: jobs.running().some((j) => j.type === "preview") });
          return;
        }
        canvas.width = out.canvas.width;
        canvas.height = out.canvas.height;
        const ctx = canvas.getContext("2d");
        if (ctx) ctx.drawImage(out.canvas, 0, 0);
        out.release();
        job.complete();
        jobs.clearFinished({ type: "preview" });
        set({ rendering: false, renderError: null, previewSeq: seq });
      } catch (err) {
        if (job.signal.aborted || isAbortError(err)) return; /* cancelled: a newer preview owns the state */
        const message = previewFailureMessage(err);
        job.fail(message);
        jobs.clearFinished({ type: "preview" });
        set({ rendering: false, renderError: message, previewSeq: seq, notice: makeNotice("error", message) });
      } finally {
        studioAssets().release(asset);
      }
    },
  };
});
