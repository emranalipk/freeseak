"use client";

/**
 * FreeSeak Image Studio — the owner-preview session (v1.16.08, the
 * feature gates' client shim).
 *
 * The gates module (src/lib/feature-gates.ts) is pure so the bun suite
 * can pin it; the session itself is client state: the bootstrap's mount
 * effect resolves ?open= + the localStorage flag through those pure
 * functions and sets THIS store, and the workspace UI subscribes to it
 * — the status bar's chip, the panels' gated rows, the arrival's gate
 * refusals. Server components never import this file.
 */

import { create } from "zustand";
import { OWNER_STORAGE_KEY, storedFlagUnlocks } from "@/lib/feature-gates";

interface OwnerModeState {
  /** the private preview is unlocked for this browser */
  unlocked: boolean;
  /** the ?open= key has been resolved (the first paint waits for it —
   *  no flash of gated-then-open UI) */
  resolved: boolean;
  unlock: () => void;
  lock: () => void;
  markResolved: () => void;
}

export const useOwnerMode = create<OwnerModeState>((set) => ({
  unlocked: false,
  resolved: false,
  unlock: () => set({ unlocked: true, resolved: true }),
  lock: () => set({ unlocked: false, resolved: true }),
  markResolved: () => set((s) => ({ ...s, resolved: true })),
}));

/** the imperative read the non-React paths use (the arrival in
 *  apply-door.ts; the same rule as useStudioDoc.getState()) */
export function ownerUnlocked(): boolean {
  return useOwnerMode.getState().unlocked;
}

/* ------------------------------------------------------------------ */
/* the stored session — THE owner flag's one browser-storage home       */
/* (the same discipline as workspace-prefs: the component tree never    */
/* touches localStorage directly; tests pass a Storage-like fake)       */
/* ------------------------------------------------------------------ */

type StorageLike = {
  getItem: (_key: string) => string | null;
  setItem: (_key: string, _value: string) => void;
  removeItem: (_key: string) => void;
};

/** the stored flag's meaning — truthy only for the exact unlock value;
 *  a storage-less visitor (privacy mode, quota) simply has no session */
export function readStoredOwnerFlag(storage?: StorageLike): boolean {
  try {
    const s = storage ?? (globalThis as { localStorage?: StorageLike }).localStorage;
    return storedFlagUnlocks(s?.getItem(OWNER_STORAGE_KEY) ?? null);
  } catch {
    return false;
  }
}

export function writeStoredOwnerFlag(storage?: StorageLike): void {
  try {
    const s = storage ?? (globalThis as { localStorage?: StorageLike }).localStorage;
    s?.setItem(OWNER_STORAGE_KEY, "1");
  } catch {
    /* the session then lasts this page only */
  }
}

export function clearStoredOwnerFlag(storage?: StorageLike): void {
  try {
    const s = storage ?? (globalThis as { localStorage?: StorageLike }).localStorage;
    s?.removeItem(OWNER_STORAGE_KEY);
  } catch {
    /* nothing to clear without storage */
  }
}
