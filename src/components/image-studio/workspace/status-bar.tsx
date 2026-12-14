"use client";

/**
 * FreeSeak Image Studio — the BOTTOM STATUS BAR (v1.16.01, the
 * interface specification §11): image dimensions, zoom percentage, the
 * current tool, processing status, and the memory/document state
 * "where useful". The FreeSeak receipt (what was uploaded to servers)
 * lives here too — the privacy truth stays visible at all times.
 */

import { useStudioDoc } from "@/image-studio/document/document-store";
import { studioMemory } from "@/image-studio/core/memory-budget";
import { planRender } from "@/image-studio/rendering/render-plan";
import { selectionName } from "@/image-studio/registry/tool-search";

import { ProgressRing } from "./progress-ring";

export function StatusBar() {
  const document = useStudioDoc((s) => s.document);
  const zoom = useStudioDoc((s) => s.zoom);
  const fittedPct = useStudioDoc((s) => s.fittedPct);
  const selectedToolId = useStudioDoc((s) => s.selectedToolId);
  const activeTab = useStudioDoc((s) => s.activeTab);
  const rendering = useStudioDoc((s) => s.rendering);
  const exporting = useStudioDoc((s) => s.exporting);
  const opening = useStudioDoc((s) => s.opening);
  const projectSaving = useStudioDoc((s) => s.projectSaving);
  const plan = document ? planRender(document) : null;
  const jobProgress = useStudioDoc((s) => s.jobProgress);

  const zoomLabel = zoom.mode === "pct" ? `${zoom.pct}%` : fittedPct ? `${Math.max(1, Math.round(fittedPct))}%` : "Fit";
  const state = projectSaving
    ? "Saving project…"
    : exporting
      ? "Exporting…"
      : opening
        ? "Opening…"
        : rendering
          ? "Rendering preview…"
          : document
            ? "Ready"
            : "No document";

  const mem = studioMemory();
  const memMiB = Math.round(mem.total() / (1024 * 1024));

  return (
    <footer
      className="flex h-8 flex-none items-center gap-3 overflow-x-auto border-t border-border bg-card px-3 font-mono text-[10.5px] whitespace-nowrap text-muted-foreground [scrollbar-width:none] sm:px-4 [&::-webkit-scrollbar]:hidden"
      data-testid="studio-status-bar"
      aria-label="Studio status"
    >
      <span data-testid="studio-status-dims">{plan ? `${plan.outputW} × ${plan.outputH} px` : "—"}</span>
      <span data-testid="studio-status-zoom">{zoomLabel}</span>
      <span className="max-w-[30%] truncate" data-testid="studio-status-tool">
        {activeTab === "home" ? "Home" : selectionName(selectedToolId)}
      </span>
      <span className="flex-1" aria-hidden />
      {jobProgress && (
        <ProgressRing
          percent={jobProgress.percent}
          label={jobProgress.label}
          onCancel={jobProgress.cancel ? () => jobProgress.cancel?.() : undefined}
        />
      )}
      <span className="text-foreground/80" data-testid="studio-status-processing">
        {state}
      </span>
      {document && (
        <span data-testid="studio-status-memory" title="The pixel budget this tab's editing session is using">
          {memMiB} MiB session
        </span>
      )}
      <span className="text-emerald-700 dark:text-emerald-400" data-testid="studio-status-upload" title="Files never leave your device">
        Uploaded to servers: 0 files
      </span>
    </footer>
  );
}
