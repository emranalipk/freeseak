"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { readAutosave, clearAutosave, writeAutosave } from "@/image-studio/persistence/autosave";
import { recordDoorEvent } from "@/lib/door-events";
import { parseProjectFile, projectSourceFile, adoptProjectLayers } from "@/image-studio/document/project-file";
import { serializeProject } from "@/image-studio/document/project-file";
import { useOwnerMode, readStoredOwnerFlag, writeStoredOwnerFlag, clearStoredOwnerFlag } from "@/image-studio/ui/owner-mode";
import {
  isOwnerKey,
  ownerQueryAction,
  searchWithoutOwnerParam,
} from "@/lib/feature-gates";

/**
 * FreeSeak Image Studio — the bootstrap (v1.16.04, the master plan's
 * W2 quiet layer): three client-side services that mount with the
 * workspace and never block it.
 *
 *  1. the SERVICE WORKER registration (the plan's PWA: true offline) —
 *     production only, silent failure, never a prompt storm;
 *  2. the DOOR FUNNEL events — the arrival (landing) and every export
 *     under a job (download) tick the plan's measurement;
 *  3. the AUTOSAVE loop + the recovery offer: while a photo is open,
 *     the .fsproj serialization + the source file go to IndexedDB
 *     (throttled to one write per changed revision); on the next visit,
 *     the offer to recover it — through the ordinary openFile path.
 *
 * v1.16.08 — the owner's private preview: ?open=<key> + the stored
 * flag are resolved HERE, before the workspace's door arrival reads
 * the gates (so an owner's deep link into a gated tool lands open).
 * The URL is cleaned of the param afterwards — an unlock link is never
 * left in the address bar to be copied into a chat.
 */
export function StudioBootstrap() {
  useEffect(() => {
    /* 1 — the service worker (production only: dev sw.js fights HMR) */
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* offline support is an enhancement, never a requirement */
      });
    }

    /* 0 — the owner's private preview (the feature gates' client side) */
    const search = window.location.search;
    void (async () => {
      const owner = useOwnerMode.getState();
      const stored = readStoredOwnerFlag();
      if (stored) owner.unlock();
      const action = ownerQueryAction(search);
      if (action === "off") {
        clearStoredOwnerFlag();
        owner.lock();
      } else if (action === "attempt") {
        const candidate = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get("open");
        if (await isOwnerKey(candidate)) {
          writeStoredOwnerFlag();
          owner.unlock();
        } else {
          owner.lock();
        }
      } else if (!stored) {
        owner.lock();
      }
      /* the address bar never carries the unlock param onward */
      const cleaned = searchWithoutOwnerParam(search);
      if (cleaned !== search && typeof window.history.replaceState === "function") {
        window.history.replaceState(null, "", window.location.pathname + cleaned + window.location.hash);
      }
    })();

    /* 2 — the door funnel: the arrival counts as a landing */
    if (search.includes("tool=") || search.includes("preset=")) {
      recordDoorEvent(window.location.pathname + search, 0);
    }
    const unsubOpen = useStudioDoc.subscribe((s, prev) => {
      if (s.job && s.job !== prev.job) recordDoorEvent(`/image-tools?tool=${s.job.toolId}`, 1);
      if (s.notice?.kind === "success" && s.notice !== prev.notice && s.job) {
        recordDoorEvent(`/image-tools?tool=${s.job.toolId}`, 2);
      }
    });

    /* 3 — the recovery offer: the newest autosave, once, only when no
       document is open */
    let cancelled = false;
    void (async () => {
      const record = await readAutosave();
      if (!record || cancelled) return;
      const st = useStudioDoc.getState();
      if (st.document || st.opening) return;
      toast.message("Your last session was autosaved", {
        description: `${record.sourceName} — ${new Date(record.savedAt).toLocaleString()}`,
        duration: 12000,
        action: {
          label: "Recover it",
          onClick: () => void recover(record),
        },
        cancel: {
          label: "Discard",
          onClick: () => void clearAutosave(),
        },
      });
    })();

    return () => {
      cancelled = true;
      unsubOpen();
    };
  }, []);

  /* the autosave loop: one throttled write per changed revision */
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const save = (doc: ReturnType<typeof useStudioDoc.getState>["document"], asset: ReturnType<typeof useStudioDoc.getState>["asset"]) => {
      if (!doc || !asset) return;
      timer = setTimeout(() => {
        void (async () => {
          const json = await serializeProject(doc, asset);
          await writeAutosave({
            projectJson: json,
            source: asset.file,
            sourceName: doc.name,
            sourceType: asset.file.type,
            revision: doc.revision,
            savedAt: new Date().toISOString(),
          });
        })();
      }, 1500);
    };
    const unsub = useStudioDoc.subscribe((s, prev) => {
      if (timer) clearTimeout(timer);
      if (s.document && s.asset && s.document.revision !== prev.document?.revision) save(s.document, s.asset);
    });
    return () => {
      unsub();
      if (timer) clearTimeout(timer);
    };
  }, []);

  return null;
}

/* the recovery: the saved project folds into the ordinary open path */
async function recover(record: Awaited<ReturnType<typeof readAutosave>>): Promise<void> {
  if (!record) return;
  const parsed = parseProjectFile(record.projectJson);
  if (!parsed.ok) {
    toast.error("The autosaved session could not be read — it was discarded.");
    await clearAutosave();
    return;
  }
  try {
    const source = await projectSourceFile(parsed.project);
    await useStudioDoc.getState().openFile(source, (doc) => adoptProjectLayers(doc, parsed.project));
    toast.success("Session recovered", { description: "Every layer is back — the history starts fresh." });
  } catch {
    toast.error("The autosaved photo could not be restored.");
  }
}
