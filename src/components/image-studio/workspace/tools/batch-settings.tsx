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
import { Archive, ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { ImageDropZone } from "@/components/tools/image-drop";
import { Button } from "@/components/ui/button";
import { useStudioCore } from "@/image-studio/core/bridge";
import { applyRenamePattern } from "@/image-studio/engines/batch-engine";
import { useCapability } from "@/image-studio/ui/capability";
import { useStudioDoc } from "@/image-studio/document/document-store";
import {
  batchSummary,
  planBatchFile,
  validateRecipe,
  type BatchItemResult,
  type BatchRecipe,
  type BatchFilePlan,
} from "@/image-studio/engines/batch-engine";
import { decodeFile, formatBytes, zipAndDownload } from "@/lib/image-pipeline";
import { useBatchSession } from "@/components/image-studio/workspace/tools/batch-session";
import { SelectField, GroupHeading, NumberField } from "../controls";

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
  /* the queue and the recipe live in the batch session store — the stage
     previews the selected image with THIS recipe applied (v1.16.13b) */
  const entries = useBatchSession((s) => s.entries);
  const selected = useBatchSession((s) => s.selected);
  const selectEntry = useBatchSession((s) => s.select);
  const removeEntry = useBatchSession((s) => s.removeAt);
  const addSessionFiles = useBatchSession((s) => s.addFiles);
  const clearSession = useBatchSession((s) => s.clearAll);
  const setEntryStatus = useBatchSession((s) => s.setStatus);
  const files = entries.map((e) => ({ file: e.file }));
  /* a door may have arrived with the sellers' job whose preset seeds
     this recipe: read it once at mount; the job's chip stays, the seed
     does not */
  const cap = useCapability();
  const lowMemory = cap.deviceMemoryGB != null && cap.deviceMemoryGB <= 4;
  const memoryGB = cap.deviceMemoryGB ?? "?";
  const recipe = useBatchSession((s) => s.recipe);
  const setRecipe = useBatchSession((s) => s.setRecipe);
  useEffect(() => {
    useStudioDoc.getState().consumeJobSeed("batch-image");
  }, []);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const setJobProgress = useStudioDoc((s) => s.setJobProgress);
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
    addSessionFiles(images);
  }, [addSessionFiles]);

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
    setJobProgress({ label: `Batching ${files.length} files`, percent: 0, cancel: () => { cancelRef.current = true; } });
    const collected: { name: string; blob: Blob }[] = [];
    const rows: BatchItemResult[] = [];
    try {
      for (let i = 0; i < files.length; i += 1) {
        if (cancelRef.current) {
          job.cancel();
          break;
        }
        const item = files[i]!;
        setEntryStatus(i, "processing");
        try {
          const decoded = await decodeFile(item.file);
          const plan = planBatchFile(item.file.name, item.file.type || "image/png", decoded.width, decoded.height, recipe);
          const canvas = drawTarget(decoded.bitmap, decoded.width, decoded.height, plan);
          /* the watermark stamps BEFORE encoding (W3): plain text, sized
             to the canvas, centre or the bottom corner, honest opacity */
          if (recipe.watermark) {
            const ctx = canvas.getContext("2d");
            if (ctx) {
              const size = Math.max(14, Math.round(canvas.width / 22));
              ctx.font = `600 ${size}px system-ui, sans-serif`;
              ctx.globalAlpha = recipe.watermark.opacity;
              ctx.fillStyle = "rgba(255,255,255,0.92)";
              ctx.strokeStyle = "rgba(14,22,38,0.55)";
              ctx.lineWidth = Math.max(1, size / 14);
              const text = recipe.watermark.text;
              const m = ctx.measureText(text);
              const x = recipe.watermark.position === "center" ? (canvas.width - m.width) / 2 : canvas.width - m.width - size;
              const y = recipe.watermark.position === "center" ? canvas.height / 2 : canvas.height - size;
              ctx.strokeText(text, x, y);
              ctx.fillText(text, x, y);
              ctx.globalAlpha = 1;
            }
          }
          /* the exact-KB ceiling (W3): the quality search over the
             encoded size — the highest quality that fits UNDER it */
          const encodeAt = (q: number | undefined) =>
            new Promise<Blob>((resolve, reject) => {
              canvas.toBlob(
                (b) => (b ? resolve(b) : reject(new Error("encode-failed"))),
                plan.mime,
                plan.mime === "image/png" ? undefined : q,
              );
            });
          let blob: Blob;
          let outName = plan.outName;
          if (recipe.renamePattern) {
            outName = applyRenamePattern(recipe.renamePattern, {
              base: item.file.name.replace(/\.[a-z0-9]+$/i, "") || "image",
              index: i + 1,
              w: canvas.width,
              h: canvas.height,
              ext: plan.ext,
            });
          }
          if (recipe.targetKB != null && plan.mime !== "image/png") {
            const ceiling = recipe.targetKB * 1024;
            let lo = 0.4;
            let hi = (recipe.qualityPct ?? 90) / 100;
            let best: Blob | null = null;
            for (let step = 0; step < 6; step += 1) {
              const mid = (lo + hi) / 2;
              const candidate = await encodeAt(mid);
              if (candidate.size <= ceiling) {
                best = candidate;
                lo = mid;
              } else {
                hi = mid;
              }
            }
            blob = best ?? (await encodeAt(lo));
            if (blob.size > ceiling) {
              blob = await encodeAt(0.4);
            }
          } else {
            const quality = recipe.qualityPct == null ? undefined : recipe.qualityPct / 100;
            blob = await encodeAt(quality);
          }
          if (decoded.bitmap instanceof ImageBitmap) decoded.bitmap.close();
          const stored = core.storage.put(`batch-${i}-${outName}`, blob, { source: item.file.name });
          if (!stored) {
            rows.push({ sourceName: item.file.name, outName: plan.outName, status: "skipped", bytes: null, note: "Session storage budget reached — download and clear, then run the rest." });
            job.note("Storage budget reached");
          } else {
            collected.push({ name: outName, blob });
            setEntryStatus(i, "done", { result: { outName, bytes: blob.size } });
            rows.push({
              sourceName: item.file.name,
              outName,
              status: "ok",
              bytes: blob.size,
              note:
                recipe.targetKB != null && blob.size > recipe.targetKB * 1024
                  ? `${plan.notes.join(" ")} The ${recipe.targetKB} KB ceiling could not be met at the minimum quality — this file landed at ${Math.round(blob.size / 1024)} KB.`.trim()
                  : plan.notes.length > 0
                    ? plan.notes.join(" ")
                    : null,
            });
          }
        } catch (err) {
          setEntryStatus(i, "error");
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
        setJobProgress({ label: `Batching ${files.length} files`, percent: Math.round(((i + 1) / files.length) * 100), cancel: () => { cancelRef.current = true; } });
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
    setJobProgress(null);
    }
  };

  const clearAll = () => {
    clearSession();
    setResults([]);
    core.storage.clear();
  };

  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="flex flex-col gap-2" data-testid="studio-panel-batch">
      <GroupHeading>Images ({files.length})</GroupHeading>
      {files.length === 0 ? (
        <ImageDropZone onFiles={addFiles} />
      ) : (
        <div className="flex flex-col gap-1.5">
          {/* the filmstrip: every opened image, tap to preview it on the
              stage (← / → work too); remove one with its ✕ */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]" data-testid="batch-filmstrip">
            {entries.map((entry, i) => (
              <div key={entry.url} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => selectEntry(i)}
                  aria-label={`Preview ${entry.file.name}`}
                  aria-current={i === selected}
                  className={`block size-14 overflow-hidden rounded-[10px] border-2 transition ${
                    i === selected ? "border-primary" : "border-transparent opacity-80 hover:opacity-100"
                  }`}
                  data-testid={`batch-thumb-${i}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={entry.url} alt="" className="size-full object-cover" />
                  {entry.status !== "ready" && (
                    <span
                      className={`absolute bottom-0 right-0 rounded-tl-md px-1 text-[12px] font-bold uppercase leading-none ${
                        entry.status === "done"
                          ? "bg-emerald-500 text-white"
                          : entry.status === "error"
                            ? "bg-destructive text-white"
                            : "bg-primary/90 text-white"
                      }`}
                    >
                      {entry.status === "done" ? "✓" : entry.status === "error" ? "!" : "…"}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => removeEntry(i)}
                  aria-label={`Remove ${entry.file.name}`}
                  className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full border border-border bg-card text-muted-foreground hover:text-destructive"
                  data-testid={`batch-remove-${i}`}
                >
                  <X className="size-3" aria-hidden />
                </button>
              </div>
            ))}
            <label className="grid size-14 shrink-0 cursor-pointer place-items-center rounded-[10px] border border-dashed border-border text-muted-foreground hover:border-primary hover:text-primary" title="Add more images">
              <ImagePlus className="size-4" aria-hidden />
              <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { addFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} data-testid="batch-add-more" />
            </label>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-[12px]">
            <span className="font-semibold text-muted-foreground">
              {selected + 1} / {files.length} on the stage — ← / → to switch
            </span>
            <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-[12px]" onClick={clearAll}>
              <X className="size-3" aria-hidden /> Clear all
            </Button>
          </div>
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
      {/* the W3 recipe fields: exact-KB, rename, watermark */}
      {recipe.format !== "keep" && recipe.format !== "png" && (
        <NumberField
          id="batch-target-kb"
          label="Exact KB ceiling"
          value={recipe.targetKB ?? 0}
          min={0}
          onChange={(v) => setRecipe((r) => ({ ...r, targetKB: v > 0 ? v : null }))}
          suffix="KB"
        />
      )}
      {recipe.targetKB != null && (
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          Each file is encoded at the highest quality that lands under {recipe.targetKB} KB — leave Quality at its
          default; the search starts from it.
        </p>
      )}
      <label htmlFor="batch-rename" className="text-[12px] font-semibold text-foreground/90">
        Rename pattern
      </label>
      <input
        id="batch-rename"
        type="text"
        value={recipe.renamePattern ?? ""}
        placeholder="{name}-web"
        onChange={(e) => setRecipe((r) => ({ ...r, renamePattern: e.target.value.trim() === "" ? null : e.target.value }))}
        className="h-9 w-full rounded-[10px] border border-border bg-card px-3 text-[12.5px] text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
        data-testid="batch-rename"
      />
      <p className="text-[12px] leading-relaxed text-muted-foreground">
        Tokens: {"{name}"} the original name, {"{n}"} the file&apos;s position, {"{w}"}×{"{h}"} the output size. The
        extension is added when your pattern has none.
      </p>
      <label className="flex items-center gap-2 text-[12px] font-semibold text-foreground/90">
        <input
          type="checkbox"
          checked={recipe.watermark != null}
          onChange={(e) => setRecipe((r) => (e.target.checked ? { ...r, watermark: { text: "© your name", position: "corner", opacity: 0.75 } } : { ...r, watermark: null }))}
          className="size-3.5 accent-primary"
          data-testid="batch-watermark-toggle"
        />
        Watermark every file
      </label>
      {recipe.watermark && (
        <>
          <label htmlFor="batch-wm-text" className="text-[12px] font-semibold text-foreground/90">
            Watermark text
          </label>
          <input
            id="batch-wm-text"
            type="text"
            value={recipe.watermark.text}
            onChange={(e) => setRecipe((r) => (r.watermark ? { ...r, watermark: { ...r.watermark, text: e.target.value } } : r))}
            className="h-9 w-full rounded-[10px] border border-border bg-card px-3 text-[12.5px] text-foreground focus:border-primary focus:outline-none"
            data-testid="batch-watermark-text"
          />
          <SelectField
            id="batch-wm-position"
            label="Position"
            value={recipe.watermark.position}
            options={[
              { value: "corner", label: "Bottom-right corner" },
              { value: "center", label: "Centre" },
            ]}
            onChange={(v) => setRecipe((r) => (r.watermark ? { ...r, watermark: { ...r.watermark, position: v as "center" | "corner" } } : r))}
          />
          <NumberField
            id="batch-wm-opacity"
            label="Opacity"
            value={Math.round(recipe.watermark.opacity * 100)}
            min={10}
            onChange={(v) => setRecipe((r) => (r.watermark ? { ...r, watermark: { ...r.watermark, opacity: Math.min(1, v / 100) } } : r))}
            suffix="%"
          />
        </>
      )}
      {lowMemory && files.length > 30 && (
        <p className="rounded-[10px] border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[12px] leading-relaxed text-foreground" data-testid="batch-capability-warning">
          This device reports {memoryGB} GB of memory — a {files.length}-file batch may struggle. Run it in
          halves if the browser slows or the batch is skipped.
        </p>
      )}
      {recipeError && (
        <p className="text-[12px] font-semibold text-destructive" role="alert">{recipeError}</p>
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
          <p className="text-[12px] text-muted-foreground">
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
              <li key={`${r.sourceName}-${i}`} className="rounded-md border border-border px-2 py-1 text-[12px] leading-relaxed">
                <span className="font-semibold">{r.status === "ok" ? "✓" : r.status === "failed" ? "✗" : "—"}</span>{" "}
                <span className="text-muted-foreground">{r.sourceName}</span>
                {r.status === "ok" && <> → <span className="font-semibold">{r.outName}</span> ({formatBytes(r.bytes ?? 0)})</>}
                {r.note && <span className="block text-muted-foreground">{r.note}</span>}
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="text-[12px] leading-relaxed text-muted-foreground">
        Every file is decoded and re-encoded in this tab — the folder never leaves your device. Results live in session
        memory only and leave as one zip; closing the tab erases everything.
      </p>
    </div>
  );
}
