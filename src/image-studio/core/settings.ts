/**
 * FreeSeak Image Studio — the settings service (v1.15.01, Core completion).
 *
 * Studio-level PREFERENCES, versioned and localStorage-backed: the
 * default export format, the close-confirmation habit, the panel
 * behaviour. Documents and pixels never live here — this is the service
 * that makes "the studio remembers how I like it" true without ever
 * touching user content (Rule 5: nothing about a FILE is persisted).
 *
 * Honest engineering: a version field, unknown keys dropped, out-of-range
 * values reset, and every failure falls back to the defaults — a corrupt
 * or missing storage degrades to "unset", never to a crash.
 */

export const STUDIO_SETTINGS_VERSION = 1;
export const STUDIO_SETTINGS_KEY = "freeseak.studio.settings.v1";

export interface StudioSettings {
  schemaVersion: number;
  /** the preselected export format for new documents ("keep" = follow the source) */
  defaultFormat: "keep" | "jpeg" | "png" | "webp" | "avif";
  /** 40-100 — the preselected quality slider value */
  defaultQualityPct: number;
  /** warn before discarding an edited document (the close dialog) */
  confirmBeforeClose: boolean;
  /** open the settings + layers panels when a document loads */
  autoOpenPanels: boolean;
  /** retouch/privacy: show the brush or region outline while dragging */
  interactionAssist: boolean;
}

export const DEFAULT_STUDIO_SETTINGS: StudioSettings = {
  schemaVersion: STUDIO_SETTINGS_VERSION,
  defaultFormat: "keep",
  defaultQualityPct: 85,
  confirmBeforeClose: true,
  autoOpenPanels: true,
  interactionAssist: true,
};

export interface SettingsStorage {
  getItem: (_key: string) => string | null;
  setItem: (_key: string, _value: string) => void;
  removeItem: (_key: string) => void;
}

const FORMATS: StudioSettings["defaultFormat"][] = ["keep", "jpeg", "png", "webp", "avif"];

/** migrate + sanitize one stored blob — the single entry the loader uses */
export function normalizeSettings(raw: unknown): StudioSettings {
  const base: StudioSettings = { ...DEFAULT_STUDIO_SETTINGS };
  if (typeof raw !== "object" || raw === null) return base;
  const rec = raw as Record<string, unknown>;
  if (typeof rec.schemaVersion === "number" && rec.schemaVersion > STUDIO_SETTINGS_VERSION) {
    /* a future schema — keep defaults rather than misread it */
    return base;
  }
  if (typeof rec.defaultFormat === "string" && FORMATS.includes(rec.defaultFormat as StudioSettings["defaultFormat"])) {
    base.defaultFormat = rec.defaultFormat as StudioSettings["defaultFormat"];
  }
  if (typeof rec.defaultQualityPct === "number" && rec.defaultQualityPct >= 40 && rec.defaultQualityPct <= 100) {
    base.defaultQualityPct = Math.round(rec.defaultQualityPct);
  }
  if (typeof rec.confirmBeforeClose === "boolean") base.confirmBeforeClose = rec.confirmBeforeClose;
  if (typeof rec.autoOpenPanels === "boolean") base.autoOpenPanels = rec.autoOpenPanels;
  if (typeof rec.interactionAssist === "boolean") base.interactionAssist = rec.interactionAssist;
  base.schemaVersion = STUDIO_SETTINGS_VERSION;
  return base;
}

export function loadStudioSettings(storage: SettingsStorage | null): StudioSettings {
  if (!storage) return { ...DEFAULT_STUDIO_SETTINGS };
  try {
    const raw = storage.getItem(STUDIO_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_STUDIO_SETTINGS };
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_STUDIO_SETTINGS };
  }
}

export function saveStudioSettings(settings: StudioSettings, storage: SettingsStorage | null): void {
  if (!storage) return;
  try {
    storage.setItem(STUDIO_SETTINGS_KEY, JSON.stringify({ ...settings, schemaVersion: STUDIO_SETTINGS_VERSION }));
  } catch {
    /* quota or privacy mode: settings stay session-only, honestly */
  }
}

export function clearStudioSettings(storage: SettingsStorage | null): void {
  if (!storage) return;
  try {
    storage.removeItem(STUDIO_SETTINGS_KEY);
  } catch {
    /* nothing to do — the defaults are already safe */
  }
}

/** the browser storage, or null outside the tab (SSR-safe) */
export function browserSettingsStorage(): SettingsStorage | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}
