/**
 * FreeSeak Image Studio — the project file (v1.16.01, the interface
 * specification §2.1: Save Project / Save As).
 *
 * A project file is ONE self-contained JSON document the person keeps:
 * the original photo's bytes (as a data URL — nothing is ever uploaded,
 * the file must reopen without the site) plus the complete editable
 * layer stack and export settings. Everything a FreeSeak document holds
 * is instructions over the source, so the file is small next to the
 * photo and the whole edit survives reopening — the non-destructive
 * contract in a file.
 *
 * Parsing is total: every field is validated before anything reaches
 * the document engine (the same validator the live commands use), and a
 * damaged file refuses with a sentence, never a half-loaded document.
 * Pure functions except `serializeProject`, whose one async step is
 * reading the source asset's bytes — no React, no store.
 */

import type { ImageDocument, ImageLayer, ExportSettings } from "@/image-studio/document/document-types";
import { DEFAULT_EXPORT_SETTINGS } from "@/image-studio/document/document-types";
import { validateDocument, isRegisteredLayerType } from "@/image-studio/document/validate";
import type { StudioAsset } from "@/image-studio/assets/asset-manager";

export const PROJECT_FILE_VERSION = 1;
export const PROJECT_EXTENSION = ".fsproj";
export const PROJECT_MEDIA_TYPE = "application/json";

export interface SavedProject {
  kind: "freeseak-project";
  version: number;
  savedAt: string;
  document: {
    schemaVersion: number;
    name: string;
    layers: ImageLayer[];
    exportSettings: ExportSettings;
  };
  source: {
    fileName: string;
    mimeType: string;
    dataUrl: string;
  };
}

export interface ParsedProject {
  name: string;
  layers: ImageLayer[];
  exportSettings: ExportSettings;
  sourceFileName: string;
  sourceMimeType: string;
  dataUrl: string;
}

export type ParseResult = { ok: true; project: ParsedProject } | { ok: false; reason: string };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** serialize the document (drafts already folded in by the caller) + the source asset */
export async function serializeProject(doc: ImageDocument, asset: StudioAsset): Promise<string> {
  const dataUrl = await readFileAsDataUrl(asset.file);
  const saved: SavedProject = {
    kind: "freeseak-project",
    version: PROJECT_FILE_VERSION,
    savedAt: new Date().toISOString(),
    document: {
      schemaVersion: doc.schemaVersion,
      name: doc.name,
      layers: doc.layers,
      exportSettings: doc.exportSettings,
    },
    source: {
      fileName: asset.file.name,
      mimeType: asset.file.type || doc.asset.mimeType,
      dataUrl,
    },
  };
  return JSON.stringify(saved, null, 1);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The photo's bytes could not be read from this device."));
    reader.readAsDataURL(file);
  });
}

/** parse + validate a .fsproj text; a refusal is a sentence, not a throw */
export function parseProjectFile(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, reason: "The project file is not valid JSON — it may have been truncated or saved by another program." };
  }
  if (!isRecord(raw)) return { ok: false, reason: "The project file is not a FreeSeak project." };
  if (raw.kind !== "freeseak-project") return { ok: false, reason: "This file is not a FreeSeak project file." };
  if (raw.version !== PROJECT_FILE_VERSION) {
    return {
      ok: false,
      reason:
        typeof raw.version === "number" && raw.version > PROJECT_FILE_VERSION
          ? `The project was saved by a newer FreeSeak (file version ${raw.version}); this version reads ${PROJECT_FILE_VERSION}.`
          : `The project file's version (${String(raw.version)}) is not one this FreeSeak reads.`,
    };
  }
  const doc = raw.document;
  const source = raw.source;
  if (!isRecord(doc) || !isRecord(source)) return { ok: false, reason: "The project file is missing its document or its photo." };

  const dataUrl = source.dataUrl;
  if (typeof dataUrl !== "string" || !/^data:image\//i.test(dataUrl)) {
    return { ok: false, reason: "The project's embedded photo is missing or not an image." };
  }
  if (typeof source.fileName !== "string" || !source.fileName.trim()) {
    return { ok: false, reason: "The project's photo has no file name." };
  }

  const layers = Array.isArray(doc.layers) ? doc.layers : null;
  if (!layers) return { ok: false, reason: "The project's layer list is missing." };

  /* structural gate only — the photo's real dimensions are known after the
     decode, so geometry checks (a crop inside the picture) wait for the
     adopt step, where the same whole-document validator runs with true
     numbers. Here a layer must at least be an object of a registered kind
     with a name. */
  for (let i = 0; i < layers.length; i += 1) {
    const layer = layers[i];
    if (!isRecord(layer)) return { ok: false, reason: `Layer ${i + 1} of the project is not an object.` };
    if (!isRegisteredLayerType(layer.type)) {
      return { ok: false, reason: `Layer ${i + 1} (“${String(layer.name ?? "unnamed")}”) is of an unknown kind — the project was saved by a newer FreeSeak.` };
    }
    if (typeof layer.name !== "string" || !layer.name.trim()) {
      return { ok: false, reason: `Layer ${i + 1} of the project has no name.` };
    }
  }
  if (typeof doc.name !== "string" || !doc.name.trim()) {
    return { ok: false, reason: "The project's document name is missing." };
  }

  return {
    ok: true,
    project: {
      name: typeof doc.name === "string" ? doc.name : source.fileName,
      layers: layers as ImageLayer[],
      exportSettings: (isRecord(doc.exportSettings) ? doc.exportSettings : DEFAULT_EXPORT_SETTINGS) as ExportSettings,
      sourceFileName: source.fileName,
      sourceMimeType: typeof source.mimeType === "string" && source.mimeType ? source.mimeType : "image/png",
      dataUrl,
    },
  };
}

/** the data URL back to a File — the ordinary open path takes it from here */
export async function projectSourceFile(project: ParsedProject): Promise<File> {
  const res = await fetch(project.dataUrl);
  if (!res.ok) throw new Error("The project's embedded photo could not be read.");
  const blob = await res.blob();
  const name = project.sourceFileName.endsWith(PROJECT_EXTENSION) ? `${project.sourceFileName.slice(0, -PROJECT_EXTENSION.length)}.png` : project.sourceFileName;
  return new File([blob], name, { type: project.sourceMimeType || blob.type || "image/png" });
}

export class ProjectRestoreError extends Error {}

/**
 * fold a parsed project's layers and export settings into a freshly
 * opened document. Runs INSIDE the open's success path: the asset is
 * already decoded and the result is re-validated whole — a layer that
 * does not fit this photo refuses the restore, never half-applies.
 */
export function adoptProjectLayers(doc: ImageDocument, project: ParsedProject): ImageDocument {
  let next = doc;
  for (const layer of project.layers) {
    const index = next.layers.length;
    const candidate: ImageDocument = { ...next, layers: [...next.layers, layer], revision: next.revision + 1 };
    const issues = validateDocument(candidate);
    const blocking = issues.filter((i) => i.path.startsWith(`layers.${index}`) || i.path.startsWith("layers."));
    if (blocking.length > 0) {
      throw new ProjectRestoreError(`layer “${layer.name}” does not fit this photo: ${blocking[0]!.message}`);
    }
    next = candidate;
  }
  if (project.name.trim() && project.name !== next.name) {
    next = { ...next, name: project.name.trim(), revision: next.revision + 1 };
  }
  next = { ...next, exportSettings: project.exportSettings, revision: next.revision + 1 };
  const final = validateDocument(next);
  if (final.length > 0) {
    throw new ProjectRestoreError(final[0]!.message);
  }
  return next;
}
