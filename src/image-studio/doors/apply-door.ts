/**
 * FreeSeak Image Studio — the deep-link contract's studio side
 * (v1.16.03, the Doors plan's §6).
 *
 * Every door that opens the Image Studio lands here:
 *   /image-tools?tool=<tool-id>&preset=<preset-id>&<key>=<value>
 *
 * The contract's rules, implemented exactly:
 *  - tool and preset are validated against the studio's own registries
 *    (an unknown value opens the studio normally with a gentle notice —
 *    never a broken page);
 *  - URL params are validated against the PRESET that declares them
 *    (no arbitrary values injected into engines);
 *  - arrival state: the tool selected, its tab active, the preset
 *    applied through the ordinary store paths, the job name in the
 *    header chip, and the open button focused so the next step is the
 *    photo;
 *  - a door is an entrance, not a cage: dismissJob() leaves it any
 *    time, and the full studio stays one click away.
 *
 * Patches that need a document (drafts, export settings) wait as
 * `pending` and apply the moment the photo opens — the store's
 * applyPendingJobPatches does that, atomically after the open.
 */

import { useStudioDoc, type StudioJob, type JobPatches } from "@/image-studio/document/document-store";
import { imageToolById } from "@/image-studio/registry/tool-registry";
import { jobPresetById, presetsDeclaringParam, type JobPresetDef } from "@/image-studio/registry/job-presets";
import { doorQueryFromSearch, liveDoors, type DoorDef, type ParsedDoorQuery } from "@/lib/doors";
import { gateAllows, studioToolGate } from "@/lib/feature-gates";
import { ownerUnlocked } from "@/image-studio/ui/owner-mode";

export type DoorApplyResult = { ok: true } | { ok: false; reason: "tool" | "preset" | "param" | "gate" };

export interface DoorApplyInput {
  doorId: string;
  title: string;
  toolId: string;
  presetId: string | null;
  params: Record<string, string>;
}

/** resolve the preset: the explicit one, or — for the plan's type-A
 *  link (?tool=compress&kb=50, no preset id) — the FIRST preset of the
 *  tool that declares those params (registry order is the priority:
 *  the compress family's kb-20 answers kb= before signature-kb). The
 *  param VALUES are still validated downstream, so an undeclared or
 *  out-of-range value is refused there. */
function resolvePreset(toolId: string, presetId: string | null, params: Record<string, string>): { preset: JobPresetDef | null; declared: boolean } {
  if (presetId) {
    const p = jobPresetById(presetId);
    return { preset: p && p.toolId === toolId ? p : null, declared: true };
  }
  const keys = Object.keys(params);
  if (keys.length === 0) return { preset: null, declared: false };
  const declaring = presetsDeclaringParam(toolId, keys);
  if (declaring.length === 0) return { preset: null, declared: true };
  return { preset: declaring[0]!, declared: false };
}

/** build the patches a preset + validated params produce */
function patchesFor(preset: JobPresetDef | null, params: Record<string, string>): JobPatches {
  const patches: JobPatches = {};
  if (!preset) return patches;
  if (preset.exportPatch) patches.export = { ...preset.exportPatch };
  if (preset.draft) patches.drafts = preset.draft;
  if (preset.privacyBrush) patches.privacyBrush = preset.privacyBrush;
  /* the param overrides (validated upstream): kb → targetKB today */
  for (const [key, value] of Object.entries(params)) {
    const spec = preset.params?.[key];
    if (!spec || !spec.values.includes(value)) continue;
    if (spec.applies === "targetKB") {
      const kb = Number.parseInt(value, 10);
      if (Number.isFinite(kb) && kb > 0) patches.export = { ...(patches.export ?? {}), targetKB: kb };
    }
  }
  return patches;
}

