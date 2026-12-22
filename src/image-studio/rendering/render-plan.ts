/**
 * FreeSeak Image Studio — the render plan (v1.14.0, foundation phase).
 *
 * The PURE half of the render engine (the directive's section 11.2):
 * given a document it produces the ordered operations with their
 * in/out working dimensions and the final output dimensions — with no
 * DOM, no canvas and no React, so the whole evaluation semantics run
 * in bun tests. render-engine.ts executes a plan against real pixels.
 *
 * Semantics (fixed by the layer registry's ranks):
 *   transform (orientation) → crop (composition, document-space rects,
 *   straighten tightens the working area via the crop engine) → enhance
 *   (appearance, 1×/2×/4× upscale multiplies the working resolution)
 *   → resize (output dimensions, single instance).
 *
 * The preview and the export path share this exact plan — a
 * low-resolution preview can never become the export source (the
 * renderer re-evaluates the plan against the ORIGINAL asset pixels at
 * full resolution for export).
 */

import { clampCrop, inscribedRect, type CropRect } from "@/lib/crop-straighten";
import { computeResizeTarget } from "@/image-studio/engines/resize-engine";
import type { ImageDocument, ImageLayer } from "@/image-studio/document/document-types";

export interface PlanOp {
  layerId: string;
  layerType: ImageLayer["type"];
  /** the working dimensions this operation sees (document space) */
  inW: number;
  inH: number;
  /** the working dimensions AFTER this operation (document space) */
  outW: number;
  outH: number;
}

export interface PlanWarning {
  layerId: string;
  message: string;
}

export interface RenderPlan {
  ops: PlanOp[];
  /** the original asset dimensions the plan starts from */
  sourceW: number;
  sourceH: number;
  /** the final output dimensions after every active op */
  outputW: number;
  outputH: number;
  warnings: PlanWarning[];
  /** layers that exist but are disabled or hidden (for the status bar) */
  inactive: { layerId: string; reason: "disabled" | "hidden" }[];
}

const isActive = (l: ImageLayer) => l.enabled && l.visible;

export function planRender(doc: ImageDocument): RenderPlan {
  const ops: PlanOp[] = [];
  const warnings: PlanWarning[] = [];
  const inactive: RenderPlan["inactive"] = [];

  let w = doc.asset.width;
  let h = doc.asset.height;
  const sourceW = w;
  const sourceH = h;

  for (const layer of doc.layers) {
    if (!isActive(layer)) {
      inactive.push({
        layerId: layer.id,
        reason: layer.enabled ? "hidden" : "disabled",
      });
      continue;
    }
    const before = { w, h };

    if (layer.type === "transform") {
      if (layer.rotation === 90 || layer.rotation === 270) {
        [w, h] = [h, w];
      }
      ops.push({ layerId: layer.id, layerType: layer.type, inW: before.w, inH: before.h, outW: w, outH: h });
      continue;
    }

    if (layer.type === "crop") {
      /* straighten tightens the working area to the inscribed rect of
         the tilted image — the crop-straighten engine's honesty rule */
      const insc = inscribedRect(before.w, before.h, layer.straightenDeg);
      w = Math.max(1, Math.min(Math.round(layer.rect.w), Math.floor(insc.w)));
      h = Math.max(1, Math.min(Math.round(layer.rect.h), Math.floor(insc.h)));
      ops.push({ layerId: layer.id, layerType: layer.type, inW: before.w, inH: before.h, outW: w, outH: h });
      continue;
    }

    if (layer.type === "tone") {
      /* tone maps pixels in place — the working dimensions never change */
      ops.push({ layerId: layer.id, layerType: layer.type, inW: before.w, inH: before.h, outW: before.w, outH: before.h });
      continue;
    }

    if (layer.type === "enhance") {
      /* the engine's own upscale multiplies the working resolution */
      const scale = layer.settings.scale;
      w = w * scale;
      h = h * scale;
      ops.push({ layerId: layer.id, layerType: layer.type, inW: before.w, inH: before.h, outW: w, outH: h });
      continue;
    }

    if (layer.type === "retouch") {
      /* brush strokes paint in place — dimensions never change */
      ops.push({ layerId: layer.id, layerType: layer.type, inW: before.w, inH: before.h, outW: before.w, outH: before.h });
      continue;
    }

    if (layer.type === "privacy") {
      /* redaction alters pixels in place — dimensions never change */
      ops.push({ layerId: layer.id, layerType: layer.type, inW: before.w, inH: before.h, outW: before.w, outH: before.h });
      continue;
    }

    if (layer.type === "pixelEdit") {
      /* selection actions alter pixels in place — dimensions never change */
      ops.push({ layerId: layer.id, layerType: layer.type, inW: before.w, inH: before.h, outW: before.w, outH: before.h });
      continue;
    }

    if (layer.type === "resize") {
      const target = computeResizeTarget(before.w, before.h, layer.settings);
      if (target.skip) {
        warnings.push({ layerId: layer.id, message: target.note ?? "Resize kept the original size." });
        ops.push({ layerId: layer.id, layerType: layer.type, inW: before.w, inH: before.h, outW: before.w, outH: before.h });
      } else {
        w = target.width;
        h = target.height;
        ops.push({ layerId: layer.id, layerType: layer.type, inW: before.w, inH: before.h, outW: w, outH: h });
      }
      continue;
    }
  }

  return { ops, sourceW, sourceH, outputW: w, outputH: h, warnings, inactive };
}

