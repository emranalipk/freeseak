"use client";

/**
 * FreeSeak Image Studio — the Studio Bridge (v1.15.01, Core completion).
 *
 * The TYPED SEAM between the studio surface and the core platform: UI
 * components consume services through the React context this module
 * provides — settings, jobs, session storage, platform capabilities —
 * and never import a core singleton ad hoc. One provider per studio
 * mount, disposed with it. "Update one Studio without touching the
 * others" becomes enforceable because the seam is the only door.
 *
 * The reactive document state stays in the document store (zustand) —
 * the bridge composes the NON-reactive services around it. AI is
 * deliberately absent from the surface this exposes: the seam lives in
 * ai-provider.ts behind the capability gate (released: false), and no
 * studio component may reach for it.
 */

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  browserSettingsStorage,
  loadStudioSettings,
  saveStudioSettings,
  type SettingsStorage,
  type StudioSettings,
} from "./settings";
import { studioJobs, type JobService } from "./jobs";
import { SessionStorageService } from "./storage";
import { platformCapabilities, type PlatformCapabilities } from "./capability";

export interface StudioCore {
  settings: StudioSettings;
  updateSettings: (_patch: Partial<Omit<StudioSettings, "schemaVersion">>) => void;
  resetSettings: () => void;
  jobs: JobService;
  storage: SessionStorageService;
  capabilities: PlatformCapabilities;
}

interface StudioCoreContextValue {
  core: StudioCore;
  settingsStorage: SettingsStorage | null;
}

const StudioCoreContext = createContext<StudioCoreContextValue | null>(null);

export function StudioCoreProvider({ children }: { children: ReactNode }) {
  const settingsStorage = useMemo(() => browserSettingsStorage(), []);
  const [settings, setSettings] = useState<StudioSettings>(() => loadStudioSettings(settingsStorage));
  const core = useMemo<StudioCore>(() => {
    /* the ONE job service the studio shares (v1.16.0): previews,
       exports and batch runs report into the same list, and a run the
       person asked for survives the shell re-mounting — the bridge
       hands the service out, it never owns its lifetime */
    const jobs = studioJobs();
    const storage = new SessionStorageService();
    return {
      settings,
      updateSettings: (patch) =>
        setSettings((current) => {
          const next = { ...current, ...patch };
          saveStudioSettings(next, settingsStorage);
          return next;
        }),
      resetSettings: () => {
        setSettings(loadStudioSettings(null));
        try {
          settingsStorage?.removeItem("freeseak.studio.settings.v1");
        } catch {
          /* storage unavailable — the in-memory reset still happened */
        }
      },
      jobs,
      storage,
      capabilities: platformCapabilities(),
    };
    /* services are created ONCE per mount; settings flow through state */
  }, []);

  /* the bridge's settings object follows the state */
  const bridge = useMemo<StudioCoreContextValue>(
    () => ({ core: { ...core, settings }, settingsStorage }),
    [core, settings, settingsStorage],
  );

  /* the session storage dies with the mount — nothing outlives the tab */
  useEffect(() => () => core.storage.clear(), [core]);

  return <StudioCoreContext.Provider value={bridge}>{children}</StudioCoreContext.Provider>;
}

/** the studio surface's single door to the core services */
export function useStudioCore(): StudioCore {
  const ctx = useContext(StudioCoreContext);
  if (!ctx) {
    throw new Error("studio-core: useStudioCore outside StudioCoreProvider — mount the shell provider first");
  }
  return ctx.core;
}
