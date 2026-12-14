"use client";

/**
 * FreeSeak Image Studio — the workspace layout preferences (v1.16.01,
 * the interface specification §8; v1.16.02 adds the Help & Guidance
 * preferences, the HELP.docx specification §3.4/§15).
 *
 * "The application should remember the user's workspace layout during
 * the session and, where appropriate, between sessions."
 *
 * This module is the ONLY place the studio touches browser storage, and
 * it stores layout and guidance facts alone — panel open/collapsed,
 * panel widths, favourite tools, recently used tools, the last tab, the
 * guidance level, and the onboarding facts (welcome seen, tour done or
 * skipped, an interrupted tour's step). The document, its layers, the
 * editing history and every photo stay exactly as unreachable as they
 * have always been: closing the tab still erases the session (the
 * intake contract). The document store stays storage-free by design
 * (the platform suite asserts it); components hydrate these values into
 * the store on mount and persist changes by subscription.
 *
 * Every access is guarded: a browser with storage blocked (private
 * modes, embedders) simply gets a fresh layout, never an error.
 */

import type { StudioTabId } from "@/image-studio/registry/studio-tabs";
import type { StudioHelpPreferences, StudioOnboardingState } from "@/image-studio/document/document-store";
import { DEFAULT_HELP_PREFERENCES } from "@/image-studio/document/document-store";

const STORAGE_KEY = "freeseak.studio.layout.v1";
const MAX_RECENT = 8;

export interface WorkspacePrefs {
  leftOpen: boolean;
  rightOpen: boolean;
  leftWidth: number;
  rightWidth: number;
  favouriteToolIds: string[];
  recentToolIds: string[];
  /** the tab the person last worked in — a session resumes where it left off */
  activeTab: StudioTabId;
  /* ---- the Help & Guidance half (v1.16.02) ---- */
  guidanceLevel: "beginner" | "standard" | "advanced";
  helpPreferences: StudioHelpPreferences;
  onboarding: StudioOnboardingState;
}

export const DEFAULT_WORKSPACE_PREFS: WorkspacePrefs = {
  leftOpen: true,
  rightOpen: true,
  leftWidth: 288,
  rightWidth: 330,
  favouriteToolIds: [],
  recentToolIds: [],
  activeTab: "home",
  guidanceLevel: "standard",
  helpPreferences: { ...DEFAULT_HELP_PREFERENCES },
  onboarding: { welcomeDone: false, tourDone: false, tourSkipped: false, lastTourStep: null },
};

function parseOnboarding(v: unknown): StudioOnboardingState {
  const d = DEFAULT_WORKSPACE_PREFS.onboarding;
  if (typeof v !== "object" || v === null) return { ...d };
  const p = v as Partial<StudioOnboardingState>;
  const last =
    typeof p.lastTourStep === "object" && p.lastTourStep !== null &&
    typeof (p.lastTourStep as { tourId?: unknown }).tourId === "string" &&
    typeof (p.lastTourStep as { step?: unknown }).step === "number"
      ? { tourId: (p.lastTourStep as { tourId: string }).tourId, step: Math.max(0, Math.floor((p.lastTourStep as { step: number }).step)) }
      : null;
  return {
    welcomeDone: p.welcomeDone === true,
    tourDone: p.tourDone === true,
    tourSkipped: p.tourSkipped === true,
    lastTourStep: last,
  };
}

function parseHelpPreferences(v: unknown): StudioHelpPreferences {
  const d = DEFAULT_HELP_PREFERENCES;
  if (typeof v !== "object" || v === null) return { ...d };
  const p = v as Partial<StudioHelpPreferences>;
  return {
    showTips: typeof p.showTips === "boolean" ? p.showTips : d.showTips,
    showRecommendedTutorials: typeof p.showRecommendedTutorials === "boolean" ? p.showRecommendedTutorials : d.showRecommendedTutorials,
    showNewFeatureIntros: typeof p.showNewFeatureIntros === "boolean" ? p.showNewFeatureIntros : d.showNewFeatureIntros,
    tooltipsEnabled: typeof p.tooltipsEnabled === "boolean" ? p.tooltipsEnabled : d.tooltipsEnabled,
    tooltipDelayMs:
      typeof p.tooltipDelayMs === "number" && Number.isFinite(p.tooltipDelayMs)
        ? Math.min(2000, Math.max(0, Math.round(p.tooltipDelayMs)))
        : d.tooltipDelayMs,
  };
}

export function loadWorkspacePrefs(): WorkspacePrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_WORKSPACE_PREFS };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return { ...DEFAULT_WORKSPACE_PREFS };
    const p = parsed as Partial<WorkspacePrefs>;
    const listOf = (v: unknown): string[] =>
      Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]).slice(0, 24) : [];
    return {
      leftOpen: typeof p.leftOpen === "boolean" ? p.leftOpen : DEFAULT_WORKSPACE_PREFS.leftOpen,
      rightOpen: typeof p.rightOpen === "boolean" ? p.rightOpen : DEFAULT_WORKSPACE_PREFS.rightOpen,
      leftWidth: typeof p.leftWidth === "number" ? Math.round(p.leftWidth) : DEFAULT_WORKSPACE_PREFS.leftWidth,
      rightWidth: typeof p.rightWidth === "number" ? Math.round(p.rightWidth) : DEFAULT_WORKSPACE_PREFS.rightWidth,
      favouriteToolIds: listOf(p.favouriteToolIds),
      recentToolIds: listOf(p.recentToolIds).slice(0, MAX_RECENT),
      activeTab: typeof p.activeTab === "string" ? (p.activeTab as StudioTabId) : DEFAULT_WORKSPACE_PREFS.activeTab,
      guidanceLevel:
        p.guidanceLevel === "beginner" || p.guidanceLevel === "standard" || p.guidanceLevel === "advanced"
          ? p.guidanceLevel
          : DEFAULT_WORKSPACE_PREFS.guidanceLevel,
      helpPreferences: parseHelpPreferences(p.helpPreferences),
      onboarding: parseOnboarding(p.onboarding),
    };
  } catch {
    return { ...DEFAULT_WORKSPACE_PREFS };
  }
}

export function saveWorkspacePrefs(prefs: WorkspacePrefs): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        leftOpen: prefs.leftOpen,
        rightOpen: prefs.rightOpen,
        leftWidth: prefs.leftWidth,
        rightWidth: prefs.rightWidth,
        favouriteToolIds: prefs.favouriteToolIds.slice(0, 24),
        recentToolIds: prefs.recentToolIds.slice(0, MAX_RECENT),
        activeTab: prefs.activeTab,
        guidanceLevel: prefs.guidanceLevel,
        helpPreferences: prefs.helpPreferences,
        onboarding: prefs.onboarding,
      }),
    );
  } catch {
    /* storage blocked or full — the layout simply does not persist */
  }
}
