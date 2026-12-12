"use client";

/**
 * FreeSeak — Passport Photo Maker (v1.15.01, the standalone page).
 *
 * The official size catalogue + print-sheet maths from the passport
 * engine on its own URL: pick a spec, nudge the crop frame, download
 * the 300 DPI photo or the ready-to-print 4 × 6 sheet with cut guides.
 * The face never touches a server — the most identity-revealing image
 * most people own is processed entirely in this tab.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ImageDropZone } from "./image-drop";
import { GroupHeading, SliderRow } from "@/components/image-studio/workspace/controls";
import {
  PASSPORT_SPECS,
  computePrintSheet,
  defaultCropFrame,
  specPixels,
} from "@/image-studio/engines/passport-engine";
import { loadImageFile } from "@/lib/image-pipeline";
import { brandFilename, downloadBlob } from "./image-utils";

export function PassportPhotoTool() {
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [specId, setSpecId] = useState(PASSPORT_SPECS[0]!.id);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [busy, setBusy] = useState(false);

  const spec = PASSPORT_SPECS.find((sp) => sp.id === specId) ?? PASSPORT_SPECS[0]!;

  const frame = useMemo(() => {
    if (!img) return null;
    const base = defaultCropFrame(spec, img.naturalWidth, img.naturalHeight);
    const maxX = Math.max(0, img.naturalWidth - base.w);
    const maxY = Math.max(0, img.naturalHeight - base.h);
    return {
      ...base,
      x: Math.round(Math.min(maxX, Math.max(0, base.x + (panX * maxX) / 2))),
      y: Math.round(Math.min(maxY, Math.max(0, base.y + (panY * maxY) / 2))),
    };
  }, [spec, img, panX, panY]);

  /** the spec crop at exact print pixels */
  const cropCanvas = useCallback((): HTMLCanvasElement | null => {
    if (!img || !frame) return null;
    const target = specPixels(spec);
    const canvas = window.document.createElement("canvas");
    canvas.width = target.w;
    canvas.height = target.h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, frame.x, frame.y, frame.w, frame.h, 0, 0, canvas.width, canvas.height);
    return canvas;
  }, [spec, frame, img]);

  /* the live preview: the image with the frame drawn on top */
  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !img || !frame) return;
    const scale = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#0ea5e9";
    ctx.lineWidth = Math.max(2, canvas.width / 220);
    ctx.strokeRect(
      frame.x * scale,
      frame.y * scale,
      frame.w * scale,
      frame.h * scale,
    );
  }, [frame, img]);

  const onFiles = useCallback((files: File[]) => {
    const file = files.find((f) => f.type.startsWith("image/"));
    if (!file) return;
    setFileName(file.name);
    setPanX(0);
    setPanY(0);
    loadImageFile(file)
      .then((res) => {
        setImg(res.img);
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "That image couldn't be opened."));
  }, []);

  const toBlob = (canvas: HTMLCanvasElement): Promise<Blob> =>
    new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode-failed"))), "image/png"),
    );

  const downloadPhoto = async () => {
    const canvas = cropCanvas();
    if (!canvas) return;
    setBusy(true);
    try {
      const blob = await toBlob(canvas);
      const base = (fileName ?? "photo").replace(/\.[a-z0-9]+$/i, "") || "photo";
      downloadBlob(blob, brandFilename(`${base}-${spec.id}-${canvas.width}x${canvas.height}.png`));
    } catch {
      toast.error("The photo couldn't be composed — try again.");
    } finally {
      setBusy(false);
    }
  };

  const downloadSheet = async () => {
    const cell = cropCanvas();
    if (!cell) return;
    setBusy(true);
    try {
      const layout = computePrintSheet({ w: spec.mmW, h: spec.mmH });
      if (layout.count === 0) throw new Error("no-fit");
      const sheet = window.document.createElement("canvas");
      sheet.width = layout.sheetW;
      sheet.height = layout.sheetH;
      const ctx = sheet.getContext("2d")!;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, sheet.width, sheet.height);
      ctx.imageSmoothingQuality = "high";
      for (let row = 0; row < layout.rows; row += 1) {
        for (let col = 0; col < layout.cols; col += 1) {
          const x = layout.marginX + col * (layout.cellW + layout.gapX);
          const y = layout.marginY + row * (layout.cellH + layout.gapY);
          ctx.drawImage(cell, x, y, layout.cellW, layout.cellH);
          ctx.strokeStyle = "rgba(0,0,0,0.25)";
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, layout.cellW - 1, layout.cellH - 1);
        }
      }
      const blob = await toBlob(sheet);
      const base = (fileName ?? "photo").replace(/\.[a-z0-9]+$/i, "") || "photo";
      downloadBlob(blob, brandFilename(`${base}-${spec.id}-print-sheet.png`));
      toast.success(`${layout.count} copies laid out — print at exactly 100% scale on 4 × 6 paper.`);
    } catch {
      toast.error("The print sheet couldn't be composed.");
    } finally {
      setBusy(false);
    }
  };

  const target = specPixels(spec);
  const layout = computePrintSheet({ w: spec.mmW, h: spec.mmH });

  return (
    <div className="flex flex-col gap-4" data-testid="passport-tool">
      {!img && <ImageDropZone onFiles={onFiles} />}

      {img && (
        <>
          <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
            <figure className="overflow-hidden rounded-2xl border border-border bg-muted/40 p-3">
              <canvas ref={previewRef} className="block max-h-[55vh] w-auto max-w-full" aria-label="Passport crop preview" />
            </figure>
            <div className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card p-4">
              <GroupHeading>Official spec</GroupHeading>
              <div>
                <Label htmlFor="pp-spec" className="text-[12px] font-semibold">Country and size</Label>
                <Select value={spec.id} onValueChange={(v) => { setSpecId(v); setPanX(0); setPanY(0); }}>
                  <SelectTrigger id="pp-spec" className="mt-1 h-9 w-full text-[13px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PASSPORT_SPECS.map((sp) => (
                      <SelectItem key={sp.id} value={sp.id}>{sp.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">{spec.note}</p>
              <p className="font-mono text-[11.5px] font-bold text-mint-deep dark:text-mint">
                Output: {target.w} × {target.h} px at 300 DPI
              </p>

              <GroupHeading>Frame position</GroupHeading>
              <SliderRow id="pp-px" label="Move left / right" value={panX} min={-1} max={1} step={0.05} defaultValue={0} onChange={setPanX} />
              <SliderRow id="pp-py" label="Move up / down" value={panY} min={-1} max={1} step={0.05} defaultValue={0} onChange={setPanY} />

              <div className="mt-1 flex flex-col gap-2">
                <Button type="button" className="gap-1.5" onClick={() => void downloadPhoto()} disabled={busy}>
                  {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
                  Download photo
                </Button>
                <Button type="button" variant="secondary" className="gap-1.5" onClick={() => void downloadSheet()} disabled={busy}>
                  Download print sheet ({layout.count} copies)
                </Button>
              </div>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                Size and layout match the published spec exactly; lighting and head-pose rules stay with your country's
                official guide. Everything is composed in this tab — the photo is never uploaded.
              </p>
            </div>
          </div>
          <Button type="button" variant="outline" className="w-fit" onClick={() => { setImg(null); setFileName(null); }}>
            Use another photo
          </Button>
        </>
      )}
    </div>
  );
}
