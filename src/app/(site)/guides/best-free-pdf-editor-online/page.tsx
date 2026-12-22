import type { Metadata } from "next";
import Link from "next/link";
import { PageSection, StaticPage } from "@/components/site/static-page";
import { OPERATOR_NAME, SITE_URL } from "@/lib/site";
import { GUIDES, guideHref, isGuidePublished } from "@/lib/guides";

/**
 * Part E1's new gated brief (22 Dec 2026) — "Best Free PDF Editor Online —
 * No Upload, No Sign-Up", answering the +150% rising query honestly.
 * PUBLISH GATE (owner flips the flag in lib/guides.ts): re-read the page
 * and confirm every claim still matches the live tools — especially the
 * honest-limits section (cover-and-replace, flatten export) and the
 * PDF-suite feature list. No competitor is ranked, scored or invented;
 * the page describes FreeSeak's own capabilities and limits plainly.
 * Ships noindex until published.
 */

const G = GUIDES.find((g) => g.slug === "guides/best-free-pdf-editor-online")!;
const PUBLISHED = isGuidePublished(G.slug);

export const metadata: Metadata = {
  title: "Best Free PDF Editor Online — No Upload, No Sign-Up",
  description:
    "What the best free PDF editor has to actually deliver: editing existing text, signing, OCR, compression — and the honest limits (cover-and-replace, flatten export) no marketing tells you.",
  ...(PUBLISHED
    ? { alternates: { canonical: "/guides/best-free-pdf-editor-online" } }
    : { robots: { index: false, follow: true } }),
  openGraph: {
    title: "Best Free PDF Editor Online — No Upload, No Sign-Up | FreeSeak",
    description:
      "An honest checklist for choosing a free PDF editor — including the cover-and-replace truth about editing existing text, and what a no-upload editor can and cannot do.",
    ...(PUBLISHED ? { url: guideHref(G) } : {}),
    type: "article",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Best free PDF editor guide — FreeSeak",
      },
    ],
  },
};

const articleJsonLd = {
  "@context": "https://schema.org",
  "@type": "Article",
  headline: "Best Free PDF Editor Online — No Upload, No Sign-Up",
  description:
    "What an honest free PDF editor has to deliver — editing existing text, signing, OCR and compression — and the limits worth knowing before you trust one with a contract.",
  author: { "@type": "Organization", name: OPERATOR_NAME },
  publisher: { "@type": "Organization", name: OPERATOR_NAME },
  datePublished: "2026-12-22",
  mainEntityOfPage: `${SITE_URL}/guides/best-free-pdf-editor-online`,
  image: `${SITE_URL}/og-image.png`,
};

