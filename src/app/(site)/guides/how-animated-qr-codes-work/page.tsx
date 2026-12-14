import type { Metadata } from "next";
import Link from "next/link";
import { PageSection, StaticPage } from "@/components/site/static-page";
import { GuideDoors } from "@/components/site/guide-doors";
import {
  OPERATOR_EXPERIENCE,
  OPERATOR_NAME,
  SITE_NAME,
  SITE_URL,
} from "@/lib/site";

export const metadata: Metadata = {
  title: "How Animated QR Codes Work — From Scratch",
  description:
    "How the FreeSeak generator animates QR codes without breaking them: colour-cycling frames, a GIF89a LZW encoder and an APNG assembler built from scratch — plus the 22 tests that keep them honest.",
  alternates: { canonical: "/guides/how-animated-qr-codes-work" },
  openGraph: {
    title: "How Animated QR Codes Work — From Scratch | FreeSeak",
    description:
      "Colour-cycling frames, a from-scratch GIF89a LZW encoder and an APNG assembler — how animated QR codes stay scannable, and how we built the encoders.",
    url: "/guides/how-animated-qr-codes-work",
    type: "article",
    images: [
      {
        url: "/og/guide-animated-qr.png",
        width: 1200,
        height: 630,
        alt: `${SITE_NAME} — how animated QR codes work`,
      },
    ],
  },
};

/* v1.6.0: Article structured data — same SEO care as the other guides (Rule 4). */
const articleJsonLd = {
  "@context": "https://schema.org",
  "@type": "Article",
  headline: "How Animated QR Codes Work — From Scratch",
  description:
    "How the FreeSeak generator animates QR codes without breaking them: colour-cycling frames, a GIF89a LZW encoder and an APNG assembler built from scratch.",
  author: { "@type": "Organization", name: OPERATOR_NAME },
  publisher: { "@type": "Organization", name: OPERATOR_NAME },
  datePublished: "2026-12-09",
  mainEntityOfPage: `${SITE_URL}/guides/how-animated-qr-codes-work`,
  image: `${SITE_URL}/og/guide-animated-qr.png`,
};

