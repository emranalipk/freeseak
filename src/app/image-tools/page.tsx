import type { Metadata } from "next";
import { StudioPage } from "@/components/image-studio/studio-page";

/**
 * The Image Studio entity page (v1.15.01 — Studios as entities).
 *
 * The address is unchanged (decision R5 — URLs never change), the layout
 * is new: a full-viewport workspace app with the compact crawlable block
 * ABOVE it — never below the tool, never hidden. The <title> now leads
 * with the phrase people actually search ("online photo editor without
 * uploading"), per the catalogue's seoTitle rule.
 */

export const metadata: Metadata = {
  title: "Online Photo Editor Without Uploading — FreeSeak",
  description:
    "The Image Studio: 11 free image tools in one full-screen workspace — enhance, curves, retouch, privacy redaction, crop, resize, compress, convert, favicons, passport photos and batch. Nothing ever uploaded.",
  alternates: { canonical: "/image-tools" },
  openGraph: {
    title: "Image Studio — Edit Photos Online, No Upload | FreeSeak",
    description:
      "Eleven image tools in one full-screen workspace: enhance, curves & levels, retouch, privacy redaction, crop, resize, compress, convert, favicons, passport photos and batch — all on your device.",
    url: "/image-tools",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "FreeSeak Image Studio — the online photo editor without uploading",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Image Studio — Edit Photos Online, No Upload | FreeSeak",
    description:
      "Eleven image tools, one workspace, zero uploads — your photos never leave the tab.",
  },
};

export default function Page() {
  return <StudioPage />;
}
