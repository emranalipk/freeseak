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
  title: "Remove Photo Metadata Online — GPS & EXIF, Privately",
  description:
    "What your photos really reveal — GPS coordinates, camera model, timestamps — and how to read and remove EXIF metadata in your browser, with irreversible face and document redaction.",
  alternates: { canonical: "/guides/remove-photo-metadata-online" },
  openGraph: {
    title: "Remove Photo Metadata Online — GPS & EXIF | FreeSeak",
    description:
      "What your photos really reveal — GPS, camera, timestamps — and how to read and remove EXIF metadata in your browser.",
    url: "/guides/remove-photo-metadata-online",
    type: "article",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: `${SITE_NAME} — remove photo metadata online`,
      },
    ],
  },
};

const articleJsonLd = {
  "@context": "https://schema.org",
  "@type": "Article",
  headline: "Remove Photo Metadata Online — GPS & EXIF, Privately",
  description:
    "What your photos really reveal — GPS coordinates, camera model, timestamps — and how to read and remove EXIF metadata in your browser.",
  author: { "@type": "Organization", name: OPERATOR_NAME },
  publisher: { "@type": "Organization", name: OPERATOR_NAME },
  datePublished: "2026-12-12",
  mainEntityOfPage: `${SITE_URL}/guides/remove-photo-metadata-online`,
  image: `${SITE_URL}/og-image.png`,
};

export default function RemovePhotoMetadataGuidePage() {
  return (
    <>
      <StaticPage
        title="Remove Photo Metadata Online — GPS & EXIF, Privately"
        intro="A photo is more than pixels. Most pictures carry an invisible dossier: the exact coordinates where you stood, the phone that took the shot, the timestamp, sometimes the editing software. Share it carelessly and you have published your home address pattern, your workplace, your child's school route. This guide shows what the metadata actually contains, how to read it on your own device, and how to strip it — plus the redaction step most guides skip."
      >
        <PageSection heading="What EXIF actually records">
          <p>
            EXIF (Exchangeable Image File Format) is the metadata block your camera writes into every JPG. A typical
            phone photo contains: <strong>GPS coordinates</strong> (latitude and longitude to several decimal places —
            precise to a few metres), the <strong>camera make and model</strong>, the exact <strong>date and
            time</strong>, often the <strong>software</strong> that last touched the file, and sometimes the
            photographer or copyright fields. Screenshots and downloaded images carry their own trails — source URLs,
            capture tools. None of this is visible when you look at the picture; all of it is one copy-paste away for
            anyone who knows where to look.
          </p>
          <p>
            The classic cautionary tale is the recurring one: public figures posting photos that were geolocated to
            their home within hours, and the organised-crime practice of scraping marketplace photos for GPS tags to
            learn where sellers live. You do not need to be a target for this to matter — a jogging route or a child's
            classroom is nobody else's business by default.
          </p>
        </PageSection>

        <PageSection heading="Reading your photo's dossier — locally">
          <p>
            Before you strip anything, see what you are dealing with. The{" "}
            <Link href="/tools/privacy-guard" className="text-[14px] font-bold text-primary underline-offset-2 hover:underline">
              Privacy Guard
            </Link>
            {" "}tool parses the file's bytes <em>in your browser</em> and lists the fields it finds — GPS presence,
            camera make and model, dates, software tags — together with a plain-English verdict. The inspection is
            local by design: sending the very file you want to clean to an online &quot;EXIF remover&quot; before
            cleaning it defeats the purpose. When you drop a PNG, text chunks are reported too; HEIC and AVIF
            containers simply report honestly that they were not parsed, and the export still strips whatever exists.
          </p>
        </PageSection>

        <PageSection heading="Stripping the metadata — pixels, not promises">
          <p>
            Many &quot;metadata removers&quot; work by receiving your file, rewriting it server-side, and sending it
            back. There is a stronger way: <strong>re-encode from pixels</strong>. Decode the photo to raw pixels in
            your browser, then compress those pixels into a fresh file. The new file physically cannot contain the
            original EXIF block — there was never a moment the encoder had it. Every FreeSeak image download works
            this way, which is why the export note says the file is &quot;rebuilt from pixels on your device&quot;.
            The same pipeline removes embedded thumbnails (which can secretly retain the un-cropped original) and PNG
            text chunks.
          </p>
          <p>
            On desktop systems there are also manual routes worth knowing: Windows Explorer's details pane removes
            properties for a selection of files, macOS Preview's Export drops most metadata, and the command-line
            tool exiftool (<code>exiftool -all= photo.jpg</code>) is the power user's classic. The browser route wins
            on one count that matters: it works the same everywhere, including on phones, with nothing to install.
          </p>
        </PageSection>

        <PageSection heading="The step most guides skip: the pixels themselves">
          <p>
            Removing EXIF protects the <em>dossier</em>. It does nothing about what the image <em>shows</em> — your
            house number, a visitor badge, a face, a car plate. Redaction means altering those pixels, and the way
            you do it decides whether it is real. A blur applied by a social app's sticker can remain recoverable;
            a semi-transparent rectangle can be enhanced away; a file that keeps the &quot;original layer&quot;
            is a liability. Real redaction is <strong>baked into the pixels and irreversible</strong>: heavy blur or
            full pixelation for faces, solid blackout for text, and an export that only ever contains the altered
            result. That is exactly how{" "}
            <Link href="/tools/privacy-guard" className="text-[14px] font-bold text-primary underline-offset-2 hover:underline">
              Privacy Guard
            </Link>
            {" "}works — the regions you draw become part of the picture the encoder receives, so no layer, no
            history, no recovery exists in the file you share.
          </p>
        </PageSection>

        <PageSection heading="A five-minute routine before you share">
          <p>
            For anything beyond a casual snapshot, make this a habit: drop the photo into{" "}
            <Link href="/tools/privacy-guard" className="text-[14px] font-bold text-primary underline-offset-2 hover:underline">
              Privacy Guard
            </Link>
            {" "}and read the report; decide whether the image itself reveals more than it should, and draw redaction
            regions over anything that does — a face, a plate, a name; download the cleaned export (pixels only, no
            EXIF, no GPS); and, if you are being thorough, verify by reopening the downloaded file in the same tool —
            the report should come back clean and the redaction should be visibly permanent. Five minutes, zero
            uploads, and the file that leaves your device is exactly — and only — what you chose to show.
          </p>
        </PageSection>
            <GuideDoors slug="remove-photo-metadata-online" />
    </StaticPage>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
    </>
  );
}
