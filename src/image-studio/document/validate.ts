/**
 * FreeSeak Image Studio — document & layer validation (v1.16.0, task 5
 * of the reliability plan).
 *
 * TypeScript's types are erased at runtime: a document that arrives from
 * a command bug, a malformed file, an undo stack built by an earlier
 * release or a NaN that slipped through a range check (NaN fails every
 * `>=`/`<=` comparison in the negative, so "a is between 0 and 100" is
 * FALSE for NaN — but a check written as `!(a > 100)` lets it through)
 * must still be caught before it becomes the state the renderer reads.
 *
 * This module is that gate. The store runs every command inside a
 * transaction: the RESULT is validated here and enters history only when
 * it is whole — a refused command changes nothing (transactional
 * behaviour; the document is never left half-edited).
 *
 * Three layers, each answering a different question:
 *   validateLayer        is this one layer well-formed and inside the
 *                        ranges its registry definition declares?
 *   validateDocument    is the whole document coherent — unique ids,
 *                        evaluation order, instance limits, every crop
 *                        inside the area it cuts?
 *   refusalFor          may this command result REPLACE the current
 *                        document? (same identity, revision advanced)
 *
 * Pure TypeScript: no React, no DOM, fully unit-testable.
 */

import { LAYER_DEFINITIONS, layerRank } from "@/image-studio/registry/layer-registry";
import { cropWorkspace } from "@/image-studio/rendering/render-plan";
import type { CropRect } from "@/lib/crop-straighten";
import {
  DOCUMENT_SCHEMA_VERSION,
  type ExportSettings,
  type ImageDocument,
  type ImageLayer,
  type LayerType,
} from "./document-types";

export interface DocumentIssue {
  /** where the problem is, in "layers[2].rect.x" form */
  path: string;
  /** the accessible sentence a person reads */
  message: string;
}

const EXPORT_FORMATS: ExportSettings["format"][] = ["keep", "jpeg", "png", "webp", "avif"];

/** the longest name a person or a panel may give a document or layer */
export const MAX_NAME_LENGTH = 120;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/* ------------------------------------------------------------------ */
/* atomic helpers                                                      */
/* ------------------------------------------------------------------ */

/** every number anywhere inside a value must be finite */
function nonFinitePaths(value: unknown, path: string, out: DocumentIssue[], depth: number): void {
  if (out.length >= 20 || depth > 16) return;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) out.push({ path, message: `A number at ${path} is not finite (NaN or Infinity).` });
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => nonFinitePaths(v, `${path}[${i}]`, out, depth + 1));
    return;
  }
  if (isRecord(value)) {
    for (const key of Object.keys(value)) nonFinitePaths(value[key], `${path}.${key}`, out, depth + 1);
  }
}

/** a person-facing name: text, trimmed, not absurdly long, no line breaks */
export function nameProblem(rawName: unknown, what: string): string | null {
  if (typeof rawName !== "string") return `${what} needs a name.`;
  const name = rawName.trim();
  if (!name) return `${what} needs a name.`;
  if (name.length > MAX_NAME_LENGTH) return `${what} name can be at most ${MAX_NAME_LENGTH} characters.`;
  /* control characters (line breaks, tabs, zero-width tricks) never belong in a name */
  const hasControl = [...name].some((ch) => {
    const code = ch.charCodeAt(0);
    return code < 32 || code === 127;
  });
  if (hasControl) return `${what} name can't contain line breaks or control characters.`;
  return null;
}

/* ------------------------------------------------------------------ */
/* export settings                                                     */
/* ------------------------------------------------------------------ */

/** the output configuration's ranges — shared by the command and the gate */
export function validateExportSettings(raw: unknown): string | null {
  if (!isRecord(raw)) return "The export settings are missing.";
  if (!EXPORT_FORMATS.includes(raw.format as ExportSettings["format"])) {
    return "That export format is not one the studio can write.";
  }
  const quality = raw.qualityPct;
  if (quality !== null && !(typeof quality === "number" && Number.isFinite(quality) && quality >= 40 && quality <= 100)) {
    return "Export quality must be between 40 and 100.";
  }
  const target = raw.targetKB;
  if (target !== null && !(typeof target === "number" && Number.isInteger(target) && target >= 1 && target <= 1_000_000)) {
    return "The size target must be a whole number of KB between 1 and 1,000,000.";
  }
  if (raw.format === "png" && target !== null) return "PNG is lossless — a size target can't apply to it.";
  return null;
}

