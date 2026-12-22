"use client";

/**
 * Images → PDF — turn JPG / PNG / WebP photos into one PDF.
 * JPG and PNG bytes are embedded untouched (no recompression); other
 * formats are converted to JPG via the shared image engine. Page size:
 * fit to each image, or A4 / Letter with a margin.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  X,
} from "lucide-react";
import { toast } from "sonner";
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
  encodeImage,
  formatBytes,
  imageErrorMessage,
  loadImageFile,
  readJpegOrientation,
} from "./image-utils";
import { ActionRow, ResultsPanel, type OutputFile } from "./pdf-shared";
import { loadPdfLib, pdfErrorMessage, savePdf } from "./pdf-utils";

type PageSize = "auto" | "a4" | "letter";

const PAGE_SIZES: { value: PageSize; label: string }[] = [
  { value: "auto", label: "Fit each image (no borders)" },
  { value: "a4", label: "A4 — 210 × 297 mm" },
  { value: "letter", label: "US Letter — 8.5 × 11 in" },
];

/** page dimensions in PDF points (1 pt = 1/72 in) */
const FIXED_SIZES: Record<Exclude<PageSize, "auto">, { w: number; h: number }> = {
  a4: { w: 595.28, h: 841.89 },
  letter: { w: 612, h: 792 },
};

/** "Fit each image" sizing: 96 DPI (px × 0.75), capped at a 20 in page */
const AUTO_PT_PER_PX = 72 / 96;
const AUTO_MAX_SIDE_PT = 1440;

/** the target-size search's quality steps (highest quality that fits wins) */
const TARGET_LADDER = [0.75, 0.6, 0.45, 0.35, 0.25, 0.18];

const TARGET_CHIPS = [300, 500, 1024];

const MARGINS = [
  { value: "0", label: "No margin" },
  { value: "18", label: "Small margin" },
  { value: "36", label: "Wide margin" },
];

interface ImageItem {
  id: number;
  file: File;
  previewUrl: string;
  width: number;
  height: number;
  status: "loading" | "ready" | "error";
  error?: string;
}

