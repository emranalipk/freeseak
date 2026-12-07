import type { Metadata } from "next";
import { CategoryPage, type CategoryCopy } from "@/components/site/category-page";

/**
 * v1.1.0 — category landing page for the 11 PDF tools. External SEO
 * review: the catalogue had no crawlable "pdf tools" hub; this page is
 * it. Copy is written for the category, the listing is generated from
 * lib/tools, BreadcrumbList schema included, FAQPage JSON-LD absent
 * (deprecated rich result — visible FAQs only).
 */

const copy: CategoryCopy = {
  heading: "Free PDF Tools",
  intro:
    "Everything on this page runs on your own device: eleven PDF tools that edit, combine, take apart, shrink and clean up documents — with the file never leaving your browser. That matters more for PDFs than for any other format, because a PDF is rarely just a document: it is the contract, the bank statement, the medical report, the CV. FreeSeak processes all of it locally, so the most private place to work on a PDF turns out to be your browser tab.",
  detail:
    "Start with the flagship Edit PDF — real selectable text (Urdu in Nastaliq included), signatures, white-out, highlights, form filling and built-in OCR for scans — or jump to the classic single-job tools: Merge for combining files in order, Split for pulling pages out, Compress for email-friendly sizes with an exact target mode, and Organize for dragging pages into place visually. Every tool below is free, needs no account, and hands you the finished file directly.",
  whyPrivate:
    "Most online PDF tools upload your file to their server before a single feature runs — the merge, the compression, everything happens on somebody else's computer. FreeSeak ships the engine to you instead: the PDF work happens inside your browser's memory, the download is built locally, and once the page has loaded you can disconnect from the internet and keep working. Nothing is stored, nothing is queued, and no account ever exists.",
  faqs: [
    {
      q: "Are these PDF tools really free?",
      a: "Yes — all eleven, with no daily quota and no watermark on the results. They run on your device rather than a paid server, so there is no usage cost to pass on to you.",
    },
    {
      q: "Is it safe to open a confidential PDF here?",
      a: "That is the design goal: the file is read and processed inside your browser tab and is never uploaded to any server. For highly sensitive documents, load the page, switch off your Wi-Fi, and the tools keep working — you can watch the network tab and see nothing leave.",
    },
    {
      q: "Which tool should I use to fix a typo in a PDF?",
      a: "Edit PDF. It covers the wrong text with white-out and you type the replacement on top — the honest way to edit a format that has no word processor inside it.",
    },
    {
      q: "Do the tools work on a phone?",
      a: "Yes — the whole suite is built mobile-first. Bigger jobs simply take longer, because your phone's processor is doing the work a server would normally do.",
    },
  ],
};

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
  return <CategoryPage category="pdf" copy={copy} />;
}
