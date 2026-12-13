/**
 * FreeSeak Image Studio — document factory + migrations (v1.14.0;
 * v1.16.0 hardening, task 5 of the reliability plan).
 *
 * createDocument builds the schema-versioned document from an asset's
 * metadata (never pixels — the asset manager owns those). migrateDocument
 * is the schema-version gate from the directive's section 9.4: every
 * future structural change adds a step here, so a document saved by an
 * earlier release can still be interpreted. There is deliberately no
 * persistence feature in this release — the model is versionable, the
 * storage decision belongs to the product's privacy architecture.
 *
 * v1.16.0 — what the gate now refuses instead of passing through:
 *   • a document with no valid schema version (not merely a non-number);
 *   • an older schema with NO migration step registered for it (v1 is
 *     the floor) — never "pretend it is current";
 *   • a document that reaches the current schema but fails the
 *     document validation (an unknown layer type, a duplicate id, a
 *     crop outside its area, a NaN…). Unknown layer types used to be
 *     waved through; a renderer meeting one would mis-evaluate them.
 */

import { validateDocument } from "./validate";
import {
  DEFAULT_EXPORT_SETTINGS,
  DOCUMENT_SCHEMA_VERSION,
  stableId,
  type ImageDocument,
  type OriginalImageAsset,
} from "./document-types";

export function createDocument(
  asset: OriginalImageAsset,
  name?: string,
): ImageDocument {
  const base =
    asset.fileName.replace(/\.[^.]+$/, "").trim() || "image";
  return {
    id: stableId("doc"),
    schemaVersion: DOCUMENT_SCHEMA_VERSION,
    name: name?.trim() || base,
    revision: 1,
    asset,
    layers: [],
    exportSettings: { ...DEFAULT_EXPORT_SETTINGS },
    createdAt: Date.now(),
  };
}

export interface MigrationResult {
  ok: boolean;
  document: ImageDocument | null;
  reason?: string;
}

/**
 * the registered upgrade steps: step N takes a schema-N document to
 * schema N+1 (v1 is the floor — nothing to upgrade below it yet). A new
 * structural change bumps DOCUMENT_SCHEMA_VERSION and adds its step
 * here; nothing else in the studio needs to learn about it.
 */
const MIGRATIONS: Record<number, (_doc: Record<string, unknown>) => Record<string, unknown>> = {};

/** parse + schema-gate + validate a serialized document */
export function migrateDocument(raw: unknown): MigrationResult {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, document: null, reason: "Not a document." };
  }
  let doc = raw as Record<string, unknown>;
  const version = doc.schemaVersion;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    return { ok: false, document: null, reason: "The document has no valid schema version." };
  }
  if (version > DOCUMENT_SCHEMA_VERSION) {
    return {
      ok: false,
      document: null,
      reason: `The document was written by a newer FreeSeak (schema ${doc.schemaVersion} > ${DOCUMENT_SCHEMA_VERSION}).`,
    };
  }
  let at = version;
  while (at < DOCUMENT_SCHEMA_VERSION) {
    const step = MIGRATIONS[at];
    if (!step) {
      return {
        ok: false,
        document: null,
        reason: `Unsupported older schema (${at}) — this FreeSeak has no upgrade step for it.`,
      };
    }
    try {
      doc = step(doc);
    } catch {
      return { ok: false, document: null, reason: "The document could not be upgraded — it is malformed." };
    }
    at += 1;
  }
  if (!doc || typeof doc !== "object") {
    return { ok: false, document: null, reason: "The document is malformed." };
  }
  const issues = validateDocument(doc);
  if (issues.length) {
    return { ok: false, document: null, reason: `The document is malformed — ${issues[0]!.message}` };
  }
  return { ok: true, document: doc as unknown as ImageDocument };
}
