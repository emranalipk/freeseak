/**
 * FreeSeak Image Studio — draft overlays (v1.15.01).
 *
 * The directive's section 6.4: controls must update the preview, but
 * "do not create a new layer for every slider movement". Drafts are the
 * answer: while a tool's settings are being adjusted they live in UI
 * state; the preview evaluates document+drafts; Apply commits ONE
 * history entry. Drafts never touch the document and never bump its
 * revision — the preview cache keys off a separate draft counter.
 *
 * v1.15.01 fix (found during the Core completion audit): draft layers
 * are now inserted at their RANK position, not appended to the end of
 * the list. In v1.14.0 a draft Enhance (no committed Enhance layer yet)
 * evaluated AFTER an existing Resize layer — a rank violation the
 * renderer honoured because it walks the list in order. documentWithDrafts
 * now inserts every draft exactly where the committed commands would
 * (insertionIndex semantics), so the preview can never disagree with
 * the committed evaluation order.
 */

import type { EnhanceSettings } from "@/lib/enhance-image";
import type { ToneSettings } from "@/lib/tone-engine";
import type { RetouchStroke } from "@/lib/retouch-engine";
import type { PrivacyRegion } from "@/lib/privacy-engine";
import type {
  ImageDocument,
  ImageLayer,
  ResizeSettings,
  EnhanceLayer,
  CropLayer,
  ToneLayer,
  ResizeLayer,
} from "./document-types";
import { stableId } from "./document-types";
import { layerRank } from "../registry/layer-registry";

export interface StudioDrafts {
  /** the enhance panel's live settings (may not be committed yet) */
  enhance?: EnhanceSettings;
  /** the crop panel's live straighten; the RECT is overlay-only, never baked */
  cropStraighten?: number;
  /** the resize panel's live settings */
  resize?: ResizeSettings;
  /** the tone panel's live settings (levels + curves) */
  tone?: ToneSettings;
  /** the retouch panel's uncommitted strokes (cleared on Apply/Cancel) */
  retouchStrokes?: RetouchStroke[];
  /** the privacy panel's uncommitted regions */
  privacyRegions?: PrivacyRegion[];
}

/** build an ephemeral draft layer of a given type (call sites guarantee
    the props match the type — the shapes are unit-tested in the platform
    suite) */
function draftLayer(type: ImageLayer["type"], props: Record<string, unknown>): ImageLayer {
  return {
    id: `draft-${stableId(type)}`,
    name: `${type.charAt(0).toUpperCase() + type.slice(1)} (draft)`,
    enabled: true,
    visible: true,
    locked: false,
    type,
    ...props,
  } as unknown as ImageLayer;
}

/**
 * insert a draft layer at its rank position: after the last layer whose
 * rank ≤ the draft's — the SAME rule the committed commands apply, so a
 * draft never evaluates out of order (the v1.14.0 audit fix).
 */
function insertAtRank(layers: ImageLayer[], draft: ImageLayer): ImageLayer[] {
  const rank = layerRank(draft.type);
  let index = 0;
  for (const layer of layers) {
    if (layerRank(layer.type) <= rank) index += 1;
  }
  const next = [...layers];
  next.splice(index, 0, draft);
  return next;
}

/**
 * the preview's view of the document: committed layers + ephemeral
 * draft layers, every draft at its rank position. Pure — returns a NEW
 * document shell, revision kept so the committed cache key stays valid;
 * the caller keys drafts separately.
 */
export function documentWithDrafts(doc: ImageDocument, drafts: StudioDrafts): ImageDocument {
  let layers = doc.layers;
  let changed = false;

  const replaceOrInsert = <T extends ImageLayer>(
    find: (_l: ImageLayer) => _l is T,
    patchCommitted: (_l: T) => ImageLayer,
    draft: ImageLayer,
  ): void => {
    const index = layers.findIndex(find);
    if (index >= 0) {
      layers = layers.map((l, i) => (i === index ? patchCommitted(l as T) : l));
    } else {
      layers = insertAtRank(layers, draft);
    }
    changed = true;
  };

  if (drafts.enhance) {
    replaceOrInsert(
      (l): l is EnhanceLayer => l.type === "enhance",
      (l) => ({ ...l, settings: drafts.enhance! }),
      draftLayer("enhance", { settings: drafts.enhance }),
    );
  }

  if (
    typeof drafts.cropStraighten === "number" &&
    /* a draft of 0 only matters when a committed crop is tilted — it
       must put that tilt back upright (v1.16.0: the old rule dropped a
       zero draft, so the overlay showed 0° while the preview stayed
       tilted) */
    (drafts.cropStraighten !== 0 || layers.some((l) => l.type === "crop"))
  ) {
    replaceOrInsert(
      (l): l is CropLayer => l.type === "crop",
      (l) => ({ ...l, straightenDeg: drafts.cropStraighten! }),
      draftLayer("crop", {
        rect: { x: 0, y: 0, w: doc.asset.width, h: doc.asset.height },
        straightenDeg: drafts.cropStraighten,
      }),
    );
  }

  if (drafts.resize) {
    replaceOrInsert(
      (l): l is ResizeLayer => l.type === "resize",
      (l) => ({ ...l, settings: drafts.resize! }),
      draftLayer("resize", { settings: drafts.resize }),
    );
  }

  if (drafts.tone) {
    replaceOrInsert(
      (l): l is ToneLayer => l.type === "tone",
      (l) => ({ ...l, settings: drafts.tone! }),
      draftLayer("tone", { settings: drafts.tone }),
    );
  }

  if (drafts.retouchStrokes && drafts.retouchStrokes.length > 0) {
    /* uncommitted strokes ride AFTER any committed retouch layers */
    const index = layers.map((l) => l.type).lastIndexOf("retouch");
    const draft = draftLayer("retouch", { strokes: drafts.retouchStrokes });
    if (index >= 0) {
      layers = [...layers.slice(0, index + 1), draft, ...layers.slice(index + 1)];
    } else {
      layers = insertAtRank(layers, draft);
    }
    changed = true;
  }

  if (drafts.privacyRegions && drafts.privacyRegions.length > 0) {
    const index = layers.map((l) => l.type).lastIndexOf("privacy");
    const draft = draftLayer("privacy", { regions: drafts.privacyRegions });
    if (index >= 0) {
      layers = [...layers.slice(0, index + 1), draft, ...layers.slice(index + 1)];
    } else {
      layers = insertAtRank(layers, draft);
    }
    changed = true;
  }

  if (!changed) return doc;
  return { ...doc, layers };
}

/** whether the crop overlay should preview a straighten tilt (document space) */
export function draftStraighten(drafts: StudioDrafts): number | null {
  return typeof drafts.cropStraighten === "number" ? drafts.cropStraighten : null;
}
