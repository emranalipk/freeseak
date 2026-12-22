"use client";

/**
 * FreeSeak Image Studio — the Crop panel (v1.14.0).
 *
 * Aspect presets, numeric selection size, the straighten slider, the
 * 90° rotations and flips — all driven by the SHARED crop-straighten
 * engine (the same maths the 300-case property test imports; section
 * 13's "use the existing crop engine"). Rotations and flips commit
 * immediately as the document's Transform layer (discrete operations,
 * one history entry each); the straighten rides the live draft and the
 * rect is the canvas overlay's — Apply commits them together.
 */

import { RotateCcw, RotateCw, FlipHorizontal, FlipVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { addLayer, updateLayerSettings } from "@/image-studio/document/commands";
import { cropWorkspace, clampRect } from "@/image-studio/rendering/render-plan";
import { aspectBox, type CropRect } from "@/lib/crop-straighten";
import { ApplyRow, GroupHeading, NumberField, SliderRow } from "../controls";

const ASPECTS: { label: string; value: number | null }[] = [
  { label: "Free", value: null },
  { label: "1:1", value: 1 },
  { label: "4:3", value: 4 / 3 },
  { label: "3:4", value: 3 / 4 },
  { label: "16:9", value: 16 / 9 },
  { label: "9:16", value: 9 / 16 },
];

export function CropSettingsPanel() {
  const document = useStudioDoc((s) => s.document)!;
  const drafts = useStudioDoc((s) => s.drafts);
  const setDrafts = useStudioDoc((s) => s.setDrafts);
  const cropDraftRect = useStudioDoc((s) => s.cropDraftRect);
  const setCropDraftRect = useStudioDoc((s) => s.setCropDraftRect);
  const applyCropDraft = useStudioDoc((s) => s.applyCropDraft);
  const runCommand = useStudioDoc((s) => s.runCommand);

  const cropLayer = [...document.layers].reverse().find((l) => l.type === "crop");
  const transformLayer = document.layers.find(
    (l): l is Extract<(typeof document.layers)[number], { type: "transform" }> => l.type === "transform",
  );
  const space = cropLayer
    ? cropWorkspace(document, cropLayer.id) ?? { w: document.asset.width, h: document.asset.height }
    : { w: document.asset.width, h: document.asset.height };
  const rect: CropRect = cropDraftRect ?? cropLayer?.rect ?? { x: 0, y: 0, w: space.w, h: space.h };
  const straighten = drafts.cropStraighten ?? cropLayer?.straightenDeg ?? 0;

  const patch = (p: Partial<CropRect>) => {
    const next = clampRect({ ...rect, ...p }, space.w, space.h);
    setCropDraftRect(next);
  };

  const applyAspect = (value: number | null) => {
    const box = value == null ? { x: 0, y: 0, w: space.w, h: space.h } : aspectBox(space.w, space.h, value);
    if (box) setCropDraftRect(clampRect(box, space.w, space.h));
  };

  /* rotations and flips are discrete operations: commit immediately as
     the single Transform layer (the registry's rank-0 layer) */
  const commitTransform = (delta: 90 | -90 | "flipH" | "flipV") => {
    if (transformLayer) {
      const next =
        delta === "flipH"
          ? { flipH: !transformLayer.flipH }
          : delta === "flipV"
            ? { flipV: !transformLayer.flipV }
            : { rotation: (((transformLayer.rotation + delta) % 360 + 360) % 360) as 0 | 90 | 180 | 270 };
      runCommand((doc) => updateLayerSettings(doc, transformLayer.id, next), delta === "flipH" ? "Flip horizontally" : delta === "flipV" ? "Flip vertically" : `Rotate ${delta === 90 ? "right" : "left"}`);
    } else if (delta === "flipH" || delta === "flipV") {
      runCommand(
        (doc) => addLayer(doc, "transform", { flipH: delta === "flipH", flipV: delta === "flipV", rotation: 0 } as never),
        delta === "flipH" ? "Flip horizontally" : "Flip vertically",
      );
    } else {
      runCommand(
        (doc) => addLayer(doc, "transform", { rotation: ((delta % 360) + 360) % 360 as 0 | 90 | 180 | 270, flipH: false, flipV: false } as never),
        delta === 90 ? "Rotate right" : "Rotate left",
      );
    }
    setCropDraftRect(null);
  };

  return (
    <div className="flex flex-col gap-2" data-testid="studio-panel-crop">
      <GroupHeading>Frame</GroupHeading>
      <div className="flex flex-wrap gap-1.5">
        {ASPECTS.map((a) => (
          <Button
            key={a.label}
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-[12px]"
            onClick={() => applyAspect(a.value)}
          >
            {a.label}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <NumberField id="crop-w" label="Width" value={Math.round(rect.w)} min={1} onChange={(v) => patch({ w: v })} suffix="px" />
        <NumberField id="crop-h" label="Height" value={Math.round(rect.h)} min={1} onChange={(v) => patch({ h: v })} suffix="px" />
      </div>
      {/* the selection's position in the picture — type it or drag the
          selection anywhere, corners and edges included */}
      <div className="grid grid-cols-2 gap-2">
        <NumberField id="crop-x" label="Position X" value={Math.round(rect.x)} min={0} onChange={(v) => patch({ x: v })} suffix="px" />
        <NumberField id="crop-y" label="Position Y" value={Math.round(rect.y)} min={0} onChange={(v) => patch({ y: v })} suffix="px" />
      </div>

      <GroupHeading>Orientation</GroupHeading>
      <div className="flex flex-wrap gap-1.5">
        <Button type="button" variant="outline" size="sm" className="h-7 gap-1 px-2 text-[12px]" onClick={() => commitTransform(-90)}>
          <RotateCcw className="size-3" aria-hidden /> Left
        </Button>
        <Button type="button" variant="outline" size="sm" className="h-7 gap-1 px-2 text-[12px]" onClick={() => commitTransform(90)}>
          <RotateCw className="size-3" aria-hidden /> Right
        </Button>
        <Button type="button" variant="outline" size="sm" className="h-7 gap-1 px-2 text-[12px]" aria-pressed={transformLayer?.flipH ?? false} onClick={() => commitTransform("flipH")}>
          <FlipHorizontal className="size-3" aria-hidden /> Flip H
        </Button>
        <Button type="button" variant="outline" size="sm" className="h-7 gap-1 px-2 text-[12px]" aria-pressed={transformLayer?.flipV ?? false} onClick={() => commitTransform("flipV")}>
          <FlipVertical className="size-3" aria-hidden /> Flip V
        </Button>
      </div>

      <GroupHeading>Straighten</GroupHeading>
      <SliderRow
        id="crop-straighten"
        label="Tilt"
        value={straighten}
        min={-15}
        max={15}
        step={0.5}
        unit="°"
        defaultValue={0}
        onChange={(v) => setDrafts({ cropStraighten: v })}
      />
      <p className="text-[12px] leading-relaxed text-muted-foreground">
        The frame tightens as it tilts so the corners stay filled with real
        image — never white.
      </p>

      <ApplyRow
        onApply={() => applyCropDraft(rect)}
        onReset={() => {
          setDrafts({ cropStraighten: 0 });
          setCropDraftRect(null);
        }}
        applyLabel={cropLayer ? "Update Crop layer" : "Add Crop layer"}
        note={`Selection: ${Math.round(rect.w)} × ${Math.round(rect.h)} px of ${space.w} × ${space.h} (document space — the download is full resolution).`}
      />
    </div>
  );
}
