"use client";

/**
 * FreeSeak — the batch session (v1.16.13b, Part 1B).
 *
 * The queue and the recipe live HERE, in one client-side store, so the
 * panel (the controls) and the stage (the live preview of the selected
 * image with the recipe applied) see the same truth. Files never leave
 * the browser; the thumbnails are object URLs of the local files.
 */

import { create } from "zustand";
import { DEFAULT_BATCH_RECIPE, type BatchRecipe } from "@/image-studio/engines/batch-engine";

export type BatchEntryStatus = "ready" | "processing" | "done" | "error";

export interface BatchEntry {
  file: File;
  url: string;
  status: BatchEntryStatus;
  /** the output name/size once processed (drives the per-image label) */
  result?: { outName: string; bytes: number };
  note?: string;
}

interface BatchSessionState {
  entries: BatchEntry[];
  selected: number;
  recipe: BatchRecipe;
  addFiles: (_files: File[]) => void;
  removeAt: (_index: number) => void;
  clearAll: () => void;
  select: (_index: number) => void;
  step: (_delta: 1 | -1) => void;
  setStatus: (_index: number, _status: BatchEntryStatus, _patch?: Partial<Pick<BatchEntry, "result" | "note">>) => void;
  setRecipe: (_recipe: BatchRecipe | ((_prev: BatchRecipe) => BatchRecipe)) => void;
}

export const useBatchSession = create<BatchSessionState>((set, get) => ({
  entries: [],
  selected: 0,
  recipe: DEFAULT_BATCH_RECIPE,
  addFiles: (files) => {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (images.length === 0) return;
    set((s) => ({
      entries: [...s.entries, ...images.map((file) => ({ file, url: URL.createObjectURL(file), status: "ready" as const }))],
      selected: s.entries.length,
    }));
  },
  removeAt: (index) => {
    const entry = get().entries[index];
    if (entry) URL.revokeObjectURL(entry.url);
    set((s) => {
      const entries = s.entries.filter((_, i) => i !== index);
      return { entries, selected: Math.min(s.selected, Math.max(0, entries.length - 1)) };
    });
  },
  clearAll: () => {
    for (const entry of get().entries) URL.revokeObjectURL(entry.url);
    set({ entries: [], selected: 0, recipe: DEFAULT_BATCH_RECIPE });
  },
  select: (index) =>
    set((s) => ({ selected: Math.max(0, Math.min(index, s.entries.length - 1)) })),
  step: (delta) =>
    set((s) => ({ selected: Math.max(0, Math.min(s.selected + delta, s.entries.length - 1)) })),
  setStatus: (index, status, patch) =>
    set((s) => ({
      entries: s.entries.map((entry, i) => (i === index ? { ...entry, status, ...patch } : entry)),
    })),
  setRecipe: (next) =>
    set(typeof next === "function" ? { recipe: next(get().recipe) } : { recipe: next }),
}));
