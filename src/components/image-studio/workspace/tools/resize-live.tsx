"use client";

/**
 * FreeSeak — the Resize tool's true-size Before/After (v1.16.15, FIX 3b).
 *
 * Before = the complete original. After = the ACTUAL output at its real
 * new size, shown at true relative scale on the same canvas so the person
 * can realise how small or large it now is — never stretched fullscreen
 * pretending to be the result. Dimensions and the encoded size are
 * labelled on both sides. Nothing uploads.
 */

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { liveSource } from "@/image-studio/assets/asset-manager";
import { formatBytes } from "@/lib/image-pipeline";
import { computeResizeTarget } from "@/image-studio/engines/resize-engine";
import type { ResizeSettings } from "@/image-studio/document/document-types";
import { resolveExport } from "@/image-studio/export/export-manager";

const OUTPUT_MIME: Record<string, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif", keep: "" };

export function ResizeLive() {
  const document = useStudioDoc((s) => s.document);
  const drafts = useStudioDoc((s) => s.drafts);
  const asset = useStudioDoc((s) => s.asset);
  const beforeRef = useRef<HTMLCanvasElement | null>(null);
  const afterRef = useRef<HTMLCanvasElement | null>(null);
  const [info, setInfo] = useState<{ outW: number; outH: number; bytes: number; skipped: string | null } | null>(null);
  const [working, setWorking] = useState(false);

  const draft = drafts.resize;

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      const doc = useStudioDoc.getState().document;
      const src = liveSource(useStudioDoc.getState().asset);
      const before = beforeRef.current;
      const after = afterRef.current;
      if (!doc || !src || !before || !after) return;
      if (!src.complete || !src.naturalWidth) return;
      setWorking(true);
      try {
        /* Before: the complete original, fitted */
        const bScale = Math.min(1, 560 / Math.max(src.width, src.height));
        before.width = Math.max(1, Math.round(src.width * bScale));
        before.height = Math.max(1, Math.round(src.height * bScale));
        const bctx = before.getContext("2d");
        if (bctx) {
          bctx.imageSmoothingQuality = "high";
          bctx.drawImage(src, 0, 0, before.width, before.height);
        }
        /* After: the planned output at its true relative scale */
        const settings: ResizeSettings | null = (draft ?? doc.layers.find((l) => l.type === "resize")?.settings) ?? null;
        const target = settings
          ? computeResizeTarget(src.width, src.height, settings)
          : { skip: true, note: null, width: src.width, height: src.height };
        if (cancelled) return;
        if (target.skip || !settings) {
          setInfo({ outW: src.width, outH: src.height, bytes: doc.asset.fileSize, skipped: "The size stays as it is" });
          const actx = after.getContext("2d");
          const aScale = Math.min(1, 560 / Math.max(src.width, src.height));
          after.width = Math.max(1, Math.round(src.width * aScale));
          after.height = Math.max(1, Math.round(src.height * aScale));
          if (actx) actx.drawImage(src, 0, 0, after.width, after.height);
          setWorking(false);
          return;
        }
        const outW = Math.max(1, target.width);
        const outH = Math.max(1, target.height);
        const work = window.document.createElement("canvas");
        work.width = outW;
        work.height = outH;
        const wctx = work.getContext("2d");
        if (!wctx) return;
        wctx.imageSmoothingQuality = "high";
        wctx.drawImage(src, 0, 0, outW, outH);
        const plan = resolveExport(doc);
        const mime = OUTPUT_MIME[plan.mime.replace("image/", "")] ?? plan.mime;
        const blob = await new Promise<Blob>((resolve, reject) =>
          work.toBlob((b) => (b ? resolve(b) : reject(new Error("encode-failed"))), mime, plan.mime === "image/png" ? undefined : (plan.quality ?? 0.9)),
        );
        if (cancelled) return;
        const bmp = await createImageBitmap(blob);
        if (cancelled) {
          bmp.close();
          return;
        }
        after.width = bmp.width;
        after.height = bmp.height;
        const actx = after.getContext("2d");
        if (actx) actx.drawImage(bmp, 0, 0);
        bmp.close();
        setInfo({ outW, outH, bytes: blob.size, skipped: null });
      } catch {
        /* keep the last honest frame */
      } finally {
        if (!cancelled) setWorking(false);
      }
    };
    timer = setTimeout(() => void run(), 300);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [document?.id, draft?.mode, draft?.percent, draft?.exactW, draft?.exactH, draft?.fitW, draft?.fitH, draft?.sidePx, asset]);

  if (!document) return null;

  return (
    <div className="absolute inset-0 flex flex-col overflow-auto" style={{ background: "#0E1626" }} data-testid="resize-live">
      <div className="flex min-h-0 flex-1 flex-wrap items-center justify-center gap-6 p-4">
        <span className="flex flex-col items-center gap-1.5">
          <canvas ref={beforeRef} className="max-w-full rounded-lg shadow-[0_14px_34px_rgba(2,6,16,0.55)]" style={{ maxWidth: "100%", height: "auto" }} data-testid="resize-live-before" />
          <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[12px] text-slate-200">
            Before · {document.asset.width}×{document.asset.height} · {formatBytes(document.asset.fileSize)}
          </span>
        </span>
        <span className="flex flex-col items-center gap-1.5">
          {/* the AFTER box renders at its true pixel size — a small result
              looks small; that honesty is the point */}
          <span className="flex min-h-[40px] items-center justify-center">
            <canvas ref={afterRef} className="rounded-lg shadow-[0_14px_34px_rgba(2,6,16,0.55)]" style={{ imageRendering: "auto" }} data-testid="resize-live-after" />
          </span>
          <span className="rounded-full bg-primary px-2 py-0.5 font-mono text-[12px] font-bold text-white">
            {working ? (
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="size-3 animate-spin" aria-hidden /> Working…
              </span>
            ) : info ? (
              <>
                After · {info.outW}×{info.outH} · {formatBytes(info.bytes)}
              </>
            ) : (
              "After"
            )}
          </span>
        </span>
      </div>
      <p className="flex-none pb-2 text-center font-mono text-[12px] text-slate-300" data-testid="resize-live-note">
        {info?.skipped ? info.skipped : "The result is shown at its true size next to the original."}
      </p>
    </div>
  );
}