export default function BestFreePdfEditorGuidePage() {
  return (
    <>
      <StaticPage
        title="Best Free PDF Editor Online — No Upload, No Sign-Up"
        intro="“Best free PDF editor” searches more than doubled this year, and most results are lists that rank whatever pays. This page is the honest version: the six capabilities that actually decide whether a free PDF editor is good, what every browser-based editor cannot do (stated plainly, including our own limits), and how a no-upload editor changes the calculus for contracts, IDs and anything you would not hand a stranger."
      >
        <PageSection heading="The six things a free PDF editor must actually do">
          <p>
            Ignore star ratings for a moment — a PDF editor earns its keep on a short, concrete list. One: <strong>add text and fill forms</strong>, because most “editing” is typing into blanks. Two: <strong>sign</strong>, drawn or typed, placed exactly where the line is. Three: <strong>white-out and replace</strong>, because typos in a date or an address are the most common fix of all. Four: <strong>OCR for scans</strong>, so a photographed document becomes text you can select and replace. Five: <strong>page operations</strong> — merge, split, reorder — because documents rarely arrive in the shape you need. Six: <strong>compression with an honest receipt</strong>, since portals and inboxes impose their size caps either way.
          </p>
          <p>
            FreeSeak&apos;s editor covers all six: the{" "}
            <Link href="/tools/edit-pdf" className="text-[14px] font-bold text-primary underline-offset-2 hover:underline">PDF editor</Link>
            {" "}adds text (Latin and Noto-covering scripts), signatures, white-out, shapes, highlights, images and form fields; OCR runs built-in with a per-line Replace; and the PDF cluster around it handles{" "}
            <Link href="/tools/merge-pdf" className="text-[14px] font-bold text-primary underline-offset-2 hover:underline">merging</Link>,{" "}
            <Link href="/tools/split-pdf" className="text-[14px] font-bold text-primary underline-offset-2 hover:underline">splitting</Link>,{" "}
            <Link href="/tools/organize-pdf-pages" className="text-[14px] font-bold text-primary underline-offset-2 hover:underline">reordering</Link>{" "}and{" "}
            <Link href="/tools/compress-pdf" className="text-[14px] font-bold text-primary underline-offset-2 hover:underline">compressing to an exact KB target</Link>. Every step runs in your browser.
          </p>
        </PageSection>

        <PageSection heading="“Edit existing text” — the capability, stated honestly">
          <p>
            The feature people mean when they search for a PDF editor is changing words that are already in the file. Here is the truth most tool pages blur: a PDF stores positioned glyph runs, not editable paragraphs, so <strong>every</strong> browser-based editor — ours included — replaces existing text by <em>covering the line and laying new text on top</em>. FreeSeak&apos;s{" "}
            <Link href="/tools/edit-pdf" className="text-[14px] font-bold text-primary underline-offset-2 hover:underline">Edit existing text</Link>
            {" "}tool makes that one click: the line is covered, an editable box takes its place with the original words pre-filled at the same position and size, and you retype from there. The original characters remain underneath the cover in the saved file — for anything sensitive, use the flatten-to-images export, which rebuilds the pages as pictures and genuinely removes the text. That is the difference between cover-and-replace and true redaction, and any tool that will not tell you which one it does is the wrong tool for a contract.
          </p>
        </PageSection>

        <PageSection heading="Why “no upload” is not a slogan here">
          <p>
            The usual trade is this: you hand a strangers&apos; server your contract, your ID scan or your bank statement, and trust a privacy policy you will never read. A browser-side editor deletes the trade — the file is decoded, edited and re-encoded in your own tab, and you can prove it: open the network panel, use the tool, watch nothing leave; or load the page and go offline, and keep working. There is no upload wait, no account gate, no watermark and no per-day quota, because there is no server doing the work. The full verification steps are in{" "}
            <Link href="/guides/online-photo-editor-without-upload" className="text-[14px] font-bold text-primary underline-offset-2 hover:underline">our no-upload explainer</Link> — they apply to every FreeSeak tool, PDFs included.
          </p>
        </PageSection>

        <PageSection heading="FreeSeak's limits, stated plainly">
          <p>
            No AI: nothing here generates, rewrites or hallucinates content — the rising “AI PDF editor” searches will not find that in FreeSeak, because the editor does classical operations done well. Font matching on covered lines is a good guess (Helvetica by default), not pixel-perfect typography. Scanned pages need OCR before their text is editable, and OCR confidence is shown per line rather than hidden. Flatten export rasterises pages, so text stops being selectable — that is the price of genuinely removing content. And everything runs on your device&apos;s CPU, so a 500-page merge takes as long as your laptop takes, not a data centre.
          </p>
        </PageSection>

        <PageSection heading="The quick checklist">
          <p>
            Before you trust any free PDF editor with a real document, ask it five questions: Does it run without uploading my file? Does it show me an honest before/after and never hand back a worse file than I gave it? Does it tell me, in plain words, whether “edit text” means cover-and-replace? Does it keep working offline once loaded? And does it put any watermark, account or daily cap between me and my own document? FreeSeak&apos;s answers are yes, yes, yes — in writing, above, yes, and no. Start with the{" "}
            <Link href="/tools/edit-pdf" className="text-[14px] font-bold text-primary underline-offset-2 hover:underline">editor</Link> or the{" "}
            <Link href="/tools/images-to-pdf" className="text-[14px] font-bold text-primary underline-offset-2 hover:underline">JPG-to-PDF maker</Link> and check us against the list.
          </p>
        </PageSection>
      </StaticPage>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd).replace(/</g, "\\u003c") }}
      />
    </>
  );
}