export default function AnimatedQrGuidePage() {
  return (
    <>
      <StaticPage
        title="How Animated QR Codes Work"
        intro="v1.5.0 gave the QR Code Generator a party trick: the code's colours cycle around a wheel in a looping GIF — while the code stays perfectly scannable the whole time. This guide explains why that is possible, how the GIF and APNG encoders were written from scratch for the job, and what the twenty-two round-trip tests have to do with trusting the result. No dependencies were added; everything below runs in the browser."
      >
        <PageSection heading="Why animate a QR code at all">
          <p>
            A QR code on a screen competes with everything else on that screen.
            On a counter display, a menu board or a story post, a static square
            fades into the furniture — motion is how it wins the eye back. The
            trick is to move it without breaking it: a code that scans only
            sometimes is worse than a code that never moves, so the animation
            has to be built so that every frame is a valid, readable code — not
            an effect laid over one.
          </p>
        </PageSection>

        <PageSection heading="The one rule: the pattern never moves">
          <p>
            Every frame of a FreeSeak animated code encodes exactly the same
            payload in exactly the same module pattern. What changes is only
            the colour each module is painted with, cycling around a wheel —
            so the finder patterns, the timing patterns and the data modules
            sit in identical positions in every frame. A phone decodes the
            luminance of the image, not the hue: dark modules read dark, light
            modules read light, and that is all a decoder asks for. Frame one
            of the animation is test-scanned with the same on-device engine
            that guards every static export before the animation is encoded at
            all — if frame one does not read back perfectly, nothing ships.
          </p>
          <p>
            This is also why the animation cannot “break mid-loop”: there is
            no moment where the code is half-old, half-new. It is one code,
            wearing a rotating set of colours.
          </p>
        </PageSection>

        <PageSection heading="GIF, the 1987 survivor: LZW in 4096 codes">
          <p>
            The export needs the one animation format every chat app, e-mail
            client and browser plays without asking: GIF. GIF89a is older than
            the web and proudly shows it — images are stored as an indexed
            palette of at most 256 colours, and the pixel data is compressed
            with LZW, the same dictionary method ZIP grew out of. The encoder
            written for v1.5.0 builds each frame's palette, then emits LZW
            codes of growing width — starting at the minimum the palette needs
            and widening as the dictionary fills — clearing the table entirely
            at code 4096, exactly as the format demands. The bit stream is
            packed LSB-first, the way GIF's specification reads it back, and
            the looping itself comes from the NETSCAPE2.0 application
            extension, the de-facto standard that tells viewers to repeat
            forever.
          </p>
          <p>
            Why write this instead of importing a library? The design canvas
            already exists as pixels in the browser; handing it to a general
            GIF library would re-quantise it with somebody else's palette
            decisions. Writing the encoder in-project keeps the flat-design
            colours byte-exact, keeps the whole pipeline on-device, and —
            house rule — added zero dependencies to the bundle.
          </p>
        </PageSection>

        <PageSection heading="The palette problem: fitting colour into 256">
          <p>
            A colour-cycling code can be told to cycle through more colours
            than GIF's 256-slot palette can hold in one frame, so the encoder
            has to choose them well. The quantiser counts which colours the
            frame actually uses most — a popularity count — and keeps a
            palette entry for each of the survivors; each kept entry stores
            the mean of the bucket it represents, so a frame full of near-ident
            ical shades collapses gracefully instead of wasting slots on
            duplicates. Flat QR designs — most codes, most frames — end up
            with palettes far smaller than 256, which is why a flat code
            survives the round trip byte-exactly: every colour in, every
            colour out, nothing invented.
          </p>
        </PageSection>

        <PageSection heading="APNG: the other loop">
          <p>
            GIF's palette caps it at 256 colours per frame, which flat codes
            never hit but gradient-heavy designs can. The second export path
            is APNG — the PNG extension that carries animation in extra chunks
            alongside a normal PNG, playing in every modern browser while
            older software simply shows frame one. There was no in-browser
            encoder for it, so v1.5.0 includes a small assembler: it takes the
            canvas PNGs for each frame, re-chunks them into a proper APNG —
            the acTL animation header, fcTL frame controls and fdAT frame
            data sequences, each with correct CRCs — and saves the result as a
            .png file that animates. Full colour, no palette ceiling, same
            never-moves pattern underneath.
          </p>
        </PageSection>

        <PageSection heading="Twenty-two tests before it shipped">
          <p>
            Encoders fail quietly: a wrong CRC or an off-by-one in the LZW bit
            width produces a file that looks fine and refuses to play. So the
            GIF and APNG encoders shipped behind twenty-two round-trip test
            cases — encode a frame, decode it back, and assert the pixels and
            timing survive — covering flat designs, gradients, transparency,
            palette pressure and long loops. The same discipline the generator
            applies to every code applies to the encoders themselves: trust is
            earned by reading back, not by hoping.
          </p>
        </PageSection>

        <PageSection heading="Make one yourself">
          <p>
            The whole thing lives in the{" "}
            <Link
              href="/tools/qr-generator"
              className="font-semibold text-primary hover:underline"
            >
              QR Code Generator
            </Link>
            : pick any payload, design it, and choose the animated GIF or APNG
            export — the colours cycle, the pattern holds, and frame one is
            verified before the file exists. For menu boards and counter
            screens it is the difference between a code guests notice and one
            they photograph on the way past (
            <Link
              href="/qr-code-menu-generator"
              className="font-semibold text-primary hover:underline"
            >
              the restaurant menu guide
            </Link>{" "}
            covers the printing side). If a code comes back unreadable from
            the wild, the{" "}
            <Link
              href="/tools/qr-scanner"
              className="font-semibold text-primary hover:underline"
            >
              QR Code Scanner
            </Link>
            &apos;s repair ladder is the honest second opinion.
          </p>
        </PageSection>

        {/* byline (plan §4.1): reference the operator exactly once */}
        <p className="text-center text-[12px] font-semibold text-muted-foreground/70">
          Built by {OPERATOR_NAME} — {OPERATOR_EXPERIENCE}.
        </p>
            <GuideDoors slug="how-animated-qr-codes-work" />
    </StaticPage>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
    </>
  );
}
