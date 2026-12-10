"use client";

import { useEffect, useRef, useState } from "react";
import { searchAllTools } from "@/lib/search";
import { OPERATOR_NAME, OPERATOR_EXPERIENCE } from "@/lib/site";

/**
 * v0.9.1 — the Workbench hero: the brand promise as a headline, the
 * live network counter as proof, and the command bar that filters the
 * index below (the query lives in home-page and is shared with it).
 */

const PLACEHOLDERS = [
  "merge two pdfs",
  "compress a photo for email",
  "sign a pdf",
  "pull text from a scan",
  "make a qr code",
  "what % is 30 of 120",
  "shrink a pdf for email",
];

/* request types that actually move bytes to a server */
const DATA_TYPES = ["fetch", "xmlhttprequest", "beacon"];

/* hosts excluded from the counter: page-view analytics/ads beacons.
   v1.1.0: this exclusion is now DISCLOSED in the hero copy above — the
   counter measures requests that could carry visitor data, and the copy
   says so (GA4 went live on launch day; the old "requests to any other
   server … stays 0" line read as if nothing at all left the page). */
const EXEMPT_HOST_SUFFIXES = [
  "cloudflareinsights.com",
  "google-analytics.com",
  "analytics.google.com",
  "doubleclick.net",
  "googlesyndication.com",
];

function isForeignRequest(url: URL): boolean {
  if (url.origin === location.origin) return false;
  return !EXEMPT_HOST_SUFFIXES.some(
    (suffix) => url.hostname === suffix || url.hostname.endsWith("." + suffix),
  );
}

export function WorkbenchHero({
  query,
  onQuery,
}: {
  query: string;
  onQuery: (_q: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [ph, setPh] = useState(0);
  const [net, setNet] = useState(0);

  /* rotate the placeholder while the bar is empty */
  useEffect(() => {
    if (query) return;
    const t = setInterval(
      () => setPh((p) => (p + 1) % PLACEHOLDERS.length),
      2600,
    );
    return () => clearInterval(t);
  }, [query]);

  /* "/" focuses, Escape clears, Enter jumps to the index */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const typing =
        tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (e.key === "/" && !typing) {
        e.preventDefault();
        inputRef.current?.focus();
      }
      if (e.key === "Escape" && document.activeElement === inputRef.current) {
        if (query) onQuery("");
        else inputRef.current?.blur();
      }
      if (e.key === "Enter" && document.activeElement === inputRef.current) {
        document.getElementById("tools")?.scrollIntoView({ behavior: "smooth" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [query, onQuery]);

  /* the honest proof: this site sends nothing that could carry your data
     to any other server. Same-origin asset/prefetch fetches are just the
     page loading; analytics pageviews are the declared exception (see the
     hero copy and the exempt list above) — what could betray you is a
     request that leaves freeseak with your data, so that is what we
     count, live, in front of the visitor. */
  useEffect(() => {
    const count = () =>
      (
        performance.getEntriesByType("resource") as PerformanceResourceTiming[]
      ).filter(
        (r) =>
          DATA_TYPES.includes(r.initiatorType) && isForeignRequest(new URL(r.name, location.origin)),
      ).length;
    const base = count();
    const t = setInterval(() => setNet(Math.max(0, count() - base)), 500);
    return () => clearInterval(t);
  }, []);

  const trimmed = query.trim();
  const { results, close } = searchAllTools(trimmed);

  return (
    <section className="px-4 pt-14 sm:px-6 sm:pt-20 lg:pt-24">
      <div className="mx-auto w-full max-w-[1120px]">
        <span className="inline-flex items-center gap-2.5 rounded-full border border-primary/25 bg-secondary px-4 py-1.5 font-mono text-[11.5px] font-bold uppercase tracking-[0.14em] text-secondary-foreground">
          <span
            className="size-2 animate-pulse rounded-full bg-mint"
            aria-hidden="true"
          />
          Free tools · runs on your device · nothing uploaded
        </span>

        <h1 className="mt-6 max-w-[24ch] font-display text-[clamp(36px,6.2vw,72px)] font-extrabold leading-[1.06] tracking-[-0.04em] text-navy dark:text-secondary-foreground">
          Free online tools for PDF, images &amp; everyday tasks.
          <br />
          Your file{" "}
          <span className="border-b-[5px] border-mint pb-1 text-primary dark:text-primary-soft">
            never leaves this tab.
          </span>
        </h1>

        <p className="mt-6 max-w-[56ch] text-[15.5px] leading-relaxed text-muted-foreground sm:text-[17px]">
          Open a tool — FreeSeak is a growing set of free PDF, image and quick
          utilities that run entirely in your browser: edit, merge, compress,
          convert, calculate.{" "}
          <strong className="font-semibold text-foreground">
            No uploads, no accounts, no watermarks — and no artificial size
            limits either: your own device sets the ceiling.
          </strong>{" "}
          Once a tool has loaded, you can even go offline and keep working.
          Built by {OPERATOR_NAME} — {OPERATOR_EXPERIENCE}.
        </p>

        {/* live measurement, not a marketing line. v1.1.0: the wording now
            says exactly what is counted — data-carrying requests to other
            servers — and discloses the page-view analytics exception, which
            GA4 made necessary (the counter has excluded analytics beacons
            by design since v0.11.0; the copy finally admits it). */}
        <p
          role="status"
          className="mt-6 inline-flex max-w-[640px] items-start gap-2.5 rounded-xl border border-border bg-card px-4 py-2.5 font-mono text-[12px] leading-relaxed text-muted-foreground sm:text-[12.5px]"
        >
          <span
            className={`text-[15px] font-extrabold sm:text-[17px] ${
              net
                ? "text-red-500 dark:text-red-400"
                : "text-mint-deep dark:text-mint"
            }`}
          >
            {net}
          </span>
          <span>
            requests to any other server that could carry your data, since
            this page loaded — measured live, stays 0. Anonymous page-view
            analytics don’t count toward this and never include your files,
            text or calculations (privacy policy §3).
          </span>
        </p>

        {/* command bar */}
        <div className="mt-9 max-w-[880px] sm:mt-11">
          <div className="flex items-center gap-4 rounded-2xl border-2 border-border bg-card px-4 py-3.5 transition-colors focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15 sm:px-5 sm:py-4">
            <span
              className="font-mono text-[20px] font-extrabold text-primary sm:text-[22px]"
              aria-hidden="true"
            >
              /
            </span>
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              type="text"
              placeholder={PLACEHOLDERS[ph]}
              aria-label="Search the tool index"
              className="min-w-0 flex-1 border-0 bg-transparent text-[16px] font-semibold tracking-tight text-foreground outline-none placeholder:font-medium placeholder:text-muted-foreground/50 sm:text-[22px]"
            />
            <span className="hidden shrink-0 rounded-md border border-border bg-muted px-2.5 py-1.5 font-mono text-[11px] font-bold text-muted-foreground sm:inline-block">
              PRESS /
            </span>
          </div>
          <p
            aria-live="polite"
            className="mt-3 min-h-[18px] font-mono text-[11.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground"
          >
            {trimmed && results.length > 0 && (
              <>
                <span className="text-primary">{results.length}</span> tool
                {results.length === 1 ? "" : "s"} match — Enter to jump
              </>
            )}
            {trimmed && results.length === 0 && close && (
              <>no exact match — showing the closest tools</>
            )}
            {trimmed && results.length === 0 && !close && (
              <>no match — try “pdf”, “image” or “qr”</>
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
