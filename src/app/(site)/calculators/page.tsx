import type { Metadata } from "next";
import { CategoryPage } from "@/components/site/category-page";

/**
 * v1.1.0 — category landing page for the calculators. The listing is
 * generated from lib/tools, BreadcrumbList schema included, FAQPage
 * JSON-LD absent (deprecated rich result — visible FAQs only).
 *
 * v1.8.0 (M3): the page copy moved verbatim into the catalogue group
 * record (CATEGORY_COPY in lib/tools) — this route now only carries its
 * metadata and renders the shared CategoryPage, which a future Studio
 * landing page will extend at this same address.
 */

export const metadata: Metadata = {
  title: "Free Calculators — Percentage, Age & Registry",
  description:
    "5 free calculators: the everyday pop-out calculator, percentages, exact age in years, months and days, marla/kanal land units, and the Punjab registry cost estimator with FBR rates — private, no sign-up.",
  alternates: { canonical: "/calculators" },
  openGraph: {
    title: "Free Calculators — Percentage, Age & Registry Costs | FreeSeak",
    description:
      "Percentage, exact age and the Punjab Registry Estimator — free calculators that never send your numbers anywhere.",
    url: "/calculators",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "FreeSeak calculators — free, private, in your browser",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Free Calculators — Percentage, Age & Registry | FreeSeak",
    description:
      "Percentage, exact age and Punjab registry costs — free calculators that never send your numbers anywhere.",
  },
};

export default function Page() {
  return <CategoryPage category="calc" />;
}
