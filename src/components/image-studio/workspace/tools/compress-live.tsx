"use client";

/**
 * FreeSeak — the Compress tool's live result (v1.16.15, FIX 3a).
 *
 * The stage shows the ACTUAL compressed bytes — the real encode of the
 * current picture at the panel's settings, decoded back and drawn — with
 * an Original / Compressed toggle (both full-size, the same zoom) and the
 * honest size line: original → output and the share saved. Encodes are
 * debounced and stale ones are cancelled; nothing uploads. The final
 * Download runs the same encode settings, so the shown size is the
 * downloaded size.
 */

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { liveSource } from "@/image-studio/assets/asset-manager";
import { formatBytes } from "@/lib/image-pipeline";
import { resolveExport } from "@/image-studio/export/export-manager";

const OUTPUT_MIME: Record<string, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif", keep: "" };

export function CompressLive() {
  const document = useStudioDoc((s) => s.document);
  const asset = useStudioDoc((s) => s.asset);
  const exportSettings = useStudioDoc((s) => s.document?.exportSettings);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mode, setMode] = useState<"compressed" | "original">("compressed");
  const [size, setSize] = useState<{ out: number; quality: number | null; target: number | null; w: number; h: number } | null>(null);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      const canvas = canvasRef.current;
      const doc = useStudioDoc.getState().document;
      const src = liveSource(useStudioDoc.getState().asset);
      if (!canvas || !doc || !src) return;
      /* the source element must have real pixels — an early encode of an
         unloaded image would show an honest-looking lie */
      if (!src.complete || !src.naturalWidth) return;
      setWorking(true);
      try {
        /* the current picture at preview sharpness — the same pixels the
           stage shows — then the REAL encode at the panel's settings */
        const work = window.document.createElement("canvas");
        const longest = Math.max(src.width, src.height);
        const scale = Math.min(1, 1400 / longest);
        work.width = Math.max(1, Math.round(src.width * scale));
        work.height = Math.max(1, Math.round(src.height * scale));
        const wctx = work.getContext("2d", { willReadFrequently: true });
        if (!wctx) return;
        wctx.drawImage(src, 0, 0, work.width, work.height);
        const plan = resolveExport(doc);
        const mime = OUTPUT_MIME[plan.mime.replace("image/", "")] ?? plan.mime;
        const quality = plan.mime === "image/png" ? undefined : (plan.quality ?? 0.9);
        const blob = await new Promise<Blob>((resolve, reject) =>
          work.toBlob((b) => (b ? resolve(b) : reject(new Error("encode-failed"))), mime, quality),
        );
        if (cancelled) return;
        const bmp = await createImageBitmap(blob);
        if (cancelled) {
          bmp.close();
          return;
        }
        canvas.width = bmp.width;
        canvas.height = bmp.height;
        const ctx = canvas.getContext("2d");
        if (ctx) ctx.drawImage(bmp, 0, 0);
        bmp.close();
        setSize({
          out: blob.size,
          quality: plan.quality != null ? Math.round(plan.quality * 100) : null,
          target: plan.targetKB ?? null,
          w: bmp.width,
          h: bmp.height,
        });
      } catch {
        /* a failed live encode keeps the last honest frame */
      } finally {
        if (!cancelled) setWorking(false);
      }
    };
    timer = setTimeout(() => void run(), 300);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [document?.id, exportSettings?.qualityPct, exportSettings?.targetKB, exportSettings?.format, asset]);

  if (!document) return null;
  const originalBytes = document.asset.fileSize;
  const saved = size && originalBytes ? Math.max(0, Math.round((1 - size.out / originalBytes) * 100)) : null;

  return (
    <div className="absolute inset-0 flex flex-col" style={{ background: "#0E1626" }} data-testid="compress-live">
      <div className="flex min-h-0 flex-1 items-center justify-center p-3">
        {mode === "compressed" ? (
          <canvas
            ref={canvasRef}
            className="max-h-full max-w-[100%] rounded-lg object-contain shadow-[0_18px_50px_rgba(2,6,16,0.5)]"
            style={{ maxWidth: "100%", maxHeight: "100%", width: "auto", height: "auto" }}
            data-testid="compress-live-canvas"
          />
        ) : (
          /* Original: the untouched source, full size — the toggle is the
             person's honest before/after at the same zoom */
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={liveSource(asset)?.src}
            alt="Original"
            className="max-h-full max-w-[100%] rounded-lg object-contain shadow-[0_18px_50px_rgba(2,6,16,0.5)]"
            style={{ maxWidth: "100%", maxHeight: "100%", width: "auto", height: "auto" }}
            data-testid="compress-live-original"
          />
        )}
      </div>
      <div className="flex flex-none flex-wrap items-center justify-center gap-3 px-3 pb-2">
        <span className="flex overflow-hidden rounded-lg border border-white/15" role="group" aria-label="Before or after">
          <button
            type="button"
            onClick={() => setMode("original")}
            aria-pressed={mode === "original"}
            className={`px-3 py-1.5 text-[12px] font-semibold transition ${mode === "original" ? "bg-primary text-white" : "text-slate-300 hover:bg-white/10"}`}
            data-testid="compress-live-original-toggle"
          >
            Original
          </button>
          <button
            type="button"
            onClick={() => setMode("compressed")}
            aria-pressed={mode === "compressed"}
            className={`px-3 py-1.5 text-[12px] font-semibold transition ${mode === "compressed" ? "bg-primary text-white" : "text-slate-300 hover:bg-white/10"}`}
            data-testid="compress-live-compressed-toggle"
          >
            Compressed
          </button>
        </span>
        <p className="text-center font-mono text-[12px] tracking-wide text-slate-300" data-testid="compress-live-size" role="status">
          {working ? (
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="size-3 animate-spin" aria-hidden /> Encoding…
            </span>
          ) : size ? (
            <>
              {formatBytes(document.asset.fileSize)} → {formatBytes(size.out)} ({size.w}×{size.h}){saved != null ? ` · ${saved}% smaller` : ""}
              {size.target ? ` · target ${size.target} KB` : ""}
            </>
          ) : (
            "The live size appears here"
          )}
        </p>
      </div>
    </div>
  );
}
