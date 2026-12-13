"use client";

/**
 * FreeSeak Image Studio — the Favicon generator panel (v1.14.0).
 *
 * A GENERATOR (section 12C): consumes the CURRENT document render and
 * produces the complete favicon pack as additional deliverables — it
 * never creates a layer, never changes the document, never replaces
 * the source. The pack comes from the extracted favicon engine (the
 * same code the classic generator page uses).
 *
 * v1.16.0 (reliability plan, tasks 2 and 3): the render is a job and
 * only as large as the biggest icon. It used to start from a
 * full-resolution export render that was never released — on a large
 * photo that was more memory than the pack itself needed.
 */

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { withDocumentRender } from "@/image-studio/document/live-render";
import { exportFailureMessage } from "@/image-studio/export/export-manager";
import { buildIco, buildSnippet, drawMaskable, ICO_SIZES, PNG_SIZES } from "@/image-studio/engines/favicon-engine";
import { zipAndDownload } from "@/lib/image-pipeline";
import { throwIfAborted } from "@/lib/cancel";
import { ApplyRow, GroupHeading } from "../controls";

/** nothing in the pack is larger — so nothing larger needs rendering */
const LARGEST_ICON = Math.max(...PNG_SIZES.map((entry) => entry.size), ...ICO_SIZES);

export function FaviconSettingsPanel() {
  const document = useStudioDoc((s) => s.document)!;
  const asset = useStudioDoc((s) => s.asset);
  const [generating, setGenerating] = useState(false);

  const generate = async () => {
    if (generating) return;
    setGenerating(true);
    try {
      /* the current composed document, rendered once inside a job — the
         pixels are leased for the build and handed back afterwards */
      const files = await withDocumentRender(
        document,
        asset,
        { label: "Favicon pack", type: "other", policy: "full-export", maxEdge: LARGEST_ICON },
        async (rendered, signal) => {
          const files: { name: string; blob: Blob }[] = [];

          /* plain + apple PNGs from the rendered document */
          const canvasOf = (size: number): HTMLCanvasElement => {
            const c = window.document.createElement("canvas");
            c.width = size;
            c.height = size;
            const cctx = c.getContext("2d")!;
            cctx.imageSmoothingQuality = "high";
            cctx.drawImage(rendered.canvas, 0, 0, size, size);
            return c;
          };
          const toBlob = (c: HTMLCanvasElement): Promise<Blob> =>
            new Promise((resolve, reject) =>
              c.toBlob((b) => (b ? resolve(b) : reject(new Error("encode-failed"))), "image/png"),
            );

          for (const entry of PNG_SIZES) {
            throwIfAborted(signal);
            const blob =
              entry.kind === "maskable"
                ? await drawMaskable(rendered.canvas, entry.size, "#ffffff")
                : await toBlob(canvasOf(entry.size));
            files.push({ name: entry.file, blob });
          }

          /* the multi-size .ico (PNG-in-ICO) */
          const icoPngs = await Promise.all(
            ICO_SIZES.map(async (size) => ({ size, blob: await toBlob(canvasOf(size)) })),
          );
          files.push({ name: "favicon.ico", blob: await buildIco(icoPngs) });

          /* manifest + browserconfig + the head snippet */
          files.push({
            name: "site.webmanifest",
            blob: new Blob(
              [
                JSON.stringify(
                  {
                    name: document.name,
                    icons: [
                      { src: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" },
                      { src: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" },
                      { src: "/android-chrome-maskable-192x192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
                      { src: "/android-chrome-maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
                    ],
                    theme_color: "#ffffff",
                    background_color: "#ffffff",
                    display: "standalone",
                  },
                  null,
                  2,
                ),
              ],
              { type: "application/manifest+json" },
            ),
          });
          files.push({
            name: "browserconfig.xml",
            blob: new Blob(
              [
                `<?xml version="1.0" encoding="utf-8"?>\n<browserconfig><msapplication><tile><square150x150logo src="/mstile-150x150.png"/><TileColor>#ffffff</TileColor></tile></msapplication></browserconfig>`,
              ],
              { type: "text/xml" },
            ),
          });
          files.push({ name: "head-snippet.html", blob: new Blob([buildSnippet("#ffffff")], { type: "text/html" }) });
          return files;
        },
      );

      const totalBytes = files.reduce((sum, f) => sum + f.blob.size, 0);
      await zipAndDownload(
        files.map((f) => ({ blob: f.blob, name: f.name })),
        `${document.name}-favicon-pack.zip`,
      );
      toast.success("Favicon pack ready", {
        description: `${files.length} files · ${(totalBytes / 1024).toFixed(0)} KB — generated on your device from the current document.`,
      });
    } catch (err) {
      /* a stopped job explains nothing — the teardown asked for it */
      if (err instanceof Error && err.name === "AbortError") return;
      toast.error(exportFailureMessage(err) ?? "Couldn't build the pack", {
        description: "Try a smaller or simpler image.",
      });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="flex flex-col gap-2" data-testid="studio-panel-favicon">
      <GroupHeading>The pack</GroupHeading>
      <ul className="text-[11.5px] leading-relaxed text-muted-foreground">
        <li>{PNG_SIZES.filter((p) => p.kind !== "maskable").length} PNGs — 16 to 512 px, browser + touch + tile</li>
        <li>2 maskable Android icons (logo flattened into the safe zone)</li>
        <li>favicon.ico — a real multi-size ICO ({ICO_SIZES.join("/")} px)</li>
        <li>site.webmanifest + browserconfig.xml + the head snippet</li>
      </ul>
      <p className="rounded-lg border border-border bg-muted/50 px-2.5 py-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
        The pack is built from the document as it looks right now — layers
        included. Your editing document is untouched.
      </p>
      <ApplyRow
        onApply={() => void generate()}
        applyLabel="Generate favicon pack"
        note="A generator: it adds deliverables beside the document — no layer is created and nothing is replaced."
      />
      {generating && (
        <p className="inline-flex items-center gap-1.5 text-[11.5px] text-muted-foreground" role="status">
          <Loader2 className="size-3 animate-spin" aria-hidden />
          Building the pack…
        </p>
      )}
    </div>
  );
}
