"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { searchAllTools } from "@/lib/search";
import { SEARCH_INDEX } from "@/lib/search-index";
import { CATEGORY_LABEL, type CategoryId } from "@/lib/tool-categories";
import { siteToolGate } from "@/lib/feature-gates";
import { GateBadge } from "./gate-badge";

/**
 * v0.9.1 — the numbered index: every tool in the catalogue, grouped by
 * category, numbered 01–N in registry order. Rows link to the real
 * /tools/<id> pages — the registry is the only source, so the count and
 * the links can never drift apart.
 *
 * v1.8.0 (M2): the index owns its filter field. The old hero command bar
 * lifted its query here through home-page; the reference hero replaced
 * the command bar with the self-contained hero search, so the filter
 * lives where it is used — labelled, keyboard reachable, with a clear
 * no-match state.
 */

const GROUPS: { id: CategoryId; label: string }[] = [
  { id: "pdf", label: "PDF Tools" },
  { id: "image", label: "Image Tools" },
  { id: "calc", label: "Calculators" },
  { id: "prod", label: "Productivity & Business" },
];

export function ToolIndex() {
  const [query, setQuery] = useState("");
  const trimmed = query.trim();

  const visible = useMemo(() => {
    if (!trimmed) return null; /* null = show everything */
    const { results } = searchAllTools(trimmed);
    return new Set(results.map((t) => t.id));
  }, [trimmed]);

  /* stable numbering in registry order, gaps just hide while filtering */
  const rows = SEARCH_INDEX.map((t, i) => ({
    tool: t,
    num: String(i + 1).padStart(2, "0"),
  }));

  const total = SEARCH_INDEX.length;
  const lastNum = String(total).padStart(2, "0");

  return (
    <section id="tools" className="scroll-mt-20 px-4 py-14 sm:px-6">
      <div className="mx-auto w-full max-w-[1120px]">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              <span className="mr-2.5 inline-block size-[9px] rounded-[3px] bg-mint align-middle" aria-hidden="true" />
              The catalogue
            </span>
            <h2 className="mt-3.5 font-display text-[clamp(30px,4.2vw,48px)] font-extrabold tracking-[-0.035em] text-navy dark:text-secondary-foreground">
              All {total} tools.
            </h2>
          </div>
          <span className="pb-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            <span className="text-primary">01–{lastNum}</span> · everything
            free · nothing uploaded
          </span>
        </div>

        <form
          className="mt-6 max-w-[560px]"
          onSubmit={(e) => e.preventDefault()}
          role="search"
        >
          <label
            htmlFor="index-filter"
            className="mb-1.5 block font-mono text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted-foreground"
          >
            Filter the catalogue
          </label>
          <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-sm focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <input
              id="index-filter"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. pdf, resize, qr…"
              autoComplete="off"
              className="min-w-0 flex-1 bg-transparent text-[14px] text-foreground outline-none placeholder:text-muted-foreground"
            />
          </div>
        </form>

        {visible !== null && visible.size === 0 ? (
          <p className="py-14 text-center font-mono text-[13px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
            No match for “<span className="text-primary">{trimmed}</span>” —
            try “pdf”, “image” or “qr”.
          </p>
        ) : (
          GROUPS.map((g) => {
            const groupRows = rows.filter(
              (r) => r.tool.category === g.id && (!visible || visible.has(r.tool.id)),
            );
            if (groupRows.length === 0) return null;
            return (
              <div key={g.id} className="mt-10 first:mt-9">
                <div className="flex items-baseline justify-between gap-4 border-t-2 border-navy pt-3.5 dark:border-navy-deep">
                  <h3 className="font-display text-[19px] font-extrabold tracking-[-0.02em] text-navy dark:text-secondary-foreground sm:text-[23px]">
                    {g.label}
                    <span className="ml-3 font-mono text-[11.5px] font-bold tracking-[0.08em] text-muted-foreground">
                      {groupRows[0].num}–{groupRows[groupRows.length - 1].num}
                    </span>
                  </h3>
                  <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                    {groupRows.length} tool{groupRows.length === 1 ? "" : "s"}
                  </span>
                </div>
                <div>
                  {groupRows.map(({ tool: t, num }) => {
                    /* v1.16.08 — the feature gates: a gated tool keeps its
                       row (numbered, honest badge) but the row is not a
                       link — the workshop notice waits on its own page */
                    const gate = siteToolGate(t.id);
                    const gated = gate === "soon";
                    const rowClass = gated
                      ? "-mx-3.5 grid grid-cols-[40px_minmax(0,1fr)_26px] items-center gap-3 rounded-xl border-b border-border px-3.5 py-4 opacity-80 sm:grid-cols-[58px_minmax(0,1fr)_auto_36px] sm:gap-4 sm:py-[17px]"
                      : "group -mx-3.5 grid grid-cols-[40px_minmax(0,1fr)_26px] items-center gap-3 rounded-xl border-b border-border px-3.5 py-4 transition-colors hover:bg-navy dark:hover:bg-secondary sm:grid-cols-[58px_minmax(0,1fr)_auto_36px] sm:gap-4 sm:py-[17px]";
                    const inner = (
                      <>
                        <span className={`font-mono text-[12px] font-bold tabular-nums ${gated ? "text-muted-foreground" : "text-muted-foreground group-hover:text-white/80 dark:group-hover:text-band-muted"}`}>
                          {num}
                        </span>
                        <span className="min-w-0">
                          <span className={`block font-display text-[17.5px] font-bold tracking-[-0.02em] text-navy dark:text-secondary-foreground sm:text-[21px] ${gated ? "" : "group-hover:text-white dark:group-hover:text-white"}`}>
                            {t.name}
                          </span>
                          <span className={`mt-1 block text-[12.5px] leading-snug ${gated ? "text-muted-foreground" : "text-muted-foreground group-hover:text-white/75 dark:group-hover:text-band-muted"}`}>
                            {t.tagline ?? t.short}
                          </span>
                        </span>
                        <span className={`hidden rounded-full border border-border px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.12em] sm:inline-block ${gated ? "text-muted-foreground" : "text-muted-foreground group-hover:border-white/40 group-hover:text-white/80 dark:group-hover:border-band-muted/45"}`}>
                          {CATEGORY_LABEL[t.category]}
                        </span>
                        {gated ? (
                          <GateBadge gate={gate} testId={`tool-index-gate-${t.id}`} />
                        ) : (
                          <ArrowRight
                            className="size-[18px] text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-mint"
                            aria-hidden="true"
                          />
                        )}
                      </>
                    );
                    return gated ? (
                      <div key={t.id} className={rowClass} data-gate={gate}>
                        {inner}
                      </div>
                    ) : (
                      <Link key={t.id} href={`/tools/${t.id}`} className={rowClass}>
                        {inner}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
