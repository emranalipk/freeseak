"use client";

/**
 * FreeSeak — the batch stage (v1.16.13b, Part 1B).
 *
 * The dark stage shows the SELECTED image with the batch recipe applied —
 * the same plan the run uses (size mode, format, quality, watermark) — so
 * what the person sees is what the files will become. Labels carry the
 * honest numbers: original dimensions and size → output dimensions and
 * the encoded size. Encodes are debounced and cancelled when the recipe
 * or the selection changes again; nothing uploads.
 */

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Loader2 } from "lucide-react";
import { decodeFile, formatBytes } from "@/lib/image-pipeline";
import { planBatchFile } from "@/image-studio/engines/batch-engine";
import { useBatchSession } from "@/components/image-studio/workspace/tools/batch-session";

/** draw a decoded source onto the plan's output canvas (the run's maths) */
function drawPlanned(
  source: ImageBitmap | HTMLImageElement,
  w: number,
  h: number,
  plan: ReturnType<typeof planBatchFile>,
): HTMLCanvasElement {
  const target = plan.target;
  const tw = target?.width ?? w;
  const th = target?.height ?? h;
  const canvas = window.document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(tw));
  canvas.height = Math.max(1, Math.round(th));
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  if (target?.fit === "cover") {
    const scale = Math.max(tw / w, th / h);
    const dw = w * scale;
    const dh = h * scale;
    ctx.drawImage(source as CanvasImageSource, (tw - dw) / 2, (th - dh) / 2, dw, dh);
  } else {
    ctx.drawImage(source as CanvasImageSource, 0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

export function BatchStage() {
  const entries = useBatchSession((s) => s.entries);
  const selected = useBatchSession((s) => s.selected);
  const recipe = useBatchSession((s) => s.recipe);
  const step = useBatchSession((s) => s.step);
  const entry = entries[selected];
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [info, setInfo] = useState<{ inW: number; inH: number; inBytes: number; outW: number; outH: number; outBytes: number } | null>(null);
  const [working, setWorking] = useState(false);

  /* keyboard left/right walks the strip — never inside a field */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  /* the live preview: decode → plan → draw → encode (the real bytes) */
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const render = async () => {
      if (!entry || !canvasRef.current) return;
      setWorking(true);
      setInfo(null);
      try {
        const decoded = await decodeFile(entry.file);
        if (cancelled) return;
        const plan = planBatchFile(entry.file.name, entry.file.type || "image/png", decoded.width, decoded.height, recipe);
        const canvas = drawPlanned(decoded.bitmap, decoded.width, decoded.height, plan);
        if (recipe.watermark) {
          const ctx = canvas.getContext("2d");
          if (ctx) {
            const size = Math.max(14, Math.round(canvas.width / 22));
            ctx.font = `600 ${size}px system-ui, sans-serif`;
            ctx.globalAlpha = recipe.watermark.opacity;
            ctx.fillStyle = "rgba(255,255,255,0.92)";
            ctx.strokeStyle = "rgba(14,22,38,0.55)";
            ctx.lineWidth = Math.max(1, size / 14);
            const m = ctx.measureText(recipe.watermark.text);
            const x = recipe.watermark.position === "center" ? (canvas.width - m.width) / 2 : canvas.width - m.width - size;
            const y = recipe.watermark.position === "center" ? canvas.height / 2 : canvas.height - size;
            ctx.strokeText(recipe.watermark.text, x, y);
            ctx.fillText(recipe.watermark.text, x, y);
            ctx.globalAlpha = 1;
          }
        }
        const out = canvasRef.current;
        out.width = canvas.width;
        out.height = canvas.height;
        out.getContext("2d")!.drawImage(canvas, 0, 0);
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode-failed"))), plan.mime, plan.mime === "image/png" ? undefined : (recipe.qualityPct ?? 85) / 100),
        );
        if (cancelled) return;
        setInfo({
          inW: decoded.width,
          inH: decoded.height,
          inBytes: entry.file.size,
          outW: canvas.width,
          outH: canvas.height,
          outBytes: blob.size,
        });
        if (decoded.bitmap instanceof ImageBitmap) decoded.bitmap.close();
      } catch {
        if (!cancelled) setInfo(null);
      } finally {
        if (!cancelled) setWorking(false);
      }
    };
    timer = setTimeout(() => void render(), 250);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [entry, recipe]);

  if (!entry) return null;

  return (
    <div className="absolute inset-0 flex flex-col" style={{ background: "#0E1626" }} data-testid="batch-stage">
      <div className="flex min-h-0 flex-1 items-center justify-center p-3">
        <div className="max-h-full max-w-full">
          <canvas
            ref={canvasRef}
            className="max-h-full max-w-[100%] rounded-lg object-contain shadow-[0_18px_50px_rgba(2,6,16,0.5)]"
            style={{ maxWidth: "100%", maxHeight: "100%", width: "auto", height: "auto" }}
            data-testid="batch-stage-canvas"
          />
        </div>
      </div>
      <div className="flex flex-none items-center justify-center gap-3 px-3 pb-2">
        <button
          type="button"
          onClick={() => step(-1)}
          disabled={selected === 0}
          aria-label="Previous image"
          className="inline-flex size-8 items-center justify-center rounded-lg border border-white/15 text-slate-200 disabled:opacity-30"
          data-testid="batch-stage-prev"
        >
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <p className="min-w-0 truncate text-center font-mono text-[12px] tracking-wide text-slate-300" data-testid="batch-stage-info">
          {working ? (
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="size-3 animate-spin" aria-hidden /> Previewing…
            </span>
          ) : info ? (
            <>
              {entry.file.name}: {info.inW}×{info.inH} · {formatBytes(info.inBytes)} → {info.outW}×{info.outH} · ≈{formatBytes(info.outBytes)}
            </>
          ) : (
            entry.file.name
          )}
        </p>
        <button
          type="button"
          onClick={() => step(1)}
          disabled={selected >= entries.length - 1}
          aria-label="Next image"
          className="inline-flex size-8 items-center justify-center rounded-lg border border-white/15 text-slate-200 disabled:opacity-30"
          data-testid="batch-stage-next"
        >
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
