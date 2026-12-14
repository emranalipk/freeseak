"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import {
  CATEGORY_LABEL,
  CATEGORY_SLUG,
  TOOLS,
  type CategoryId,
} from "@/lib/tools";
import { OPERATOR_EXPERIENCE, OPERATOR_NAME } from "@/lib/site";
import { SITE_VERSION } from "@/lib/version";
import { LogoSlot, Tagline, Wordmark } from "./logo";

const GROUPS: CategoryId[] = ["pdf", "image", "calc", "prod"];

/* v0.3: legal pages are real pages — required for ad-network approval
   and plain good practice for a public site.
   v0.4: + Guides link; the PDF column was gone with the PDF tools (Rule 1).
   v0.5: the PDF column is back — ten real tools.
   v1.2.0: + Contact — the AdSense-readiness contact page. */
const PAGES = [
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
  /* v1.16.04 (the master plan's retention loop): the request-a-tool
     door — the contact page with the subject preset */
  { href: "/contact?subject=request-a-tool", label: "Request a tool" },
  /* v1.7.0 (M0 decision 5-A): the anchors the main navigation retired stay
     reachable from the footer */
  { href: "/#why", label: "Why FreeSeak" },
  { href: "/#faq", label: "FAQ" },
  { href: "/guides", label: "Guides" },
  { href: "/punjab-registry-costs", label: "Punjab Registry Costs" },
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms" },
  { href: "/disclaimer", label: "Disclaimer" },
];

export function SiteFooter() {
  return (
    <footer className="mt-auto bg-band text-white">
      <div className="mx-auto grid w-full max-w-[1120px] grid-cols-1 gap-9 px-4 py-11 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.3fr_1fr_1fr_1fr_1fr]">
        <div>
          <div className="mb-3.5">
            <LogoSlot size={40} />
          </div>
          {/* the wordmark sits on the navy band in both themes, so its accent
              uses the band palette (v1.7.0: primary blue on navy was 2.24) */}
          <Wordmark className="text-white" accent="text-band-soft" />
          <div className="mt-1.5">
            <Tagline className="text-white/60" />
          </div>
          {/* v1.7.0: mint-bright — plain mint on the band measured 4.46, a
              hair under AA; the same hue lifted by one step passes (4.66) */}
          <span className="mt-4 inline-flex items-center gap-2 rounded-full border border-mint/45 px-3 py-1.5 text-[11.5px] font-semibold text-mint-bright">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Processed on your device
          </span>
          {/* deployed version — matches package.json (Rule 6) */}
          <p className="mt-2.5 text-[11px] font-semibold tracking-wide text-white/60">
            v{SITE_VERSION}
          </p>
        </div>

        {GROUPS.map((cat) => (
          <nav key={cat} aria-label={CATEGORY_LABEL[cat]}>
            {/* v1.1.0: the heading is now a link to the category landing
                page (/pdf-tools etc.) — a crawlable sitewide internal link
                to the new hub pages */}
            {/* v1.2.0: h2 not h4 — the footer columns follow the page's own
                h1/h2s, so an h4 here skipped heading levels on every page
                (PSI accessibility). Visual size is unchanged — it's
                class-driven, not level-driven. */}
            <h2 className="mb-3.5 font-display text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">
              <Link
                href={`/${CATEGORY_SLUG[cat]}`}
                className="transition-colors hover:text-white"
              >
                {CATEGORY_LABEL[cat]}
              </Link>
            </h2>
            <ul className="space-y-0.5">
              {TOOLS.filter((t) => t.category === cat).map((t) => (
                <li key={t.id}>
                  <Link
                    href={`/tools/${t.id}`}
                    className="rounded px-0 py-1 text-[13px] text-white/80 transition-colors hover:text-white"
                  >
                    {t.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex w-full max-w-[1120px] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-4 text-[12.5px] text-white/60 sm:px-6">
          {/* v0.4: operator credit — Bluefrog, not just the product */}
          <span>
            © 2026 {OPERATOR_NAME} — {OPERATOR_EXPERIENCE}
          </span>
          <span className="opacity-40">·</span>
          <span>Seek &amp; Done</span>
          <span className="opacity-40">·</span>
          <span>Every tool free, every file yours</span>
          <span className="ml-auto flex flex-wrap gap-3">
            {PAGES.map((p) => (
              <Link
                key={p.href}
                href={p.href}
                className="rounded px-0 transition-colors hover:text-white"
              >
                {p.label}
              </Link>
            ))}
          </span>
        </div>
      </div>
    </footer>
  );
}
