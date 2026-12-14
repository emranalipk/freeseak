"use client";

/**
 * FreeSeak Image Studio — the Passport panel (v1.15.01, wave V1.19).
 *
 * A GENERATOR (section 12C): consumes the current document render,
 * never touches the document. The passport engine supplies the official
 * spec catalogue and the sheet layout maths; this panel nudges the
 * crop frame, draws the spec crop at 300 DPI and composes the 4 × 6
 * print sheet with cut guides. Composed entirely on the device.
 */

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { withDocumentRender } from "@/image-studio/document/live-render";
import { exportFailureMessage } from "@/image-studio/export/export-manager";
import {
  PASSPORT_SPECS,
  computePrintSheet,
  defaultCropFrame,
  passportFileName,
  sheetFileName,
  specPixels,
} from "@/image-studio/engines/passport-engine";
import { brandFilename, downloadBlob } from "@/lib/image-pipeline";
import { ApplyRow, GroupHeading, SelectField, SliderRow } from "../controls";

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = window.document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** canvas → PNG blob (canvas.toBlob() offers no stop of its own) */
function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode-failed"))), "image/png"),
  );
}

/** a stopped job explains nothing — every other failure does */
function failureToast(err: unknown, fallback: string) {
  if (err instanceof Error && err.name === "AbortError") return;
  toast.error(exportFailureMessage(err) ?? fallback);
}

