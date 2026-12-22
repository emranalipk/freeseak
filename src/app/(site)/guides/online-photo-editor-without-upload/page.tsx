import type { Metadata } from "next";
import Link from "next/link";
import { PageSection, StaticPage } from "@/components/site/static-page";
import { GuideDoors } from "@/components/site/guide-doors";
import {
  OPERATOR_NAME,
  SITE_NAME,
  SITE_URL,
} from "@/lib/site";

export const metadata: Metadata = {
  title: "Online Photo Editor Without Uploading — How It Works",
  description:
    "How can a photo editor run without uploading your picture? Inside the browser-decode, canvas and re-encode pipeline that makes fully private photo editing possible, and why it beats upload-based editors.",
  alternates: { canonical: "/guides/online-photo-editor-without-upload" },
  openGraph: {
    title: "Online Photo Editor Without Uploading — How It Works | FreeSeak",
    description:
      "Inside the browser-decode, canvas and re-encode pipeline that makes fully private photo editing possible — and why it beats upload-based editors.",
    url: "/guides/online-photo-editor-without-upload",
    type: "article",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: `${SITE_NAME} — the online photo editor without uploading`,
      },
    ],
  },
};

const articleJsonLd = {
  "@context": "https://schema.org",
  "@type": "Article",
  headline: "Online Photo Editor Without Uploading — How It Works",
  description:
    "How can a photo editor run without uploading your picture? Inside the browser-decode, canvas and re-encode pipeline that makes fully private photo editing possible.",
  author: { "@type": "Organization", name: OPERATOR_NAME },
  publisher: { "@type": "Organization", name: OPERATOR_NAME },
  datePublished: "2026-12-12",
  mainEntityOfPage: `${SITE_URL}/guides/online-photo-editor-without-upload`,
  image: `${SITE_URL}/og-image.png`,
};

export default function OnlinePhotoEditorGuidePage() {
  return (
    <>
      <StaticPage
        title="Online Photo Editor Without Uploading — How It Works"
        intro="For a decade, editing a photo online meant surrendering it: the file was uploaded to somebody else's server, processed there, and you hoped it was deleted afterwards. That trade-off is now obsolete. A modern browser can decode, edit and re-encode a photograph entirely on your own device — this guide walks through how that pipeline works, what it means for privacy, and where its honest limits are."
      >
        <PageSection heading="The three steps that happen in your tab">
          <p>
            Every in-browser editor — including every{" "}
            <Link href="/image-tools" className="text-[14px] font-bold text-primary underline-offset-2 hover:underline">
              FreeSeak image tool
            </Link>
            {" "}— runs the same three-stage pipeline. First, <strong>decoding</strong>: the file you drop is read into
            the tab's memory and turned into raw pixels. Browsers can decode JPG, PNG, WebP, GIF, BMP and AVIF natively,
            and iPhone HEIC photos are handled with a small WebAssembly decoder, so the pipeline never sends the file
            anywhere to &quot;figure out&quot; what it is. Second, <strong>editing</strong>: the pixels are processed by
            JavaScript running on your CPU — resizing, curves, sharpening, redaction, all of it is arithmetic on the
            pixel data, not a service call. Third, <strong>re-encoding</strong>: the edited pixels are compressed back
            into a JPG, PNG or WebP file and handed to you as a download. Not one of the three stages needs a network
            round-trip.
          </p>
        </PageSection>

        <PageSection heading="Why this beats an upload-based editor">
          <p>
            The privacy argument is obvious — the photo never leaves the device, so there is nothing to leak, subpoena
            or &quot;temporarily store&quot;. But there are practical wins too. There is no upload wait: a 25 MB scan
            that would take a minute to upload is processed instantly because the bytes are already on your machine.
            There is no queue, no file-size cap set by somebody else's storage bill, and no account, because there is
            no server that needs to know who you are. You can load the page, switch your Wi-Fi off, and keep editing —
            the definitive test that nothing is being sent anywhere.
          </p>
          <p>
            The re-encode stage has a second, quieter benefit: your exported file is <strong>rebuilt from pixels</strong>.
            EXIF camera tags, GPS coordinates and embedded thumbnails simply do not exist in the output, because the
            encoder was handed pixel data, not the original file. An upload-based editor that preserves &quot;image
            quality&quot; by forwarding your original bytes is also forwarding that dossier.
          </p>
        </PageSection>

        <PageSection heading="What the browser genuinely cannot do (yet)">
          <p>
            Honesty requires the other column. A tab cannot match a data centre's GPU for generative AI tricks, so
            on-device editing today means classical operations — geometry, tone, sharpening, redaction — done well,
            not diffusion-model magic done slowly. Canvas memory is bounded (roughly 16 megapixels per canvas in
            mobile Safari), so very large panoramas are processed at a capped size, with the tool telling you rather
            than failing silently. And heavy batch jobs run at the speed of your CPU, not a server farm — a hundred
            photos takes minutes, not seconds. These are engineering trade-offs made deliberately: the capability you
            gain is that the most personal files you own never leave your hands.
          </p>
        </PageSection>

        <PageSection heading="How to check that a tool really doesn't upload">
          <p>
            Trust, but verify — it takes ten seconds. Open your browser's developer tools, switch to the Network tab,
            and use the tool while it processes a file. An honest in-browser editor shows no outgoing requests when
            you drop the image or press Download (a first-page-load fetch of the app itself is normal). Then try the
            offline test: load the page, disconnect, and keep working. If the tool keeps functioning, the processing
            is genuinely local. Both tests pass for every FreeSeak tool — they are not a marketing claim, they are
            the architecture, and{" "}
            <Link href="/image-tools" className="text-[14px] font-bold text-primary underline-offset-2 hover:underline">
              each image tool
            </Link>
            {" "}is built so you can watch it happen.
          </p>
        </PageSection>

        <PageSection heading="Try it now — no upload">
          <p>
            Eleven{" "}
            <Link href="/image-tools" className="text-[14px] font-bold text-primary underline-offset-2 hover:underline">
              image tools
            </Link>
            {" "}run right here, each on its own page: enhance and auto-tune, a histogram-driven curves and levels
            editor, brush retouching, metadata inspection with irreversible privacy redaction, crop and straighten,
            resize with social-platform presets, exact-target compression, format conversion, favicon packs, passport
            photo sheets and folder batch runs. Every edit is a reversible layer on the same non-destructive engine,
            every layer is undoable, and every download is produced on your device. No sign-up, no watermark, no
            upload — that is the whole point.
          </p>
        </PageSection>
            <GuideDoors slug="online-photo-editor-without-upload" />
    </StaticPage>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
    </>
  );
}
