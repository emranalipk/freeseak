import type { Metadata } from "next";
import { HomePage } from "@/components/site/home-page";
import { TOOLS } from "@/lib/tools";
import { OPERATOR_NAME, SITE_NAME, SITE_URL } from "@/lib/site";

/* v0.4: the homepage targets the head keyword directly. No SearchAction
   on purpose — the site has no /search results URL, and structured data
   must never point at a page that does not exist.

   v1.1.0: title and description rewritten around the search categories
   (PDF / image / calculators) after an external SEO review — the old
   "Free Private Online Tools" title named the brand promise but none of
   the things people actually type.

   v1.8.0 (M2): the tool count in the description is computed from the
   catalogue instead of written by hand — the M0 audit caught the page
   claiming "22 tools" when the catalogue had grown to 23, and a hand-written
   count can only go stale again. The SEO preflight now guards this. */
export const metadata: Metadata = {
  /* absolute: the root page shares its segment with the layout, so the
     "%s | FreeSeak" template does not apply here — carry the suffix */
  title: {
    absolute: "Free Online PDF & Image Tools, Calculators | FreeSeak",
  },
  description: `Use ${TOOLS.length} free online tools to edit PDFs, compress images, create QR codes and calculate everyday tasks. No sign-up — files processed privately in your browser.`,
  alternates: { canonical: "/" },
};

/* v0.3: site-wide structured data — WebSite + Organization in one graph.
   v0.4: the Organization is the operator (Bluefrog), not the site name. */
const siteJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      name: SITE_NAME,
      url: SITE_URL,
      description:
        "Free online tools that run in your browser. No sign-up, no uploads.",
    },
    {
      "@type": "Organization",
      name: OPERATOR_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/logo-mark.svg`,
      description: `${OPERATOR_NAME} is a software company with 10+ years of experience, behind ${SITE_NAME} — privacy-first online tools.`,
    },
  ],
};

/* v1.0.3: the FAQPage JSON-LD was removed — Google deprecated FAQ rich
   results on 2026-05-07 (developers.google.com/search/updates) and the SEO
   brief forbids FAQPage markup project-wide. The visible FAQ accordion
   (rendered in HomePage from components/site/faq.tsx) stays: the answers
   remain fully crawlable as ordinary HTML, which is what still counts. */

export default function Page() {
  return (
    <>
      <HomePage />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(siteJsonLd) }}
      />
    </>
  );
}
