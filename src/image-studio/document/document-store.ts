"use client";

/**
 * FreeSeak Image Studio — the document store (v1.14.0, foundation phase).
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
 * The renderer (StudioRenderer) lives beside the store as a module
 * singleton: one enhance worker for the whole studio, disposed with the
 * document.
 */

import { create } from "zustand";
import {
  initValueHistory,
  pushValue,
  undoValue,
  redoValue,
  type ValueHistory,
} from "@/lib/history";
import { StudioRenderer } from "@/image-studio/rendering/render-engine";
import { openAsset, releaseAsset, type StudioAsset } from "@/image-studio/assets/asset-manager";
import { createDocument } from "@/image-studio/document/document-factory";
import {
  addLayer,
  updateLayerSettings,
  setExportSettings as exportSettingsCommand,
} from "@/image-studio/document/commands";
import { imageToolById } from "@/image-studio/registry/tool-registry";
import type {
  CommandResult,
  EnhanceLayer,
  ImageDocument,
  ResizeLayer,
  CropLayer,
  RetouchLayer,
  PrivacyLayer,
  ToneLayer,
} from "@/image-studio/document/document-types";
import type { RetouchMode, RetouchStroke } from "@/lib/retouch-engine";
import type { PrivacyKind, PrivacyRegion } from "@/lib/privacy-engine";

/** the canvas interaction slice: what pointer drags DO right now */
export interface CanvasInteraction {
  mode: "none" | "retouch-brush" | "select" | "privacy-region";
  retouchBrush: { mode: RetouchMode; sizePct: number; strength: number; cloneOffset: { x: number; y: number } };
  privacyBrush: { kind: PrivacyKind; strength: number };
}

export const DEFAULT_CANVAS_INTERACTION: CanvasInteraction = {
  mode: "none",
  retouchBrush: { mode: "blur", sizePct: 0.08, strength: 60, cloneOffset: { x: -0.12, y: 0 } },
  privacyBrush: { kind: "blur", strength: 60 },
};
import type { CropRect } from "@/lib/crop-straighten";
import { documentWithDrafts } from "@/image-studio/document/drafts";
import type { StudioDrafts } from "@/image-studio/document/drafts";

type ZoomState = { mode: "fit" } | { mode: "pct"; pct: number };

export interface StudioStoreState {
  status: "intake" | "loading" | "ready";
  document: ImageDocument | null;
  asset: StudioAsset | null;
  selectedToolId: string;
  selectedLayerId: string | null;
  leftOpen: boolean;
  rightOpen: boolean;
  rightTab: "layers" | "history";
  zoom: ZoomState;
  compare: boolean;
  drafts: StudioDrafts;
  /** bumps with every draft change — the preview cache key uses it */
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
  /** open/close confirmation for unsaved work (section 15) */
  closePrompt: boolean;
  exportNotice: string | null;
  rendering: boolean;
  previewSeq: number;
  renderError: string | null;
}

export interface StudioStoreActions {
  openFile: (_file: File) => Promise<void>;
  confirmClose: () => void;
  cancelClose: () => void;
  closeDocument: () => void;
  requestClose: () => void;
  selectTool: (_id: string) => void;
  selectLayer: (_id: string | null) => void;
  toggleLeft: () => void;
  toggleRight: () => void;
  setRightTab: (_tab: "layers" | "history") => void;
  setZoom: (_zoom: ZoomState) => void;
  setCompare: (_compare: boolean) => void;
  setDrafts: (_patch: Partial<StudioDrafts>) => void;
  clearDrafts: () => void;
  setCropDraftRect: (_rect: CropRect | null) => void;
  setSelection: (_rect: { x: number; y: number; w: number; h: number } | null) => void;
  setInteraction: (_patch: Partial<CanvasInteraction>) => void;
  /** run a document command; accepted results enter history with a label */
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
  undo: () => void;
  redo: () => void;
  setRendering: (_rendering: boolean) => void;
  bumpPreview: () => void;
  setExportNotice: (_notice: string | null) => void;
  /** the preview loop: render the current document into a canvas element */
  renderPreviewInto: (_canvas: HTMLCanvasElement | null) => Promise<void>;
}

