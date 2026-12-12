"use client";

/**
 * FreeSeak — Retouch Photo (v1.15.01, the standalone page).
 *
 * The studio's Retouch brushes on a single URL: blur, sharpen,
 * desaturate and clone over the picture with pointer painting, the SAME
 * retouch engine the studio layer replays. Strokes are normalized, the
 * engine's replay is deterministic, and everything — decode, paint,
 * encode — happens in this tab.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Loader2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ImageDropZone } from "./image-drop";
import { GroupHeading, SliderRow } from "@/components/image-studio/workspace/controls";
import { applyRetouchStrokes, type RetouchMode, type RetouchPoint, type RetouchStroke } from "@/lib/retouch-engine";
import { loadImageFile } from "@/lib/image-pipeline";
import { brandFilename, downloadBlob, formatBytes, outputFilename } from "./image-utils";

const BRUSHES: { mode: RetouchMode; label: string; hint: string }[] = [
  { mode: "blur", label: "Blur", hint: "Soften a stranger, a background, a shiny patch." },
  { mode: "sharpen", label: "Sharpen", hint: "Crisp up detail the camera missed." },
  { mode: "desaturate", label: "Desaturate", hint: "Calm a loud colour patch to grey." },
  { mode: "clone", label: "Clone", hint: "Copy a clean patch over a flaw (offset from the source)." },
];

export function RetouchPhotoTool() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const strokesRef = useRef<RetouchStroke[]>([]);
  const drawingRef = useRef<RetouchPoint[] | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<RetouchMode>("blur");
  const [size, setSize] = useState(8);
  const [strength, setStrength] = useState(60);
  const [cloneOffset, setCloneOffset] = useState({ x: -0.15, y: 0 });
  const [strokeCount, setStrokeCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [outBytes, setOutBytes] = useState<number | null>(null);

  /** full repaint: source → canvas, then replay every stroke */
  const repaint = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const scale = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    if (strokesRef.current.length > 0) {
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      applyRetouchStrokes(imageData.data, canvas.width, canvas.height, strokesRef.current);
      ctx.putImageData(imageData, 0, 0);
    }
  }, []);

  useEffect(() => {
    repaint();
  }, [repaint, ready, strokeCount]);

  const onFiles = useCallback((files: File[]) => {
    const file = files.find((f) => f.type.startsWith("image/"));
    if (!file) return;
    setFileName(file.name);
    strokesRef.current = [];
    setStrokeCount(0);
    setOutBytes(null);
    loadImageFile(file)
      .then((res) => {
        imgRef.current = res.img;
        setReady(true);
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "That image couldn't be opened."));
  }, []);

  /* pointer painting: normalized coords, one stroke per drag */
  const toNorm = (e: React.PointerEvent): RetouchPoint | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const p = toNorm(e);
    if (!p) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drawingRef.current = [p];
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drawingRef.current) return;
    const p = toNorm(e);
    if (!p) return;
    const last = drawingRef.current[drawingRef.current.length - 1]!;
    if (Math.hypot(p.x - last.x, p.y - last.y) > 0.004) drawingRef.current.push(p);
  };

  const onPointerUp = () => {
    const points = drawingRef.current;
    drawingRef.current = null;
    if (!points || points.length === 0) return;
    strokesRef.current = [
      ...strokesRef.current,
      {
        mode,
        size: size / 100,
        strength,
        points,
        ...(mode === "clone" ? { cloneOffset } : {}),
      },
    ];
    setStrokeCount(strokesRef.current.length);
  };

  const undoStroke = () => {
    strokesRef.current = strokesRef.current.slice(0, -1);
    setStrokeCount(strokesRef.current.length);
    repaint();
  };

  const download = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !fileName) return;
    setBusy(true);
    try {
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode-failed"))), "image/jpeg", 0.92),
      );
      downloadBlob(blob, brandFilename(outputFilename(fileName, "-retouched", "image/jpeg")));
      setOutBytes(blob.size);
    } catch {
      toast.error("The download couldn't be built — try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4" data-testid="retouch-tool">
      {!ready && <ImageDropZone onFiles={onFiles} />}

      {ready && (
        <>
          <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
            <figure className="overflow-hidden rounded-2xl border border-border bg-muted/40 p-3">
              <canvas
                ref={canvasRef}
                className="block max-h-[60vh] w-auto max-w-full cursor-crosshair touch-none"
                aria-label="Retouch canvas"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
              />
            </figure>
            <div className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card p-4">
              <GroupHeading>Brush</GroupHeading>
              <div className="grid grid-cols-2 gap-1.5">
                {BRUSHES.map((b) => (
                  <Button key={b.mode} type="button" variant="outline" size="sm" aria-pressed={mode === b.mode} onClick={() => setMode(b.mode)}>
                    {b.label}
                  </Button>
                ))}
              </div>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">{BRUSHES.find((b) => b.mode === mode)!.hint}</p>

              <GroupHeading>Size and strength</GroupHeading>
              <SliderRow id="rt-size" label="Size" value={size} min={1} max={50} unit="%" defaultValue={8} onChange={setSize} />
              <SliderRow id="rt-strength" label="Strength" value={strength} min={1} max={100} unit="%" defaultValue={60} onChange={setStrength} />
              {mode === "clone" && (
                <>
                  <SliderRow id="rt-cx" label="Source offset X" value={Number(cloneOffset.x.toFixed(2))} min={-0.5} max={0.5} step={0.02} defaultValue={-0.15} onChange={(v) => setCloneOffset({ ...cloneOffset, x: v })} />
                  <SliderRow id="rt-cy" label="Source offset Y" value={Number(cloneOffset.y.toFixed(2))} min={-0.5} max={0.5} step={0.02} defaultValue={0} onChange={(v) => setCloneOffset({ ...cloneOffset, y: v })} />
                </>
              )}

              <div className="mt-1 flex gap-2">
                <Button type="button" className="flex-1 gap-1.5" onClick={() => void download()} disabled={busy}>
                  {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
                  Download JPG
                </Button>
                <Button type="button" variant="outline" className="gap-1" onClick={undoStroke} disabled={strokeCount === 0}>
                  <Undo2 className="size-3.5" aria-hidden /> Undo
                </Button>
              </div>
              {outBytes != null && (
                <p className="text-[11.5px] text-muted-foreground">
                  Saved {formatBytes(outBytes)} — processed and encoded on your device, nothing uploaded.
                </p>
              )}
            </div>
          </div>
          <p className="text-[12px] text-muted-foreground">
            Paint on the picture — strokes apply as you release. For faces and documents you want permanently unreadable,
            the Privacy Guard tool bakes irreversible redaction into the export.
          </p>
          <Button type="button" variant="outline" className="w-fit" onClick={() => { setReady(false); setFileName(null); imgRef.current = null; strokesRef.current = []; setStrokeCount(0); }}>
            Edit another photo
          </Button>
        </>
      )}
    </div>
  );
}
