"use client";

/**
 * QR batch mode (v1.4.0) — many codes at once, all rendered on the device.
 *
 * Two feeds into the same pipeline: a pasted list (one payload per line,
 * optionally "payload | filename"), or a serial pattern like
 * "https://shop.com/p/{n}" expanded over a numbered range. Every row is
 * rendered through the same style engine as the single preview, test-scanned
 * with jsQR when verification is on (failed rows are left out of the archive
 * and reported), and everything lands in one branded .zip. Nothing is
 * uploaded — the zip is assembled in the browser.
 */

import { useState } from "react";
import { Layers } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  renderQrCanvas,
  verifyQrCanvas,
  type EccLevel,
  type QrStyle,
} from "@/lib/qr-style";
import { zipAndDownload } from "./image-utils";

const MAX_ROWS = 300;

interface BatchProps {
  style: QrStyle;
  ecc: EccLevel;
  marginModules: number;
  sizePx: number;
}

interface BatchRow {
  payload: string;
  name: string;
}

function parseList(text: string): BatchRow[] {
  const rows: BatchRow[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const sep = line.indexOf("|");
    const payload = sep === -1 ? line : line.slice(0, sep).trim();
    const name =
      sep === -1
        ? `qr-${String(rows.length + 1).padStart(3, "0")}`
        : (line.slice(sep + 1).trim().replace(/\.[a-z0-9]+$/i, "") ||
          `qr-${String(rows.length + 1).padStart(3, "0")}`);
    rows.push({ payload, name });
  }
  return rows;
}

function parseSerial(
  pattern: string,
  start: number,
  end: number,
  pad: number,
): BatchRow[] {
  const rows: BatchRow[] = [];
  const width = Math.max(1, Math.min(8, pad));
  for (let i = start; i <= end; i++) {
    const n = String(i).padStart(width, "0");
    rows.push({ payload: pattern.replace(/\{n\}/g, n), name: `qr-${n}` });
  }
  return rows;
}

