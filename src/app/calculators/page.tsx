import type { Metadata } from "next";
import { CategoryPage, type CategoryCopy } from "@/components/site/category-page";

/**
 * v1.1.0 — category landing page for the 3 calculators. The copy links
 * the /punjab-registry-costs guide, which is the content twin of the
 * Registry Estimator (SEO brief phase 2a pairing).
 */

const copy: CategoryCopy = {
  heading: "Free Calculators",
  intro:
    "Three calculators that answer the questions forms and paperwork actually ask. Percentage Calculator handles the three percent questions everyone meets — what is X% of Y, what percent is X of Y, and the change between two numbers. Age Calculator gives exact age in years, months and days, the format school admissions, visas and official forms demand. And the Punjab Registry Estimator, the site's specialist tool, estimates the full cost of registering a property transfer in Pakistan before you ever reach the sub-registrar.",
  detail:
    "The calculators are instant by design — no calculate button to hunt for, results update as you type — and every one of them runs entirely in your browser. The Registry Estimator goes furthest: it works bilingually in English and اردو, applies the legal special cases (gifts to legal heirs, filer vs non-filer FBR rates), and exports a branded estimate as PDF, image or print sheet. Rates always carry their effective date, and the fee-by-fee breakdown is explained on the Punjab Registry Costs guide.",
  whyPrivate:
    "A calculation says a lot about you: a property value, a date of birth, a salary change. These calculators never send a single digit anywhere — the numbers you type are processed in your browser and forgotten the moment you close the tab. There is no history sitting on a server, because there is no server in the maths.",
  faqs: [
    {
      q: "How exact is the Age Calculator?",
      a: "It computes age in years, months and days using real calendar month lengths, and handles leap-year birthdays the way official forms expect — February 29 falls back to February 28 in non-leap years.",
    },
    {
      q: "How accurate is the Punjab Registry Estimator?",
      a: "It applies the published 32-A challan rates and the FBR 236K/236C withholding exactly, with the effective date printed next to every result. It remains an estimate — the sub-registrar's counter is final — and every fee is explained on the Punjab Registry Costs page.",
    },
    {
      q: "Do I need an account to use the calculators?",
      a: "No — nothing to sign up for and nothing to log into. Your figures are processed locally on your device and nothing is stored anywhere.",
    },
  ],
};

export const metadata: Metadata = {
  title: "Free Calculators — Percentage, Age & Registry Costs",
  description:
    "3 free calculators: percentage of a number, increase/decrease; exact age in years, months and days; Punjab property registry fees with FBR 236K/236C — private, no sign-up.",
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
  return <CategoryPage category="calc" copy={copy} />;
}
