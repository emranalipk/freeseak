"use client";

import { create } from "zustand";

/**
 * v1.10.0 (Image Studio R1) — the Studio session: the one photo the
 * visitor dropped into the workspace on the landing page, held between
 * the intake surface and the tool that opens inside the workspace.
 *
 * Client-side only, one file at a time in this release: the File object
 * lives in this store the same way the homepage hand-off lives in
 * file-handoff.ts — it never leaves the browser, and clearing it drops
 * every reference so the tab's garbage collector reclaims the memory.
 * Nothing here is persisted to storage; a refresh intentionally starts
 * a fresh session (photo libraries are the most personal files people
 * own — they do not outlive the tab).
 */

interface StudioSessionState {
  file: File | null;
  setFile: (_file: File) => void;
  clearFile: () => void;
}

export const useStudioSession = create<StudioSessionState>((set) => ({
  file: null,
  setFile: (file) => set({ file }),
  clearFile: () => set({ file: null }),
}));
