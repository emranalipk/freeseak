import type { Metadata } from "next";
import { CategoryPage } from "@/components/site/category-page";
import { ImageToolsQueryMap } from "@/components/site/image-tools-query-map";

/**
 * v1.16.12 — the image-tools category page. The address is unchanged
 * (URLs never change): what rendered here as the full-viewport studio
 * workspace is now an ordinary category listing — the eleven image
 * tools, each on its own /tools/<id> page — inside the normal site
 * layout, with the same canonical. Old deep links that carry
 * ?tool=<id>&preset=… are forwarded to the tool's own page with their
 * preset parameters preserved (the client-side mapper below); the page
 * itself stays a normal 200 listing for people and crawlers alike.
 */

export const metadata: Metadata = {
  title: "Image Tools — Compress, Resize, Enhance & More",
  description:
    "All 11 FreeSeak image tools, each on its own page: compress to an exact KB target, resize, enhance, convert, crop, favicons, curves, retouch, privacy redaction, passport photos and batch — free, no sign-up, nothing uploaded.",
  alternates: { canonical: "/image-tools" },
  openGraph: {
    title: "Image Tools — Edit Photos Online, No Upload | FreeSeak",
    description:
      "Eleven free image tools, each on its own page: enhance, curves & levels, retouch, privacy redaction, crop, resize, compress, convert, favicons, passport photos and batch — all on your device.",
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
    title: "Image Tools — Edit Photos Online, No Upload | FreeSeak",
    description:
      "Eleven free image tools, each on its own page, zero uploads — your photos never leave the tab.",
  },
};

export default function Page() {
  return (
    <>
      <ImageToolsQueryMap />
      <CategoryPage category="image" />
    </>
  );
}