/** the core: apply an arrival to the studio (validated, gentle on failure) */
export function applyJobToStudio(input: DoorApplyInput): DoorApplyResult {
  const tool = imageToolById(input.toolId);
  if (!tool) return { ok: false, reason: "tool" };
  /* the feature gates (v1.16.08): a deep link cannot open a tool the
     gates hold back — the arrival falls back to the studio as it is,
     with a gentle notice (the caller's "gate" case), never a broken
     page. The owner's unlocked preview passes. */
  if (!gateAllows(studioToolGate(input.toolId), ownerUnlocked())) {
    return { ok: false, reason: "gate" };
  }
  const { preset, declared } = resolvePreset(input.toolId, input.presetId, input.params);
  if (declared && !preset) return { ok: false, reason: "preset" };
  /* every param must be declared by the preset and hold a valid value */
  for (const [key, value] of Object.entries(input.params)) {
    const spec = preset?.params?.[key];
    if (!spec) return { ok: false, reason: "param" };
    if (!spec.values.includes(value)) return { ok: false, reason: "param" };
  }

  const st = useStudioDoc.getState();
  st.setActiveTab(tool.tab);
  st.selectTool(input.toolId);

  const patches = patchesFor(preset, input.params);
  const job: StudioJob = {
    doorId: input.doorId,
    title: input.title,
    toolId: input.toolId,
    presetId: preset?.id ?? null,
    applied: false,
    pending: patches,
    seed: (preset?.seed as Record<string, unknown> | undefined) ?? null,
  };

  if (st.document) {
    /* a photo is already open: the patches apply now, and the job
       records them as done */
    st.setJob({ ...job, applied: true });
    const fresh = useStudioDoc.getState();
    if (patches.drafts?.enhance) fresh.setDrafts({ enhance: patches.drafts.enhance });
    if (patches.drafts?.resize) fresh.setDrafts({ resize: patches.drafts.resize });
    if (patches.privacyBrush) {
      fresh.setInteraction({ privacyBrush: { ...fresh.interaction.privacyBrush, ...patches.privacyBrush } });
    }
    if (patches.export) fresh.updateExportSettings(patches.export);
  } else {
    /* no photo yet: the patches wait for the open (the store applies
       them the moment a document registers) */
    st.setJob(job);
  }

  /* the arrival focuses the next step: the photo. The header's Open
     button is the intake; focusing it is the honest "your move".
     (Outside a browser — the test runner — this is simply a no-op.) */
  if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
    window.requestAnimationFrame(() => {
      const openButton = window.document.querySelector<HTMLButtonElement>('[data-testid="studio-open"]');
      openButton?.focus();
    });
  }

  return { ok: true };
}

/** apply a registered door (a homepage card, a quick action, a
 *  continuation link — all in-studio; PDF doors link out instead) */
export function applyDoor(door: DoorDef): DoorApplyResult {
  return applyJobToStudio({
    doorId: door.id,
    title: door.title,
    toolId: door.tool,
    presetId: door.preset,
    params: { ...(door.params ?? {}) },
  });
}

/** the arrival path: parse the location bar, find the door's title,
 *  apply — and report WHY it failed so the caller can be gentle */
export function applyDoorQuery(query: ParsedDoorQuery): DoorApplyResult {
  const toolId = query.tool ?? "";
  /* a param-only arrival (the plan's type-A "?tool=compress&kb=50")
     resolves its preset first, so the door — and its job name — can be
     found even though the link carried no preset id */
  const { preset } = resolvePreset(toolId, query.preset, query.params);
  const resolvedPresetId = query.preset ?? preset?.id ?? null;
  const door = liveDoors().find(
    (d) => d.studio === "image" && d.tool === toolId && d.preset === resolvedPresetId,
  );
  const title = door?.title ?? preset?.label ?? imageToolById(toolId)?.name ?? "Image Studio";
  return applyJobToStudio({
    doorId: door?.id ?? `query:${toolId}`,
    title,
    toolId,
    presetId: resolvedPresetId,
    params: query.params,
  });
}

/** the whole §6 arrival, from the location bar: parse, apply, and tell
 *  the caller what happened (for the gentle notice on failure) */
export function arriveFromLocation(search: string): DoorApplyResult | null {
  const query = doorQueryFromSearch(search);
  if (!query) return null;
  return applyDoorQuery(query);
}
