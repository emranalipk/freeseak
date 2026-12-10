import type { Metadata } from "next";
import { HomePage } from "@/components/site/home-page";

/**
 * v1.9.0 (Priority 8) — the Pakistan homepage variant.
 *
 * This route builds the Pakistan-flavoured homepage into /pk (the static file pk.html) at
 * export time. It is normally reached WITHOUT this address: the edge worker
 * (src/worker.ts) serves this HTML at "/" to visitors whose connection is
 * in Pakistan (CF country) or who chose the Pakistan homepage — the URL
 * stays "/" for them, so there is no redirect, no extra hop and the
 * canonical homepage address never forks.
 *
 * SEO guardrails, all deliberate:
 *   - robots: noindex — this variant must never take the homepage's place
 *     in an index. It is not in the sitemap, and search-engine crawlers
 *     are served the global homepage by the worker.
 *   - no canonical tag: the canonical homepage is "/" (already declared
 *     there); a canonical on a noindex page would only mix signals.
 *   - the page remains reachable at /pk for anyone who wants it directly
 *     (that is also the no-JavaScript way in), and the in-page region
 *     control is the persistent way to switch.
 */
export const metadata: Metadata = {
  title: {
    absolute: "Free Online PDF & Image Tools, Calculators | FreeSeak",
  },
  description:
    "Free online tools that run in your browser — including the Punjab Registry Estimator for property transfer costs in Pakistan. No sign-up — files processed privately in your browser.",
  robots: { index: false, follow: true },
};

export default function Page() {
  return <HomePage region="pk" />;
}