/**
 * the working dimensions a layer at `index` sees — everything before it
 * in evaluation order applied (transforms, earlier crops, the enhance
 * upscale, resize). The shared walk behind cropWorkspace and the
 * document validation (v1.16.0).
 */
export function workingDimsBefore(doc: ImageDocument, index: number): { w: number; h: number } {
  let w = doc.asset.width;
  let h = doc.asset.height;
  const upTo = Math.max(0, Math.min(index, doc.layers.length));
  for (let i = 0; i < upTo; i += 1) {
    const layer = doc.layers[i]!;
    if (!isActive(layer)) continue;
    if (layer.type === "transform") {
      if (layer.rotation === 90 || layer.rotation === 270) [w, h] = [h, w];
    } else if (layer.type === "crop") {
      const insc = inscribedRect(w, h, layer.straightenDeg);
      w = Math.max(1, Math.min(Math.round(layer.rect.w), Math.floor(insc.w)));
      h = Math.max(1, Math.min(Math.round(layer.rect.h), Math.floor(insc.h)));
    } else if (layer.type === "enhance") {
      const scale = layer.settings.scale;
      w *= scale;
      h *= scale;
    } else if (layer.type === "resize") {
      const t = computeResizeTarget(w, h, layer.settings);
      if (!t.skip) {
        w = t.width;
        h = t.height;
      }
    }
  }
  return { w, h };
}

/**
 * the crop overlay's coordinate space: the working dimensions a crop
 * layer's rect lives in — after transforms and any earlier crops, with
 * THIS layer's straighten tightening applied. Document-space, never
 * screen pixels (the directive's section 11.3). Returns null for
 * non-crop layers.
 */
export function cropWorkspace(doc: ImageDocument, layerId: string): { w: number; h: number } | null {
  const index = doc.layers.findIndex((layer) => layer.id === layerId);
  if (index === -1) return null;
  const layer = doc.layers[index]!;
  if (layer.type !== "crop") return null;
  const before = workingDimsBefore(doc, index);
  const insc = inscribedRect(before.w, before.h, layer.straightenDeg);
  return { w: Math.max(1, Math.floor(insc.w)), h: Math.max(1, Math.floor(insc.h)) };
}

/**
 * fit a crop selection into the area it will actually cut (v1.16.0,
 * task 5). A straighten tilt tightens the working area; a selection
 * drawn before the tilt can reach outside the tightened area — the
 * renderer would clamp it silently and the document would store a rect
 * that is not what it crops. This makes the stored rect honest using
 * the crop engine's own clamp (size first, then position).
 */
export function fitCropRect(rect: CropRect, spaceW: number, spaceH: number, straightenDeg: number): CropRect {
  const insc = inscribedRect(spaceW, spaceH, straightenDeg);
  const w = Math.max(1, Math.floor(insc.w));
  const h = Math.max(1, Math.floor(insc.h));
  const finite = {
    x: Number.isFinite(rect.x) ? rect.x : 0,
    y: Number.isFinite(rect.y) ? rect.y : 0,
    w: Number.isFinite(rect.w) ? rect.w : w,
    h: Number.isFinite(rect.h) ? rect.h : h,
  };
  return clampCrop(finite, w, h) ?? { x: 0, y: 0, w, h };
}

/** clamp a crop rect into a workspace — the overlay and commands share this */
export function clampRect(rect: CropRect, w: number, h: number, min = 16): CropRect {
  const cw = Math.max(min, Math.min(Math.round(rect.w), w));
  const ch = Math.max(min, Math.min(Math.round(rect.h), h));
  return {
    x: Math.max(0, Math.min(Math.round(rect.x), w - cw)),
    y: Math.max(0, Math.min(Math.round(rect.y), h - ch)),
    w: cw,
    h: ch,
  };
}

/**
 * where the working image's centre must be DRAWN, in the tilted area's
 * coordinate frame whose origin is the area's centre (v1.16.13b — the crop
 * fix). The renderer crops exactly the selection's own pixels: it must land
 * the SELECTION's centre on the output canvas's centre, so the image centre
 * is drawn at MINUS the selection centre's offset from the area's centre.
 * The previous sign placed the image centre AT the selection centre, which
 * mirrored the cropped region about the image centre (off-centre selections
 * cut the wrong side — the owner's "it centres instead of cropping" report).
 * Proof at 0°: drawing the image at −s puts the canvas's window at
 * [rect.x, rect.x + rect.w] in image pixels — the selection itself.
 */
export function cropPlacement(areaW: number, areaH: number, rect: CropRect): { centreX: number; centreY: number } {
  return {
    centreX: areaW / 2 - (rect.x + rect.w / 2),
    centreY: areaH / 2 - (rect.y + rect.h / 2),
  };
}
