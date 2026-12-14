"use client";

/**
 * FreeSeak Image Studio — the contextual Tool Help section (v1.16.02,
 * the HELP.docx specification §6).
 *
 * The right panel's “Help & explanation”: the selected tool's own
 * guidance, below its controls — never above them, never replacing
 * them, and never resetting the tool or its settings (the
 * specification's §6.4 rule: opening Help must not disturb the work).
 *
 * The two depths (§9.2): the simple path shows what the tool does and
 * the numbered how-to; the settings table — every control explained —
 * sits behind “Show technical details” unless the guidance level is
 * Advanced. Related tools are clickable chips (navigation, not
 * duplication), related tutorials start the tour runner, and the full
 * documentation is one click into the Help Center.
 */

import { useState } from "react";
import { BookOpen, ChevronDown, ChevronRight, Play } from "lucide-react";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { tourById } from "@/lib/help/help-registry";
import { IMAGE_STUDIO_HELP, imageToolTitle } from "@/image-studio/help";

export function ToolHelpSection({ toolId }: { toolId: string }) {
  const guidanceLevel = useStudioDoc((s) => s.guidanceLevel);
  const openHelpCenter = useStudioDoc((s) => s.openHelpCenter);
  const selectTool = useStudioDoc((s) => s.selectTool);
  const startTour = useStudioDoc((s) => s.startTour);
  const [expanded, setExpanded] = useState(guidanceLevel === "beginner");
  const [showTechnical, setShowTechnical] = useState(guidanceLevel === "advanced");

  const record = IMAGE_STUDIO_HELP.toolHelp.find((t) => t.toolId === toolId);
  if (!record) return null;

  return (
    <section
      className="mt-4 border-t border-border pt-3"
      data-testid="studio-tool-help"
      aria-label={`${imageToolTitle(toolId)} help`}
    >
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-2 rounded-lg px-1 py-1 text-left transition hover:bg-secondary"
        data-testid="studio-tool-help-toggle"
      >
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
          <BookOpen className="size-3.5 text-primary" aria-hidden />
          Help & explanation
        </span>
        {expanded ? <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden /> : <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />}
      </button>

      {expanded && (
        <div className="mt-2 flex flex-col gap-2.5 px-1">
          <p className="text-[12px] leading-relaxed text-foreground/90">{record.simple.what}</p>
          <ol className="flex list-none flex-col gap-1">
            {record.simple.howToUse.map((s, i) => (
              <li key={i} className="flex gap-2 text-[11.5px] leading-relaxed text-muted-foreground">
                <span className="grid size-4 shrink-0 place-items-center rounded-full bg-secondary font-mono text-[9px] font-bold text-primary" aria-hidden>
                  {i + 1}
                </span>
                <span className="min-w-0">{s}</span>
              </li>
            ))}
          </ol>

          {record.mistakes.length > 0 && (
            <p className="rounded-[10px] border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] leading-relaxed text-foreground">
              <b>Watch out:</b> {record.mistakes[0]}
            </p>
          )}

          <div>
            <button
              type="button"
              onClick={() => setShowTechnical(!showTechnical)}
              aria-expanded={showTechnical}
              className="text-[11px] font-semibold text-primary underline-offset-2 hover:underline"
            >
              {showTechnical ? "Hide what every setting means" : `What every setting means (${record.technical.settings.length})`}
            </button>
            {showTechnical && (
              <dl className="mt-1.5 flex flex-col gap-1">
                {record.technical.settings.map((s) => (
                  <div key={s.name} className="rounded-[10px] border border-border bg-secondary/50 px-2.5 py-1.5">
                    <dt className="text-[11px] font-semibold text-foreground">{s.name}</dt>
                    <dd className="mt-0.5 text-[10.5px] leading-relaxed text-muted-foreground">{s.meaning}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          {record.tips.length > 0 && (
            <p className="rounded-[10px] border border-primary/30 bg-secondary px-2.5 py-1.5 text-[11px] leading-relaxed text-foreground">
              <b>Tip:</b> {record.tips[0]}
            </p>
          )}

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => openHelpCenter(`tool:${toolId}`)}
              className="rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-semibold text-foreground/85 transition hover:border-primary/40"
              data-testid="studio-tool-help-more"
            >
              Full documentation
            </button>
            {record.relatedTools.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => selectTool(id)}
                title={`Select ${imageToolTitle(id)}`}
                className="rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-semibold text-foreground/85 transition hover:border-primary/40"
              >
                {imageToolTitle(id)}
              </button>
            ))}
            {record.relatedTutorials
              .map((id) => tourById(IMAGE_STUDIO_HELP, id))
              .filter((t): t is NonNullable<typeof t> => Boolean(t))
              .slice(0, 2)
              .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => startTour(t.id)}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-semibold text-foreground/85 transition hover:border-primary/40"
                >
                  <Play className="size-3 text-primary" aria-hidden />
                  {t.title}
                </button>
              ))}
          </div>
        </div>
      )}
    </section>
  );
}
