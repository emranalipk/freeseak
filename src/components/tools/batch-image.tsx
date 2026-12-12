"use client";

/**
 * FreeSeak — Batch Image Tools (v1.15.01, the standalone page).
 *
 * One recipe — size, format, quality — applied to every dropped file,
 * planned by the batch engine (names, dims, notes), run with real
 * per-file progress, delivered as one zip. Every file is decoded,
 * resized and re-encoded in this tab: the folder never leaves the
 * device, so there is no upload wait and no copy on a server.
 */

import { useRef, useState } from "react";
import { Archive, Loader2, X } from "lucide-react";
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
import { NumberField } from "@/components/image-studio/workspace/controls";
import {
  DEFAULT_BATCH_RECIPE,
  batchSummary,
  planBatchFile,
  validateRecipe,
  type BatchItemResult,
  type BatchRecipe,
} from "@/image-studio/engines/batch-engine";
import type { ResizeTargetInput } from "@/image-studio/engines/resize-engine";
import { decodeFile, formatBytes, zipAndDownload } from "@/lib/image-pipeline";

const PRESET_1080: ResizeTargetInput = {
  mode: "preset",
  percent: 100,
  side: "w",
  sidePx: 0,
  exactW: 0,
  exactH: 0,
  keepAspect: true,
  fitW: 0,
  fitH: 0,
  presetW: 1080,
  presetH: 1080,
  allowEnlarging: false,
};