/* ------------------------------------------------------------------ */
/* layers                                                              */
/* ------------------------------------------------------------------ */

/** is `type` one the registry knows? (an unknown type is a newer document) */
export function isRegisteredLayerType(type: unknown): type is LayerType {
  return typeof type === "string" && Object.prototype.hasOwnProperty.call(LAYER_DEFINITIONS, type);
}

/**
 * one layer on its own: shape, base fields, every number finite, and
 * the ranges its registry definition declares.
 */
export function validateLayer(raw: unknown, doc: ImageDocument, at: string = "layer"): DocumentIssue[] {
  const out: DocumentIssue[] = [];
  if (!isRecord(raw)) return [{ path: at, message: "A layer in the document is not an object." }];

  const type = raw.type;
  if (!isRegisteredLayerType(type)) {
    return [{ path: `${at}.type`, message: "This document holds a layer type this FreeSeak doesn't know — it was probably saved by a newer version." }];
  }

  if (typeof raw.id !== "string" || !raw.id.trim()) out.push({ path: `${at}.id`, message: "A layer has no id — the studio can't address it." });
  const nameIssue = nameProblem(raw.name, "A layer");
  if (nameIssue) out.push({ path: `${at}.name`, message: nameIssue });
  for (const flag of ["enabled", "visible", "locked"] as const) {
    if (typeof raw[flag] !== "boolean") out.push({ path: `${at}.${flag}`, message: `The ${flag} setting of a layer must be on or off.` });
  }
  nonFinitePaths(raw, at, out, 0);

  /* the registry's own ranges (every number it checks is already known finite) */
  if (!out.length) {
    let issue: string | null = null;
    try {
      issue = LAYER_DEFINITIONS[type].validate(raw as unknown as ImageLayer, doc);
    } catch {
      /* a validator that trips over a malformed setting (a null rect, a
         missing settings object) must never take the gate down with it */
      issue = "This layer is malformed — a setting it needs is missing.";
    }
    if (issue) out.push({ path: at, message: issue });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* the document                                                        */
/* ------------------------------------------------------------------ */

const EPSILON = 1e-6;

export function validateDocument(raw: unknown): DocumentIssue[] {
  if (!isRecord(raw)) return [{ path: "document", message: "The document is not an object." }];
  const out: DocumentIssue[] = [];

  if (typeof raw.id !== "string" || !raw.id.trim()) out.push({ path: "id", message: "The document has no id." });
  if (raw.schemaVersion !== DOCUMENT_SCHEMA_VERSION) {
    out.push({
      path: "schemaVersion",
      message:
        typeof raw.schemaVersion === "number" && raw.schemaVersion > DOCUMENT_SCHEMA_VERSION
          ? `The document was written by a newer FreeSeak (schema ${raw.schemaVersion} > ${DOCUMENT_SCHEMA_VERSION}).`
          : `The document's schema version (${String(raw.schemaVersion)}) is not the one this FreeSeak reads (${DOCUMENT_SCHEMA_VERSION}) — migrate it first.`,
    });
  }
  const nameIssue = nameProblem(raw.name, "The document");
  if (nameIssue) out.push({ path: "name", message: nameIssue });
  if (!(typeof raw.revision === "number" && Number.isSafeInteger(raw.revision) && raw.revision >= 1)) {
    out.push({ path: "revision", message: "The document's revision must be a positive whole number." });
  }
  if (!(typeof raw.createdAt === "number" && Number.isFinite(raw.createdAt) && raw.createdAt >= 0)) {
    out.push({ path: "createdAt", message: "The document's creation time is invalid." });
  }

  /* the source asset: metadata only, but it must be whole */
  const asset = raw.asset;
  if (!isRecord(asset)) {
    out.push({ path: "asset", message: "The document has no source image." });
  } else {
    for (const field of ["id", "fileName", "mimeType"] as const) {
      if (typeof asset[field] !== "string" || !(asset[field] as string).trim()) {
        out.push({ path: `asset.${field}`, message: `The source image's ${field === "id" ? "id" : field === "fileName" ? "file name" : "format"} is missing.` });
      }
    }
    if (!(typeof asset.fileSize === "number" && Number.isSafeInteger(asset.fileSize) && asset.fileSize >= 0)) {
      out.push({ path: "asset.fileSize", message: "The source image's file size is invalid." });
    }
    for (const field of ["width", "height"] as const) {
      if (!(typeof asset[field] === "number" && Number.isSafeInteger(asset[field]) && asset[field] >= 1)) {
        out.push({ path: `asset.${field}`, message: `The source image's ${field} must be a whole number of pixels (1 or more).` });
      }
    }
  }

  /* output configuration */
  if (!isRecord(raw.exportSettings)) {
    out.push({ path: "exportSettings", message: "The export settings are missing." });
  } else {
    const issue = validateExportSettings(raw.exportSettings);
    if (issue) out.push({ path: "exportSettings", message: issue });
  }
  if (out.length) return out.slice(0, 20);

  /* layers */
  if (!Array.isArray(raw.layers)) return [{ path: "layers", message: "The document's layers are missing." }];
  const doc = raw as unknown as ImageDocument;
  const layers = raw.layers as unknown[];
  const seen = new Set<string>();
  const perType = new Map<LayerType, number>();

  layers.forEach((layer, index) => {
    const at = `layers[${index}]`;
    const issues = validateLayer(layer, doc, at);
    for (const issue of issues) out.push(issue);
    if (issues.length || !isRecord(layer)) return;

    /* unique ids — array positions are never identity */
    if (seen.has(layer.id as string)) out.push({ path: `${at}.id`, message: "Two layers share one id." });
    seen.add(layer.id as string);

    /* rank order: the registry's evaluation order must hold in the list */
    if (index > 0) {
      const previous = layers[index - 1] as Record<string, unknown>;
      if (isRegisteredLayerType(previous.type) && layerRank(layer.type as LayerType) < layerRank(previous.type)) {
        out.push({ path: at, message: "The layers are out of their evaluation order." });
      }
    }

    const type = layer.type as LayerType;
    perType.set(type, (perType.get(type) ?? 0) + 1);

    /* a crop must cut inside the area it sees (after transforms and any
       earlier crops, with THIS layer's straighten tightening applied).
       Skipped once anything is wrong — an earlier malformed layer could
       make the walk throw rather than answer. */
    if (type === "crop" && !out.length) {
      const rawRect = layer.rect;
      let space: { w: number; h: number } | null = null;
      try {
        space = cropWorkspace(doc, layer.id as string);
      } catch {
        space = null;
      }
      if (!isRecord(rawRect) || !space) {
        out.push({ path: `${at}.rect`, message: "The crop selection is missing." });
      } else {
        const rect = rawRect as unknown as CropRect;
        if (
          typeof rect.x !== "number" ||
          typeof rect.y !== "number" ||
          typeof rect.w !== "number" ||
          typeof rect.h !== "number"
        ) {
          out.push({ path: `${at}.rect`, message: "The crop selection's edges must be numbers." });
        } else if (
          rect.x < -EPSILON ||
          rect.y < -EPSILON ||
          rect.x + rect.w > space.w + EPSILON ||
          rect.y + rect.h > space.h + EPSILON
        ) {
          out.push({
            path: `${at}.rect`,
            message: `The crop selection reaches outside the image area it crops (${space.w} × ${space.h} after straightening).`,
          });
        }
      }
    }
  });

  /* single-instance rules */
  for (const [type, count] of perType) {
    const max = LAYER_DEFINITIONS[type].maxInstances;
    if (count > max) {
      out.push({ path: "layers", message: `A document can hold at most ${max} ${LAYER_DEFINITIONS[type].label} layer${max === 1 ? "" : "s"}.` });
    }
  }
  return out.slice(0, 20);
}

/* ------------------------------------------------------------------ */
/* the transactional gate                                              */
/* ------------------------------------------------------------------ */

/**
 * may `next` replace `current`? Returns the refusal sentence, or null
 * when the result is whole, is the SAME document and source, and its
 * revision moved forward (a result that rewinds the revision would
 * break the render cache and the dirty-state accounting).
 */
export function refusalFor(next: unknown, current: ImageDocument): string | null {
  /* the command itself reported "no change" with the very same document */
  if (next === current) return null;
  if (!isRecord(next)) return "That change produced no document — nothing was modified.";
  const issues = validateDocument(next);
  if (issues.length) return `Refused: ${issues[0]!.message} Nothing was modified.`;
  const doc = next as unknown as ImageDocument;
  if (doc.id !== current.id) return "Refused: a change can't swap the document for another one. Nothing was modified.";
  if (doc.asset.id !== current.asset.id) return "Refused: a change can't replace the source image. Nothing was modified.";
  if (!(doc.revision > current.revision)) return "Refused: the change didn't advance the document's revision. Nothing was modified.";
  return null;
}
