"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SEARCH_INDEX } from "@/lib/search-index";
import { CATEGORIES, type CategoryId } from "@/lib/tool-categories";
import { searchAllTools } from "@/lib/search";
import { ToolIcon } from "./tool-icon";

/* v0.2: every card links to the tool's own page.
   v0.3: hideHeading — the /tools index page carries its own h1.
   v0.4: the catalogue holds only live tools, so the coming-soon button
   branch is gone (Rule 1).
   v1.8.0 (M2): the grid reads ?q= from the address on mount — the
   homepage hero search hands its query off to /tools?q=…, so arriving
   from search lands on the matching subset (client-side read: the site
   is a static export). */
const CARD_CLASS =
  "group flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-navy hover:shadow-md dark:hover:border-navy-hover sm:p-4.5";

export function ToolGrid({ hideHeading = false }: { hideHeading?: boolean }) {
  const [cat, setCat] = useState<CategoryId | "all">("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (!q) return;
    /* applied in a task, not synchronously in the effect body — the same
       pattern recent-tools.tsx uses for its initial localStorage read */
    const t = setTimeout(() => setQuery(q), 0);
    return () => clearTimeout(t);
  }, []);

  const matched = query.trim() ? searchAllTools(query.trim()) : null;
  const matchedIds = matched
    ? new Set(matched.results.map((t) => t.id))
    : null;

  const visible = SEARCH_INDEX.filter(
    (t) =>
      (cat === "all" || t.category === cat) &&
      (!matchedIds || matchedIds.has(t.id)),
  );

  const countFor = (id: CategoryId | "all") =>
    id === "all" ? SEARCH_INDEX.length : SEARCH_INDEX.filter((t) => t.category === id).length;

  return (
    <section id="tools" className="scroll-mt-20 px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-[1120px]">
        {!hideHeading && (
          <div className="mb-4 flex flex-wrap items-end gap-3.5">
            <h2 className="font-display text-[21px] font-extrabold tracking-tight text-navy dark:text-secondary-foreground">
              All free tools
            </h2>
            <span className="pb-0.5 text-[12.5px] font-semibold text-muted-foreground">
              {SEARCH_INDEX.length} tools · all free
            </span>
          </div>
        )}

        <div className="mb-4.5 flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCat(c.id)}
              aria-pressed={cat === c.id}
              className={`rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
                cat === c.id
                  ? "border-navy bg-navy text-white dark:border-navy-deep dark:bg-navy-deep"
                  : "border-border bg-card text-muted-foreground hover:border-primary hover:text-primary"
              }`}
            >
              {c.label}
              {/* v1.7.0: the count keeps full muted-foreground — the 60%
                  opacity measured 2.37 on the card (M1 accessibility pass) */}
              <span className="ml-1">{countFor(c.id)}</span>
            </button>
          ))}
        </div>

        {query.trim() && matchedIds && (
          <p className="mb-4 text-[13px] text-muted-foreground">
            {matchedIds.size > 0
              ? `Showing ${visible.length} ${
                  visible.length === 1 ? "tool" : "tools"
                } matching “${query.trim()}”.`
              : `No tool matches “${query.trim()}” — try “pdf”, “image” or “qr”, or browse the categories above.`}
          </p>
        )}

        {visible.length === 0 ? null : (
          <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3 lg:grid-cols-4">
            {visible.map((t) => (
              <Link key={t.id} href={`/tools/${t.id}`} className={CARD_CLASS}>
                <span className="flex size-[42px] items-center justify-center rounded-xl bg-secondary">
                  <ToolIcon icon={t.icon} className="size-[22px] text-primary" />
                </span>
                <span className="flex flex-col gap-1">
                  <span className="font-display text-[15px] font-bold text-foreground">
                    {t.name}
                  </span>
                  <span className="text-[12.5px] leading-snug text-muted-foreground">
                    {t.short}
                  </span>
                </span>
                <span className="mt-auto inline-flex translate-x-[-4px] items-center gap-1.5 text-[12px] font-bold text-primary opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100">
                  Open tool
                  <ArrowRight className="size-3" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
