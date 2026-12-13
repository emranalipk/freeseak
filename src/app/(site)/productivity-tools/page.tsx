import type { Metadata } from "next";
import { CategoryPage } from "@/components/site/category-page";

/**
 * v1.1.0 — category landing page for the productivity tools. The listing
 * is generated from lib/tools, BreadcrumbList schema included, FAQPage
 * JSON-LD absent (deprecated rich result — visible FAQs only).
 *
 * v1.8.0 (M3): the page copy moved verbatim into the catalogue group
 * record (CATEGORY_COPY in lib/tools) — this route now only carries its
 * metadata and renders the shared CategoryPage, which a future Studio
 * landing page will extend at this same address. This page also carried
 * the accessibility engine's link-in-text-block finding (five links in
 * running text) — the prose-links rule fixes it.
 */

export const metadata: Metadata = {
  title: "Free Productivity Tools — QR Codes & More",
  description:
    "3 free productivity tools: a QR code generator with logo support and batch zip, a QR scanner that shows what a code hides before you open it, and a live word counter — nothing uploaded.",
  alternates: { canonical: "/productivity-tools" },
  openGraph: {
    title: "Free Productivity Tools — QR Codes, Scanner & More | FreeSeak",
    description:
      "QR codes that never expire, a scanner that reveals what a code hides before you open it, a live word counter — free, private, in your browser.",
    url: "/productivity-tools",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "FreeSeak productivity tools — free, private, in your browser",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Free Productivity Tools — QR Codes, Scanner & More | FreeSeak",
    description:
      "QR codes that never expire, a scanner that reveals what a code hides, a live word counter — free, private, in your browser.",
  },
};

export default function Page() {
  return <CategoryPage category="prod" />;
}