export function ImagesToPdf() {
  const [items, setItems] = useState<ImageItem[]>([]);
  const [pageSize, setPageSize] = useState<PageSize>("auto");
  const [margin, setMargin] = useState("18");
  /* v1.16.12 (Part E1): the target-size mode — 300/500 KB / 1 MB chips
     answer the "jpg to pdf under 300 kb" problem queries honestly: the
     search is real, the note says exactly what happened */
  const [sizeMode, setSizeMode] = useState<"standard" | "target">("standard");
  const [targetKB, setTargetKB] = useState(300);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<OutputFile[]>([]);
  const idRef = useRef(0);

  /* v1.16.12 (Part E1): the doors' deep link — /tools/images-to-pdf?target=300
     (the "JPG to PDF under 300 KB" door) opens the tool with the target
     mode and budget already set */
  useEffect(() => {
    const t = setTimeout(() => {
      const sp = new URLSearchParams(window.location.search);
      const raw = sp.get("target") ?? sp.get("kb");
      const n = raw ? Number.parseInt(raw, 10) : NaN;
      if (Number.isFinite(n) && n >= 50 && n <= 20480) {
        setSizeMode("target");
        setTargetKB(n);
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const updateItem = useCallback((id: number, patch: Partial<ImageItem>) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }, []);

  const addFiles = useCallback(
    (incoming: File[]) => {
      const images = incoming.filter((f) => f.type.startsWith("image/"));
      const skipped = incoming.length - images.length;
      if (skipped > 0) {
        toast.error(
          `${skipped} file${skipped > 1 ? "s were" : " was"} skipped — not an image.`,
        );
      }
      if (images.length === 0) return;
      const startId = idRef.current;
      idRef.current += images.length;
      setItems((prev) => [
        ...prev,
        ...images.map((file, i) => ({
          id: startId + i,
          file,
          previewUrl: URL.createObjectURL(file),
          width: 0,
          height: 0,
          status: "loading" as const,
        })),
      ]);
      images.forEach((file, i) => {
        void loadImageFile(file).then(
          ({ width, height }) => updateItem(startId + i, { width, height, status: "ready" }),
          (err) =>
            updateItem(startId + i, {
              status: "error",
              error: imageErrorMessage(err),
            }),
        );
      });
    },
    [updateItem],
  );

  const remove = (id: number) => {
    const target = items.find((i) => i.id === id);
    if (target) URL.revokeObjectURL(target.previewUrl);
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const move = (id: number, dir: -1 | 1) => {
    setItems((prev) => {
      const index = prev.findIndex((i) => i.id === id);
      const target = index + dir;
      if (index < 0 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const clearAll = () => {
    items.forEach((i) => URL.revokeObjectURL(i.previewUrl));
    setItems([]);
    setResults([]);
  };

  const ready = items.filter((i) => i.status === "ready");

  /* ---- the size mode (v1.16.12, Part E1): standard keeps JPG/PNG bytes
     untouched (lossless, as always); target size re-encodes every image
     as JPEG and searches quality steps downward until the PDF fits the
     budget — the same honest search Compress PDF runs. If the budget is
     genuinely impossible you get the closest possible file with a note,
     never an error and never a faked number. */
  const run = async () => {
    if (ready.length === 0) return;
    setBusy(true);
    setResults([]);
    try {
      const { PDFDocument, rgb } = await loadPdfLib();
      const marginPt = parseInt(margin, 10);
      const decoded: { item: ImageItem; img: HTMLImageElement }[] = [];
      for (const item of ready) {
        const { img } = await loadImageFile(item.file);
        decoded.push({ item, img });
      }

      const buildOnce = async (
        quality: number | null,
      ): Promise<{ blob: Blob; reoriented: number }> => {
        const out = await PDFDocument.create();
        let reoriented = 0;
        for (const { item, img } of decoded) {
          let jpgBytes: Uint8Array | null = null;
          let pngBytes: Uint8Array | null = null;
          if (quality === null && item.file.type === "image/jpeg") {
            const raw = new Uint8Array(await item.file.arrayBuffer());
            if (readJpegOrientation(raw) > 1) {
              /* EXIF-rotated phone photo: a PDF has no EXIF concept, so the
                 canvas re-encode bakes the rotation in — it comes out upright */
              const encoded = await encodeImage(img, {
                width: item.width,
                height: item.height,
                fit: "stretch",
                background: "#FFFFFF",
                mime: "image/jpeg",
                quality: 0.92,
              });
              jpgBytes = new Uint8Array(await encoded.blob.arrayBuffer());
              reoriented += 1;
            } else {
              jpgBytes = raw;
            }
          } else if (quality === null && item.file.type === "image/png") {
            pngBytes = new Uint8Array(await item.file.arrayBuffer());
          } else {
            /* WebP, GIF, AVIF … — the browser can decode them, pdf-lib can't.
               In target mode this is also every image's re-encode path. */
            const encoded = await encodeImage(img, {
              width: item.width,
              height: item.height,
              fit: "stretch",
              background: "#FFFFFF",
              mime: "image/jpeg",
              quality: quality ?? 0.92,
            });
            jpgBytes = new Uint8Array(await encoded.blob.arrayBuffer());
          }

          const embedded = jpgBytes
            ? await out.embedJpg(jpgBytes)
            : await out.embedPng(pngBytes as Uint8Array);

          if (pageSize === "auto") {
            /* one page per image at 96 DPI, capped at a 20 in longest side —
               raw phone pixels-as-points would make 55-inch-wide pages that
               printers and upload portals reject */
            let w = embedded.width * AUTO_PT_PER_PX;
            let h = embedded.height * AUTO_PT_PER_PX;
            const longest = Math.max(w, h);
            if (longest > AUTO_MAX_SIDE_PT) {
              const s = AUTO_MAX_SIDE_PT / longest;
              w *= s;
              h *= s;
            }
            const page = out.addPage([
              Math.max(1, Math.round(w)),
              Math.max(1, Math.round(h)),
            ]);
            page.drawImage(embedded, {
              x: 0,
              y: 0,
              width: Math.round(w),
              height: Math.round(h),
            });
          } else {
            const base = FIXED_SIZES[pageSize];
            const landscape =
              embedded.width > embedded.height && base.h > base.w;
            const w = landscape ? base.h : base.w;
            const h = landscape ? base.w : base.h;
            const page = out.addPage([w, h]);
            page.drawRectangle({ x: 0, y: 0, width: w, height: h, color: rgb(1, 1, 1) });
            const scale = Math.min(
              (w - marginPt * 2) / embedded.width,
              (h - marginPt * 2) / embedded.height,
            );
            const drawW = embedded.width * scale;
            const drawH = embedded.height * scale;
            page.drawImage(embedded, {
              x: (w - drawW) / 2,
              y: (h - drawH) / 2,
              width: drawW,
              height: drawH,
            });
          }
        }
        return { blob: await savePdf(out), reoriented };
      };

      const baseName = ready[0].file.name.replace(/\.[^.]+$/, "");
      if (sizeMode === "target") {
        const budget = targetKB * 1024;
        let reoriented = 0;
        let best: { q: number; blob: Blob } | null = null;
        let hitQ: number | null = null;
        for (const q of TARGET_LADDER) {
          const attempt = await buildOnce(q);
          if (attempt.reoriented > 0) reoriented = Math.max(reoriented, attempt.reoriented);
          best = { q, blob: attempt.blob };
          if (attempt.blob.size <= budget) {
            hitQ = q;
            break;
          }
        }
        const hit = hitQ !== null && best;
        setResults([
          {
            blob: best!.blob,
            name: `${baseName}${ready.length > 1 ? "-images" : ""}.pdf`,
            note: hit
              ? `${ready.length} image${ready.length > 1 ? "s" : ""} · target ${targetKB} KB hit at JPG quality ${Math.round(best!.q * 100)}% · pages rebuilt as JPEG${reoriented > 0 ? ` · ${reoriented} phone photo${reoriented > 1 ? "s were" : " was"} re-oriented upright` : ""}`
              : `Couldn't reach ${targetKB} KB — ${formatBytes(best!.blob.size)} is the closest possible with readable output (JPG quality ${Math.round(best!.q * 100)}%). Pages rebuilt as JPEG.`,
          },
        ]);
      } else {
        const standard = await buildOnce(null);
        setResults([
          {
            blob: standard.blob,
            name: `${baseName}${ready.length > 1 ? "-images" : ""}.pdf`,
            note:
              `${ready.length} image${ready.length > 1 ? "s" : ""} · JPG/PNG embedded without recompression` +
              (standard.reoriented > 0
                ? ` · ${standard.reoriented} phone photo${standard.reoriented > 1 ? "s were" : " was"} re-oriented upright`
                : ""),
          },
        ]);
      }
      toast.success("PDF created", {
        description: "Processed on your device — nothing was uploaded.",
      });
    } catch (err) {
      toast.error(pdfErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <ImageDropZone onFiles={addFiles} compact={items.length > 0} />

      {items.length > 0 && (
        <>
          <ul className="flex flex-col gap-2">
            {items.map((item, index) => (
              <li
                key={item.id}
                className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5"
              >
                <img
                  src={item.previewUrl}
                  alt=""
                  className="size-11 shrink-0 rounded-lg border border-border object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-foreground">
                    {item.file.name}
                  </p>
                  <p className="text-[12px] text-muted-foreground">
                    {item.status === "loading"
                      ? "Reading…"
                      : item.status === "error"
                        ? (item.error ?? "Couldn't read this image")
                        : `${item.width} × ${item.height} · ${formatBytes(item.file.size)}`}
                  </p>
                </div>
                {item.status === "loading" && (
                  <Loader2 className="size-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
                )}
                {item.status === "ready" && (
                  <CheckCircle2 className="size-4 shrink-0 text-mint-deep dark:text-mint" aria-hidden="true" />
                )}
                <div className="flex shrink-0 items-center">
                  <button type="button" onClick={() => move(item.id, -1)} disabled={index === 0}
                    aria-label={`Move ${item.file.name} up`}
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-30">
                    <ChevronUp className="size-4" aria-hidden="true" />
                  </button>
                  <button type="button" onClick={() => move(item.id, 1)} disabled={index === items.length - 1}
                    aria-label={`Move ${item.file.name} down`}
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-30">
                    <ChevronDown className="size-4" aria-hidden="true" />
                  </button>
                  <button type="button" onClick={() => remove(item.id)}
                    aria-label={`Remove ${item.file.name}`}
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <div className="grid gap-3 rounded-2xl border border-border bg-card p-5 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="itp-size">Page size</Label>
              <Select value={pageSize} onValueChange={(v) => setPageSize(v as PageSize)}>
                <SelectTrigger id="itp-size" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAGE_SIZES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="itp-margin">Page margin</Label>
              <Select value={margin} onValueChange={setMargin} disabled={pageSize === "auto"}>
                <SelectTrigger id="itp-margin" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MARGINS.map((m) => (
                    <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="itp-mode">Output size</Label>
              <Select value={sizeMode} onValueChange={(v) => setSizeMode(v as "standard" | "target")}>
                <SelectTrigger id="itp-mode" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="standard">Standard — lossless, full quality</SelectItem>
                  <SelectItem value="target">Target size — hit a KB budget</SelectItem>
                </SelectContent>
              </Select>
              {sizeMode === "target" && (
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {TARGET_CHIPS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setTargetKB(c)}
                      aria-pressed={targetKB === c}
                      className={`rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition ${targetKB === c ? "border-primary bg-secondary text-foreground" : "border-border bg-card text-muted-foreground hover:border-primary/40"}`}
                      data-testid={`itp-target-${c}`}
                    >
                      {c === 1024 ? "1 MB" : `${c} KB`}
                    </button>
                  ))}
                  <label className="ml-1 flex items-center gap-1.5 text-[12px] text-muted-foreground">
                    or
                    <input
                      type="number"
                      min={50}
                      max={20480}
                      value={targetKB}
                      onChange={(e) => setTargetKB(Math.max(50, Math.min(20480, Number(e.target.value) || 50)))}
                      className="w-20 rounded-md border border-border bg-card px-2 py-1 text-[12px]"
                      aria-label="Target size in KB"
                    />
                    KB
                  </label>
                </div>
              )}
            </div>
            <p className="text-[12px] leading-relaxed text-muted-foreground sm:col-span-2">
              Images are placed in the order listed — the arrows set which page
              each one becomes. JPG and PNG files are embedded as-is (no quality
              loss, no recompression); other formats are converted to JPG first.
              Phone photos are rotated upright automatically. With “Fit each
              image”, pages are sized at 96 DPI and capped at a 20-inch longest
              side so printers and upload portals accept the file; with A4 /
              Letter pages, the orientation follows each image. Target size
              rebuilds every page as JPEG and searches quality steps until the
              file fits your budget — the highest quality that fits wins, and
              an impossible budget returns the closest size with a note.
            </p>
          </div>

          <ActionRow busy={busy} disabled={ready.length === 0} onRun={run}
            onClear={clearAll} clearDisabled={items.length === 0}>
            Create PDF
          </ActionRow>
        </>
      )}

      <ResultsPanel files={results} zipName="freeseak-image-pdfs.zip" />
    </div>
  );
}
