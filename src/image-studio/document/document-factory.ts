/**
 * FreeSeak Image Studio — document factory + migrations (v1.14.0).
 *
 * createDocument builds the schema-versioned document from an asset's
 * metadata (never pixels — the asset manager owns those). migrateDocument
 * is the schema-version gate from the directive's section 9.4: every
 * future structural change adds a step here, so a document saved by an
 * earlier release can still be interpreted. There is deliberately no
 * persistence feature in this release — the model is versionable, the
 * storage decision belongs to the product's privacy architecture.
 */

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

/** parse + schema-gate a serialized document (identity migration at v1) */
export function migrateDocument(raw: unknown): MigrationResult {
  if (typeof raw !== "object" || raw === null) {
    return { ok: false, document: null, reason: "Not a document." };
  }
  const doc = raw as ImageDocument;
  if (typeof doc.schemaVersion !== "number") {
    return { ok: false, document: null, reason: "The document has no schema version." };
  }
  if (doc.schemaVersion > DOCUMENT_SCHEMA_VERSION) {
    return {
      ok: false,
      document: null,
      reason: `The document was written by a newer FreeSeak (schema ${doc.schemaVersion} > ${DOCUMENT_SCHEMA_VERSION}).`,
    };
  }
  if (doc.schemaVersion < DOCUMENT_SCHEMA_VERSION) {
    /* future migrations upgrade stepwise; v1 is the floor */
    return { ok: false, document: null, reason: "Unsupported older schema." };
  }
  if (
    typeof doc.id !== "string" ||
    typeof doc.name !== "string" ||
    typeof doc.revision !== "number" ||
    !Array.isArray(doc.layers) ||
    typeof doc.asset?.width !== "number" ||
    typeof doc.asset?.height !== "number"
  ) {
    return { ok: false, document: null, reason: "The document is malformed." };
  }
  return { ok: true, document: doc };
}
