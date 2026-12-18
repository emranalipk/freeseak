/* ============================================================================
 * FreeSeak Image Studio — the SELECTION STORE (v1.16.05)
 * ----------------------------------------------------------------------------
 * The Improved Plan's §3.4/§4.1: the active selection, the combining mode
 * and the in-progress draft live in their OWN store (the document store
 * holds documents, not UI state — the document model's §"never mixes
 * concerns"). The renderer reads the committed mask through the provider
 * document-store wires; the workspace reads everything else for the
 * overlay, the status chip and the settings panels.
 *
 * History: every committed selection keeps the previous mask by
 * reference (copy-on-write — the plan's §3.4), so "Undo selection"
 * reverts the last commit exactly, and a geometry change (crop /
 * transform / resize) INVALIDATES LOUDLY instead of silently
 * misaligning (§3.1). The full history-system integration lands with
 * the Phase-2 storage work; until then the revert is one honest step.
 * ========================================================================== */

import { create } from "zustand";
import {
  brushStroke,
  combine,
  featherActive,
  invertMask,
  type ActiveSelection,
  type Point,
  type SelectionMode,
  type SelectionSource,
} from "./engine";

export type SelectionToolId = "selection-rectangle" | "selection-ellipse" | "selection-lasso" | "selection-wand" | "selection-brush";

/** the interactive draft the canvas pointer feeds (never committed mid-gesture) */
export interface SelectionDraft {
  kind: "rectangle" | "ellipse" | "lasso" | "wand" | "brush";
  /** the dragged rect in document coordinates */
  rect?: { x: number; y: number; w: number; h: number };
  /** the lasso's points so far */
  points?: Point[];
  /** the wand's seed (committed on click) */
  seed?: Point;
  /** brush strokes so far (added / removed are committed live) */
  strokes?: { points: Point[]; add: boolean }[];
}

export interface SelectionNotice {
  kind: "info" | "error";
  text: string;
  seq: number;
}

interface SelectionStore {
  active: ActiveSelection | null;
  mode: SelectionMode;
  draft: SelectionDraft | null;
  /** the Move tool's in-flight offset (document px) — the overlay draws
      the region displaced while the drag is live */
  movePreview: { dx: number; dy: number } | null;
  /* tool settings (the right panel binds them; Auto-first defaults) */
  wandTolerance: number;
  wandContiguous: boolean;
  lassoSmoothing: number;
  brushSize: number;
  brushAdd: boolean;
  featherRadius: number;
  /* one honest revert step per committed selection (copy-on-write) */
  previous: ActiveSelection | null;
  notice: SelectionNotice | null;
  /** bumped on every commit so the renderer's cache knows to re-render */
  revision: number;

  setMode: (_mode: SelectionMode) => void;
  setMovePreview: (_preview: { dx: number; dy: number } | null) => void;
  setWandTolerance: (_v: number) => void;
  setWandContiguous: (_v: boolean) => void;
  setLassoSmoothing: (_v: number) => void;
  setBrushSize: (_v: number) => void;
  setBrushAdd: (_v: boolean) => void;
  setFeatherRadius: (_v: number) => void;

  beginDraft: (_draft: SelectionDraft) => void;
  updateDraft: (_patch: Partial<SelectionDraft>) => void;
  cancelDraft: () => void;

  /** commit a generated mask under the current mode; returns the selection */
  commit: (
    _mask: { mask: Uint8Array; width: number; height: number } | null,
    _source: SelectionSource,
    _label?: string,
    _errorText?: string,
  ) => ActiveSelection | null;
  /** the brush paints live into the ACTIVE mask (add/remove while dragging) */
  paintLive: (_points: Point[]) => void;
  /** the brush commits its strokes as a proper selection on pointer-up */
  commitBrush: () => void;
  /** an empty full-frame base the first brush stroke paints into */
  ensureFrame: (_width: number, _height: number) => void;
  invert: () => void;
  selectAll: (_width: number, _height: number) => void;
  clear: (_reason?: string) => void;
  applyFeather: () => void;
  revertLast: () => void;
  /** crop / transform / resize invalidate the selection LOUDLY (§3.1) */
  invalidateForGeometryChange: () => void;
  dismissNotice: () => void;
}

let noticeSeq = 0;

