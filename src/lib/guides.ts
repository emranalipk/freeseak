/* ============================================================================
 * FreeSeak — the guides registry (v1.16.10)
 * ----------------------------------------------------------------------------
 * ONE place that knows every guide that exists (or is about to). Three jobs:
 *
 * 1. The /guides index cards (the index page renders the published ones).
 * 2. The sitemap: a guide URL is only advertised once its `published` flag
 *    is true — the flag is the publishing switch, nothing else to edit.
 * 3. The weekly publishing workflow (the owner's guide briefs, 19 Dec 2026):
 *    six briefs ship as finished pages, each with `published: false` until
 *    its publish gate is met. Flipping the flag to true (one word) and
 *    rebuilding makes the page indexable, puts it in the sitemap, and
 *    lights up every internal link to it site-wide — because
 *    `isGuidePathPublished()` also gates link chips in the tool catalogue
 *    and the related-guides sections. A link to an unpublished guide can
 *    therefore be written once and will simply stay dormant until the
 *    guide goes live — no dead links, no accidental publication.
 *
 * Publish gates per brief (see HANDOFF-V1.16.10.md §2 for the checklist):
 *   filer-vs-non-filer  → rates match the engine (asserted at build time) ✔
 *   gift-deed           → owner reads the family-eligibility wording first
 *   mutation            → owner verifies the inheritance wording first
 *   cnic-pdf            → steps must match the live tool exactly ✔ (do)
 *   ppsc-fpsc-photo     → owner re-checks the official PPSC/FPSC pages and
 *                         records source + date before publishing
 *   documents-checklist → BLOCKED until the owner's Tehsil document lists
 *                         are collected; never publish a guessed checklist
 * ========================================================================== */

export interface GuideDef {
  /** path without the leading slash, e.g. "guides/filer-vs-non-filer-registry-saving-punjab" */
  slug: string;
  title: string;
  description: string;
  minutes: number;
  /**
   * The publishing switch. false = the page still builds (so the owner can
   * preview it at its real URL) but it is noindex, absent from the sitemap
   * and from every internal link. true = fully live.
   */
  published: boolean;
  /** set to the publish date (YYYY-MM-DD) when the flag flips; feeds the Article JSON-LD */
  publishedOn?: string;
  /** content date shown in the visible "Last updated" chip (YYYY-MM-DD) */
  updatedOn: string;
  /** true = a Punjab registry-cluster guide (the costs guide's related section) */
  registry?: boolean;
  /** true = a document/job task guide (tool pages' related section) */
  documents?: boolean;
}