export function PassportSettingsPanel() {
  const document = useStudioDoc((s) => s.document)!;
  const asset = useStudioDoc((s) => s.asset)!;
  /* a door may have arrived with a job whose preset seeds this panel
     (the DGIP or the 35×45 door): read it once at mount — the job's
     chip stays in the header, the seed does not */
  const [specId, setSpecId] = useState(() => {
    const job = useStudioDoc.getState().job;
    const seed = job && job.toolId === "passport-photo" ? (job.seed as { passportSpecId?: string } | null | undefined) : null;
    const wanted = seed?.passportSpecId;
    return wanted && PASSPORT_SPECS.some((sp) => sp.id === wanted) ? wanted : PASSPORT_SPECS[0]!.id;
  });
  useEffect(() => {
    useStudioDoc.getState().consumeJobSeed("passport-photo");
  }, []);
  const [digital600, setDigital600] = useState(false);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [working, setWorking] = useState(false);

  const spec = PASSPORT_SPECS.find((sp) => sp.id === specId) ?? PASSPORT_SPECS[0]!;

  /* the crop frame in source-image pixels: spec aspect, centred, nudged */
  const frame = useMemo(() => {
    const base = defaultCropFrame(spec, asset.width, asset.height, digital600 && spec.id === "us-visa-51");
    const maxX = Math.max(0, asset.width - base.w);
    const maxY = Math.max(0, asset.height - base.h);
    return {
      ...base,
      x: Math.round(Math.min(maxX, Math.max(0, base.x + (panX * maxX) / 2))),
      y: Math.round(Math.min(maxY, Math.max(0, base.y + (panY * maxY) / 2))),
    };
  }, [spec, asset.width, asset.height, digital600, panX, panY]);

  /* the render only has to be sharp enough for the CROP — the frame's
     share of the photo at the spec's pixel size. That is a fraction of
     the export-size render this used to make for every click (and leave
     in memory); the memory budget may shrink it further */
  const renderEdge = (target: { w: number; h: number }): number => {
    const longest = Math.max(asset.width, asset.height);
    const needed = Math.max(target.w / frame.w, target.h / frame.h);
    return Math.min(longest, Math.ceil(longest * needed));
  };

  const target = digital600 && spec.id === "us-visa-51" ? { w: 600, h: 600 } : specPixels(spec);

  /* one job: the pixels are leased, rendered with a signal and handed
     straight back — nothing stays in memory after the photo is cut */
  const cropPhoto = (): Promise<HTMLCanvasElement> =>
    withDocumentRender(
      document,
      asset,
      { label: "Passport photo", type: "sheet", policy: "full-export", maxEdge: renderEdge(target) },
      (rendered) => {
        /* the crop frame lives in SOURCE pixels; the render may differ in
           scale (preview edge or canvas cap) — map proportionally */
        const scaleX = rendered.canvas.width / asset.width;
        const scaleY = rendered.canvas.height / asset.height;
        const out = makeCanvas(target.w, target.h);
        const ctx = out.getContext("2d")!;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(
          rendered.canvas,
          frame.x * scaleX,
          frame.y * scaleY,
          Math.max(1, frame.w * scaleX),
          Math.max(1, frame.h * scaleY),
          0,
          0,
          out.width,
          out.height,
        );
        return out;
      },
    );

  const downloadPhoto = async () => {
    if (working) return;
    setWorking(true);
    try {
      const canvas = await cropPhoto();
      const blob = await toPng(canvas);
      downloadBlob(blob, brandFilename(passportFileName(document.name, spec)));
      toast.success(`Passport photo saved — ${canvas.width} × ${canvas.height} px at 300 DPI.`);
    } catch (err) {
      failureToast(err, "The photo couldn't be composed — try again.");
    } finally {
      setWorking(false);
    }
  };

  const downloadSheet = async () => {
    if (working) return;
    setWorking(true);
    try {
      const cell = await cropPhoto();
      const layout = computePrintSheet({ w: spec.mmW, h: spec.mmH });
      if (layout.count === 0) throw new Error("no-fit");
      const sheet = makeCanvas(layout.sheetW, layout.sheetH);
      const ctx = sheet.getContext("2d")!;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, sheet.width, sheet.height);
      for (let row = 0; row < layout.rows; row += 1) {
        for (let col = 0; col < layout.cols; col += 1) {
          const x = layout.marginX + col * (layout.cellW + layout.gapX);
          const y = layout.marginY + row * (layout.cellH + layout.gapY);
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(cell, x, y, layout.cellW, layout.cellH);
          /* cut guides */
          ctx.strokeStyle = "rgba(0,0,0,0.25)";
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, layout.cellW - 1, layout.cellH - 1);
        }
      }
      const blob = await toPng(sheet);
      downloadBlob(blob, brandFilename(sheetFileName(document.name, spec)));
      toast.success(`Print sheet saved — ${layout.count} copies on a 4 × 6 sheet. Print at 100% scale.`);
    } catch (err) {
      failureToast(err, "The print sheet couldn't be composed — try a different spec or photo.");
    } finally {
      setWorking(false);
    }
  };

  const layout = computePrintSheet({ w: spec.mmW, h: spec.mmH });

  return (
    <div className="flex flex-col gap-2" data-testid="studio-panel-passport">
      <GroupHeading>Official spec</GroupHeading>
      <SelectField
        id="passport-spec"
        label="Country and size"
        value={spec.id}
        options={PASSPORT_SPECS.map((sp) => ({ value: sp.id, label: sp.label }))}
        onChange={(v) => {
          setSpecId(v);
          setDigital600(false);
          setPanX(0);
          setPanY(0);
        }}
      />
      <p className="text-[12px] leading-relaxed text-muted-foreground">
        {spec.note} Output: {target.w} × {target.h} px at 300 DPI.
      </p>
      {spec.id === "us-visa-51" && (
        <label className="flex items-center gap-2 text-[12px] font-semibold">
          <input
            type="checkbox"
            checked={digital600}
            onChange={(e) => setDigital600(e.target.checked)}
            className="size-3.5 accent-primary"
          />
          Digital variant — exactly 600 × 600 px
        </label>
      )}

      <GroupHeading>Frame position</GroupHeading>
      <SliderRow id="passport-pan-x" label="Move left / right" value={panX} min={-1} max={1} step={0.05} defaultValue={0} onChange={setPanX} />
      <SliderRow id="passport-pan-y" label="Move up / down" value={panY} min={-1} max={1} step={0.05} defaultValue={0} onChange={setPanY} />
      <p className="text-[12px] leading-relaxed text-muted-foreground">
        The frame keeps the spec's exact aspect — {spec.mmW} × {spec.mmH} mm — and trims nothing you move into view.
      </p>

      <ApplyRow
        onApply={() => void downloadPhoto()}
        applyLabel="Download photo"
        note={`The print sheet fits ${layout.count} copies (${layout.cols} × ${layout.rows}) on one 4 × 6 sheet with cut guides.`}
      />
      <button
        type="button"
        onClick={() => void downloadSheet()}
        disabled={working || layout.count === 0}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-primary/40 bg-secondary px-3 py-2 text-[12.5px] font-bold text-secondary-foreground transition hover:border-primary disabled:opacity-50"
        data-testid="passport-sheet-button"
      >
        {working && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
        Download print sheet ({layout.count} copies)
      </button>
      <p className="text-[12px] leading-relaxed text-muted-foreground">
        Size and layout are exact to the published spec — lighting, head height and expression rules stay with your
        country's official guide. Everything is composed on this device; the photo is never uploaded.
      </p>
    </div>
  );
}
