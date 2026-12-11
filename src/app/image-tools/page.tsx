import type { Metadata } from "next";
import { CategoryPage } from "@/components/site/category-page";

/**
 * v1.1.0 — category landing page for the image tools. The listing is
 * generated from lib/tools, BreadcrumbList schema included, FAQPage
 * JSON-LD absent (deprecated rich result — visible FAQs only).
 *
 * v1.8.0 (M3): the page copy moved verbatim into the catalogue group
 * record (CATEGORY_COPY in lib/tools) — this route now only carries its
 * metadata and renders the shared CategoryPage, which a future Studio
 * landing page will extend at this same address.
 *
 * v1.10.0 (Image Studio R1): that extension ships — the page is the
 * Image Studio (one catalogue label flip, decision R5), with the Enhance
 * workspace mounted on it. The ranking-safe <title> keeps its keyword
 * lead; the descriptions name the Studio.
 */

export const metadata: Metadata = {
  title: "Free Image Tools — Compress, Resize, Enhance",
  description:
    "The Image Studio: 6 free image tools — enhance, compress, resize and convert in one workspace, plus crop and favicons. Nothing ever uploaded.",
  alternates: { canonical: "/image-tools" },
  openGraph: {
    title: "Image Studio — 6 Free Image Tools | FreeSeak",
    description:
      "Six free image tools in the Image Studio — enhance, compress, resize and convert in one workspace; crop and favicons one click away. Nothing ever uploaded.",
    url: "/image-tools",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "FreeSeak image tools — free, private, in your browser",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Image Studio — 6 Free Image Tools | FreeSeak",
    description:
      "Six free image tools in the Image Studio — one workspace, zero uploads, your photos never leave the tab.",
  },
};

export default function Page() {
  return <CategoryPage category="image" />;
}