export function BatchImageTool() {
  const cancelRef = useRef(false);
  const [files, setFiles] = useState<File[]>([]);
  const [recipe, setRecipe] = useState<BatchRecipe>(DEFAULT_BATCH_RECIPE);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [results, setResults] = useState<BatchItemResult[]>([]);

  const recipeError = validateRecipe(recipe);

  const run = async () => {
    if (running || files.length === 0) return;
    const error = validateRecipe(recipe);
    if (error) {
      toast.error(error);
      return;
    }
    cancelRef.current = false;
    setRunning(true);
    setResults([]);
    setProgress({ done: 0, total: files.length });
    const collected: { name: string; blob: Blob }[] = [];
    const rows: BatchItemResult[] = [];
    try {
      for (let i = 0; i < files.length; i += 1) {
        if (cancelRef.current) break;
        const file = files[i]!;
        try {
          const decoded = await decodeFile(file);
          const plan = planBatchFile(file.name, file.type || "image/png", decoded.width, decoded.height, recipe);
          const tw = plan.target?.width ?? decoded.width;
          const th = plan.target?.height ?? decoded.height;
          const canvas = window.document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(tw));
          canvas.height = Math.max(1, Math.round(th));
          const ctx = canvas.getContext("2d")!;
          ctx.imageSmoothingQuality = "high";
          if (plan.target?.fit === "cover") {
            const scale = Math.max(tw / decoded.width, th / decoded.height);
            const dw = decoded.width * scale;
            const dh = decoded.height * scale;
            ctx.drawImage(decoded.bitmap as CanvasImageSource, (tw - dw) / 2, (th - dh) / 2, dw, dh);
          } else {
            ctx.drawImage(decoded.bitmap as CanvasImageSource, 0, 0, canvas.width, canvas.height);
          }
          if (decoded.bitmap instanceof ImageBitmap) decoded.bitmap.close();
          const quality = recipe.qualityPct == null ? undefined : recipe.qualityPct / 100;
          const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(
              (b) => (b ? resolve(b) : reject(new Error("encode-failed"))),
              plan.mime,
              plan.mime === "image/png" ? undefined : quality,
            );
          });
          collected.push({ name: plan.outName, blob });
          rows.push({
            sourceName: file.name,
            outName: plan.outName,
            status: "ok",
            bytes: blob.size,
            note: plan.notes.length > 0 ? plan.notes.join(" ") : null,
          });
        } catch (err) {
          rows.push({
            sourceName: file.name,
            outName: file.name,
            status: "failed",
            bytes: null,
            note: err instanceof Error && err.message === "encode-failed"
              ? "This format can't be encoded in your browser."
              : "The file couldn't be decoded — try a JPG, PNG, WebP, GIF, BMP or HEIC source.",
          });
        }
        setProgress({ done: i + 1, total: files.length });
        setResults([...rows]);
      }
      if (!cancelRef.current && collected.length > 0) {
        await zipAndDownload(collected, "freeseak-batch.zip", { store: true });
      }
      const summary = batchSummary(rows);
      toast.success(`Batch finished — ${summary.ok} ok, ${summary.failed} failed, ${summary.skipped} skipped.`);
    } finally {
      setRunning(false);
    }
  };

  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="flex flex-col gap-4" data-testid="batch-tool">
      {files.length === 0 ? (
        <ImageDropZone onFiles={(incoming) => setFiles(incoming.filter((f) => f.type.startsWith("image/")))} />
      ) : (
        <div className="flex items-center justify-between rounded-2xl border border-border bg-card px-4 py-3 text-[13px]">
          <span className="font-semibold">
            {files.length} file{files.length === 1 ? "" : "s"} queued
          </span>
          <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-[11px]" onClick={() => setFiles([])} disabled={running}>
            <X className="size-3" aria-hidden /> Clear
          </Button>
        </div>
      )}

      <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-3">
        <div>
          <Label htmlFor="bt-size" className="text-[12px] font-semibold">Size</Label>
          <Select
            value={recipe.resize === "none" ? "none" : recipe.resize.mode}
            onValueChange={(v) => {
              const base = { percent: 100, side: "w" as const, sidePx: 0, exactW: 0, exactH: 0, keepAspect: true, fitW: 0, fitH: 0, presetW: 0, presetH: 0, allowEnlarging: false };
              if (v === "none") setRecipe((r) => ({ ...r, resize: "none" }));
              else if (v === "percentage") setRecipe((r) => ({ ...r, resize: { ...base, mode: "percentage", percent: 50 } }));
              else if (v === "exact") setRecipe((r) => ({ ...r, resize: { ...base, mode: "exact", exactW: 1600, exactH: 1600 } }));
              else if (v === "fit") setRecipe((r) => ({ ...r, resize: { ...base, mode: "fit", fitW: 1600, fitH: 1600 } }));
              else setRecipe((r) => ({ ...r, resize: PRESET_1080 }));
            }}
          >
            <SelectTrigger id="bt-size" className="mt-1 h-9 w-full text-[13px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Keep each file's size</SelectItem>
              <SelectItem value="percentage">Percentage</SelectItem>
              <SelectItem value="exact">Exact size (cover-crop)</SelectItem>
              <SelectItem value="fit">Fit within</SelectItem>
              <SelectItem value="preset">Social preset 1080 × 1080</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="bt-format" className="text-[12px] font-semibold">Format</Label>
          <Select value={recipe.format} onValueChange={(v) => setRecipe((r) => ({ ...r, format: v as BatchRecipe["format"] }))}>
            <SelectTrigger id="bt-format" className="mt-1 h-9 w-full text-[13px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="keep">Keep each file's format</SelectItem>
              <SelectItem value="jpeg">JPG</SelectItem>
              <SelectItem value="png">PNG</SelectItem>
              <SelectItem value="webp">WebP</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {recipe.format !== "keep" && recipe.format !== "png" && (
          <NumberField id="bt-quality" label="Quality" value={recipe.qualityPct ?? 85} min={40} onChange={(v) => setRecipe((r) => ({ ...r, qualityPct: v }))} suffix="%" />
        )}
      </div>

      {recipeError && (
        <p className="text-[12.5px] font-semibold text-destructive" role="alert">{recipeError}</p>
      )}

      {recipe.resize !== "none" && recipe.resize.mode === "percentage" && (
        <NumberField id="bt-percent" label="Percent" value={recipe.resize.percent} min={1} onChange={(v) => setRecipe((r) => (r.resize === "none" ? r : { ...r, resize: { ...r.resize, percent: v } }))} suffix="%" />
      )}
      {recipe.resize !== "none" && recipe.resize.mode === "exact" && (
        <div className="grid max-w-xs grid-cols-2 gap-2">
          <NumberField id="bt-exact-w" label="Width" value={recipe.resize.exactW} min={1} onChange={(v) => setRecipe((r) => (r.resize === "none" ? r : { ...r, resize: { ...r.resize, exactW: v } }))} suffix="px" />
          <NumberField id="bt-exact-h" label="Height" value={recipe.resize.exactH} min={1} onChange={(v) => setRecipe((r) => (r.resize === "none" ? r : { ...r, resize: { ...r.resize, exactH: v } }))} suffix="px" />
        </div>
      )}
      {recipe.resize !== "none" && recipe.resize.mode === "fit" && (
        <div className="grid max-w-xs grid-cols-2 gap-2">
          <NumberField id="bt-fit-w" label="Max width" value={recipe.resize.fitW} min={1} onChange={(v) => setRecipe((r) => (r.resize === "none" ? r : { ...r, resize: { ...r.resize, fitW: v } }))} suffix="px" />
          <NumberField id="bt-fit-h" label="Max height" value={recipe.resize.fitH} min={1} onChange={(v) => setRecipe((r) => (r.resize === "none" ? r : { ...r, resize: { ...r.resize, fitH: v } }))} suffix="px" />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" className="gap-1.5" onClick={() => void run()} disabled={running || files.length === 0 || Boolean(recipeError)}>
          {running ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Archive className="size-4" aria-hidden />}
          {running ? "Processing…" : `Run batch (${files.length})`}
        </Button>
        {running && (
          <button type="button" className="text-[12px] font-semibold text-primary underline-offset-2 hover:underline" onClick={() => { cancelRef.current = true; }}>
            Cancel
          </button>
        )}
      </div>

      {running && (
        <div className="space-y-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Batch progress">
            <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-[11.5px] text-muted-foreground">
            {progress.done} / {progress.total} processed
          </p>
        </div>
      )}

      {results.length > 0 && (
        <ul className="grid max-h-56 gap-1 overflow-y-auto rounded-2xl border border-border bg-card p-3" data-testid="batch-results">
          {results.map((r, i) => (
            <li key={`${r.sourceName}-${i}`} className="text-[12px] leading-relaxed">
              <span className="font-semibold">{r.status === "ok" ? "✓" : "✗"}</span>{" "}
              <span className="text-muted-foreground">{r.sourceName}</span>
              {r.status === "ok" && <> → <span className="font-semibold">{r.outName}</span> ({formatBytes(r.bytes ?? 0)})</>}
              {r.note && <span className="block text-muted-foreground">{r.note}</span>}
            </li>
          ))}
        </ul>
      )}

      <p className="text-[12px] leading-relaxed text-muted-foreground">
        One recipe, many files, one zip — decoded, resized and re-encoded entirely in this tab. Failed files are
        reported, never silently dropped.
      </p>
    </div>
  );
}
