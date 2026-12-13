/**
 * FreeSeak Image Studio — document commands (v1.14.0, foundation phase).
 *
 * Every document change is a pure command: (document, …) → accepted
 * (new immutable document) or refused (an accessible reason, the
 * document untouched). No command mutates its input, so undo/redo and
 * the render cache can both key off identity. The store applies
 * accepted results to history + revision.
 *
 * Validation lives in the layer registry; commands enforce the registry
 * rules plus the structural ones (rank-ordered insertion, single
 * instance, adjacency-only reorder, locked layers refuse edits).
 */

import {
  LAYER_DEFINITIONS,
  defaultLayerName,
  layerRank,
} from "@/image-studio/registry/layer-registry";
import {
  stableId,
  type CommandResult,
  type ExportSettings,
  type ImageDocument,
  type ImageLayer,
  type LayerType,
} from "./document-types";
import { nameProblem, validateExportSettings } from "./validate";

/** rank-ordered insertion point: after the last layer of rank ≤ mine */
function insertionIndex(doc: ImageDocument, type: LayerType): number {
  const rank = layerRank(type);
  let index = 0;
  for (const layer of doc.layers) {
    if (layerRank(layer.type) <= rank) index += 1;
  }
  return index;
}

function touched(doc: ImageDocument): ImageDocument {
  return { ...doc, revision: doc.revision + 1 };
}

function nextName(doc: ImageDocument, type: LayerType): string {
  return defaultLayerName(type, doc);
}

export function addLayer(
  doc: ImageDocument,
  type: LayerType,
  overrides?: Partial<ImageLayer>,
): CommandResult {
  const def = LAYER_DEFINITIONS[type];
  const existing = doc.layers.filter((l) => l.type === type);
  if (existing.length >= def.maxInstances) {
    return {
      ok: false,
      reason:
        def.maxInstances === 1
          ? `There is already a ${def.label} layer — adjust it instead of adding another.`
          : `A document can hold at most ${def.maxInstances} ${def.label} layers.`,
    };
  }
  const layer = {
    id: stableId(`layer-${type}`),
    name: nextName(doc, type),
    enabled: true,
    visible: true,
    locked: false,
    type,
    ...def.defaultSettings(),
    ...overrides,
  } as ImageLayer;
  const validation = def.validate(layer, doc);
  if (validation) return { ok: false, reason: validation };
  const layers = [...doc.layers];
  layers.splice(insertionIndex(doc, type), 0, layer);
  return { ok: true, document: touched({ ...doc, layers }) };
}

export function updateLayerSettings(
  doc: ImageDocument,
  layerId: string,
  patch: Partial<ImageLayer>,
): CommandResult {
  const index = doc.layers.findIndex((l) => l.id === layerId);
  if (index === -1) return { ok: false, reason: "That layer no longer exists." };
  const layer = doc.layers[index]!;
  if (layer.locked) {
    return { ok: false, reason: `“${layer.name}” is locked — unlock it to edit its settings.` };
  }
  const merged = { ...layer, ...patch, id: layer.id, type: layer.type } as ImageLayer;
  const validation = LAYER_DEFINITIONS[layer.type].validate(merged, doc);
  if (validation) return { ok: false, reason: validation };
  const layers = [...doc.layers];
  layers[index] = merged;
  return { ok: true, document: touched({ ...doc, layers }) };
}

export function setLayerState(
  doc: ImageDocument,
  layerId: string,
  patch: Pick<ImageLayer, "enabled"> | Pick<ImageLayer, "visible"> | Pick<ImageLayer, "locked">,
): CommandResult {
  const index = doc.layers.findIndex((l) => l.id === layerId);
  if (index === -1) return { ok: false, reason: "That layer no longer exists." };
  const layers = [...doc.layers];
  layers[index] = { ...layers[index]!, ...patch } as ImageLayer;
  return { ok: true, document: touched({ ...doc, layers }) };
}

export function renameLayer(
  doc: ImageDocument,
  layerId: string,
  name: string,
): CommandResult {
  const layer = doc.layers.find((l) => l.id === layerId);
  if (!layer) return { ok: false, reason: "That layer no longer exists." };
  if (layer.locked) {
    return { ok: false, reason: `“${layer.name}” is locked — unlock it to rename it.` };
  }
  const issue = nameProblem(name, "A layer");
  if (issue) return { ok: false, reason: issue };
  /* v1.16.0: the same name is not a change */
  if (layer.name === name.trim()) return { ok: true, document: doc };
  return {
    ok: true,
    document: touched({
      ...doc,
      layers: doc.layers.map((l) => (l.id === layerId ? { ...l, name: name.trim() } : l)),
    }),
  };
}

