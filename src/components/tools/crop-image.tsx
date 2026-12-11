"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Crop as CropIcon,
  Download,
  FlipHorizontal,
  FlipVertical,
  Loader2,
  RotateCcw,
  RotateCw,
  Scan,
  Trash2,
} from "lucide-react";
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
import {
  downloadBlob,
  formatBytes,
  imageErrorMessage,
  loadImageFile,
  outputFilename,
  resolveMime,
  FORMAT_OPTIONS,
  type FormatChoice,
} from "./image-utils";
import { encodeCanvas } from "@/lib/image-pipeline";
import {
  aspectBox,
  baseDimsAfterRotation,
  clampCrop,
  cropSuffix,
  drawTransformed,
  fullBox,
  inscribedRect,
  MAX_OUTPUT_PIXELS,
  MIN_CROP,
  renderCropOutput,
  type CropRect,
  type Rotation,
  type TransformParams,
} from "@/lib/crop-straighten";

/**
 * FreeSeak — Crop & Rotate Image (v0.8.0, engine-extracted v1.13.0).
 *
 * A canvas-drawn preview (rotation and flips are really rendered, not a
 * CSS trick) with a draggable, resizable crop box, aspect presets and
 * JPG/PNG/WebP export. The crop box works in natural pixels of the
 * rotated image, so the download is always full-resolution — the preview
 * is scaled, the output is not.
 *
 * v1.13.0 (Image Studio R4): the geometry lives in the engine at
 * src/lib/crop-straighten.ts — the same code the 300-case property test
 * imports — and the encode rides the shared pipeline (encodeCanvas,
 * outputFilename). The component keeps only the interface: pointer
 * drags, panels, feedback.
 */

const ASPECTS: { label: string; value: number | null }[] = [
  { label: "Free", value: null },
  { label: "1:1", value: 1 },
  { label: "4:3", value: 4 / 3 },
  { label: "3:4", value: 3 / 4 },
  { label: "16:9", value: 16 / 9 },
  { label: "9:16", value: 9 / 16 },
  { label: "3:2", value: 3 / 2 },
  { label: "2:3", value: 2 / 3 },
];

const PREVIEW_MAX_EDGE = 1100;

interface LoadedImageState {
  file: File;
  img: HTMLImageElement;
  width: number;
  height: number;
}

type DragMode = "move" | "nw" | "ne" | "sw" | "se";

/**
 * v1.13.0 (Image Studio R4): the tool runs in two hosts — its own page
 * (/tools/crop-image, unchanged) and the Studio workspace, which hands
 * the session photo in via `sessionFile` and asks for the intake back
 * via `onSessionEmpty` when the photo is dropped ("Start over") or can't
 * be decoded. `embedded` swaps the dropzone hero for a slim loading
 * card, because in the workspace the intake belongs to the Studio
 * section, not the tool.
 */
interface ImageCropperProps {
  sessionFile?: File | null;
  onSessionEmpty?: () => void;
  embedded?: boolean;
}

