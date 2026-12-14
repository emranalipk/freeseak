"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { searchTools } from "@/lib/search";
import { CATEGORY_LABEL } from "@/lib/tool-categories";
import { ToolIcon } from "./tool-icon";

/**
 * v1.8.0 (M2) — the hero search: one input over the real catalogue.
 *
 * The form degrades to a plain GET to /tools (works without JS and keeps
 * the action crawlable); with JS it also shows an instant dropdown of
 * matching tools — ordinary anchors to the real /tools/<id> pages —
 * with keyboard navigation and a clear no-match state. "/" focuses it
 * on the homepage (the command palette owns "/" everywhere else).
 */

const SUGGESTIONS = ["merge two pdfs", "compress a photo", "make a qr code"];

export function HeroSearch() {
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const trimmed = query.trim();
  const { results, close } = searchTools(trimmed);
  const showResults = open && trimmed.length > 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (e.key === "/" && !typing) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* close on outside click */
  useEffect(() => {
    if (!showResults) return;
    const onClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [showResults]);

  const goIndex = () => {
    setOpen(false);
    router.push(trimmed ? `/tools?q=${encodeURIComponent(trimmed)}` : "/tools");
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!showResults || results.length === 0) {
      if (e.key === "Enter") goIndex();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, -1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (active >= 0) {
        const href = `/tools/${results[active].id}`;
        setOpen(false);
        router.push(href);
      } else {
        goIndex();
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapRef} className="relative mx-auto w-full max-w-[560px]">
      {/* no-JS fallback: a plain GET form to the tools index */}
      <form action="/tools" method="get" role="search" onSubmit={(e) => { e.preventDefault(); goIndex(); }}>
        <label htmlFor="hero-search" className="sr-only">
          Search the tools — try “merge pdf” or “compress image”
        </label>
        <div className="flex items-center gap-2 rounded-2xl border border-border bg-card p-2 shadow-md focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25">
          <input
            id="hero-search"
            ref={inputRef}
            name="q"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder={SUGGESTIONS[0]}
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent px-3 py-2 text-[15px] text-foreground outline-none placeholder:text-muted-foreground"
          />
          <button
            type="submit"
            className="shrink-0 rounded-xl bg-primary px-4 py-2.5 text-[13.5px] font-bold text-primary-foreground transition-colors hover:bg-navy-hover sm:px-5"
          >
            Search
          </button>
        </div>
      </form>

      {showResults && (
        <div
          id="hero-search-results"
          role="listbox"
          aria-label="Matching tools"
          className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-border bg-card p-1.5 shadow-xl"
        >
          {results.length === 0 ? (
            <p className="px-3.5 py-3 text-[13px] text-muted-foreground">
              No match for “{trimmed}” — try “pdf”, “image” or “qr”.
            </p>
          ) : (
            <>
              {!close && (
                <p className="px-3 pb-1 pt-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  {results.length} matching tool{results.length === 1 ? "" : "s"}
                </p>
              )}
              {results.map((t, i) => (
                <a
                  key={t.id}
                  href={`/tools/${t.id}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${
                    i === active ? "bg-secondary" : ""
                  }`}
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary">
                    <ToolIcon icon={t.icon} className="size-[18px] text-primary" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-bold text-foreground">
                      {t.name}
                    </span>
                    <span className="block truncate text-[12px] text-muted-foreground">
                      {CATEGORY_LABEL[t.category]}
                    </span>
                  </span>
                </a>
              ))}
              <button
                type="button"
                onClick={goIndex}
                className="mt-1 w-full rounded-xl px-3 py-2.5 text-left text-[13px] font-bold text-primary hover:bg-secondary"
              >
                See all matching tools →
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
