"use client";

/**
 * FreeSeak Image Studio — the Batch panel (v1.15.01, wave V1.20).
 *
 * A GENERATOR with its own intake: drop many files, one recipe, real
 * progress. The batch engine plans every file (name, dims, format,
 * notes) BEFORE anything runs; a JobService job reports per-file
 * progress; finished blobs ride the session storage service and leave
 * as one zip. Every file is decoded, resized and re-encoded in this
 * tab — the folder never leaves the device.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Archive, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { ImageDropZone } from "@/components/tools/image-drop";
import { Button } from "@/components/ui/button";
import { useStudioCore } from "@/image-studio/core/bridge";
import { useStudioDoc } from "@/image-studio/document/document-store";
import {
  DEFAULT_BATCH_RECIPE,
  batchSummary,
  planBatchFile,
  validateRecipe,
  type BatchItemResult,
  type BatchRecipe,
  type BatchFilePlan,
} from "@/image-studio/engines/batch-engine";
import { decodeFile, formatBytes, zipAndDownload } from "@/lib/image-pipeline";
import { SelectField, GroupHeading, NumberField } from "../controls";

interface QueueItem {
  file: File;
}

/** draw a decoded source onto an output canvas honouring the plan's fit */
function drawTarget(
  source: ImageBitmap | HTMLImageElement,
  w: number,
  h: number,
  plan: BatchFilePlan,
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
    /* centred cover-crop: scale to cover, then crop to the exact size */
    const scale = Math.max(tw / w, th / h);
    const dw = w * scale;
    const dh = h * scale;
    ctx.drawImage(source as CanvasImageSource, (tw - dw) / 2, (th - dh) / 2, dw, dh);
  } else {
    ctx.drawImage(source as CanvasImageSource, 0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

export function BatchSettingsPanel() {
  const core = useStudioCore();
  const selectedToolId = useStudioDoc((s) => s.selectedToolId);
  const [files, setFiles] = useState<QueueItem[]>([]);
  const [recipe, setRecipe] = useState<BatchRecipe>(DEFAULT_BATCH_RECIPE);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [results, setResults] = useState<BatchItemResult[]>([]);
  const cancelRef = useRef(false);

  /* this panel produces outputs — the canvas pointer is not its business */
  useEffect(() => {
    if (selectedToolId === "batch-image") {
      core.storage.clear();
    }
  }, [selectedToolId, core.storage]);

  const addFiles = useCallback((incoming: File[]) => {
    const images = incoming.filter((f) => f.type.startsWith("image/"));
    if (images.length === 0) {
      toast.error("No images in that drop — JPG, PNG, WebP, GIF, BMP and HEIC work.");
      return;
    }
    setFiles((current) => [...current, ...images.map((file) => ({ file }))]);
  }, []);

  const recipeError = validateRecipe({ ...recipe });
  const isRunning = running;

  const run = async () => {
    if (isRunning || files.length === 0) return;
    const error = validateRecipe(recipe);
    if (error) {
      toast.error(error);
      return;
    }
    cancelRef.current = false;
    setRunning(true);
    setResults([]);
    /* a batch job: the queue's own policy — a stop of the queue or a
       teardown reaches it, a document close or a settings change never does */
    const job = core.jobs.create(`Batch — ${files.length} file${files.length === 1 ? "" : "s"}`, files.length, {
      type: "batch",
      policy: "batch",
    });
    setProgress({ done: 0, total: files.length });
    const collected: { name: string; blob: Blob }[] = [];
    const rows: BatchItemResult[] = [];
    try {
      for (let i = 0; i < files.length; i += 1) {
        if (cancelRef.current) {
          job.cancel();
          break;
        }
        const item = files[i]!;
        try {
          const decoded = await decodeFile(item.file);
          const plan = planBatchFile(item.file.name, item.file.type || "image/png", decoded.width, decoded.height, recipe);
          const canvas = drawTarget(decoded.bitmap, decoded.width, decoded.height, plan);
          const quality = recipe.qualityPct == null ? undefined : recipe.qualityPct / 100;
          const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(
              (b) => (b ? resolve(b) : reject(new Error("encode-failed"))),
              plan.mime,
              plan.mime === "image/png" ? undefined : quality,
            );
          });
          if (decoded.bitmap instanceof ImageBitmap) decoded.bitmap.close();
          const stored = core.storage.put(`batch-${i}-${plan.outName}`, blob, { source: item.file.name });
          if (!stored) {
            rows.push({ sourceName: item.file.name, outName: plan.outName, status: "skipped", bytes: null, note: "Session storage budget reached — download and clear, then run the rest." });
            job.note("Storage budget reached");
          } else {
            collected.push({ name: plan.outName, blob });
            rows.push({
              sourceName: item.file.name,
              outName: plan.outName,
              status: "ok",
              bytes: blob.size,
              note: plan.notes.length > 0 ? plan.notes.join(" ") : null,
            });
          }
        } catch (err) {
          rows.push({
            sourceName: item.file.name,
            outName: item.file.name,
            status: "failed",
            bytes: null,
            note: err instanceof Error && err.message === "encode-failed"
              ? "This format can't be encoded in your browser."
              : "The file couldn't be decoded — try a JPG, PNG, WebP, GIF, BMP or HEIC source.",
          });
        }
        job.step(i + 1);
        setProgress({ done: i + 1, total: files.length });
        setResults([...rows]);
      }
      if (!cancelRef.current) {
        job.complete(`${rows.filter((r) => r.status === "ok").length} of ${files.length} processed`);
        if (collected.length > 0) {
          await zipAndDownload(collected, "freeseak-batch.zip", { store: true });
        }
      }
      const summary = batchSummary(rows);
      toast.success(`Batch finished — ${summary.ok} ok, ${summary.failed} failed, ${summary.skipped} skipped.`);
    } catch {
      job.fail("The batch stopped unexpectedly — check the results table.");
    } finally {
      setRunning(false);
    }
  };

  const clearAll = () => {
    setFiles([]);
    setResults([]);
    core.storage.clear();
  };

  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="flex flex-col gap-2" data-testid="studio-panel-batch">
      <GroupHeading>Files</GroupHeading>
      {files.length === 0 ? (
        <ImageDropZone onFiles={addFiles} />
      ) : (
        <div className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-[12px]">
          <span className="font-semibold">{files.length} file{files.length === 1 ? "" : "s"} queued</span>
          <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-[11px]" onClick={clearAll}>
            <X className="size-3" aria-hidden /> Clear
          </Button>
        </div>
      )}

      <GroupHeading>Recipe</GroupHeading>
      <SelectField
        id="batch-resize"
        label="Size"
        value={recipe.resize === "none" ? "none" : recipe.resize.mode}
        options={[
          { value: "none", label: "Keep each file's size" },
          { value: "percentage", label: "Percentage" },
          { value: "exact", label: "Exact size (cover-crop)" },
          { value: "fit", label: "Fit within" },
          { value: "preset", label: "Social preset — 1080 × 1080" },
        ]}
        onChange={(v) => {
          const base = { percent: 100, side: "w" as const, sidePx: 0, exactW: 0, exactH: 0, keepAspect: true, fitW: 0, fitH: 0, presetW: 0, presetH: 0, allowEnlarging: false };
          if (v === "none") setRecipe((r) => ({ ...r, resize: "none" }));
          else if (v === "percentage") setRecipe((r) => ({ ...r, resize: { ...base, mode: "percentage", percent: 50 } }));
          else if (v === "exact") setRecipe((r) => ({ ...r, resize: { ...base, mode: "exact", exactW: 1600, exactH: 1600 } }));
          else if (v === "fit") setRecipe((r) => ({ ...r, resize: { ...base, mode: "fit", fitW: 1600, fitH: 1600 } }));
          else setRecipe((r) => ({ ...r, resize: { ...base, mode: "preset", presetW: 1080, presetH: 1080 } }));
        }}
      />
      {recipe.resize !== "none" && recipe.resize.mode === "percentage" && (
        <NumberField id="batch-percent" label="Percent" value={recipe.resize.percent} min={1} onChange={(v) => setRecipe((r) => (r.resize === "none" ? r : { ...r, resize: { ...r.resize, percent: v } }))} suffix="%" />
      )}
      {recipe.resize !== "none" && recipe.resize.mode === "exact" && (
        <div className="grid grid-cols-2 gap-2">
          <NumberField id="batch-exact-w" label="Width" value={recipe.resize.exactW} min={1} onChange={(v) => setRecipe((r) => (r.resize === "none" ? r : { ...r, resize: { ...r.resize, exactW: v } }))} suffix="px" />
          <NumberField id="batch-exact-h" label="Height" value={recipe.resize.exactH} min={1} onChange={(v) => setRecipe((r) => (r.resize === "none" ? r : { ...r, resize: { ...r.resize, exactH: v } }))} suffix="px" />
        </div>
      )}
      {recipe.resize !== "none" && recipe.resize.mode === "fit" && (
        <div className="grid grid-cols-2 gap-2">
          <NumberField id="batch-fit-w" label="Max width" value={recipe.resize.fitW} min={1} onChange={(v) => setRecipe((r) => (r.resize === "none" ? r : { ...r, resize: { ...r.resize, fitW: v } }))} suffix="px" />
          <NumberField id="batch-fit-h" label="Max height" value={recipe.resize.fitH} min={1} onChange={(v) => setRecipe((r) => (r.resize === "none" ? r : { ...r, resize: { ...r.resize, fitH: v } }))} suffix="px" />
        </div>
      )}

      <SelectField
        id="batch-format"
        label="Format"
        value={recipe.format}
        options={[
          { value: "keep", label: "Keep each file's format" },
          { value: "jpeg", label: "JPG" },
          { value: "png", label: "PNG" },
          { value: "webp", label: "WebP" },
        ]}
        onChange={(v) => setRecipe((r) => ({ ...r, format: v as BatchRecipe["format"] }))}
      />
      {recipe.format !== "keep" && recipe.format !== "png" && (
        <NumberField id="batch-quality" label="Quality" value={recipe.qualityPct ?? 85} min={40} onChange={(v) => setRecipe((r) => ({ ...r, qualityPct: v }))} suffix="%" />
      )}
      {recipeError && (
        <p className="text-[11.5px] font-semibold text-destructive" role="alert">{recipeError}</p>
      )}

      <button
        type="button"
        onClick={() => void run()}
        disabled={isRunning || files.length === 0 || Boolean(recipeError)}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-[12.5px] font-bold text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
        data-testid="batch-run"
      >
        {isRunning ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Archive className="size-3.5" aria-hidden />}
        {isRunning ? "Processing…" : `Run batch (${files.length})`}
      </button>
      {isRunning && (
        <div className="space-y-1" data-testid="batch-progress">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Batch progress">
            <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-[11px] text-muted-foreground">
            {progress.done} / {progress.total} processed ·{" "}
            <button type="button" className="font-semibold text-primary underline-offset-2 hover:underline" onClick={() => { cancelRef.current = true; }}>
              Cancel
            </button>
          </p>
        </div>
      )}

      {results.length > 0 && (
        <>
          <GroupHeading>Results</GroupHeading>
          <ul className="max-h-40 space-y-1 overflow-y-auto" data-testid="batch-results">
            {results.map((r, i) => (
              <li key={`${r.sourceName}-${i}`} className="rounded-md border border-border px-2 py-1 text-[11px] leading-relaxed">
                <span className="font-semibold">{r.status === "ok" ? "✓" : r.status === "failed" ? "✗" : "—"}</span>{" "}
                <span className="text-muted-foreground">{r.sourceName}</span>
                {r.status === "ok" && <> → <span className="font-semibold">{r.outName}</span> ({formatBytes(r.bytes ?? 0)})</>}
                {r.note && <span className="block text-muted-foreground">{r.note}</span>}
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Every file is decoded and re-encoded in this tab — the folder never leaves your device. Results live in session
        memory only and leave as one zip; closing the tab erases everything.
      </p>
    </div>
  );
}
