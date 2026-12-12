"use client";

/**
 * FreeSeak — Curves & Levels (v1.15.01, the standalone page).
 *
 * The studio's Tone tool as a single-purpose page: histogram, levels
 * with auto-suggestion, and the per-channel curve editor — the SAME
 * tone engine the studio layer uses, on its own URL so searchers can
 * land directly. Everything runs in the browser; the download is
 * re-encoded from pixels, so metadata never travels with the file.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ImageDropZone } from "./image-drop";
import { useObjectUrls } from "@/components/studio/use-object-urls";
import { HistogramGraph } from "@/components/image-studio/workspace/histogram";
import { CurveEditor, type CurveChannel } from "@/components/image-studio/workspace/curve-editor";
import { GroupHeading, SliderRow } from "@/components/image-studio/workspace/controls";
import { applyTone, autoLevelsFromHistogram, computeHistogram, type CurvePoint, type ToneSettings } from "@/lib/tone-engine";
import { encodeCanvas, loadImageFile } from "@/lib/image-pipeline";
import { brandFilename, downloadBlob, formatBytes, outputFilename } from "./image-utils";

const NEUTRAL: ToneSettings = {
  mode: "levels",
  levels: { inBlack: 0, inGamma: 1, inWhite: 255, outBlack: 0, outWhite: 255 },
  curve: { master: [], r: [], g: [], b: [] },
};

export function CurvesLevelsTool() {
  const { create, revokeAll } = useObjectUrls();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [settings, setSettings] = useState<ToneSettings>(NEUTRAL);
  const [channel, setChannel] = useState<CurveChannel>("master");
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [outBytes, setOutBytes] = useState<number | null>(null);
  const [histData, setHistData] = useState<Uint8ClampedArray | null>(null);

  /* re-render the preview whenever settings change; the histogram
     reads the SAME painted buffer (state, not a render-time ref read) */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!img || !canvas) return;
    const scale = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    applyTone(imageData.data, canvas.width, canvas.height, settings);
    ctx.putImageData(imageData, 0, 0);
    setHistData(new Uint8ClampedArray(imageData.data));
  }, [img, settings]);

  const onFiles = useCallback(
    (files: File[]) => {
      const file = files.find((f) => f.type.startsWith("image/"));
      if (!file) return;
      setFileName(file.name);
      revokeAll();
      setPreviewUrl(null);
      setOutBytes(null);
      loadImageFile(file)
        .then((res) => {
          setImg(res.img);
          setSettings(NEUTRAL);
        })
        .catch((err) => toast.error(err instanceof Error ? err.message : "That image couldn't be opened."));
    },
    [revokeAll],
  );

  const autoLevels = () => {
    const canvas = canvasRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const hist = computeHistogram(data, canvas.width * canvas.height, 1);
    setSettings((s) => ({ ...s, mode: "levels", levels: autoLevelsFromHistogram(hist) }));
  };

  const download = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !fileName) return;
    setBusy(true);
    try {
      const { blob } = await encodeCanvas(canvas, { mime: "image/jpeg", quality: 0.92 });
      const name = brandFilename(outputFilename(fileName, "-tone", "image/jpeg"));
      downloadBlob(blob, name);
      setOutBytes(blob.size);
      setPreviewUrl(create(blob));
    } catch {
      toast.error("The download couldn't be built — try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4" data-testid="curves-tool">
      {!img && <ImageDropZone onFiles={onFiles} />}

      {img && (
        <>
          <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
            <figure className="overflow-hidden rounded-2xl border border-border bg-muted/40 p-3">
              <canvas ref={canvasRef} className="block max-h-[60vh] w-auto max-w-full" aria-label="Tone preview" />
            </figure>
            <div className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card p-4">
              <GroupHeading>Histogram (live)</GroupHeading>
              <HistogramGraph data={histData} />

              <GroupHeading>Mode</GroupHeading>
              <div className="flex gap-1.5">
                {(["levels", "curve"] as const).map((m) => (
                  <Button
                    key={m}
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-pressed={settings.mode === m}
                    className="flex-1"
                    onClick={() => setSettings((s) => ({ ...s, mode: m }))}
                  >
                    {m === "levels" ? "Levels" : "Curves"}
                  </Button>
                ))}
              </div>

              {settings.mode === "levels" ? (
                <>
                  <SliderRow id="cl-black" label="Black point" value={settings.levels.inBlack} min={0} max={254} defaultValue={0} onChange={(v) => setSettings((s) => ({ ...s, levels: { ...s.levels, inBlack: Math.min(v, s.levels.inWhite - 1) } }))} />
                  <SliderRow id="cl-gamma" label="Gamma" value={Number(settings.levels.inGamma.toFixed(2))} min={0.1} max={3} step={0.05} defaultValue={1} onChange={(v) => setSettings((s) => ({ ...s, levels: { ...s.levels, inGamma: v } }))} />
                  <SliderRow id="cl-white" label="White point" value={settings.levels.inWhite} min={1} max={255} defaultValue={255} onChange={(v) => setSettings((s) => ({ ...s, levels: { ...s.levels, inWhite: Math.max(v, s.levels.inBlack + 1) } }))} />
                  <Button type="button" variant="secondary" size="sm" onClick={autoLevels}>
                    Auto from histogram
                  </Button>
                </>
              ) : (
                <>
                  <div className="flex gap-1.5">
                    {(["master", "r", "g", "b"] as CurveChannel[]).map((c) => (
                      <Button
                        key={c}
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-pressed={channel === c}
                        className="flex-1 px-2"
                        onClick={() => setChannel(c)}
                      >
                        {c === "master" ? "RGB" : c.toUpperCase()}
                      </Button>
                    ))}
                  </div>
                  <CurveEditor
                    points={settings.curve[channel]}
                    channel={channel}
                    onChange={(points: CurvePoint[]) => setSettings((s) => ({ ...s, curve: { ...s.curve, [channel]: points } }))}
                  />
                  <p className="text-[11.5px] text-muted-foreground">Click to add, drag to bend, double-click a point to remove.</p>
                </>
              )}

              <div className="mt-1 flex gap-2">
                <Button type="button" className="flex-1 gap-1.5" onClick={() => void download()} disabled={busy}>
                  {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
                  Download JPG
                </Button>
                <Button type="button" variant="outline" onClick={() => setSettings(NEUTRAL)}>
                  Reset
                </Button>
              </div>
              {outBytes != null && (
                <p className="text-[11.5px] text-muted-foreground">
                  Saved {formatBytes(outBytes)} — rebuilt from pixels on your device, so no EXIF or GPS travels with it.
                </p>
              )}
            </div>
          </div>
          {previewUrl && (
            <p className="text-[12px] text-muted-foreground">
              Done — the file is in your downloads. This page processes everything locally; nothing was uploaded.
            </p>
          )}
          <Button type="button" variant="outline" className="w-fit" onClick={() => { setImg(null); setFileName(null); revokeAll(); }}>
            Edit another photo
          </Button>
        </>
      )}
    </div>
  );
}
