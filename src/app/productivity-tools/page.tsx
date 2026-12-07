import type { Metadata } from "next";
import { CategoryPage, type CategoryCopy } from "@/components/site/category-page";

/**
 * v1.1.0 — category landing page for the 3 productivity tools (QR,
 * favicon pack, word counter). Same pattern as the other three.
 */

const copy: CategoryCopy = {
  heading: "Free Productivity Tools",
  intro:
    "The everyday workshop: a QR Code Generator that encodes links, Wi-Fi networks, contact cards and e-mail — with your logo in the middle and print-quality PNG or SVG output; a Favicon Generator that turns one logo into the complete modern icon pack — favicon.ico, SVG, maskable Android icons, Windows tiles, manifest and the HTML snippet; and a Word Counter that tracks words, characters, sentences and reading time live as you type.",
  detail:
    "These are the small jobs that always seem to need a dedicated website — and each of these tools replaces one. The QR codes are static, so they never expire and never depend on a tracking service that could shut down. The favicon pack is generated to current web standards and arrives as one zip, ready to drop into your site's root folder. The word counter is instant, and nothing you paste is ever saved anywhere.",
  whyPrivate:
    "A Wi-Fi password, a business contact, the draft you are counting — small things, but yours. Every tool in this category runs on your device: the QR code is drawn in your browser, the icons are rendered locally, the text is counted without ever leaving the page. No account, no cloud, no trace.",
  faqs: [
    {
      q: "Do the QR codes ever expire?",
      a: "Never. They are static codes — the content is encoded directly into the image, so a code you print today still works in ten years, with no redirect service that could disappear in between.",
    },
    {
      q: "What exactly is in the favicon pack?",
      a: "A real multi-size favicon.ico, ten PNGs including maskable Android icons, favicon.svg, browserconfig.xml with a Windows tile, a site.webmanifest with your brand colours, and a README with the exact HTML to paste into your page head.",
    },
    {
      q: "Can I use the QR codes commercially?",
      a: "Yes — they are yours. Menus, business cards, packaging, posters: no restrictions, no watermark and no expiry, because the code itself carries the data.",
    },
  ],
};

export const metadata: Metadata = {
  title: "Free Productivity Tools — QR, Favicons, Word Count",
  description:
    "3 free productivity tools: QR codes for links, Wi-Fi & contacts with logo support; a complete favicon pack from one image; a live word counter — nothing uploaded.",
  alternates: { canonical: "/productivity-tools" },
  openGraph: {
    title: "Free Productivity Tools — QR, Favicons & More | FreeSeak",
    description:
      "QR codes that never expire, a complete favicon pack from one logo, a live word counter — free, private, in your browser.",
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
    title: "Free Productivity Tools — QR, Favicons & More | FreeSeak",
    description:
      "QR codes that never expire, a complete favicon pack, a live word counter — free, private, in your browser.",
  },
};

export default function Page() {
  return <CategoryPage category="prod" copy={copy} />;
}
