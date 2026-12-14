/**
 * FreeSeak Image Studio — the autosave/recovery persistence
 * (v1.16.04, the master plan's W2: "Autosave/recovery (IndexedDB) with
 * clear-data control").
 *
 * WHAT IT DOES: while a photo is open, the studio periodically writes
 * the .fsproj serialization PLUS the original file to IndexedDB — the
 * same pair the Save Project button writes, minus the download. A
 * crash, a closed tab, an empty battery: the next visit offers "Recover
 * your last session" and the photo (and every layer) comes back through
 * the ordinary openFile path.
 *
 * THE CONTROL (the plan's "clear-data control"): clearStudioData()
 * wipes the autosave AND the studio's localStorage (recents,
 * favourites, help preferences, tour state) — one honest button in the
 * Home tab, not a buried console dance.
 *
 * Guardrails: everything is best-effort — private-mode or blocked
 * IndexedDB simply means no autosave, never a broken studio. The
 * autosave holds ONE session (the newest), and the source file is
 * stored as a Blob (structured-cloneable) exactly as the asset manager
 * holds it.
 */

const DB_NAME = "freeseak-studio";
const STORE = "autosave";
const KEY = "session";

export interface AutosaveRecord {
  projectJson: string;
  source: Blob;
  sourceName: string;
  sourceType: string;
  revision: number;
  savedAt: string;
}

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/** write the newest session (best-effort: a failure is silent, the
 *  studio works fine without autosave) */
export async function writeAutosave(record: AutosaveRecord): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(record, KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      resolve(false);
    }
  });
}

/** read the autosaved session (null when none, or storage unavailable) */
export async function readAutosave(): Promise<AutosaveRecord | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(KEY);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as AutosaveRecord | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      resolve(null);
    }
  });
}

/** drop the autosaved session (a fresh start, or after recovery) */
export async function clearAutosave(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  db.close();
}

/** the clear-data control: the autosave + every studio localStorage
 *  key (recents, favourites, help prefs, tour state, the door funnel) */
export async function clearStudioData(): Promise<void> {
  await clearAutosave();
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith("freeseak")) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    /* blocked storage: the autosave wipe is the part that matters */
  }
}
