"use client";

/**
 * FreeSeak — the Help & Guidance framework: the content block renderer
 * (v1.16.02, the HELP.docx specification §14.3).
 *
 * One renderer for every studio's content: headings, paragraphs,
 * numbered instructions, bullet lists, warning notes, tips, shortcut
 * tables and (ready for future content) images. Structured blocks, not
 * HTML strings — the same property that makes the content localizable
 * later makes it safe and consistent now.
 */

import { AlertTriangle, Lightbulb } from "lucide-react";
import type { HelpBlock } from "@/lib/help/help-types";

export function HelpBlocks({ blocks, onOpenArticle }: { blocks: HelpBlock[]; onOpenArticle?: (_articleId: string) => void }) {
  return (
    <div className="flex flex-col gap-3">
      {blocks.map((b, i) => (
        <HelpBlockView key={i} block={b} onOpenArticle={onOpenArticle} />
      ))}
    </div>
  );
}

function HelpBlockView({ block, onOpenArticle }: { block: HelpBlock; onOpenArticle?: (_articleId: string) => void }) {
  switch (block.kind) {
    case "h":
      return (
        <h4 className="mt-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
          {block.text}
        </h4>
      );
    case "p":
      return <p className="text-[12.5px] leading-relaxed text-foreground/90">{block.text}</p>;
    case "steps":
      return (
        <ol className="ml-0 flex list-none flex-col gap-1.5">
          {block.items.map((item, i) => (
            <li key={i} className="flex gap-2 text-[12.5px] leading-relaxed text-foreground/90">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-secondary font-mono text-[10px] font-bold text-primary" aria-hidden>
                {i + 1}
              </span>
              <span className="min-w-0">{item}</span>
            </li>
          ))}
        </ol>
      );
    case "list":
      return (
        <ul className="ml-0 flex list-none flex-col gap-1.5">
          {block.items.map((item, i) => (
            <li key={i} className="flex gap-2 text-[12.5px] leading-relaxed text-foreground/90">
              <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary/70" aria-hidden />
              <span className="min-w-0">{item}</span>
            </li>
          ))}
        </ul>
      );
    case "warning":
      return (
        <p className="flex gap-2 rounded-[11px] border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[12px] leading-relaxed text-foreground">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
          <span>{block.text}</span>
        </p>
      );
    case "tip":
      return (
        <p className="flex gap-2 rounded-[11px] border border-primary/30 bg-secondary px-3 py-2 text-[12px] leading-relaxed text-foreground">
          <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
          <span>{block.text}</span>
        </p>
      );
    case "keys":
      return (
        <dl className="flex flex-col gap-1">
          {block.keys.map(([action, keys]) => (
            <div key={action} className="flex items-baseline justify-between gap-3">
              <dt className="text-[12.5px] font-semibold text-foreground">{action}</dt>
              <dd className="shrink-0 rounded-md border border-border bg-secondary px-2 py-0.5 font-mono text-[10.5px] font-bold text-foreground">
                {keys}
              </dd>
            </div>
          ))}
        </dl>
      );
    case "image":
      return (
        /* ready for future screenshots and illustrations — nothing ships
           a placeholder today, the block simply renders when content uses it */
        <img src={block.src} alt={block.alt} className="max-w-full rounded-[11px] border border-border" loading="lazy" />
      );
  }
  void onOpenArticle;
  return null;
}