export function removeLayer(doc: ImageDocument, layerId: string): CommandResult {
  const layer = doc.layers.find((l) => l.id === layerId);
  if (!layer) return { ok: false, reason: "That layer no longer exists." };
  if (layer.locked) {
    return { ok: false, reason: `“${layer.name}” is locked — unlock it before deleting.` };
  }
  return {
    ok: true,
    document: touched({ ...doc, layers: doc.layers.filter((l) => l.id !== layerId) }),
  };
}

export function duplicateLayer(doc: ImageDocument, layerId: string): CommandResult {
  const layer = doc.layers.find((l) => l.id === layerId);
  if (!layer) return { ok: false, reason: "That layer no longer exists." };
  const def = LAYER_DEFINITIONS[layer.type];
  const existing = doc.layers.filter((l) => l.type === layer.type).length;
  if (existing >= def.maxInstances) {
    return {
      ok: false,
      reason:
        def.maxInstances === 1
          ? `There can only be one ${def.label} layer — duplicating is disabled.`
          : `A document can hold at most ${def.maxInstances} ${def.label} layers.`,
    };
  }
  const copy = {
    ...layer,
    id: stableId(`layer-${layer.type}`),
    name: `${layer.name} copy`,
  } as ImageLayer;
  const layers = [...doc.layers];
  layers.splice(doc.layers.indexOf(layer) + 1, 0, copy);
  return { ok: true, document: touched({ ...doc, layers }) };
}

/**
 * Reorder by moving one step up/down the list. Allowed ONLY between
 * adjacent layers of the same type — cross-type moves change what the
 * coordinates mean, so they are refused with the registry's accessible
 * explanation (section 8.4). Locked layers refuse to move.
 */
export function reorderLayer(
  doc: ImageDocument,
  layerId: string,
  direction: "up" | "down",
): CommandResult {
  const index = doc.layers.findIndex((l) => l.id === layerId);
  if (index === -1) return { ok: false, reason: "That layer no longer exists." };
  const layer = doc.layers[index]!;
  if (layer.locked) {
    return { ok: false, reason: `“${layer.name}” is locked — unlock it before reordering.` };
  }
  const targetIndex = direction === "up" ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= doc.layers.length) {
    return {
      ok: false,
      reason:
        direction === "up"
          ? "This layer is already first in its evaluation order."
          : "This layer is already last in its evaluation order.",
    };
  }
  const target = doc.layers[targetIndex]!;
  if (target.type !== layer.type) {
    return { ok: false, reason: layerOrderingRefusal(layer.type, target.type) };
  }
  const layers = [...doc.layers];
  layers[index] = target;
  layers[targetIndex] = layer;
  return { ok: true, document: touched({ ...doc, layers }) };
}

function layerOrderingRefusal(moving: LayerType, neighbour: LayerType): string {
  const dir = layerRank(moving) < layerRank(neighbour) ? "later" : "earlier";
  return `A ${LAYER_DEFINITIONS[moving].label} layer cannot move ${dir} than a ${LAYER_DEFINITIONS[neighbour].label} layer. ${layerOrderNote(neighbour)}`;
}

function layerOrderNote(type: LayerType): string {
  return LAYER_DEFINITIONS[type].orderingNote;
}

export function setExportSettings(
  doc: ImageDocument,
  patch: Partial<ExportSettings>,
): CommandResult {
  /* v1.16.0: the output configuration is validated like any layer —
     an unencodable format or a quality outside 40–100 is refused here,
     not discovered at export */
  const merged: ExportSettings = { ...doc.exportSettings, ...patch };
  const issue = validateExportSettings(merged);
  if (issue) return { ok: false, reason: issue };
  /* an Apply that changed nothing is not a change: no revision bump, no
     history entry, the document stays clean */
  if (sameExportSettings(merged, doc.exportSettings)) return { ok: true, document: doc };
  return { ok: true, document: touched({ ...doc, exportSettings: merged }) };
}

const sameExportSettings = (a: ExportSettings, b: ExportSettings): boolean =>
  a.format === b.format && a.qualityPct === b.qualityPct && a.targetKB === b.targetKB;

export function renameDocument(doc: ImageDocument, name: string): CommandResult {
  const issue = nameProblem(name, "The document");
  if (issue) return { ok: false, reason: issue };
  /* v1.16.0: renaming to the name it already has is not a change — no
     revision bump, no history entry */
  if (doc.name === name.trim()) return { ok: true, document: doc };
  return { ok: true, document: touched({ ...doc, name: name.trim() }) };
}