export const useSelectionStore = create<SelectionStore>((set, get) => ({
  active: null,
  mode: "replace",
  draft: null,
  movePreview: null,
  wandTolerance: 32,
  wandContiguous: true,
  lassoSmoothing: 2,
  brushSize: 40,
  brushAdd: true,
  featherRadius: 0,
  previous: null,
  notice: null,
  revision: 0,

  setMode: (mode) => set({ mode }),
  setMovePreview: (movePreview) => set({ movePreview }),
  setWandTolerance: (wandTolerance) => set({ wandTolerance }),
  setWandContiguous: (wandContiguous) => set({ wandContiguous }),
  setLassoSmoothing: (lassoSmoothing) => set({ lassoSmoothing }),
  setBrushSize: (brushSize) => set({ brushSize }),
  setBrushAdd: (brushAdd) => set({ brushAdd }),
  setFeatherRadius: (featherRadius) => set({ featherRadius }),

  beginDraft: (draft) => set({ draft }),
  updateDraft: (patch) => set((s) => ({ draft: s.draft ? { ...s.draft, ...patch } : s.draft })),
  cancelDraft: () => set({ draft: null }),

  commit: (mask, source, label, errorText) => {
    const s = get();
    if (!mask) {
      set({ draft: null, notice: { kind: "error", text: errorText ?? "The selection could not be created.", seq: ++noticeSeq } });
      return null;
    }
    const next = combine(s.active, mask, s.mode, { source, featherRadius: 0 });
    set({
      active: next,
      previous: s.active,
      draft: null,
      revision: s.revision + 1,
      notice: { kind: "info", text: label ?? `Selection ${source} · ${next.selectedPixels.toLocaleString()} px`, seq: ++noticeSeq },
    });
    return next;
  },

  paintLive: (points) => {
    const s = get();
    if (!s.active) {
      if (!s.brushAdd) {
        set({ notice: { kind: "info", text: "Nothing to erase yet — paint a selection first.", seq: ++noticeSeq } });
        return;
      }
      return; /* the canvas ensures a frame first (ensureFrame) */
    }
    const base = s.active;
    const data = new Uint8Array(base.data); /* copy-on-write per gesture */
    brushStroke({ mask: data, width: base.width, height: base.height }, points, s.brushSize / 2, s.brushAdd);
    set({
      active: { ...base, data, selectedPixels: countSelected(data), source: "brush" },
      revision: s.revision + 1,
    });
  },

  commitBrush: () => {
    const s = get();
    if (!s.active) return;
    set({
      previous: s.previous,
      notice: { kind: "info", text: `Brush selection · ${s.active.selectedPixels.toLocaleString()} px`, seq: ++noticeSeq },
      revision: s.revision + 1,
    });
  },

  ensureFrame: (width, height) => {
    const s = get();
    if (s.active && s.active.width === width && s.active.height === height) return;
    const mask = new Uint8Array(width * height);
    set({
      active: {
        data: mask,
        width,
        height,
        bounds: { x: 0, y: 0, w: 0, h: 0 },
        source: "brush",
        featherRadius: 0,
        selectedPixels: 0,
      },
      previous: s.active?.selectedPixels ? s.active : null,
      revision: s.revision + 1,
    });
  },

  invert: () => {
    const s = get();
    if (!s.active) {
      set({ notice: { kind: "info", text: "Nothing to invert — create a selection first.", seq: ++noticeSeq } });
      return;
    }
    const inverted = invertMask(s.active);
    const next = combine(null, inverted, "replace", { source: "inverse", featherRadius: 0 });
    set({ active: next, previous: s.active, revision: s.revision + 1, notice: { kind: "info", text: "Selection inverted (the whole frame is the scope)", seq: ++noticeSeq } });
  },

  selectAll: (width, height) => {
    const s = get();
    const mask = new Uint8Array(width * height);
    mask.fill(255);
    const next = combine(s.active, { mask, width, height }, s.mode, { source: "all", featherRadius: 0 });
    set({
      active: next,
      previous: s.active,
      revision: s.revision + 1,
      notice: { kind: "info", text: `Everything selected · ${width} × ${height} px`, seq: ++noticeSeq },
    });
  },

  clear: (reason) => {
    const s = get();
    if (!s.active && !s.draft) return;
    set({
      active: null,
      previous: s.active,
      draft: null,
      revision: s.revision + 1,
      notice: { kind: "info", text: reason ?? "Selection cleared", seq: ++noticeSeq },
    });
  },

  applyFeather: () => {
    const s = get();
    if (!s.active) {
      set({ notice: { kind: "info", text: "Nothing to feather — create a selection first.", seq: ++noticeSeq } });
      return;
    }
    const r = Math.max(0, Math.round(s.featherRadius));
    const next = featherActive(s.active, r);
    set({
      active: next,
      previous: s.active,
      revision: s.revision + 1,
      notice: { kind: "info", text: r === 0 ? "Feather removed" : `Feathered by ${r} px — the edge now blends`, seq: ++noticeSeq },
    });
  },

  revertLast: () => {
    const s = get();
    if (!s.previous) {
      set({ notice: { kind: "info", text: "Nothing to undo — this is the first selection state.", seq: ++noticeSeq } });
      return;
    }
    set({ active: s.previous, previous: null, revision: s.revision + 1, notice: { kind: "info", text: "Last selection step undone", seq: ++noticeSeq } });
  },

  invalidateForGeometryChange: () => {
    const s = get();
    if (!s.active) return;
    set({
      active: null,
      previous: s.active,
      draft: null,
      revision: s.revision + 1,
      notice: {
        kind: "info",
        text: "The selection was cleared: the document's geometry (crop, rotation or size) changed, and a selection pinned to the old frame would silently misalign.",
        seq: ++noticeSeq,
      },
    });
  },

  dismissNotice: () => set({ notice: null }),
}));

function countSelected(mask: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < mask.length; i += 1) if (mask[i]! > 0) n += 1;
  return n;
}
