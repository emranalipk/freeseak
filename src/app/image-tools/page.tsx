import type { Metadata } from "next";
import { CategoryPage, type CategoryCopy } from "@/components/site/category-page";

/**
 * v1.1.0 — category landing page for the 5 image tools. Same pattern as
 * /pdf-tools: category-specific copy, catalogue-generated listing,
 * BreadcrumbList schema, no FAQPage JSON-LD.
 */

const copy: CategoryCopy = {
  heading: "Free Image Tools",
  intro:
    "Five image tools that compress, resize, enhance, convert and crop — all in your browser, with your photos never leaving your device. Compress Image can hit an exact target like 100 KB for upload portals; Resize Image nails pixel-perfect dimensions for social platforms; Enhance Image rescues dull or blurry photos with a one-click Auto-tune; Image Converter switches between JPG, PNG, WebP and AVIF; and Crop & Rotate handles ratios, straightening and flips.",
  detail:
    "Phone photos are first-class citizens here: HEIC — the iPhone format — is welcome in every tool, EXIF rotation is applied so pictures import upright, and every download is produced at full resolution on your device, with batch jobs arriving as a single zip. There are no file-size quotas, no sign-up walls and no watermarks on the results.",
  whyPrivate:
    "Photo libraries are the most personal files most people own, which is exactly why none of these tools ever uploads one. The decoding, resizing, enhancement and re-encoding all happen in your browser's own memory; close the tab and every trace is gone, because nothing was ever anywhere else.",
  faqs: [
    {
      q: "How do I compress a photo to exactly 100 KB?",
      a: "Open Compress Image, switch to Target size, type 100, and press Compress. The tool searches quality levels automatically and returns the highest quality that fits — or the closest possible size, with an honest note instead of an error.",
    },
    {
      q: "Which image format should I choose for the web?",
      a: "WebP or AVIF for the smallest files at high quality, PNG when you need transparency or lossless text and logos, and JPG as the universal fallback every browser and app opens.",
    },
    {
      q: "Can I fix an old blurry photo?",
      a: "Try Enhance Image: Auto-tune scans the photo for noise, blur and exposure problems and sets every slider for you, and the 2× / 4× upscale makes small pictures big enough to print.",
    },
    {
      q: "Are iPhone HEIC photos supported?",
      a: "Yes — every image tool on this page accepts HEIC, decodes it on your device, applies the orientation from the photo's metadata, and exports in whichever format you choose.",
    },
  ],
};

export const metadata: Metadata = {
  title: "Free Image Tools — Compress, Resize, Enhance",
  description:
    "5 free image tools: compress to an exact 100 KB, resize to exact pixels, enhance blurry photos, convert JPG/PNG/WebP/AVIF, crop & straighten — nothing uploaded.",
  alternates: { canonical: "/image-tools" },
  openGraph: {
    title: "Free Image Tools — Compress, Resize & Enhance | FreeSeak",
    description:
      "Five free image tools that never upload your photos: compress, resize, enhance, convert and crop — all in your browser.",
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
      "Five free image tools that never upload your photos — all in your browser.",
  },
};

export default function Page() {
  return <CategoryPage category="image" copy={copy} />;
}