export type StudioStore = StudioStoreState & StudioStoreActions;

/* ---- non-reactive runtime singletons (renderer + history stack) ---- */
let renderer: StudioRenderer | null = null;
let history: ValueHistory<ImageDocument> | null = null;

export function studioRenderer(): StudioRenderer {
  if (!renderer) renderer = new StudioRenderer();
  return renderer;
}

function disposeSession(): void {
  renderer?.dispose();
  renderer = null;
  history = null;
}

function historyDepth(): { past: number; future: number } {
  if (!history) return { past: 0, future: 0 };
  return { past: history.past.length, future: history.future.length };
}

/** the label chain starts with the opened document */
let historyLabels: string[] = ["Document opened"];

/** the preview render's sequence guard (stale async renders discarded) */
const previewSeqRef = { current: 0 };

export const useStudioDoc = create<StudioStore>((set, get) => ({
  status: "intake",
  document: null,
  asset: null,
  selectedToolId: "enhance-image",
  selectedLayerId: null,
  leftOpen: true,
  rightOpen: true,
  rightTab: "layers",
  zoom: { mode: "fit" },
  compare: false,
  drafts: {},
  draftRev: 0,
  cropDraftRect: null,
  selection: null,
  interaction: DEFAULT_CANVAS_INTERACTION,
  historyDepth: { past: 0, future: 0 },
  historyLabels: ["Document opened"],
  lastCommandError: null,
  closePrompt: false,
  exportNotice: null,
  rendering: false,
  previewSeq: 0,
  renderError: null,

  openFile: async (file) => {
    set({ status: "loading", lastCommandError: null, exportNotice: null });
    try {
      const { asset } = await openAsset(file);
      const doc = createDocument({
        id: asset.id,
        fileName: asset.file.name,
        mimeType: file.type || "image/png",
        fileSize: asset.file.size,
        width: asset.width,
        height: asset.height,
      });
      history = initValueHistory(doc);
      historyLabels = ["Document opened"];
      set({
        status: "ready",
        asset,
        document: doc,
        selectedToolId: "enhance-image",
        selectedLayerId: null,
        drafts: {},
        draftRev: 0,
        zoom: { mode: "fit" },
        compare: false,
        leftOpen: true,
        rightOpen: true,
        selection: null,
        cropDraftRect: null,
        interaction: DEFAULT_CANVAS_INTERACTION,
        historyDepth: historyDepth(),
        historyLabels,
      });
    } catch {
      set({ status: "intake", exportNotice: "That photo couldn't be opened — try a JPG, PNG, WebP or HEIC image." });
    }
  },

  requestClose: () => {
    const doc = get().document;
    if (doc && doc.layers.length > 0) {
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

  closeDocument: () => {
    const asset = get().asset;
    if (asset) releaseAsset(asset);
    disposeSession();
    set({ status: "intake", document: null, asset: null, drafts: {}, draftRev: 0, closePrompt: false, exportNotice: null, selection: null, cropDraftRect: null, interaction: DEFAULT_CANVAS_INTERACTION, historyDepth: { past: 0, future: 0 }, historyLabels: ["Document opened"] });
  },

  selectTool: (id) => set({ selectedToolId: id, lastCommandError: null }),
  selectLayer: (id) => set({ selectedLayerId: id }),
  toggleLeft: () => set((s) => ({ leftOpen: !s.leftOpen })),
  toggleRight: () => set((s) => ({ rightOpen: !s.rightOpen })),
  setRightTab: (tab) => set({ rightTab: tab }),
  setZoom: (zoom) => set({ zoom }),
  setCompare: (compare) => set({ compare }),
  setDrafts: (patch) =>
    set((s) => ({ drafts: { ...s.drafts, ...patch }, draftRev: s.draftRev + 1 })),
  clearDrafts: () => set((s) => ({ drafts: {}, draftRev: s.draftRev + 1 })),
  setCropDraftRect: (rect) => set({ cropDraftRect: rect }),
  setSelection: (rect) => set({ selection: rect }),
  setInteraction: (patch) => set((s) => ({ interaction: { ...s.interaction, ...patch } })),

  runCommand: (fn, label) => {
    const doc = get().document;
    if (!doc || !history) return false;
    const result = fn(doc);
    if (!result.ok) {
      set({ lastCommandError: result.reason });
      return false;
    }
    history = pushValue(history, result.document);
    /* the new state becomes the tip; a discarded future truncates labels */
    historyLabels = [...historyLabels.slice(0, history.past.length + 1), label];
    set({ document: result.document, historyDepth: historyDepth(), historyLabels, lastCommandError: null });
    return true;
  },

  applyEnhanceDraft: () => {
    const { drafts, runCommand, document } = get();
    if (!drafts.enhance || !document) return;
    const existing = document.layers.find((l): l is EnhanceLayer => l.type === "enhance");
    const ok = existing
      ? runCommand((doc) => updateLayerSettings(doc, existing.id, { settings: drafts.enhance! }), "Update Enhance layer")
      : runCommand((doc) => addLayer(doc, "enhance", { settings: drafts.enhance! }), "Add Enhance layer");
    if (ok) set((s) => ({ drafts: { ...s.drafts, enhance: undefined }, draftRev: s.draftRev + 1 }));
  },

  applyCropDraft: (rect) => {
    const { drafts, runCommand, document, asset } = get();
    if (!document || !asset) return;
    const existing = document.layers.find((l): l is CropLayer => l.type === "crop");
    const straighten = drafts.cropStraighten ?? existing?.straightenDeg ?? 0;
    const nextRect = rect ?? existing?.rect;
    if (!nextRect) return;
    const ok = existing
      ? runCommand(
          (doc) => updateLayerSettings(doc, existing.id, { rect: nextRect, straightenDeg: straighten }),
          "Update Crop layer",
        )
      : runCommand((doc) => addLayer(doc, "crop", { rect: nextRect, straightenDeg: straighten }), "Add Crop layer");
    if (ok) set((s) => ({ drafts: { ...s.drafts, cropStraighten: undefined }, draftRev: s.draftRev + 1 }));
  },

  applyResizeDraft: () => {
    const { drafts, runCommand, document } = get();
    if (!drafts.resize || !document) return;
    const existing = document.layers.find((l): l is ResizeLayer => l.type === "resize");
    const ok = existing
      ? runCommand((doc) => updateLayerSettings(doc, existing.id, { settings: drafts.resize! }), "Update Resize layer")
      : runCommand((doc) => addLayer(doc, "resize", { settings: drafts.resize! }), "Add Resize layer");
    if (ok) set((s) => ({ drafts: { ...s.drafts, resize: undefined }, draftRev: s.draftRev + 1 }));
  },

  applyToneDraft: () => {
    const { drafts, runCommand, document } = get();
    if (!drafts.tone || !document) return;
    const existing = document.layers.find((l): l is ToneLayer => l.type === "tone");
    const ok = existing
      ? runCommand((doc) => updateLayerSettings(doc, existing.id, { settings: drafts.tone! }), "Update Tone layer")
      : runCommand((doc) => addLayer(doc, "tone", { settings: drafts.tone! }), "Add Tone layer");
    if (ok) set((s) => ({ drafts: { ...s.drafts, tone: undefined }, draftRev: s.draftRev + 1 }));
  },

  appendRetouchStroke: (stroke) => {
    set((s) => ({
      drafts: { ...s.drafts, retouchStrokes: [...(s.drafts.retouchStrokes ?? []), stroke] },
      draftRev: s.draftRev + 1,
    }));
  },

  undoRetouchStroke: () => {
    set((s) => ({
      drafts: { ...s.drafts, retouchStrokes: (s.drafts.retouchStrokes ?? []).slice(0, -1) },
      draftRev: s.draftRev + 1,
    }));
  },

  applyRetouchDraft: () => {
    const { drafts, runCommand, document } = get();
    const strokes = drafts.retouchStrokes ?? [];
    if (strokes.length === 0 || !document) return;
    const existing = document.layers.find((l): l is RetouchLayer => l.type === "retouch");
    const ok = existing
      ? runCommand((doc) => updateLayerSettings(doc, existing.id, { strokes: [...existing.strokes, ...strokes] }), `Add ${strokes.length} retouch stroke${strokes.length === 1 ? "" : "s"}`)
      : runCommand((doc) => addLayer(doc, "retouch", { strokes }), `Add ${strokes.length} retouch stroke${strokes.length === 1 ? "" : "s"}`);
    if (ok) set((s) => ({ drafts: { ...s.drafts, retouchStrokes: [] }, draftRev: s.draftRev + 1 }));
  },

  clearRetouchDraft: () => {
    set((s) => ({ drafts: { ...s.drafts, retouchStrokes: [] }, draftRev: s.draftRev + 1 }));
  },

  addPrivacyRegion: (region) => {
    set((s) => ({
      drafts: { ...s.drafts, privacyRegions: [...(s.drafts.privacyRegions ?? []), region] },
      draftRev: s.draftRev + 1,
    }));
  },

  removePrivacyRegion: (index) => {
    set((s) => ({
      drafts: { ...s.drafts, privacyRegions: (s.drafts.privacyRegions ?? []).filter((_, i) => i !== index) },
      draftRev: s.draftRev + 1,
    }));
  },

  applyPrivacyDraft: () => {
    const { drafts, runCommand, document } = get();
    const regions = drafts.privacyRegions ?? [];
    if (regions.length === 0 || !document) return;
    const existing = document.layers.find((l): l is PrivacyLayer => l.type === "privacy");
    const ok = existing
      ? runCommand((doc) => updateLayerSettings(doc, existing.id, { regions: [...existing.regions, ...regions] }), `Redact ${regions.length} region${regions.length === 1 ? "" : "s"}`)
      : runCommand((doc) => addLayer(doc, "privacy", { regions }), `Redact ${regions.length} region${regions.length === 1 ? "" : "s"}`);
    if (ok) set((s) => ({ drafts: { ...s.drafts, privacyRegions: [] }, draftRev: s.draftRev + 1 }));
  },

  clearPrivacyDraft: () => {
    set((s) => ({ drafts: { ...s.drafts, privacyRegions: [] }, draftRev: s.draftRev + 1 }));
  },

  updateExportSettings: (patch) => {
    get().runCommand((doc) => exportSettingsCommand(doc, patch), "Update export settings");
  },

  undo: () => {
    if (!history) return;
    const prev = undoValue(history);
    if (!prev) return;
    history = prev;
    set({ document: history.present, historyDepth: historyDepth(), lastCommandError: null });
  },

  redo: () => {
    if (!history) return;
    const next = redoValue(history);
    if (!next) return;
    history = next;
    set({ document: history.present, historyDepth: historyDepth(), lastCommandError: null });
  },

  setRendering: (rendering) => set({ rendering }),

  renderPreviewInto: async (canvas) => {
    const s = get();
    if (!s.document || !s.asset || !canvas) return;
    const seq = previewSeqRef.current + 1;
    previewSeqRef.current = seq;
    set({ rendering: true });
    try {
      const out = await studioRenderer().render({
        source: s.asset.img,
        doc: documentWithDrafts(s.document, s.drafts),
        mode: "preview",
        compare: s.compare,
        cacheKey: previewCacheKey(get()),
      });
      if (seq !== previewSeqRef.current) return; /* a newer render superseded this one */
      canvas.width = out.canvas.width;
      canvas.height = out.canvas.height;
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.drawImage(out.canvas, 0, 0);
      set({ rendering: false, renderError: null, previewSeq: seq });
    } catch (err) {
      if (seq !== previewSeqRef.current) return;
      set({
        rendering: false,
        previewSeq: seq,
        renderError:
          err instanceof Error && err.message === "canvas-unsupported"
            ? "Your browser blocked the canvas — try a smaller image."
            : "The preview couldn't be rendered. Adjust the layers or reload.",
      });
    }
  },
  bumpPreview: () => set((s) => ({ previewSeq: s.previewSeq + 1 })),
  setExportNotice: (notice) => set({ exportNotice: notice }),
}));

/** the preview cache key the workspace renders with */
export function previewCacheKey(s: Pick<StudioStoreState, "document" | "draftRev" | "compare">): string {
  return `${s.document?.revision ?? 0}:${s.draftRev}:${s.compare ? 1 : 0}`;
}

/** tool helper for panels */
export function activeToolDefinition(id: string) {
  return imageToolById(id);
}
