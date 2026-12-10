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
 */

export const metadata: Metadata = {
  title: "Free Image Tools — Compress, Resize, Enhance",
  description:
    "6 free image tools: compress to an exact 100 KB, resize to exact pixels, enhance blurry photos, convert JPG/PNG/WebP/AVIF, crop & straighten, generate favicons — nothing uploaded.",
  alternates: { canonical: "/image-tools" },
  openGraph: {
    title: "Free Image Tools — Compress, Resize & Enhance | FreeSeak",
    description:
      "Six free image tools that never upload your photos: compress, resize, enhance, convert, crop and generate favicons — all in your browser.",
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
    title: "Free Image Tools — Compress, Resize & Enhance | FreeSeak",
    description:
      "Six free image tools that never upload your photos — all in your browser.",
  },
};

export default function Page() {
  return <CategoryPage category="image" />;
}
