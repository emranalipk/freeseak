"use client";

/**
 * FreeSeak — the Convert tool's panel (v1.16.13b, Part 3.4).
 *
 * A real converter: the welcome lists what comes in and what goes out,
 * many images at once, one output format chosen once, per-file status,
 * remove/clear, single image downloads directly and several images come
 * back as one ZIP. No quality slider (the shared engine picks the format's
 * sensible fixed quality) and no image preview — this tool converts.
 */

import { useRef, useState } from "react";
import { Archive, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { ImageDropZone } from "@/components/tools/image-drop";
import { Button } from "@/components/ui/button";
import { decodeFile, formatBytes, zipAndDownload } from "@/lib/image-pipeline";
import { useConvertSession } from "./convert-session";
import { GroupHeading } from "../controls";

const OUTPUT_EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };
/* the fixed, documented quality per lossy format (the shared engine's
   sensible values — no slider by owner decision) */
const FIXED_QUALITY: Record<string, number | undefined> = { "image/jpeg": 0.9, "image/png": undefined, "image/webp": 0.88, "image/avif": 0.8 };

const INPUT_FORMATS = ["JPG", "PNG", "WebP", "GIF", "BMP", "AVIF", "iPhone HEIC"];
const OUTPUT_FORMATS = ["JPG", "PNG", "WebP", "AVIF"];

export function ConvertSettingsPanel() {
  const entries = useConvertSession((s) => s.entries);
  const format = useConvertSession((s) => s.format);
  const setFormat = useConvertSession((s) => s.setFormat);
  const addFiles = useConvertSession((s) => s.addFiles);
  const removeAt = useConvertSession((s) => s.removeAt);
  const clearAll = useConvertSession((s) => s.clearAll);
  const setStatus = useConvertSession((s) => s.setStatus);
  const [running, setRunning] = useState(false);
  const addRef = useRef<HTMLInputElement | null>(null);

  const mime = `image/${format === "jpeg" ? "jpeg" : format}`;
  const totalOut = entries.reduce((acc, e) => acc + (e.result?.bytes ?? 0), 0);

  const convertAll = async () => {
    if (running || entries.length === 0) return;
    setRunning(true);
    const collected: { name: string; blob: Blob }[] = [];
    let failed = 0;
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i]!;
      setStatus(i, "converting");
      try {
        const decoded = await decodeFile(entry.file);
        const canvas = window.document.createElement("canvas");
        canvas.width = decoded.width;
        canvas.height = decoded.height;
        canvas.getContext("2d")!.drawImage(decoded.bitmap, 0, 0);
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode-failed"))), mime, FIXED_QUALITY[mime]),
        );
        if (decoded.bitmap instanceof ImageBitmap) decoded.bitmap.close();
        const base = entry.file.name.replace(/\.[a-z0-9]+$/i, "") || "image";
        const outName = `${base}.${OUTPUT_EXT[mime]}`;
        setStatus(i, "done", { result: { outName, bytes: blob.size, mime } });
        collected.push({ name: outName, blob });
      } catch {
        failed += 1;
        setStatus(i, "error", { note: "This file couldn't be converted in your browser — try a JPG, PNG or WebP source." });
      }
    }
    if (collected.length === 1) {
      /* one image: the converted file downloads directly — no ZIP */
      const a = window.document.createElement("a");
      a.href = URL.createObjectURL(collected[0]!.blob);
      a.download = collected[0]!.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } else if (collected.length > 1) {
      await zipAndDownload(collected, "freeseak-converted.zip", { store: true });
    }
    toast.success(`Converted ${collected.length} image${collected.length === 1 ? "" : "s"}${failed ? ` · ${failed} failed` : ""}.`);
    setRunning(false);
  };

  return (
    <div className="flex flex-col gap-2" data-testid="studio-panel-convert">
      {/* the honest welcome: what comes in, what goes out */}
      <div className="rounded-[11px] border border-border bg-secondary/40 px-3 py-2.5" data-testid="convert-welcome">
        <GroupHeading>Formats</GroupHeading>
        <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
          In: {INPUT_FORMATS.join(" · ")}
        </p>
        <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
          Out: {OUTPUT_FORMATS.join(" · ")}
        </p>
        <div className="mt-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-foreground/80">
          {INPUT_FORMATS.slice(0, 3).map((f) => (
            <span key={f} className="rounded-full border border-border bg-card px-2 py-0.5">{f}</span>
          ))}
          <span aria-hidden>→</span>
          <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-primary">{format.toUpperCase()}</span>
        </div>
      </div>

      <GroupHeading>Images ({entries.length})</GroupHeading>
      {entries.length === 0 ? (
        <ImageDropZone onFiles={addFiles} />
      ) : (
        <div className="flex flex-col gap-1">
          {entries.map((entry, i) => (
            <div key={entry.url} className="flex items-center gap-2 rounded-[10px] border border-border bg-card px-2.5 py-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={entry.url} alt="" className="size-8 shrink-0 rounded object-cover" />
              <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-foreground">{entry.file.name}</span>
              <span
                className={`shrink-0 text-[12px] font-bold ${
                  entry.status === "done" ? "text-emerald-600 dark:text-emerald-400" : entry.status === "error" ? "text-destructive" : "text-muted-foreground"
                }`}
                data-testid={`convert-status-${i}`}
              >
                {entry.status === "done" && entry.result ? `→ ${entry.result.outName} · ${formatBytes(entry.result.bytes)}` : entry.status === "converting" ? "converting…" : entry.status === "error" ? "failed" : "ready"}
              </span>
              <button
                type="button"
                onClick={() => removeAt(i)}
                aria-label={`Remove ${entry.file.name}`}
                className="grid size-6 place-items-center rounded-md text-muted-foreground hover:text-destructive"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </div>
          ))}
          <div className="mt-1 flex items-center justify-between">
            <button
              type="button"
              onClick={() => addRef.current?.click()}
              className="text-[12px] font-semibold text-primary underline-offset-2 hover:underline"
              data-testid="convert-add-more"
            >
              + Add more images
            </button>
            <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-[12px]" onClick={clearAll}>
              <X className="size-3" aria-hidden /> Clear all
            </Button>
            <input ref={addRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { addFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
          </div>
        </div>
      )}

      <GroupHeading>Convert to</GroupHeading>
      <div className="flex flex-wrap gap-1.5" data-testid="convert-format-chips">
        {(["jpeg", "png", "webp", "avif"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFormat(f)}
            aria-pressed={format === f}
            className={`h-8 rounded-[10px] border px-3 text-[12px] font-semibold transition ${
              format === f ? "border-primary bg-primary/10 text-primary" : "border-border text-foreground/80 hover:border-primary/40"
            }`}
            data-testid={`convert-to-${f}`}
          >
            {f === "jpeg" ? "JPG" : f.toUpperCase()}
          </button>
        ))}
      </div>
      <p className="text-[12px] leading-relaxed text-muted-foreground">
        One image downloads straight away; several come back as one ZIP. Total converted so far: {formatBytes(totalOut)}.
      </p>

      <button
        type="button"
        onClick={() => void convertAll()}
        disabled={running || entries.length === 0}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-[12.5px] font-bold text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
        data-testid="convert-run"
      >
        {running ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Archive className="size-3.5" aria-hidden />}
        {running ? "Converting…" : `Convert ${entries.length || ""}`}
      </button>
    </div>
  );
}