export function ImageCropper({ sessionFile, onSessionEmpty, embedded }: ImageCropperProps) {
  const [loaded, setLoaded] = useState<LoadedImageState | null>(null);
  const [rotation, setRotation] = useState<Rotation>(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [straighten, setStraighten] = useState(0);
  const [aspect, setAspect] = useState<number | null>(null);
  const [crop, setCrop] = useState<CropRect | null>(null);
  const [format, setFormat] = useState<FormatChoice>("keep");
  const [qualityPct, setQualityPct] = useState(90);
  const [saving, setSaving] = useState(false);
  const [previewDims, setPreviewDims] = useState<{ w: number; h: number } | null>(
    null,
  );

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    orig: CropRect;
  } | null>(null);

  /* the straightened working area — dims of the tilted image's inscribed
     rectangle; the crop box lives entirely inside real image pixels */
  const base = loaded ? baseDimsAfterRotation(loaded.width, loaded.height, rotation) : { w: 0, h: 0 };
  const baseW = base.w;
  const baseH = base.h;
  const insc = baseW > 0 ? inscribedRect(baseW, baseH, straighten) : { w: 0, h: 0 };
  const rw = Math.floor(insc.w);
  const rh = Math.floor(insc.h);

  const addFile = useCallback(async (files: File[]) => {
    const file = files.find((f) => f.type.startsWith("image/"));
    if (!file) {
      toast.error("That file isn't an image", {
        description: "JPG, PNG, WebP, GIF, BMP and iPhone HEIC photos are supported.",
      });
      return;
    }
    try {
      const res = await loadImageFile(file);
      setLoaded({ file, img: res.img, width: res.width, height: res.height });
      setRotation(0);
      setFlipH(false);
      setFlipV(false);
      setStraighten(0);
      setAspect(null);
      setCrop({ x: 0, y: 0, w: res.width, h: res.height });
    } catch (err) {
      toast.error(`Couldn't read “${file.name}”`, {
        description: imageErrorMessage(err),
      });
      /* embedded (Studio workspace): a photo that cannot be decoded
         returns the session to the intake instead of a dead end */
      if (embedded) onSessionEmpty?.();
    }
  }, [embedded, onSessionEmpty]);

  /* v1.13.0: the Studio workspace hands its session photo in. The ref
     guard keeps strict-mode double effects and re-renders from loading
     the same file twice; a genuinely new file always loads. */
  const sessionFileRef = useRef<File | null>(null);
  useEffect(() => {
    if (!sessionFile || sessionFileRef.current === sessionFile) return;
    sessionFileRef.current = sessionFile;
    void addFile([sessionFile]);
  }, [sessionFile, addFile]);

  /* ---- preview: draw the rotated + flipped image on a canvas ---------- */
  useEffect(() => {
    if (!loaded || rw === 0 || rh === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const scale = Math.min(1, PREVIEW_MAX_EDGE / Math.max(rw, rh));
    /* the same engine draw the download uses — what you crop is what
       you get */
    const drawn = drawTransformed(
      loaded.img,
      { rotation, straightenDeg: straighten, flipH, flipV },
      rw * scale,
      rh * scale,
      loaded.width * scale,
      loaded.height * scale,
    );
    canvas.width = drawn.width;
    canvas.height = drawn.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(drawn, 0, 0);
    setPreviewDims({ w: canvas.width, h: canvas.height });
  }, [loaded, rotation, straighten, flipH, flipV, rw, rh]);

  const previewScale = previewDims && rw > 0 ? previewDims.w / rw : 1;

  /* ---- crop helpers ---------------------------------------------------- */

  /** apply an aspect to the current box: biggest centred box that fits */
  const applyAspect = useCallback(
    (value: number | null) => {
      setAspect(value);
      const box = aspectBox(rw, rh, value);
      if (box) setCrop(box);
    },
    [rw, rh],
  );

  /** rotate 90° steps — dims swap, so the box resets to the new full image */
  const rotateBy = useCallback(
    (delta: 90 | -90) => {
      if (!loaded) return;
      const nr = (((rotation + delta) % 360 + 360) % 360) as Rotation;
      setRotation(nr);
      const nb = baseDimsAfterRotation(loaded.width, loaded.height, nr);
      const ni = inscribedRect(nb.w, nb.h, straighten);
      setCrop(fullBox(Math.floor(ni.w), Math.floor(ni.h)));
    },
    [loaded, rotation, straighten],
  );

  /** straighten slider: tilt the image, keep the box where it still fits */
  const changeStraighten = (value: number) => {
    setStraighten(value);
    const ni = inscribedRect(baseW, baseH, value);
    setCrop((prev) => clampCrop(prev, Math.floor(ni.w), Math.floor(ni.h)));
  };

  /** flips don't change the dimensions — just reset the box to full */
  const resetCrop = useCallback(() => {
    if (rw > 0 && rh > 0) setCrop({ x: 0, y: 0, w: rw, h: rh });
  }, [rw, rh]);

  const startDrag = useCallback(
    (e: React.PointerEvent, mode: DragMode) => {
      if (!crop) return;
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      dragRef.current = {
        mode,
        startX: e.clientX,
        startY: e.clientY,
        orig: { ...crop },
      };
    },
    [crop],
  );

  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || !crop || previewScale <= 0) return;
    const dx = (e.clientX - drag.startX) / previewScale;
    const dy = (e.clientY - drag.startY) / previewScale;
    const orig = drag.orig;

    if (drag.mode === "move") {
      setCrop({
        ...orig,
        x: Math.min(Math.max(0, orig.x + dx), rw - orig.w),
        y: Math.min(Math.max(0, orig.y + dy), rh - orig.h),
      });
      return;
    }

    /* corner resize: the opposite corner stays fixed */
    let x1 = orig.x;
    let y1 = orig.y;
    let x2 = orig.x + orig.w;
    let y2 = orig.y + orig.h;
    if (drag.mode === "nw") {
      x1 = Math.min(Math.max(0, orig.x + dx), x2 - MIN_CROP);
      y1 = Math.min(Math.max(0, orig.y + dy), y2 - MIN_CROP);
    } else if (drag.mode === "ne") {
      x2 = Math.max(Math.min(rw, orig.x + orig.w + dx), x1 + MIN_CROP);
      y1 = Math.min(Math.max(0, orig.y + dy), y2 - MIN_CROP);
    } else if (drag.mode === "sw") {
      x1 = Math.min(Math.max(0, orig.x + dx), x2 - MIN_CROP);
      y2 = Math.max(Math.min(rh, orig.y + orig.h + dy), y1 + MIN_CROP);
    } else {
      /* se */
      x2 = Math.max(Math.min(rw, orig.x + orig.w + dx), x1 + MIN_CROP);
      y2 = Math.max(Math.min(rh, orig.y + orig.h + dy), y1 + MIN_CROP);
    }

    let w = x2 - x1;
    let h = y2 - y1;

    if (aspect != null) {
      /* keep the aspect: derive height from width, then re-clamp */
      h = w / aspect;
      if (drag.mode === "nw" || drag.mode === "ne") {
        if (y1 + h > rh) {
          h = rh - y1;
          w = h * aspect;
        }
      } else if (y2 - h < 0) {
        h = y2;
        w = h * aspect;
      }
      if (x1 + w > rw) {
        w = rw - x1;
        h = w / aspect;
      }
      if (w < MIN_CROP || h < MIN_CROP) return;
      setCrop({ x: x1, y: y1, w, h });
      return;
    }
    setCrop({ x: x1, y: y1, w, h });
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  /* ---- download -------------------------------------------------------- */

  const download = useCallback(async () => {
    if (!loaded || !crop || saving) return;
    setSaving(true);
    try {
      const t: TransformParams = { rotation, straightenDeg: straighten, flipH, flipV };
      const mime = resolveMime(loaded.file.type, format);
      /* the engine draws the transform and cuts the selection out — at
         the browser-safe scale when the area exceeds the canvas cap */
      const { canvas: out, scale } = renderCropOutput(loaded.img, t, crop, rw, rh, {
        matte: mime === "image/jpeg" ? "#ffffff" : undefined,
      });

      const enc = await encodeCanvas(out, {
        mime,
        quality: mime === "image/png" ? 1 : qualityPct / 100,
      });
      const blob = enc.blob;

      const suffix = cropSuffix(crop, rw, rh, t);
      downloadBlob(blob, outputFilename(loaded.file.name, `-${suffix}`, mime));
      toast.success("Saved to your device", {
        description:
          `${out.width} × ${out.height} px · ${formatBytes(blob.size)} — processed on your device.` +
          (scale < 1
            ? ` Scaled to the browser's ~${Math.round(MAX_OUTPUT_PIXELS / 1_000_000)} MP canvas cap — the selection above it can't be delivered at full size.`
            : ""),
      });
    } catch (err) {
      toast.error("Couldn't save the image", {
        description:
          err instanceof Error && err.message === "canvas-unsupported"
            ? "Your browser blocked the canvas — try a smaller image."
            : "Try a different format or a smaller crop.",
      });
    } finally {
      setSaving(false);
    }
  }, [loaded, crop, saving, rw, rh, rotation, straighten, flipH, flipV, format, qualityPct]);

  const lossy = loaded ? resolveMime(loaded.file.type, format) !== "image/png" : true;
  const dispBox = crop && previewScale
    ? {
        left: crop.x * previewScale,
        top: crop.y * previewScale,
        width: crop.w * previewScale,
        height: crop.h * previewScale,
      }
    : null;

  return (
    <div className="flex flex-col gap-4">
      {embedded && !loaded ? (
        <div
          className="grid place-items-center gap-2 rounded-2xl border border-border bg-muted/40 px-6 py-14 text-center"
          data-testid="studio-embedded-loading"
        >
          <Loader2 className="size-6 animate-spin text-primary" aria-hidden />
          <p className="text-[13px] font-semibold text-muted-foreground">
            Reading your photo from the workspace…
          </p>
        </div>
      ) : (
        <ImageDropZone onFiles={addFile} compact={!!loaded} />
      )}

      {loaded && crop && dispBox && (
        <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
          {/* preview + crop overlay */}
          <div
            className="flex justify-center overflow-auto rounded-xl p-3"
            style={{
              backgroundImage:
                "repeating-conic-gradient(rgba(148,163,184,.16) 0% 25%, transparent 0% 50%)",
              backgroundSize: "20px 20px",
            }}
          >
            <div className="relative">
              <canvas
                ref={canvasRef}
                className="block h-auto max-w-full select-none"
                style={{ width: previewDims ? `${previewDims.w}px` : undefined }}
              />
              {/* dim everything outside the crop */}
              <div
                className="absolute inset-0 bg-black/45"
                style={{
                  clipPath: `polygon(0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${dispBox.left}px ${dispBox.top}px, ${dispBox.left}px ${dispBox.top + dispBox.height}px, ${dispBox.left + dispBox.width}px ${dispBox.top + dispBox.height}px, ${dispBox.left + dispBox.width}px ${dispBox.top}px, ${dispBox.left}px ${dispBox.top}px)`,
                }}
              />
              <div
                className="absolute cursor-move outline-2 outline-mint"
                style={dispBox}
                onPointerDown={(e) => startDrag(e, "move")}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
              >
                {(["nw", "ne", "sw", "se"] as DragMode[]).map((corner) => (
                  <span
                    key={corner}
                    onPointerDown={(e) => startDrag(e, corner)}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    className={`absolute size-4 rounded-sm border-2 border-mint bg-white ${
                                      corner === "nw"
                                        ? "-left-2 -top-2 cursor-nwse-resize"
                                        : corner === "ne"
                                          ? "-right-2 -top-2 cursor-nesw-resize"
                                          : corner === "sw"
                                            ? "-bottom-2 -left-2 cursor-nesw-resize"
                                            : "-bottom-2 -right-2 cursor-nwse-resize"
                                    }`}
                    role="presentation"
                  />
                ))}
              </div>
            </div>
          </div>

          {/* transform toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => rotateBy(-90)} className="gap-1.5">
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Rotate left
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => rotateBy(90)} className="gap-1.5">
              <RotateCw className="size-3.5" aria-hidden="true" />
              Rotate right
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setFlipH((f) => !f);
                resetCrop();
              }}
              aria-pressed={flipH}
              className="gap-1.5"
            >
              <FlipHorizontal className="size-3.5" aria-hidden="true" />
              Flip H
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setFlipV((f) => !f);
                resetCrop();
              }}
              aria-pressed={flipV}
              className="gap-1.5"
            >
              <FlipVertical className="size-3.5" aria-hidden="true" />
              Flip V
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={resetCrop} className="gap-1.5 text-muted-foreground">
              <Scan className="size-3.5" aria-hidden="true" />
              Full image
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setLoaded(null);
                setCrop(null);
                /* Studio workspace: the session ends with the photo, so
                   the workspace returns to its intake surface */
                sessionFileRef.current = null;
                if (embedded) onSessionEmpty?.();
              }}
              className="ml-auto gap-1.5 text-muted-foreground"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              Start over
            </Button>
          </div>

          {/* straighten */}
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="crop-straighten">Straighten</Label>
                <span className="text-[12.5px] font-bold text-mint-deep dark:text-mint">
                  {straighten > 0 ? `+${straighten}` : straighten}°
                </span>
              </div>
              <input
                id="crop-straighten"
                type="range"
                min={-15}
                max={15}
                step={0.5}
                value={straighten}
                onChange={(e) => changeStraighten(Number(e.target.value))}
                className="mt-3 w-full accent-primary"
                aria-valuetext={`${straighten} degrees`}
              />
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
                Tilts the photo to fix a crooked scan — the frame tightens so
                the corners stay filled with real image, never white.
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => changeStraighten(0)}
              disabled={straighten === 0}
              className="text-muted-foreground"
            >
              Reset
            </Button>
          </div>

          {/* aspect presets */}
          <div>
            <p className="text-[12.5px] font-medium text-muted-foreground">
              Aspect ratio
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ASPECTS.map((a) => (
                <Button
                  key={a.label}
                  type="button"
                  variant={aspect === a.value ? "default" : "outline"}
                  size="sm"
                  onClick={() => applyAspect(a.value)}
                  aria-pressed={aspect === a.value}
                >
                  {a.label}
                </Button>
              ))}
            </div>
          </div>

          {/* output settings */}
          <div className="flex flex-wrap items-end gap-4">
            <div className="w-full max-w-64">
              <Label htmlFor="crop-format">Save as</Label>
              <Select value={format} onValueChange={(v) => setFormat(v as FormatChoice)}>
                <SelectTrigger id="crop-format" className="mt-1.5 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FORMAT_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {lossy && (
              <div className="min-w-56 flex-1">
                <div className="flex items-center justify-between">
                  <Label htmlFor="crop-quality">Quality</Label>
                  <span className="text-[12.5px] font-bold text-mint-deep dark:text-mint">
                    {qualityPct}
                  </span>
                </div>
                <input
                  id="crop-quality"
                  type="range"
                  min={40}
                  max={100}
                  value={qualityPct}
                  onChange={(e) => setQualityPct(Number(e.target.value))}
                  className="mt-3 w-full accent-primary"
                />
              </div>
            )}

            <Button
              type="button"
              onClick={download}
              disabled={saving}
              className="ml-auto gap-1.5"
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="size-4" aria-hidden="true" />
              )}
              Download
            </Button>
          </div>

          <p className="text-[12.5px] text-muted-foreground">
            <CropIcon className="mr-1 inline size-3.5" aria-hidden="true" />
            Selection: {Math.round(crop.w)} × {Math.round(crop.h)} px of{" "}
            {rw} × {rh} px —{" "}
            {rw * rh > MAX_OUTPUT_PIXELS ? (
              <span className="font-medium text-amber-700 dark:text-amber-400">
                this image exceeds the browser&apos;s ~
                {Math.round(MAX_OUTPUT_PIXELS / 1_000_000)} MP canvas cap, so the
                download is scaled to the largest browser-safe size.
              </span>
            ) : (
              "the download comes out at the full resolution of your selection."
            )}
          </p>
        </section>
      )}
    </div>
  );
}