export function QrBatch({ style, ecc, marginModules, sizePx }: BatchProps) {
  const [feed, setFeed] = useState<"list" | "serial">("list");
  const [listText, setListText] = useState("");
  const [pattern, setPattern] = useState("https://example.com/item/{n}");
  const [start, setStart] = useState("1");
  const [end, setEnd] = useState("10");
  const [pad, setPad] = useState("3");
  const [verifyEach, setVerifyEach] = useState(true);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<string | null>(null);

  const run = async () => {
    const rows =
      feed === "list"
        ? parseList(listText)
        : parseSerial(
            pattern,
            Math.max(0, parseInt(start, 10) || 0),
            Math.max(0, parseInt(end, 10) || 0),
            parseInt(pad, 10) || 1,
          );
    if (rows.length === 0) {
      toast.error("Nothing to make — add at least one payload.");
      return;
    }
    if (rows.length > MAX_ROWS) {
      toast.error(`That is ${rows.length} codes — the on-device limit is ${MAX_ROWS} per batch.`);
      return;
    }
    setResult(null);
    setProgress({ done: 0, total: rows.length });
    const items: { blob: Blob; name: string }[] = [];
    const skipped: string[] = [];
    const bad: string[] = [];
    try {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        try {
          const { canvas } = renderQrCanvas({
            payload: row.payload,
            ecc,
            marginModules,
            sizePx,
            style,
          });
          if (verifyEach && verifyQrCanvas(canvas) !== row.payload) {
            skipped.push(row.name);
          } else {
            const blob = await new Promise<Blob | null>((resolve) =>
              canvas.toBlob(resolve, "image/png"),
            );
            if (blob) items.push({ blob, name: `${row.name}.png` });
            else bad.push(row.name);
          }
        } catch {
          bad.push(row.name);
        }
        setProgress({ done: i + 1, total: rows.length });
      }
      if (items.length === 0) {
        setResult(
          `No codes made it into the archive${
            bad.length ? ` — ${bad.length} payload${bad.length === 1 ? " was" : "s were"} too long or unreadable.` : "."
          }`,
        );
        return;
      }
      await zipAndDownload(items, "freeseak-qr-batch.zip", { store: true });
      const parts = [`${items.length} code${items.length === 1 ? "" : "s"} zipped`];
      if (skipped.length)
        parts.push(
          `${skipped.length} failed the test scan and were left out (${skipped
            .slice(0, 5)
            .join(", ")}${skipped.length > 5 ? "…" : ""})`,
        );
      if (bad.length)
        parts.push(
          `${bad.length} could not be built (${bad.slice(0, 5).join(", ")}${
            bad.length > 5 ? "…" : ""
          })`,
        );
      setResult(`${parts.join(" — ")}.`);
      toast.success("Your batch is ready", {
        description: "Assembled on your device — it never left your browser.",
      });
    } catch {
      setResult("The batch could not finish — try fewer rows or a smaller size.");
    } finally {
      setProgress(null);
    }
  };

  const inputCls = "text-[12.5px] text-muted-foreground";

  return (
    <details className="rounded-xl border border-border bg-card/40 p-4">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-foreground">
        <Layers className="size-4 text-muted-foreground" aria-hidden="true" />
        Batch mode — many codes at once
      </summary>
      <div className="mt-4 flex flex-col gap-4">
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          Every code uses the design you set above — style, colours, art, logo,
          caption, size and quiet zone. Everything renders and zips on your
          device; no list ever leaves the browser.
        </p>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="qr-batch-feed">How the list is built</Label>
          <Select value={feed} onValueChange={(v) => setFeed(v as "list" | "serial")}>
            <SelectTrigger id="qr-batch-feed" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="list">Paste a list — one payload per line</SelectItem>
              <SelectItem value="serial">Serial numbers — one pattern, numbered</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {feed === "list" ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qr-batch-list">Payloads — one per line, optional name after |</Label>
            <Textarea
              id="qr-batch-list"
              value={listText}
              onChange={(e) => setListText(e.target.value)}
              placeholder={"https://shop.com/product/1 | product-1\nhttps://shop.com/product/2 | product-2\nFREE-COFFEE-10"}
              rows={5}
              className={`resize-none font-mono ${inputCls}`}
            />
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-batch-pattern">Pattern — {"{n}"} is replaced by the number</Label>
              <Input
                id="qr-batch-pattern"
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
                placeholder="https://shop.com/p/{n} or TABLE-{n}"
                autoComplete="off"
                className="font-mono"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-batch-start">From</Label>
                <Input id="qr-batch-start" value={start} onChange={(e) => setStart(e.target.value)} inputMode="numeric" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-batch-end">To</Label>
                <Input id="qr-batch-end" value={end} onChange={(e) => setEnd(e.target.value)} inputMode="numeric" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-batch-pad">Digits</Label>
                <Input id="qr-batch-pad" value={pad} onChange={(e) => setPad(e.target.value)} inputMode="numeric" />
              </div>
            </div>
          </>
        )}

        <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-foreground">
          <input
            type="checkbox"
            checked={verifyEach}
            onChange={(e) => setVerifyEach(e.target.checked)}
            className="size-4 accent-[var(--primary)]"
          />
          Test-scan every code before it enters the zip (unreadable ones are left out)
        </label>

        {progress && (
          <div className="flex flex-col gap-1.5">
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-150"
                style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }}
              />
            </div>
            <p className="text-[11.5px] text-muted-foreground">
              Rendering {progress.done} of {progress.total}…
            </p>
          </div>
        )}

        <Button type="button" onClick={() => void run()} disabled={!!progress}>
          <Layers className="size-4" aria-hidden="true" />
          Build the batch zip
        </Button>

        {result && (
          <p className="text-[12.5px] font-medium leading-relaxed text-muted-foreground">
            {result}
          </p>
        )}
      </div>
    </details>
  );
}