export const GUIDES: GuideDef[] = [
  /* ---- live since v0.4–v1.15.01 ---------------------------------------- */
  {
    slug: "guides/compress-images-without-uploading",
    title: "How to Compress Images Without Uploading Them",
    description:
      "Why upload-based compressors are a privacy risk, how in-browser compression actually works, and the fastest way to shrink a photo to exactly the size a form or inbox demands.",
    minutes: 4,
    published: true,
    publishedOn: "2026-11-14",
    updatedOn: "2026-11-14",
  },
  {
    slug: "guides/online-photo-editor-without-upload",
    title: "Online Photo Editor Without Uploading — How It Works",
    description:
      "How a browser decodes, edits and re-encodes a photo entirely on your device — the three-stage pipeline behind a genuinely private studio, and how to verify no upload happens.",
    minutes: 5,
    published: true,
    publishedOn: "2026-12-09",
    updatedOn: "2026-12-09",
  },
  {
    slug: "guides/remove-photo-metadata-online",
    title: "Remove Photo Metadata Online (GPS & EXIF)",
    description:
      "What your photos really reveal, how to read the dossier locally, how re-encoding strips it for good — and the redaction step most guides skip.",
    minutes: 6,
    published: true,
    publishedOn: "2026-12-09",
    updatedOn: "2026-12-09",
  },
  {
    slug: "guides/how-animated-qr-codes-work",
    title: "How Animated QR Codes Work",
    description:
      "Why a colour-cycling QR code stays scannable, and how the GIF89a LZW encoder and APNG assembler behind it were built from scratch — with the 22 round-trip tests that keep them honest.",
    minutes: 6,
    published: true,
    publishedOn: "2026-12-09",
    updatedOn: "2026-12-09",
  },

  /* ---- v1.16.10: the six guide briefs (19 Dec 2026) — publishing order
         per the brief: 1 filer → 2 gift → 6 mutation → 5 CNIC PDF →
         4 PPSC/FPSC → 3 documents. All ship published:false; flip one
         flag per week after its publish gate is met. ------------------- */
  {
    slug: "guides/filer-vs-non-filer-registry-saving-punjab",
    title: "Filer vs Non-Filer Registry Cost in Punjab — How Much Do You Save?",
    description:
      "What FBR's 236K and 236C withholding really cost a non-filer buyer and seller, with engine-verified worked examples at Rs. 10 lakh, 50 lakh and 1 crore — and how filers save lakhs.",
    minutes: 6,
    published: false,
    updatedOn: "2026-12-19",
    registry: true,
  },
  {
    slug: "guides/gift-deed-legal-heir-registry-cost-punjab",
    title: "Gift Deed Registry Cost in Punjab — Legal Heir (Family Gift) Charges",
    description:
      "A gift of property to a legal heir pays a fixed Rs. 4,200 in 32-A fees — urban and rural, at any value. The fee breakup, who qualifies, the steps, and when normal charges apply.",
    minutes: 6,
    published: false,
    updatedOn: "2026-12-19",
    registry: true,
  },
  {
    slug: "guides/registry-documents-checklist-punjab",
    title: "Punjab Registry Documents Checklist — Registry Ke Liye Kya Kya Chahiye",
    description:
      "The documents to carry on registry day — the one-screen checklist for a sale deed, shorter lists for gift and legal-heir transfers, and the reasons registries get stopped.",
    minutes: 5,
    published: false,
    updatedOn: "2026-12-19",
    registry: true,
  },
  {
    slug: "guides/ppsc-fpsc-photo-size-kb-guide",
    title: "PPSC & FPSC Photo Size and KB Limit — Photo Reject Honay Se Bachayen",
    description:
      "The photo size PPSC and FPSC actually accept, why the official pages seem to conflict, the safe-target rule that satisfies every stated limit, and how to compress to an exact KB free.",
    minutes: 6,
    published: false,
    updatedOn: "2026-12-19",
    documents: true,
  },
  {
    slug: "guides/cnic-front-back-one-pdf",
    title: "CNIC Front and Back in One PDF — Mobile Se Free Banayen, No Upload",
    description:
      "Turn photos of both CNIC sides into one tidy PDF on your phone — three steps, the photo tips that make it legible, and why your ID never needs to touch a stranger's server.",
    minutes: 5,
    published: false,
    updatedOn: "2026-12-19",
    documents: true,
  },
  {
    slug: "guides/best-free-pdf-editor-online",
    title: "Best Free PDF Editor Online — No Upload, No Sign-Up",
    description:
      "What an honest free PDF editor can and cannot do in 2027: the edit types that matter, what cover-and-replace really means, why flatten export beats silent redaction — and how a browser-side editor like FreeSeak compares with the upload-based names.",
    minutes: 7,
    published: false,
    updatedOn: "2026-12-22",
    documents: true,
  },
  {
    slug: "guides/passport-photo-requirements",
    title: "Passport Photo Requirements by Country — Sizes That Are Actually Official",
    description:
      "The passport photo size each country's own authority publishes — with the source and the date it was read — plus the sizes commonly reported but not yet verified, so you never crop to a guessed millimetre.",
    minutes: 6,
    published: false,
    updatedOn: "2026-12-22",
    documents: true,
  },
  {
    slug: "guides/mutation-intiqal-charges-punjab",
    title: "Mutation (Intiqal) Charges in Punjab — PLRA and Mutation Fees Explained",
    description:
      "Registry ke baad intiqal par kitna kharcha aata hai — the mutation and PLRA mutation fees inside every registry estimate, how registry differs from intiqal, and when a mutation stands alone.",
    minutes: 6,
    published: false,
    updatedOn: "2026-12-19",
    registry: true,
  },
];

/** the guide's URL path, with the leading slash */
export function guideHref(g: GuideDef): string {
  return `/${g.slug}`;
}

/** is this guide live? (the flag is the only switch) */
export function isGuidePublished(slug: string): boolean {
  return GUIDES.find((g) => g.slug === slug)?.published ?? false;
}

/**
 * v1.16.10 — the render-side gate for INTERNAL LINKS. Any catalogue link
 * or related-guides chip pointing at a guide path is suppressed while that
 * guide's flag is false, so links can be written once and stay dormant
 * until the owner flips the switch. Non-guide links always pass.
 */
export function isGuidePathPublished(href: string): boolean {
  const m = href.match(/^\/?(guides\/[a-z0-9-]+)\/?$/);
  if (!m) return true; // not a guide link — nothing to gate
  return isGuidePublished(m[1]);
}
