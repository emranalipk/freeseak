"use client";

/**
 * FreeSeak — the converter session (v1.16.13b, Part 3.4).
 * The queue and the chosen output format live here; the panel and the
 * stage read the same truth. Files never leave the browser.
 */

import { create } from "zustand";

export type ConvertStatus = "ready" | "converting" | "done" | "error";

export interface ConvertEntry {
  file: File;
  url: string;
  status: ConvertStatus;
  result?: { outName: string; bytes: number; mime: string };
  note?: string;
}

interface ConvertSessionState {
  entries: ConvertEntry[];
  format: "jpeg" | "png" | "webp" | "avif";
  addFiles: (_files: File[]) => void;
  removeAt: (_index: number) => void;
  clearAll: () => void;
  setStatus: (_index: number, _status: ConvertStatus, _patch?: Partial<Pick<ConvertEntry, "result" | "note">>) => void;
  setFormat: (_format: ConvertSessionState["format"]) => void;
}

export const useConvertSession = create<ConvertSessionState>((set, get) => ({
  entries: [],
  format: "webp",
  addFiles: (files) => {
    const images = files.filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    if (images.length === 0) return;
    set((s) => ({
      entries: [...s.entries, ...images.map((file) => ({ file, url: URL.createObjectURL(file), status: "ready" as const }))],
    }));
  },
  removeAt: (index) => {
    const entry = get().entries[index];
    if (entry) URL.revokeObjectURL(entry.url);
    set((s) => ({ entries: s.entries.filter((_, i) => i !== index) }));
  },
  clearAll: () => {
    for (const entry of get().entries) URL.revokeObjectURL(entry.url);
    set({ entries: [] });
  },
  setStatus: (index, status, patch) =>
    set((s) => ({
      entries: s.entries.map((entry, i) => (i === index ? { ...entry, status, ...patch } : entry)),
    })),
  setFormat: (format) => set({ format }),
}));
