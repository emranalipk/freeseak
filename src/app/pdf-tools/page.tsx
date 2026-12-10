import type { Metadata } from "next";
import { CategoryPage } from "@/components/site/category-page";

/**
 * v1.1.0 — category landing page for the 11 PDF tools. External SEO
 * review: the catalogue had no crawlable "pdf tools" hub; this page is
 * it. Copy is written for the category, the listing is generated from
 * lib/tools, BreadcrumbList schema included, FAQPage JSON-LD absent
 * (deprecated rich result — visible FAQs only).
 *
 * v1.8.0 (M3): the page copy moved verbatim into the catalogue group
 * record (CATEGORY_COPY in lib/tools) — this route now only carries its
 * metadata and renders the shared CategoryPage, which a future Studio
 * landing page will extend at this same address.
 */

export const metadata: Metadata = {
  title: "Free PDF Tools — Edit, Merge, Split, Compress",
  description:
    "All 11 FreeSeak PDF tools: edit, merge, split, compress, watermark, number pages, organize, extract text and metadata — free, no sign-up, nothing uploaded.",
  alternates: { canonical: "/pdf-tools" },
  openGraph: {
    title: "Free PDF Tools — Edit, Merge, Split & Compress | FreeSeak",
    description:
      "Eleven free PDF tools that never upload your file: edit, merge, split, compress, watermark, organize and more — all in your browser.",
    url: "/pdf-tools",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "FreeSeak PDF tools — free, private, in your browser",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Free PDF Tools — Edit, Merge, Split & Compress | FreeSeak",
    description:
      "Eleven free PDF tools that never upload your file — all in your browser.",
  },
};

export default function Page() {
  return <CategoryPage category="pdf" />;
}
