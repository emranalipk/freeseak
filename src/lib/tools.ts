/**
 * FreeSeak — the tool catalogue.
 *
 * This file is the single source of truth for the whole site:
 * the homepage grid, the search index, the footer links, the related-tools
 * lists, the sitemap and every tool page's SEO (title source, meta
 * description, intro copy, FAQ) are ALL generated from this list.
 *
 * Adding a tool = add one entry here + one component in
 * components/tools + one line in tool-registry. Nothing else.
 *
 * v0.3 SEO notes (see PROJECT_RULES.md rule 4):
 * - `short` doubles as the meta description: keep it 130-155 characters,
 *   lead with the primary keyword, end with the differentiators
 *   (free / no sign-up / nothing uploaded).
 * - `keywords` covers how people actually search: verbs and problems
 *   ("make pdf smaller"), not just tool names.
 * - every live tool carries intro + how-to + 3-4 FAQs (PAA-style
 *   questions) — this is the content depth that earns rankings.
 *
 * v0.4: only live tools are listed — upcoming tools are no longer
 * advertised anywhere on the site, so the old `ready` flag is gone
 * (Rule 1: no dead code). A tool ships = its complete entry lands here.
 *
 * v0.5: the PDF suite — ten tools over a shared in-browser engine
 * (pdf-lib edits, pdf.js renders, JSZip bundles). PDFs are the most
 * sensitive files people process, so the "never uploaded" promise is
 * the story of every entry below.
 */

export type CategoryId = "pdf" | "image" | "calc" | "prod";

export interface FaqItem {
  q: string;
  a: string;
}

export interface ToolDef {
  id: string;
  name: string;
  short: string;
  /**
   * v1.1.0 — search-intent title tag (used by tools/[id] generateMetadata,
   * the "| FreeSeak" template suffix is appended). Leads with the phrase
   * people actually type ("Edit PDF online free"), not just the tool name;
   * keep ≤49 characters so title + " | FreeSeak" stays under Google's
   * ~60-character display limit. Falls back to "Name — Free, No Sign-Up".
   */
  seoTitle?: string;
  /** v0.9.1: one-line pitch for the homepage index rows (falls back to short) */
  tagline?: string;
  /** v0.10.1: suppress the one-liner under the tool-page header (meta
   *  description and search still use `short`) — for tools whose header
   *  reads cleaner with the name alone */
  hideHeaderShort?: boolean;
  category: CategoryId;
  /** lucide icon key, see components/site/tool-icon.tsx */
  icon: string;
  /** synonym map for search — people search in verbs and problems */
  keywords: string;
  intro?: string;
  howTo?: string[];
  faq?: FaqItem[];
  /**
   * v1.6.0 (SEO brief): deep-content sections rendered below the tool,
   * between the intro and the how-to — the catalogue stays the single
   * source of truth for every word on a tool page.
   */
  guide?: { h: string; p: string[] }[];
  /** v1.6.0: internal links rendered as chips after the guide sections */
  links?: { href: string; label: string }[];
  /** v1.16.09: the links section's heading — defaults to "Keep exploring";
   *  the PDF cluster uses "Related PDF tools" so the section names itself */
  linksHeading?: string;
}


/**
 * v1.1.0 — the four category landing pages (/pdf-tools etc.). The footer
 * column headings, the sitemap and the pages themselves all derive from
 * this map, so the URL of a category lives in exactly one place (same
 * idea as Rule 3, one level down).
 */

/**
 * v1.8.0 (M2) — the one-line summary on the homepage category cards.
 * Kept in the catalogue like every other word the homepage shows, so the
 * cards stay generated data (the category PAGE copy moves into the
 * catalogue in M3 as the group record the Studio landing pages will grow
 * from).
 */

/* ------------------------------------------------------------------ */
/* v1.8.0 (M3) — the category pages as catalogue group records.        */
/*                                                                     */
/* The four category landing pages used to keep their copy in their    */
/* route files; it now lives HERE, one record per group, because the   */
/* category page is the template a Studio landing page grows from      */
/* (docs/architecture/tool-registration-and-routes.md): a future PDF   */
/* Studio keeps the /pdf-tools address and canonical and adds its      */
/* workspace content on top of this record. The copy was moved         */
/* verbatim from the route files — nothing was rewritten.              */
/* ------------------------------------------------------------------ */

export interface CategoryFaq {
  q: string;
  a: string;
}

export interface CategoryCopy {
  /** the page's H1 */
  heading: string;
  /** paragraph under the H1 */
  intro: string;
  /** second content paragraph, above the tool list */
  detail: string;
  /** the privacy-section body */
  whyPrivate: string;
  /** v1.15.01: optional — the Image Studio entity page carries no FAQ
      wall (the crawlable block sits above the full-viewport app); the
      category pages keep theirs */
  faqs?: CategoryFaq[];
  /**
   * v1.8.0 (M5) — an optional guide card on the category page: an
   * internal link to one of the guides from the category that matches
   * it (the M0 audit named the guides as the site's thinnest routes).
   */
  guide?: { href: string; label: string; blurb: string };
}

export const CATEGORY_COPY: Record<CategoryId, CategoryCopy> = {
  pdf: {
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
  },
  image: {
    heading: "Free Image Tools",
    intro:
      "Eleven free image tools, each on its own page, each running entirely in your browser: compress to an exact KB target, resize to exact pixels or social sizes, enhance with a one-click Auto-tune, convert between JPG, PNG, WebP and AVIF, crop and straighten, generate a complete favicon pack, bend curves and levels on a live histogram, retouch with brush tools, redact faces and plates irreversibly, compose passport photo print sheets, and batch-process a whole folder at once. Nothing you open here is ever uploaded — the work happens on your device, and the download is produced there too.",
    detail:
      "Start with the job you came for: the compressor tests quality levels automatically and hands back the highest quality that fits under your target size, the resizer centre-crops to exact dimensions without distortion, and Enhance scans the photo for noise, blur and colour casts before you touch a single slider. The specialist tools go deeper — a histogram that shows clipped channels while you drag a curve point, clone and blur brushes driven by a deterministic stroke engine, redaction that is baked into the exported pixels rather than left as a removable layer, and a passport maker that lays out a ready-to-print 4 × 6 sheet at 300 DPI. Batch Image Tools applies one recipe — size, format, quality — to every file you drop and hands you a single zip.",
    whyPrivate:
      "Photos are the most personal files most people own — which is exactly why none of this ever uploads one. The decoding, the edits and the re-encode happen in your browser's own memory; closing the tab erases every trace. The export goes further: it is rebuilt from pixels on your device, so EXIF, GPS coordinates and thumbnails do not survive it. Privacy by architecture, not by a checkbox.",
    guide: {
      href: "/guides/compress-images-without-uploading",
      label: "How to Compress Images Without Uploading Them",
      blurb:
        "Why upload-based compressors are a privacy risk, how in-browser compression works, and how to hit an exact size like 100 KB.",
    },
  },
  calc: {
    heading: "Free Calculators",
    intro:
      "Five calculators that answer the questions forms and paperwork actually ask. The Calculator is the everyday one, with a pop-out window that floats over your desktop work. Percentage Calculator handles the three percent questions everyone meets — what is X% of Y, what percent is X of Y, and the change between two numbers. Age Calculator gives exact age in years, months and days, the format school admissions, visas and official forms demand. The Marla / Kanal / Sq Ft Converter carries the honest split between the Punjab Revenue marla and the standard one. And the Punjab Registry Estimator, the site's specialist tool, estimates the full cost of registering a property transfer in Pakistan before you ever reach the sub-registrar.",
    detail:
      "The calculators are instant by design — no calculate button to hunt for, results update as you type — and every one of them runs entirely in your browser. The Registry Estimator goes furthest: it works bilingually in English and اردو, applies the legal special cases (gifts to legal heirs, filer vs non-filer FBR rates), and exports a branded estimate as PDF, image or print sheet. Rates always carry their effective date, and the fee-by-fee breakdown is explained on the Punjab Registry Costs guide.",
    whyPrivate:
      "A calculation says a lot about you: a property value, a date of birth, a salary change. These calculators never send a single digit anywhere — the numbers you type are processed in your browser and forgotten the moment you close the tab. There is no history sitting on a server, because there is no server in the maths.",
    faqs: [
      {
        q: "How exact is the Age Calculator?",
        a: "It computes age in years, months and days using real calendar month lengths, and handles leap-year birthdays the way official forms expect — February 29 falls back to February 28 in non-leap years.",
      },
      {
        q: "How accurate is the Punjab Registry Estimator?",
        a: "It applies the published 32-A challan rates and the FBR 236K/236C withholding exactly, with the effective date printed next to every result. It remains an estimate — the sub-registrar's counter is final — and every fee is explained on the Punjab Registry Costs page.",
      },
      {
        q: "Do I need an account to use the calculators?",
        a: "No — nothing to sign up for and nothing to log into. Your figures are processed locally on your device and nothing is stored anywhere.",
      },
    ],
  },
  prod: {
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
    guide: {
      href: "/guides/how-animated-qr-codes-work",
      label: "How Animated QR Codes Work",
      blurb:
        "Why a colour-cycling QR code stays scannable, and how the GIF and APNG encoders behind it were built from scratch — with the tests that keep them honest.",
    },
  },
};


/* v1.16.04 (the master plan's W2): the category CONSTANTS moved to
   lib/tool-categories.ts so client components can import the small
   half without this file's 117 KB of article text — everything
   re-exported here so server callers are untouched. */
export { CATEGORIES, CATEGORY_LABEL, CATEGORY_SLUG, CATEGORY_BLURB } from "./tool-categories";

export const TOOLS: ToolDef[] = [
  {
    id: "edit-pdf",
    name: "Edit PDF",
    seoTitle: "Edit PDF Online Free — Edit Existing Text, Sign, OCR",
    linksHeading: "Related PDF tools",
    links: [
      { href: "/tools/organize-pdf-pages", label: "Rearrange PDF pages" },
      { href: "/tools/merge-pdf", label: "Merge PDF files free" },
      { href: "/tools/split-pdf", label: "Split a PDF into pages" },
      { href: "/tools/watermark-pdf", label: "Watermark a PDF free" },
    ],
    short:
      "Edit PDF files free online — real text (Urdu in Nastaleeq too), sign, white-out, highlight, draw, fill forms, OCR scans. No sign-up, nothing uploaded.",
    tagline: "Rewrite text, sign, redact — even OCR a scanned page.",
    category: "pdf",
    icon: "pen",
    keywords:
      "edit pdf pdf editor add text to pdf write on pdf sign pdf fill pdf form white out pdf redact pdf cover text pdf highlight pdf draw on pdf annotate pdf add signature to pdf insert image into pdf stamp pdf edit scanned pdf ocr pdf type on pdf free pdf editor no sign up pdf editor no upload",
    intro:
      "The missing piece of the suite: a real editing workspace. Add text that becomes genuine, selectable PDF text in any Unicode font (Chinese, Cyrillic, Greek included), draw or upload a signature, cover anything with white-out, highlight, draw shapes and freehand notes, stamp images, and fill PDF forms. The honest truth about editing existing text: PDF has no word processor inside, so text is covered with white-out and replaced — and when it matters, one tick flattens pages to images so redactions are truly gone. Scanned pages are no dead end either: the built-in OCR reads printed English right on your device and turns it into editable text boxes. Everything runs in your browser; nothing is uploaded.",
    howTo: [
      "Drop in your PDF — every page appears in the workspace, ready to edit.",
      "Pick a tool — Text, Sign, White-out, Highlight, Draw, shapes, Image, Form or OCR — and click or drag on the page. Select anything to move, resize, restyle or delete it.",
      "Press Export edited PDF — tick “Flatten every page to an image” first if you are redacting sensitive content or want a tamper-proof copy.",
    ],
    faq: [
      {
        q: "Can this editor change the text that is already in my PDF?",
        a: "It edits honestly, the way PDF actually works: there is no word processor inside the PDF format, so the tool covers existing text with a white box and you type the replacement on top. What you add is real PDF text — selectable, searchable, and it survives copies.",
      },
      {
        q: "How do I sign a PDF online for free?",
        a: "Open your PDF, press Sign, draw your signature with mouse, finger or stylus, and it lands on the page as a transparent PNG you can drag and resize onto the signature line. It happens entirely on your device — the signed document never leaves your computer.",
      },
      {
        q: "Is the white-out safe for redacting confidential information?",
        a: "White-out visually covers content. For absolute certainty — redacting secrets that must be unrecoverable — tick “Flatten every page to an image” when exporting: edited pages are rasterised, so the covered content is physically removed from the file instead of hiding underneath a white box.",
      },
      {
        q: "What does the OCR tool do here?",
        a: "It reads printed English text out of scanned pages — on your device, powered by a local recognition engine that loads once (~10 MB, cached) and then works offline. Each recognised line becomes an editable text box at its original position, so a scan finally turns into a PDF you can correct and reuse.",
      },
      {
        q: "Can I edit a password-protected PDF?",
        a: "Yes, with the password — type it once and the editor opens the file on your device; annotate, sign and white-out as usual. Because a protected file's content cannot be rewritten, the export rebuilds each page as a high-quality image with your edits burned in: visually identical, no longer text-selectable.",
      },
      {
        q: "Which languages can I type in?",
        a: "The standard fonts cover Latin-1 (English and most Western European languages). Pick Noto Sans in the Style panel for Polish, Turkish, Czech, Cyrillic, Greek or Chinese — and at export, any text the standard fonts cannot encode is switched to Noto automatically, so nothing comes out as boxes or gibberish.",
      },
      {
        q: "Can I edit or delete text that is already in the PDF?",
        a: "Yes — that is the Edit existing text tool. Click a line of text and the line is covered and replaced by an editable text box already filled with the original words at the same position and size: change the wording, move it, recolour it, or clear the box to delete the line (the cover stays). It works on pages with a real text layer; scanned pages go through OCR first — run OCR and use Replace on a recognised line.",
      },
      {
        q: "Does editing existing text truly remove the original words from the file?",
        a: "No — and we say so plainly. The edit is cover-and-replace: the original characters remain underneath the cover in the saved PDF. For anything sensitive, tick the flatten-to-images export option: the pages are rebuilt as pictures and the original text is genuinely gone. This is not silent redaction, and we do not pretend otherwise.",
      },
    ],
  },
  {
    id: "merge-pdf",
    name: "Merge PDF",
    seoTitle: "Merge PDF Files Online Free — No Upload",
    linksHeading: "Related PDF tools",
    links: [
      { href: "/tools/organize-pdf-pages", label: "Rearrange PDF pages" },
      { href: "/tools/split-pdf", label: "Split a PDF into pages" },
      { href: "/tools/watermark-pdf", label: "Watermark a PDF free" },
      { href: "/tools/edit-pdf", label: "Edit PDF text, sign & OCR" },
    ],
    short:
      "Merge PDF files free online — combine any number of PDFs into one document, set the order visually, download instantly. No sign-up, nothing uploaded.",
    tagline: "Stitch any number of files into one, in your order.",
    category: "pdf",
    icon: "merge",
    keywords:
      "merge pdf combine pdf files join pdf pdf merger put pdfs together merge multiple pdfs into one combine pdf documents free merge pdf without uploading no limit no sign up combine scanned pdfs append pdf",
    intro:
      "Combine any number of PDFs into a single document, in exactly the order you want. Contracts, bank statements, scans, CVs — drop them in, arrange them with the arrows, take whole files or just selected page ranges, even interleave pages across files, and download one clean file. The merging happens entirely in your browser, which matters here more than anywhere: a merged PDF is often a full financial or legal history, and with FreeSeak it never leaves your device. No page limits, no file-size limits, no daily quota — the usual limits exist because someone else pays the server; there is no server.",
    howTo: [
      "Drop your PDFs onto the page, click to browse, or paste them from the clipboard.",
      "Arrange the order with the up and down arrows — files merge from top to bottom.",
      "Optionally type page ranges under a file (like 1-3, 5) and pick Sequential or Interleaved page order.",
      "Press Merge and download your combined PDF.",
    ],
    faq: [
      {
        q: "How many PDFs can I merge at once?",
        a: "As many as you like — there is no limit. Because the merging runs on your own device, it is bounded only by your browser's memory, not by a server quota or a paywall.",
      },
      {
        q: "Will merging reduce the quality of my PDFs?",
        a: "No. Pages are copied into the new document byte-for-byte — text stays selectable, images keep their resolution, and hyperlinks keep working. One honest exception: fillable form fields are the one thing a cross-file merge can drop. If your PDFs have forms to fill, fill them first (the Edit PDF tool does exactly that) and then merge — the filled appearance comes through.",
      },
      {
        q: "Is it safe to merge confidential documents here?",
        a: "Yes, by architecture: the files are read and combined inside your browser and never uploaded anywhere. Disconnect from the internet mid-job and it still works — that is the honest proof.",
      },
      {
        q: "Can I reorder the files before merging?",
        a: "Yes — the arrows next to each file set the order. The download is named after the first file in the list, with “-merged” added.",
      },
      {
        q: "Can I take only some pages from each file, or interleave the pages?",
        a: "Both. Every file in the queue has a pages box — type single pages and ranges (1-3, 5) to take just those pages, or leave it empty for the whole file. The page-order selector then decides how the picked pages are stacked: Sequential places each file after the previous one, Interleaved takes one page from each file in turn, so an odd-pages scan and an even-pages scan become one clean document. If files have different lengths, the longer ones keep contributing at the end.",
      },
    ],
  },
  {
    id: "split-pdf",
    name: "Split PDF",
    seoTitle: "Split PDF Pages Free — Extract or Separate",
    linksHeading: "Related PDF tools",
    links: [
      { href: "/tools/organize-pdf-pages", label: "Rearrange PDF pages" },
      { href: "/tools/merge-pdf", label: "Merge PDF files free" },
      { href: "/tools/watermark-pdf", label: "Watermark a PDF free" },
      { href: "/tools/edit-pdf", label: "Edit PDF text, sign & OCR" },
    ],
    short:
      "Split PDF pages online free — extract chosen pages into a new PDF, or break a document into separate files per page or range. No sign-up, nothing uploaded.",
    tagline: "Pull the pages you need or cut one file into many.",
    category: "pdf",
    icon: "split",
    keywords:
      "split pdf extract pages from pdf separate pdf pdf splitter pull pages out of pdf save one page of a pdf pdf page extractor cut pdf into parts split pdf into multiple files extract chapter from pdf free no sign up",
    intro:
      "Two ways to take a PDF apart: pull selected pages into one new PDF, or split it into several files at once. Type what you want in plain language — “1-3, 5, 12-20” — and the tool shows you exactly which pages it understood before you commit. Splitting a 40-page report into chapters, saving a single page from a contract, separating a scan batch: all of it happens in your browser, so even sensitive documents never leave your device.",
    howTo: [
      "Drop in your PDF — the tool reads it and shows the page count.",
      "Choose “Extract to one PDF” to pull pages into a single file, or “Separate files” to give every page (or every range) its own PDF.",
      "Type the pages or ranges, check the live summary underneath, and run.",
    ],
    faq: [
      {
        q: "How do I save just one page from a PDF?",
        a: "Choose “Separate files”, type the page number (for example 7), and run — you get exactly that page as its own PDF. “Extract to one PDF” with “7” gives the same result in one step.",
      },
      {
        q: "What does the page-range box understand?",
        a: "Single pages (7), ranges (1-3), and any combination separated by commas (1-3, 5, 12-20). The line under the box always shows how many pages were understood — nothing happens until it matches what you meant.",
      },
      {
        q: "Does splitting affect the original file?",
        a: "No. Your original PDF is never modified — the tool reads it and writes new files. The download keeps the original name with the page range added.",
      },
      {
        q: "Can I split a scanned PDF?",
        a: "Yes. Splitting works on any valid PDF, scanned or not — pages are moved as-is, with no re-processing that could degrade a scan.",
      },
    ],
  },
  {
    id: "images-to-pdf",
    name: "Images to PDF",
    seoTitle: "JPG to PDF Converter — Images to PDF, Free",
    short:
      "Convert JPG, PNG, WebP and iPhone HEIC photos to one PDF free — drag, drop, reorder, hit a target size like under 300 KB, and pick fit-to-image, A4 or Letter pages. No sign-up, nothing uploaded.",
    tagline: "Photos in, one tidy document out — under 300 KB if you need it.",
    category: "pdf",
    icon: "file-image",
    keywords:
      "jpg to pdf png to pdf image to pdf convert images to pdf photo to pdf make a pdf from pictures multiple images into one pdf picture to pdf document scan to pdf jpeg to pdf heic to pdf iphone photos to pdf jpg to pdf under 300 kb jpg to pdf 300 kb jpg to pdf compressed jpg to pdf specific size free no watermark no sign up",
    intro:
      "Turn photos and scans into a single, shareable PDF. Drag your JPGs and PNGs in, set the order with the arrows, and choose how they sit on the page: fitted to each image with no borders, or centred on A4 / Letter pages with a margin — handy for printing and for upload portals that demand “a PDF” — or demand a size, like the portals that want a JPG to PDF under 300 KB: switch Output size to Target, tap the 300 KB / 500 KB / 1 MB chip (or type any budget), and the tool rebuilds the pages as JPEGs, searching quality steps until the file fits — the highest quality that fits wins, with an honest note if a budget is impossible. Standard mode keeps the classic behaviour: JPG and PNG files are embedded without recompression — and phone photos are rotated upright automatically — so quality and orientation are exactly what you started with. Everything runs in your browser: your photos never touch a server.",
    howTo: [
      "Drop your images in, browse, or paste them — JPG, PNG, WebP, GIF and more.",
      "Arrange the order; each image becomes one page, in the order shown.",
      "Pick the page style — fit to image, or A4 / Letter with a margin — and press Create PDF.",
      "Need it under a size? Set Output size → Target size, tap 300 KB / 500 KB / 1 MB (or type a budget), and press Create PDF again — the highest quality that fits is kept.",
    ],
    faq: [
      {
        q: "Will my photos lose quality when converted to PDF?",
        a: "No. JPG and PNG images are embedded into the PDF exactly as they are — no recompression, no resizing. Other formats (WebP, GIF, AVIF) are converted to high-quality JPG first, because the PDF format itself only understands JPG and PNG.",
      },
      {
        q: "How do I get A4 pages instead of image-sized pages?",
        a: "Set “Page size” to A4 (or US Letter). Each image is scaled to fit inside the page with your chosen margin, centred, and the page orientation follows the image. For borderless pages where the PDF page equals the image size, keep “Fit each image”.",
      },
      {
        q: "How many images can I put in one PDF?",
        a: "As many as you like. The PDF is assembled on your device, so the only limit is your browser's memory — there is no server quota.",
      },
      {
        q: "Can I combine images that are already scans of a document?",
        a: "That is one of the most common uses: photograph or scan the pages, drop them in, set the order, and download one PDF — the modern replacement for a scanner's “scan to PDF” button.",
      },
      {
        q: "How do I make a JPG to PDF under 300 KB (or another exact size)?",
        a: "Set Output size to Target size and tap the 300 KB chip — 500 KB and 1 MB are there too, and you can type any budget. The tool re-encodes the pages as JPEG and searches quality steps until the file fits your budget, keeping the highest quality that fits. If the budget is genuinely impossible for your images, you get the closest possible file with an honest note — never an error.",
      },
    ],
  },
  {
    id: "pdf-to-images",
    name: "PDF to Images",
    seoTitle: "PDF to Images (PNG & JPG) — Up to 300 DPI",
    short:
      "Convert PDF pages to PNG or JPG images free — pick the resolution up to print quality, download one page or all. No sign-up, nothing uploaded.",
    tagline: "Every page as a clean PNG or JPG.",
    category: "pdf",
    icon: "images",
    keywords:
      "pdf to png pdf to jpg convert pdf to image save pdf page as image pdf to picture export pdf pages as photos pdf to image high resolution 300 dpi turn pdf into jpeg screenshot pdf pages free no sign up",
    intro:
      "Turn PDF pages into standalone PNG or JPG images — perfect for slides as social posts, a page for a presentation, or an image a portal insists on. Pick the pages, the format and the resolution: 1.5× looks crisp on screens, 2× (144 DPI) is print-safe, 3× stands up to zooming. Pages are rendered by your own browser, and a progress bar keeps you company on long documents. Multiple pages arrive as a single .zip.",
    howTo: [
      "Drop in your PDF.",
      "Choose the pages, the format (PNG for sharp text, JPG for smaller photo files) and the DPI — up to true 300 DPI print quality.",
      "Press Convert — each page becomes an image; download them one by one or all together as a .zip.",
    ],
    faq: [
      {
        q: "What resolution should I pick?",
        a: "108 DPI is plenty for screens and email. Choose 144 DPI when the image will be printed or projected; 300 DPI is true print quality for zooming into fine print. Higher resolution means bigger files — the trade-off is yours.",
      },
      {
        q: "PNG or JPG — which one?",
        a: "PNG is lossless and keeps text razor-sharp — best for documents, receipts and anything with writing. JPG makes dramatically smaller files and suits pages that are mostly photos.",
      },
      {
        q: "Can I convert only some of the pages?",
        a: "Yes — the pages box takes single pages and ranges, like 1-3, 7, 12. Leave it empty to convert every page.",
      },
      {
        q: "Why is this better than taking a screenshot of the PDF?",
        a: "A screenshot captures only what is on your screen, at screen resolution, with whatever zoom you happened to have. This tool renders the page itself at the resolution you choose — complete, centred and consistent.",
      },
    ],
  },
  {
    id: "organize-pdf-pages",
    name: "Organize PDF Pages",
    seoTitle: "Organize PDF Pages Free — Reorder, No Upload",
    linksHeading: "Related PDF tools",
    links: [
      { href: "/tools/merge-pdf", label: "Merge PDF files free" },
      { href: "/tools/split-pdf", label: "Split a PDF into pages" },
      { href: "/tools/watermark-pdf", label: "Watermark a PDF free" },
      { href: "/tools/edit-pdf", label: "Edit PDF text, sign & OCR" },
    ],
    short:
      "Reorder, rotate and delete PDF pages visually — drag live page thumbnails into place and save. Free PDF organizer, no sign-up, nothing uploaded.",
    tagline: "Drag, rotate, delete — reorder in seconds.",
    category: "pdf",
    icon: "layout",
    keywords:
      "reorder pdf pages rearrange pdf pages rotate pdf pages delete pages from pdf organize pdf pages move pages in pdf change page order pdf page organizer fix sideways page pdf page manager free no sign up",
    intro:
      "The visual page manager: every page of your PDF appears as a live thumbnail you can drag into a new position, rotate left or right, or delete — then save the result as a clean new document. It is the fix for the classics: the scan that came in backwards, the page 4 that should be page 12, the three blank pages the scanner sneaked in, and the landscape slide stuck sideways. The whole thing runs in your browser on real page previews — what you arrange is what you get.",
    howTo: [
      "Drop in your PDF and wait a moment while the page thumbnails appear.",
      "Click pages to select them, then rotate or delete with the toolbar — or drag any page to a new position.",
      "Press “Save organized PDF” and download the result.",
    ],
    faq: [
      {
        q: "How do I rotate just one sideways page?",
        a: "Click the page's thumbnail to select it, then press Left or Right in the toolbar. The thumbnail turns immediately, so you can see the result before saving.",
      },
      {
        q: "How do I delete pages from a PDF?",
        a: "Select the pages you want gone (click to select several) and press Delete. The pages disappear from the arrangement immediately; the original file on your disk is untouched.",
      },
      {
        q: "Can I move a page to the start or end?",
        a: "Yes — drag it there, or use the small arrows under each thumbnail to nudge it one position at a time.",
      },
      {
        q: "Does the saved document keep the quality of the original?",
        a: "Yes. Pages are copied as-is; rotation and order are metadata changes. Text, images and forms come through exactly as they were.",
      },
    ],
  },
  {
    id: "add-page-numbers",
    name: "Add Page Numbers",
    seoTitle: "Add Page Numbers to a PDF Online — Free",
    short:
      "Add page numbers to a PDF free — any corner, “Page 3 of 12” styles, custom start number, cover-page skip. No sign-up, nothing uploaded.",
    tagline: "4 formats, 6 positions, start anywhere.",
    category: "pdf",
    icon: "ordered",
    keywords:
      "add page numbers to pdf number pdf pages pdf page numbering insert page numbers in pdf stamp page numbers on pdf pdf pagination page numbers footer header start numbering from page 2 no watermark free",
    intro:
      "Stamp page numbers onto a PDF that never got them — scans, merged files, exports from tools that forgot. Choose the corner, the format (“3”, “3 / 12”, “Page 3 of 12” or “- 3 -”), where numbering starts (so page 1 of the file can be page 4 of the report), and whether the cover page stays untouched. A live preview line shows exactly what a page will read. The numbers are drawn into a fresh copy of your file in the browser — the original is never modified, and nothing is uploaded.",
    howTo: [
      "Drop in your PDF.",
      "Pick the format, position, font size and colour; set the starting number if the file is part of a larger document.",
      "Tick “leave the first page unnumbered” for covers, then press Add page numbers.",
    ],
    faq: [
      {
        q: "Can I start numbering from a number other than 1?",
        a: "Yes — set “Start numbering at”. If your PDF is chapter 2 starting on page 41, type 41 and the first page is numbered 41, 42, 43…",
      },
      {
        q: "How do I keep the cover page clean?",
        a: "Tick “Leave the first page unnumbered”. Numbering then starts on the second page, and “of N” counts only the numbered pages.",
      },
      {
        q: "Can I put numbers in the header instead of the footer?",
        a: "Yes — the position list covers all six spots: top or bottom, left, centre or right, with a distance-from-edge setting to keep clear of margins and crop marks.",
      },
      {
        q: "Will it number every page of a huge document?",
        a: "Yes — numbering runs over the entire document, however long. It is drawn on your device, so document size only affects how long the save takes, not whether it works.",
      },
    ],
  },
  {
    id: "watermark-pdf",
    name: "Watermark PDF",
    seoTitle: "Watermark a PDF Free Online — Text Watermark",
    linksHeading: "Related PDF tools",
    links: [
      { href: "/tools/organize-pdf-pages", label: "Rearrange PDF pages" },
      { href: "/tools/merge-pdf", label: "Merge PDF files free" },
      { href: "/tools/split-pdf", label: "Split a PDF into pages" },
      { href: "/tools/edit-pdf", label: "Edit PDF text, sign & OCR" },
    ],
    short:
      "Add a text watermark to a PDF free — DRAFT or CONFIDENTIAL at any angle, colour and opacity, with a live preview. No sign-up, nothing uploaded.",
    tagline: "Stamp text across every page — tiled, live preview.",
    category: "pdf",
    icon: "stamp",
    keywords:
      "watermark pdf add watermark to pdf confidential stamp draft stamp on pdf text watermark on pdf copy proof watermark stamp every page of a pdf pdf mark confidential free no sign up without uploading",
    intro:
      "Stamp a text watermark across your PDF — DRAFT across a proposal, CONFIDENTIAL across a report, a name or an email address across a portfolio you send out. Set the angle, colour, size and opacity, place it once in the centre or tiled across every page, and watch the live preview: it renders your document's actual first page with the watermark exactly as it will be burned in. Choose the pages to stamp, save, done — all in your browser.",
    howTo: [
      "Drop in your PDF and type the watermark text.",
      "Play with size, angle, colour, opacity and layout (once or tiled) — the preview updates instantly on your real first page.",
      "Press Add watermark and download the stamped PDF.",
    ],
    faq: [
      {
        q: "Can the watermark be removed later?",
        a: "No — it is drawn into the page content itself, not layered on top like a comment. That is the point of a watermark: it travels with every copy, printout and screenshot of the page.",
      },
      {
        q: "What opacity should I use?",
        a: "Around 15–25% keeps the text readable underneath while staying unmistakable. The live preview shows the trade-off on your own document, so adjust until it looks right.",
      },
      {
        q: "Can I watermark only some pages?",
        a: "Yes — the pages box takes single pages and ranges (1-3, 5). Leave it empty to stamp every page.",
      },
      {
        q: "Does the preview show my actual document?",
        a: "Yes — it is not a mock-up. The preview renders page 1 of your PDF with the watermark painted on top, in your browser. What you see is what gets saved.",
      },
    ],
  },
  {
    id: "extract-pdf-text",
    name: "Extract PDF Text",
    seoTitle: "Extract Text from PDF Online — Free .txt",
    short:
      "Extract text from a PDF free — pull the words out of any text-based PDF into a clean .txt file, in your browser. Nothing is uploaded.",
    tagline: "Copy the words out — scanned ones too, with OCR.",
    category: "pdf",
    icon: "scan",
    keywords:
      "extract text from pdf copy text from pdf pdf to text pdf text extractor get words out of pdf save pdf as txt pdf to plain text copy locked pdf text pdf copy paste text select text in pdf free",
    intro:
      "Get the words out of a PDF and into plain text you can paste anywhere — into Word, an email, a translation tool, a search. Pick the pages or take the whole document; you get a word and character count, a preview, and a clean UTF-8 .txt download. This works on PDFs with a real text layer (Word, LaTeX, browser exports — most PDFs in the wild). Scanned documents are images and need OCR; this tool tells you honestly when that is the case instead of handing you an empty file.",
    howTo: [
      "Drop in your PDF.",
      "Choose the pages to read — leave the box empty for the whole document.",
      "Press Extract text, read the preview, and download the .txt file.",
    ],
    faq: [
      {
        q: "Why does my PDF extract no text?",
        a: "The PDF is almost certainly a scan — photographs of pages, with no characters inside. Turning scans into text needs OCR (optical character recognition), which is a different technology; this tool would rather tell you plainly than pretend.",
      },
      {
        q: "Does it keep the formatting of the PDF?",
        a: "No — and that is deliberate. You get clean, continuous text: perfect for searching, translating, quoting and pasting, without the layout fights that PDF-to-Word converters lose. The .txt download is UTF-8 and opens in every editor.",
      },
      {
        q: "Can I extract text from a locked PDF?",
        a: "Not if it is encrypted — a password-protected PDF (even one that only restricts printing or copying, not opening) is stopped with a clear message, because the engine refuses encrypted files outright. Remove the protection first, or use the Edit PDF tool, which can open a protected file when you type its password.",
      },
      {
        q: "Is my document's text sent anywhere?",
        a: "No. The text layer is read and the .txt built entirely in your browser — the same privacy rule as every FreeSeak tool.",
      },
    ],
  },
  {
    id: "edit-pdf-metadata",
    name: "Edit PDF Metadata",
    seoTitle: "Edit PDF Metadata Online — or Scrub It",
    short:
      "View and edit PDF metadata free — change the title, author, subject and keywords, or scrub them all before sharing. No sign-up, nothing uploaded.",
    tagline: "Title, author, keywords — or scrub them clean.",
    category: "pdf",
    icon: "tags",
    keywords:
      "pdf metadata editor change pdf title change pdf author edit pdf properties pdf document information remove pdf metadata strip pdf metadata scrub pdf clean pdf before sharing pdf keywords pdf privacy leak",
    intro:
      "Every PDF carries hidden baggage: title, author, subject, keywords — and the author field quietly leaks real names, usernames and internal paths from the machine that made it. This tool shows you exactly what your PDF says about you, lets you edit any field, and offers a one-click scrub that clears everything before you share the file. Recruiters, clients and strangers receive only what you choose to reveal. The file is rewritten in your browser; nothing is uploaded.",
    howTo: [
      "Drop in your PDF — its current metadata fills the form, so you can see what it leaks.",
      "Edit any field, or press “Clear all fields” to scrub everything.",
      "Save and download the rewritten PDF, ready to share.",
    ],
    faq: [
      {
        q: "What is PDF metadata?",
        a: "Information stored inside the PDF but not visible on its pages: title, author, subject, keywords, creator app and dates. PDF viewers and search engines read it — and so does anyone who opens the file's properties.",
      },
      {
        q: "Why would I want to remove metadata?",
        a: "Because it leaks. Word and Google Docs write your account name into the author field; internal filenames survive in the title. If you are sending a CV, a contract or anything sensitive outside your organisation, scrubbing metadata is basic hygiene.",
      },
      {
        q: "Does editing metadata change the document's pages?",
        a: "No — not a pixel. The pages, text, images and formatting are copied through untouched; only the information dictionary is rewritten.",
      },
      {
        q: "What about the creation and modification dates?",
        a: "They are rewritten with the save, like any PDF editor does. The scrub also removes the XMP metadata packet that modern PDFs carry alongside the classic fields — so your file ships without its old identity. One deliberate leftover: every FreeSeak-generated PDF is stamped “FreeSeak (freeseak.com)” as its producer — the same visible-in-properties signature all our downloads carry. The original file on your disk is never modified.",
      },
    ],
  },
  {
    id: "compress-pdf",
    name: "Compress PDF",
    seoTitle: "Compress PDF — Smaller Files, Target 100 KB",
    short:
      "Compress PDF files to a smaller size free — safe lossless mode, strong mode, or an exact target like 100 KB with honest before/after sizes. Nothing uploaded.",
    tagline: "Safe and strong modes — never worse than the original.",
    category: "pdf",
    icon: "archive",
    keywords:
      "compress pdf reduce pdf file size make pdf smaller pdf compressor shrink pdf compress pdf without losing quality pdf size reducer pdf too big for email compress pdf to 100kb 200kb free no limit batch compress",
    intro:
      "Make PDFs smaller — with the honesty the big tools skip. Safe mode re-packs the file internally: text stays text, quality stays identical, and savings depend on how bloated the original was. Strong mode rebuilds each page as an image at the resolution you choose — the big cuts (often 40–80%) that make email attachments and upload portals happy — and tells you plainly that text stops being selectable. Or set an exact target: Target mode searches DPI and quality combinations until your file fits a budget — 100 KB, 500 KB, 800 KB, 1 MB, 10 MB, or any number you type — handing back the highest quality that fits (or the closest possible, with an honest note). Either way you see before → after sizes per file, and if a file cannot be beaten, you get your original back untouched with a note, never a worse file.",
    howTo: [
      "Drop in one PDF or a whole batch.",
      "Pick a mode — Safe (keep text as text) or Strong (rasterise pages for the biggest cuts), and set the resolution and quality for Strong.",
      "Press Compress and check the before → after sizes, then download.",
    ],
    faq: [
      {
        q: "Which mode should I choose?",
        a: "Try Safe first — it can only help, never harm. Need a specific size for an upload portal or email limit? Use Target: type 100 KB, 200 KB or any budget and the tool finds the highest quality that fits. If the PDF is for reading (not for text search or forms), Strong gives you manual control of DPI and quality: pick 120 DPI and quality 75 for email-sized files, or 150 DPI if the document will be printed.",
      },
      {
        q: "How much smaller will my PDF get?",
        a: "Safe mode: usually 5–20% on bloated files, sometimes nothing on already-optimized ones — and you are told exactly which. Strong mode: typically 40–80%, because pages become optimized JPEG images. Target mode: whatever your budget is — every result shows its real numbers, and impossible budgets return the closest achievable size with a note, never an error.",
      },
      {
        q: "Will compressing damage my document?",
        a: "Safe mode cannot — it is lossless. Strong mode changes the document's nature: pages become pictures, so text is no longer selectable or searchable and fine print softens at low DPI. The tool says this before you commit, not after.",
      },
      {
        q: "Is there a file-size or daily limit?",
        a: "No. Compression runs on your device, so there is no server metering your usage — drop a batch, compress them all, come back tomorrow, same story.",
      },
    ],
  },
  {
    id: "compress-image",
    name: "Compress Image",
    seoTitle: "Compress Image to 10KB / 20KB / 50KB / 100KB — Free",
    short:
      "Compress JPG, PNG and WebP images free — to 10 KB, 20 KB, 50 KB, 100 KB or any exact target you type. No sign-up, no limits, nothing uploaded.",
    tagline: "Hit an exact KB target, no visible loss.",
    category: "image",
    icon: "image-down",
    keywords:
      "compress image compress jpg compress png compress webp reduce image file size make image smaller shrink photo image compressor online free compress image to 10kb compress image to 20kb compress image to 50kb compress image to 100kb compress image without losing quality photo compressor for email reduce image size for website upload image too big compress without uploading no sign up",
    intro:
      "Shrink JPG, PNG and WebP files to the size you actually need. Pick a quality level, set an exact target such as 100 KB and let the compressor find the highest quality that fits, or start from a preset — web & email, high quality, smallest file. You can also cap the longest edge, which is handy for photos from modern phones. Everything runs in your browser: your images are never uploaded to a server, which is also why there are no file-size limits, no queues and no account.",
    howTo: [
      "Drop your images onto the page, click to browse, or paste them from the clipboard.",
      "Choose how much to compress: a quality slider, an exact target size (for example 100 KB), or a preset.",
      "Optionally cap the longest edge or change the output format, then press Compress.",
      "Check the before → after sizes and download your images — one by one or all at once.",
    ],
    faq: [
      {
        q: "How do I compress an image to 100 KB?",
        a: "Switch to Target size, type 100 (or tap the 100 KB chip) and press Compress. The tool tests quality levels automatically and returns the highest quality that fits under 100 KB. If 100 KB is genuinely impossible for an image, you get the closest possible file with an honest note — never an error.",
      },
      {
        q: "Will compressing reduce the quality of my image?",
        a: "JPG and WebP compression discards some detail — at quality 70–90 the difference is usually invisible. PNG is lossless, so it keeps every pixel but shrinks far less; pair it with a size cap for real savings. The quality slider lets you make that trade-off yourself.",
      },
      {
        q: "Are my images uploaded to a server?",
        a: "No. Decoding, resizing and re-encoding all happen inside your browser — the files never leave your device. Close the tab and everything is gone.",
      },
      {
        q: "Why didn't my PNG get smaller?",
        a: "PNG is a lossless format: re-encoding it alone barely changes the size. Set “Resize large images” to cap the longest edge (1920 px, for example), or save as JPG / WebP — those formats compress photos much more effectively.",
      },
    ],
    /* v1.8.0 (M5): the compress guide was the site's thinnest route
       (1 internal link in the M0 audit) — it belongs next to the tool
       that does the job. */
    links: [
      {
        href: "/guides/compress-images-without-uploading",
        label: "Guide: how to compress images without uploading them",
      },
    ],
  },
  {
    id: "resize-image",
    name: "Resize Image",
    seoTitle: "Resize Image to Exact Pixels — Free & Online",
    short:
      "Resize images to exact pixel dimensions, a percentage, or social media sizes like Instagram — and convert JPG, PNG, WebP. Free, private.",
    tagline: "Exact pixels, ratios or social presets.",
    category: "image",
    icon: "scaling",
    keywords:
      "resize image image resizer change image size resize photo resize png resize jpg resize image online free resize for instagram resize image to 1080x1080 social media image sizes youtube thumbnail size resize without losing quality image dimension converter scale image crop to size resize and convert format webp no sign up",
    intro:
      "Make any image the exact size you need — no design app required. Scale by percentage, set just the width or height (the other side follows automatically), demand exact dimensions with a centred crop, fit inside a box, or tap a one-click preset for Instagram, YouTube thumbnails, Facebook, X, LinkedIn, Pinterest, Full HD and 4K. Convert between JPG, PNG and WebP in the same step, and decide for yourself whether smaller images may be enlarged. As with every FreeSeak tool, the resizing happens entirely in your browser — nothing is uploaded.",
    howTo: [
      "Drop your images in, browse, or paste them from the clipboard.",
      "Pick a resize mode — percentage, one side, exact size, fit inside, or a social preset.",
      "Optionally convert the format, adjust quality, and set a background colour for transparent areas when saving as JPG.",
      "Press Resize, check the new dimensions, and download — individually or all at once.",
    ],
    faq: [
      {
        q: "How do I resize an image for Instagram or a YouTube thumbnail?",
        a: "Choose the Presets mode and tap the size you need — Instagram post (1080 × 1080), Story (1080 × 1920), YouTube thumbnail (1280 × 720) and more. Your image is scaled and centre-cropped to exactly that size, so nothing is distorted.",
      },
      {
        q: "How do I resize without distorting the picture?",
        a: "Every mode except “Stretch to fill” keeps the original proportions. With exact sizes, the default “Keep aspect ratio” setting trims a little from the edges instead of stretching — the same approach social networks use themselves.",
      },
      {
        q: "Can I make an image bigger?",
        a: "Yes — by default smaller images are kept at their original size instead of being blurred by upscaling. Tick “Allow enlarging” if you genuinely need a larger canvas; some softness in the result is normal.",
      },
      {
        q: "Is my image uploaded anywhere?",
        a: "No. Resizing runs 100% in your browser — the file never leaves your device, and there is no size limit and no sign-up.",
      },
    ],
  },
  {
    id: "enhance-image",
    name: "Enhance Image",
    seoTitle: "Enhance Blurry Photos Online — Upscale 2×/4×",
    short:
      "Enhance blurry photos free in your browser — denoise, sharpen, fix colors and exposure, upscale 2× / 4×. No sign-up, nothing uploaded.",
    tagline: "Denoise, sharpen, fix colours — upscale 2× or 4×.",
    category: "image",
    icon: "sparkles",
    keywords:
      "enhance image photo enhancer improve image quality upscale image image upscaler upscale 2x upscale 4x denoise photo remove noise sharpen image fix blurry photo brighten dark photo color correction auto enhance image increase image resolution make image clearer enlarge photo without losing quality image enhancement online free no sign up",
    intro:
      "Bring out detail in dull, noisy or blurry photos without uploading anything anywhere. Enhance Image fixes exposure and color, removes noise, sharpens edges and can upscale your picture 2× or 4× — all inside your browser. Start from a one-click Auto-tune that scans your photo for noise, blur and color casts, or a preset (Photo, Portrait, Text & Scan), then fine-tune every slider and compare with the Before / After handle. Because the work happens on your device, there is no sign-up, no watermark and no waiting queue.",
    howTo: [
      "Drop an image onto the page, click to browse, or paste it from the clipboard.",
      "Press Auto-tune for a one-click fix, or start from a preset — Auto, Photo, Portrait or Text & Scan.",
      "Fine-tune the sliders: noise removal, sharpening, clarity, brightness, contrast, colors and warmth.",
      "Optionally upscale 2× or 4×, rotate or flip the image, and pick the output format and quality.",
      "Drag the Before / After handle to compare, then press Download — the result is saved straight to your device.",
    ],
    faq: [
      {
        q: "Are my photos uploaded to a server?",
        a: "No. The enhancer is a small program that runs inside your browser tab: the image is decoded, improved and re-encoded on your own device. Nothing is sent over the network — which is also why there is no sign-up, no queue and no waiting.",
      },
      {
        q: "How does the upscaling work?",
        a: "Pick 2× or 4× and the tool rebuilds your photo at the larger size with bicubic resampling, then sharpens edges so the result stays crisp instead of soft. It works best on old photos, screenshots and small web images that need to display or print larger.",
      },
      {
        q: "What does Auto-tune actually do?",
        a: "It scans your image for noise, blur, exposure problems, washed-out colors and color casts, then sets every slider to sensible values for that specific photo. Start from Auto-tune or a preset and still fine-tune anything by hand.",
      },
      {
        q: "Will enhancing make my file bigger?",
        a: "Usually yes — more detail and more pixels mean more data. You control the result by picking JPG or WebP and adjusting the quality slider, or PNG when you want lossless output. The confirmation notice always shows the final size.",
      },
      {
        q: "Which file types can I use?",
        a: "You can drop JPG, PNG, WebP, GIF, BMP and AVIF images, and save the result as JPG, PNG or WebP. Photos from modern phones work too — EXIF orientation is honored so they come out upright.",
      },
      {
        q: "Is there a file size limit or account needed?",
        a: "No account and no upload, so there is no server-side limit. Very large images (over 16 megapixels) are processed at a slightly reduced base size to keep your device responsive, and the final result is capped at 25 megapixels.",
      },
    ],
  },
  {
    id: "convert-image",
    name: "Image Converter",
    seoTitle: "Image Converter — JPG, PNG, WebP, AVIF, Free",
    short:
      "Convert images free online — JPG to PNG, PNG to JPG, WebP and AVIF, one file or a whole batch. No sign-up, nothing uploaded.",
    tagline: "JPG, PNG, WebP, AVIF — one file or a batch.",
    category: "image",
    icon: "repeat",
    keywords:
      "convert image jpg to png png to jpg webp to jpg convert to webp change image format image converter online free batch convert images png to webp jpg to avif avif converter convert photo to png transform image format convert without uploading no sign up",
    intro:
      "Switch images between JPG, PNG, WebP and AVIF — one file or a whole batch at once. Need a photo as a PNG for a design tool? A WebP that every modern browser shows for a fraction of the size? An AVIF for the smallest possible file? Drop the images in, pick the format, set the quality for lossy formats and convert. JPG, PNG, WebP, GIF and BMP files can all come in; PNG and WebP keep transparency, and images converted to JPG get a clean white background where transparency used to be. Everything happens in your browser — nothing is uploaded, and the AVIF option only appears when your browser can genuinely encode it, so the tool never offers what it can't deliver.",
    howTo: [
      "Drop your images onto the page, click to browse, or paste them from the clipboard.",
      "Pick the output format — JPG, PNG, WebP or AVIF (AVIF shows only in browsers that support it).",
      "For JPG, WebP and AVIF, choose the quality with the slider; PNG is always lossless.",
      "Press Convert and download your images — one by one or all at once as a zip.",
    ],
    faq: [
      {
        q: "Will converting my image reduce its quality?",
        a: "Converting to PNG is lossless — every pixel survives. Converting to JPG, WebP or AVIF re-compresses the image, but at quality 90 and above the difference is usually invisible. For the smallest files, prefer WebP or AVIF over JPG at the same quality.",
      },
      {
        q: "What happens to transparency when I convert a PNG to JPG?",
        a: "JPG has no transparency, so transparent areas are filled with white — never black. Keep PNG or WebP if you need the transparent background to stay transparent.",
      },
      {
        q: "Why can't I select AVIF?",
        a: "AVIF encoding is only built into Chromium browsers (Chrome, Edge, Brave). If the option is missing, your browser can't encode AVIF — the tool hides it instead of handing you a broken file. Every browser on this page can convert to JPG, PNG and WebP.",
      },
      {
        q: "Are my images uploaded to a server?",
        a: "No. Decoding and re-encoding run entirely inside your browser — the files never leave your device, which is also why there are no limits and no account.",
      },
    ],
  },
  {
    id: "crop-image",
    name: "Crop & Rotate Image",
    seoTitle: "Crop & Rotate Images Online — Straighten Too",
    short:
      "Crop images free online — drag a box, lock ratios like 1:1 or 16:9, rotate, flip, straighten crooked scans. Full-resolution download, nothing uploaded.",
    tagline: "Drag a box, lock a ratio, straighten, rotate and flip.",
    category: "image",
    icon: "crop",
    keywords:
      "crop image online image cropper cut picture crop to square crop 16:9 aspect ratio cropper rotate image flip image mirror photo turn picture sideways straighten photo crop tool free crop without uploading no sign up",
    intro:
      "Crop, rotate and flip images with a drag-anywhere selection box. Pull the box over what you want to keep, lock an aspect ratio — 1:1 for profile pictures, 16:9 for thumbnails and covers, 4:3 and 3:2 for classic photo shapes — or crop completely free-form. Straighten a sideways photo with 90° rotation steps and mirror it horizontally or vertically when the shot is backwards. The preview is scaled to fit your screen, but the download always comes out at the full resolution of your selection, and you choose JPG, PNG or WebP for the result. As with every FreeSeak tool, the whole thing runs in your browser — nothing is uploaded anywhere.",
    howTo: [
      "Drop an image onto the page, click to browse, or paste it from the clipboard.",
      "Drag the corners of the selection box over the part you want to keep, or lock an aspect ratio like 1:1 first.",
      "Use the rotate and flip buttons, or the Straighten slider for crooked scans and tilted horizons.",
      "Pick the output format and quality, then press Download — the crop is saved at full resolution.",
    ],
    faq: [
      {
        q: "How does the Straighten slider work?",
        a: "It tilts the photo by up to 15° in either direction to fix a crooked scan or a tilted horizon. The frame automatically tightens to the largest straight rectangle that stays fully inside the tilted image — so the corners are always real image, never white gaps, and whatever you see selected is exactly what downloads.",
      },
      {
        q: "Does cropping reduce the quality of my image?",
        a: "No. Cropping just selects pixels — the part you keep is saved at its original, full resolution. The one honest exception: images larger than the browser's ~16-megapixel canvas cap are scaled to the largest browser-safe size, and the tool tells you when that happens. Only the format choice otherwise matters: saving as JPG or WebP re-compresses, PNG is lossless.",
      },
      {
        q: "Can I crop to an exact ratio like 1:1 or 16:9?",
        a: "Yes — tap the ratio chip and the box locks to it while you drag. Free lets you draw any rectangle. The selection size in pixels is shown live under the preview.",
      },
      {
        q: "What do rotate and flip do to my crop?",
        a: "The preview always shows exactly what you'll get: rotation and flips are applied first, and the crop box lives on the rotated image. Changing rotation or flipping resets the box to the full image so nothing drifts out of view.",
      },
      {
        q: "Is my image uploaded to a server?",
        a: "No. The crop, rotation and re-encode all happen inside your browser — your image never leaves your device.",
      },
    ],
  },
  {
    id: "favicon-generator",
    name: "Favicon Generator",
    seoTitle: "Free Favicon Generator — Full Icon Pack & ICO",
    short:
      "Generate a complete favicon pack free — favicon.ico, SVG, maskable Android icons, Windows tiles, apple-touch-icon, manifest + the HTML snippet. No uploads.",
    tagline: "One image in — a complete modern icon pack out.",
    category: "image",
    icon: "globe",
    keywords:
      "favicon generator create favicon favicon ico apple touch icon site icon website icon favicon pack maskable icon favicon svg browserconfig mstile tile color web app manifest pwa icons free favicon maker online generate favicon from image no sign up",
    intro:
      "Turn one image into every icon a modern website needs. Drop in a square logo (non-square images are centre-cropped automatically) and the generator produces a real multi-size favicon.ico with 16, 32 and 48 px entries, PNG icons for modern browsers, the 180 px apple-touch-icon for iOS home screens, 192 and 512 px Android icons plus maskable variants that survive Android's icon cropping, an SVG favicon, a Windows tile with browserconfig.xml, a site.webmanifest with your brand colours, and a README with the exact HTML to paste into your <head>. Everything arrives as one zip, ready to drop into your site's root folder. The whole pack is generated in your browser — your logo never touches a server.",
    howTo: [
      "Drop your logo onto the page — square and at least 512 × 512 px gives the sharpest results.",
      "Optionally type your site name; it goes into the webmanifest.",
      "Press Generate favicon pack and check the previews at real sizes.",
      "Download the zip, copy the files into your website's root folder and paste the HTML snippet into your <head>.",
    ],
    faq: [
      {
        q: "What exactly is in the favicon pack?",
        a: "A favicon.ico containing 16, 32 and 48 px icons in one file, ten PNGs (16, 32, 48, 96, 150, 180, 192 and 512 px plus two maskable variants), a favicon.svg, browserconfig.xml with a Windows tile image, a site.webmanifest with your brand colours and icon links, and a README with step-by-step instructions and the HTML snippet.",
      },
      {
        q: "What is a maskable icon and why do I want one?",
        a: "Android launches crop icons into circles, squircles and other shapes depending on the device. A maskable icon puts your logo in the middle of a solid-colour tile with a safe margin, so whatever shape the launcher crops it into, the artwork survives. Without one, Android zooms into your regular icon and can cut the edges off.",
      },
      {
        q: "Does my image need to be square?",
        a: "No — non-square images are centre-cropped to a square automatically. But a square source means nothing important gets cut off, and at least 512 × 512 px keeps the large icons sharp. If your image is smaller, the pack still generates and you get an honest warning about upscaling.",
      },
      {
        q: "Why do browsers still show my old favicon?",
        a: "Browsers cache favicons very aggressively. After uploading the new files, hard-refresh with Ctrl+F5 (Windows) or Cmd+Shift+R (Mac) — or test in a private window. The README in the pack reminds you of this too.",
      },
      {
        q: "Is my logo uploaded anywhere?",
        a: "No. The icons, the .ico file, the manifest and the zip are all built inside your browser — your logo never leaves your device.",
      },
    ],
  },
  {
    id: "tone-image",
    name: "Curves & Levels",
    seoTitle: "Image Curves & Levels — Histogram Tone Editor",
    short:
      "Fix exposure like a pro: levels with black, white and gamma points plus an RGB curve editor on a live histogram. In your browser, nothing uploaded.",
    tagline: "Histogram-driven levels and curves — pro tonal control.",
    category: "image",
    icon: "activity",
    keywords:
      "image curves editor photo levels adjustment histogram photo editor gamma correction black point white point tone curve rgb curves exposure fix tone mapping contrast curve photo tone editor online curves tool free no upload",
    intro:
      "Curves and Levels are the two tools every photo editor borrows from professional darkrooms, and here they run on a live histogram in your browser. Levels sets where true black, true white and the middle gamma sit for your picture; the curve editor bends individual R, G, B or the master channel to lift shadows, mute highlights or build the faded-film looks social feeds love. The histogram redraws as you move a point, so you can see clipped channels instead of guessing. Because the engine runs on your device, a 12-megapixel photo maps in milliseconds and nothing is uploaded — the download is built locally, with every metadata payload stripped by the re-encode.",
    howTo: [
      "Drop a photo onto the page, click to browse, or paste it from the clipboard.",
      "Read the histogram, then press Auto to set black and white points from the data.",
      "Adjust levels: black point, white point and the gamma slider between them.",
      "Switch to the Curves tab and drag points on the master or an R/G/B channel.",
      "Download the result — JPG, PNG or WebP, at the exact pixels you see.",
    ],
    faq: [
      {
        q: "What does the histogram actually show me?",
        a: "Four mini-charts in one: how many pixels sit at each brightness level for red, green, blue and overall luma. A spike jammed against the left edge means crushed blacks (detail lost forever), against the right edge blown highlights. Moving a curve point while watching the histogram move is the fastest way to learn tonal editing.",
      },
      {
        q: "Levels or curves — which should I use?",
        a: "Levels for the quick, safe fixes: set black and white points, nudge gamma. Curves for everything else — raising the mid-tones without touching the extremes, per-channel colour grading, or the classic S-curve for contrast. You can switch between them; both apply as one reversible step, and nothing is final until you download.",
      },
      {
        q: "Will curves ruin my photo's colours?",
        a: "Not if you edit the master curve only — it shifts brightness evenly across channels. Colour casts come from per-channel curves, which is exactly how you fix them: a slight blue-channel lift cools a warm photo. The preview always shows the true result before you download.",
      },
      {
        q: "Is my photo uploaded to a server?",
        a: "No. The histogram, the curves and the final encode all run inside your browser tab. You can load the page, disconnect from the internet and keep working — nothing is sent anywhere, and there is no sign-up.",
      },
    ],
  },
  {
    id: "retouch-image",
    name: "Retouch Photo",
    seoTitle: "Retouch Photos Online — Blur, Clone, Smooth",
    short:
      "Retouch photos free in your browser: blur a stranger, smooth skin, desaturate a distracting patch or clone a clean area over a flaw. No uploads.",
    tagline: "Brush-based blur, clone, sharpen and desaturate — locally.",
    category: "image",
    icon: "brush",
    keywords:
      "retouch photo online photo retouching brush blur part of photo clone stamp online smooth skin photo remove stranger from photo hide number plate desaturate area spot heal alternative local edit brush photo editor free no upload",
    intro:
      "Some fixes are local: a stranger in the corner, a house number on a wall, a shiny patch of skin. Retouch Photo gives you four brushes — blur, sharpen, desaturate and clone — driven by the same deterministic pixel engine as the whole suite: strokes replay deterministically, clone samples from before the stroke started so it never feeds back on itself, and a marquee selection can scope every brush move to the area you care about. Everything happens in your browser: the picture is decoded in this tab, brushed in this tab, and the download is built on your device. No account, no queue, no watermark — and no copy of your photo on anybody else's server.",
    howTo: [
      "Drop the photo you want to fix onto the page.",
      "Pick a brush: Blur to soften, Sharpen to crisp, Desaturate to calm colour, Clone to copy a clean patch.",
      "Set the size and strength sliders, then paint over the area.",
      "For clone, pick a source spot first — the brush copies from there as you paint.",
      "Download the retouched photo — the original pixels are never modified, so mistakes cost nothing.",
    ],
    faq: [
      {
        q: "Which brush do I use to hide a stranger or a car plate?",
        a: "Blur with a high strength is the honest everyday choice — the detail becomes unreadable while the area still looks natural. For stronger guarantees use Privacy Guard instead: its blackout and pixelate regions are irreversible on export by design.",
      },
      {
        q: "How does the clone brush work?",
        a: "You set a source point, then paint where the content should appear — the brush copies from the offset source, like a rubber stamp that follows your stroke. It reads from the state before your stroke began, so repeated passes never smear into mush.",
      },
      {
        q: "Can I fix a whole portrait's skin?",
        a: "Yes, with restraint: desaturate or blur at low strength over the shiny areas. The brush strength slider is your friend — natural beats perfect. The marquee selection keeps the effect off eyes and mouth.",
      },
      {
        q: "Does retouching upload my photo anywhere?",
        a: "No — that is the whole point of the way this is built. The strokes are applied by a small program running in your browser tab, and the download is produced on your own device. Close the tab and every trace is gone.",
      },
    ],
  },
  {
    id: "privacy-guard",
    name: "Privacy Guard",
    seoTitle: "Photo Privacy Guard — Remove GPS & Blur Faces",
    short:
      "See what your photo reveals — GPS, camera, dates — then blur, pixelate or blackout faces and documents. Metadata stripped on every export.",
    tagline: "Metadata inspector + irreversible redaction — the privacy moat.",
    category: "image",
    icon: "shield",
    keywords:
      "remove gps from photo photo metadata remover exif remover online blur face in photo pixelate image redact document photo privacy checker what data does a photo contain scrub photo metadata hide location photo blur number plate anonymize photo free no upload",
    intro:
      "Every photo quietly carries a dossier: GPS coordinates, the camera make and model, timestamps, sometimes the software that edited it — and images of documents carry exactly what a fraudster wants. Privacy Guard reads that dossier straight from the bytes, in your browser, and shows you the honest list. Then it does something most online tools cannot: it alters the pixels themselves. Blur or pixelate a face, blackout a name or a plate — the redaction is baked into the exported file, not a reversible layer somebody could peel off. And because the export re-encodes the picture on your device, the download carries no EXIF, no GPS, no thumbnail: the metadata stays behind, by architecture.",
    howTo: [
      "Drop the photo onto the page — the inspector reads its metadata from the bytes, locally.",
      "Read the report: GPS presence, camera make and model, dates, software tags.",
      "Choose a redaction — Blur for a natural look, Pixelate for unmistakable cover, Blackout for documents.",
      "Drag a region over each face, plate or field; strength stays adjustable per region.",
      "Download — the export bakes the redaction into the pixels and strips every metadata payload.",
    ],
    faq: [
      {
        q: "What does my phone photo really reveal?",
        a: "Usually: GPS coordinates of where you stood, the phone model, the exact timestamp, sometimes the editing app. For ID documents, the image itself is the sensitive part — names, numbers, faces. The inspector lists what it finds in your specific file; you see the truth, not a generic warning.",
      },
      {
        q: "Is a blurred face really irreversible?",
        a: "In this tool, yes — and that is the point. The blur, pixelate or blackout is evaluated as part of the picture and baked into the exported pixels: there is no layer to switch off and no 'undo' data hidden in the file. Compare that with social platforms' own blur stickers, which famously leave the original recoverable in some cases.",
      },
      {
        q: "Blur, pixelate or blackout — when is each right?",
        a: "Blur for people and backgrounds where natural looks matter, pixelate when you want the cover to be obvious and unmistakable, blackout for text: names, addresses, account numbers on documents. Strength is adjustable per region, and you can stack all three.",
      },
      {
        q: "Does the export really strip the metadata?",
        a: "Yes — by architecture, not by an option. FreeSeak decodes your photo to raw pixels and re-encodes it on your device; EXIF, GPS and thumbnails simply do not exist in the output file. That is also why nothing is uploaded: the whole pipeline runs in this tab.",
      },
    ],
  },
  {
    id: "passport-photo",
    name: "Passport Photo Maker",
    seoTitle: "Passport Photo Maker — Official Sizes, Print Sheet",
    short:
      "Crop a selfie to official passport and visa sizes at 300 DPI and print a ready 4 × 6 sheet of copies. Runs in your browser — no uploads.",
    tagline: "Official specs, 300 DPI crops, 4 × 6 print sheets.",
    category: "image",
    icon: "contact",
    keywords:
      "passport photo maker passport photo size 35x45 2x2 inch visa photo tool id photo crop passport photo print sheet 600x600 dv lottery photo schengen photo resize official photo dimensions free passport photo online no upload",
    intro:
      "Every passport and visa application wants the photo in its own exact millimetre size — 35 × 45 for Schengen, 2 × 2 inches for the US, 50 × 70 for Canada — and print labs charge for the privilege. Passport Photo Maker holds the published specs at 300 DPI, centres a cover-crop you can nudge, and composes a print sheet on 4 × 6 inch photo paper with cut guides: the exact count of copies the sheet fits, laid out and downloadable as PNG. The crop and the sheet are computed entirely in your browser — your face never reaches a server, which is exactly the kind of biometric data that should never float through somebody else's queue. Size compliance is what this tool promises; lighting and head-pose rules stay with the official guide, and the panel links you to it honestly.",
    howTo: [
      "Drop a front-facing photo — even lighting, plain background, eyes level.",
      "Pick the official spec: US 2 × 2 in, Schengen 35 × 45 mm, UK, Canada, India and more.",
      "Nudge the crop frame so the head sits right; the spec's aspect is locked.",
      "Press Print sheet — the tool lays out every copy that fits a 4 × 6 sheet at 300 DPI.",
      "Download the single photo or the sheet, and print at exactly 100% scale.",
    ],
    faq: [
      {
        q: "Which sizes are included?",
        a: "The published specs for US (2 × 2 in, plus the 600 × 600 px digital variant), UK and Schengen (35 × 45 mm), India (35 × 45 mm), Canada (50 × 70 mm), Australia (35 × 45 mm), China (33 × 48 mm), UAE (35 × 45 mm, per the ICP photo specification) and Singapore (the ICA online 400 × 514 px submission size). Each carries its pixel size at 300 DPI — the number a print lab asks for.",
      },
      {
        q: "How do I print the sheet correctly?",
        a: "Download the 4 × 6 sheet and print it on 4 × 6 photo paper at exactly 100% scale — no 'fit to page'. The cut guides show where to trim. One sheet typically holds 4–8 copies depending on the spec, exactly what most applications ask for.",
      },
      {
        q: "Will the photo be accepted?",
        a: "The size and print layout are exact to the published millimetre specs — that is what this tool guarantees. Acceptance also depends on things a size tool cannot check: lighting, head height, expression and background rules. Read the official guide for your country before shooting, and use the linked notes in the panel.",
      },
      {
        q: "Is my face uploaded anywhere?",
        a: "No. The crop, the pixel sizing and the sheet layout all run inside your browser tab. A passport photo is the most identity-revealing image most people own — it is exactly the file that should never be uploaded to a random web service.",
      },
    ],
  },
  {
    id: "batch-image",
    name: "Batch Image Tools",
    seoTitle: "Batch Image Resize & Convert — One Recipe, One Zip",
    short:
      "Resize, convert or compress a whole folder of photos with one recipe — every file processed locally, results downloaded as a single zip.",
    tagline: "One recipe, many files, one zip — all in your browser.",
    category: "image",
    icon: "package",
    keywords:
      "batch image resize batch photo converter resize multiple images at once bulk image compressor convert images to webp batch bulk resize photos for web batch format converter multiple photos one zip bulk photo editor free no upload",
    intro:
      "Fifty photos that all need to become 1600-pixel WebP thumbnails. Twenty scans that must be JPGs under 500 KB. A portfolio that resizes to every social platform at once. Batch Image Tools takes one recipe — size, format, quality — and applies it to every file you drop, with a real progress job (not a spinner and hope), per-file result notes, and one zip download at the end. Each photo is decoded, resized and re-encoded in your browser: the folder never leaves your device, which matters twice over — for privacy, and because there is no upload time for the hundred megabytes you are processing. The recipe is exactly the Resize and Convert tools' shared engine, so 'what the batch does' is never a mystery.",
    howTo: [
      "Drop as many images as you need — or pick a folder where your browser supports it.",
      "Build the recipe: a size preset or custom dimensions, the output format, the quality.",
      "Press Run — the job bar shows real per-file progress you can watch or cancel.",
      "Read the result table: every file's output name, size and honest notes.",
      "Download everything as one zip, named cleanly per file.",
    ],
    faq: [
      {
        q: "How many files can I process at once?",
        a: "As many as your browser's memory allows — the files are processed one at a time and the finished blobs accumulate for the zip. A few hundred phone photos is realistic on a laptop; the job service shows live progress and the budget guard warns before memory gets tight.",
      },
      {
        q: "What exactly does one recipe apply?",
        a: "Size (a social preset, exact dimensions, fit-within or a percentage), format (JPG, PNG, WebP, AVIF, or keep each file's own) and quality for the lossy formats. It is the same engine the Resize and Convert tools use — applied to many files instead of one.",
      },
      {
        q: "Do you upload my photos to process them?",
        a: "No — and with a folder of personal photos, that is the whole point. Every file is decoded and re-encoded inside this tab; the zip is assembled locally. You can disconnect from the internet after the page loads and the batch still runs.",
      },
      {
        q: "What happens to files that fail?",
        a: "They are reported honestly in the result table — skipped with a reason, not silently dropped. The rest of the batch completes, and the zip contains everything that succeeded.",
      },
    ],
  },
  {
    id: "percentage-calculator",
    name: "Percentage Calculator",
    seoTitle: "Percentage Calculator — Of, Change, Discount",
    short:
      "Free percentage calculator: X% of Y, what percent one number is of another, and percentage increase or decrease. Instant, no sign-up.",
    tagline: "Percent of a number, what % it is, and how it changed.",
    category: "calc",
    icon: "percent",
    keywords:
      "percentage calculator percent of a number what percent of percentage change percentage difference percentage increase decrease calculator percent off discount calculator sale price tip calculator percent formula",
    intro:
      "The three percentage questions everyone has, answered instantly: what is X% of Y, X is what percent of Y, and how big is the percentage change from X to Y. Discounts, tips, price rises, exam scores, growth figures — type two numbers and read the answer. No formulas to remember, no calculate button.",
    howTo: [
      "Pick the card that matches your question — all three are on the page.",
      "Type your two numbers.",
      "Read the answer — it updates as you type.",
    ],
    faq: [
      {
        q: "How do I calculate a discount or sale price?",
        a: "Use the first card: enter the discount as the percentage and the original price as the number — the result is how much you save. Subtract it from the price for the sale price.",
      },
      {
        q: "How do I calculate percentage change?",
        a: "Percentage change = (new − old) ÷ |old| × 100. The third card does it for you: enter the old value and the new value. A positive result is an increase, a negative one a decrease.",
      },
      {
        q: "What is percentage difference good for?",
        a: "Price rises, salary changes, growth figures, exam score changes — any before/after comparison where you want the size of the change relative to where you started.",
      },
    ],
  },
  {
    id: "marla-kanal-converter",
    name: "Marla / Kanal / Sq Ft Converter",
    seoTitle: "Marla to Square Feet — Kanal, Gaz, Sq Yd",
    short:
      "Free land-unit converter for Pakistan: marla, kanal, square feet, gaz (sq yd), sq m and acres — with the honest split between the Punjab marla (272.25 sq ft) and the standard 225.",
    tagline: "Marla, kanal, gaz and sq ft — both marla values.",
    links: [
      { href: "/tools/punjab-registry-estimator", label: "Estimate registry costs for your plot" },
      { href: "/punjab-registry-costs", label: "Punjab registry expenses explained" },
    ],
    category: "calc",
    icon: "landmark",
    keywords:
      "marla to square feet kanal to sq ft land converter marla kanal gaz square yard sq m acre punjab marla 272.25 standard marla 225 plot size converter zameen area units marla into sq ft 5 marla plot 1 kanal square feet",
    intro:
      "Pakistani land listings live in marla and kanal, buyers think in square feet, and the two systems do not even agree on what a marla is: the Punjab Revenue marla is 272.25 sq ft (25 gaz), the standard marla used elsewhere is 225 sq ft (9 karm). This converter carries both, side by side, so a listing can never quietly mean the other one to you. Kanal (20 marla), gaz (square yards), square metres and acres convert in the same table.",
    howTo: [
      "Type the number your listing or deed says.",
      "Pick the unit it is written in — both marla and both kanal are there.",
      "Read the whole table: every unit, including both square-feet answers.",
    ],
    faq: [
      {
        q: "How many square feet is one marla?",
        a: "It depends which marla: 272.25 sq ft in the Punjab Revenue system (25 square gaz), 225 sq ft in the standard/imperial system used in most other areas. A 5-marla plot is therefore 1,361.25 sq ft in Punjab but 1,125 sq ft elsewhere — a real difference the size of a room.",
      },
      {
        q: "How many square feet is one kanal?",
        a: "20 marla, in both systems: 5,445 sq ft in the Punjab system, 4,500 sq ft in the standard one. The acre (43,560 sq ft) is roughly 8 kanal standard.",
      },
      {
        q: "Why do listings get this wrong?",
        a: "Because both numbers are in live use and the words are identical. When money is involved, ask which marla the seller means — then check it here before you agree on a rate per square foot.",
      },
    ],
  },
  {
    id: "age-calculator",
    name: "Age Calculator",
    seoTitle: "Age Calculator — Exact Years, Months & Days",
    short:
      "Free online age calculator — exact age in years, months and days, an age-as-on-date mode for forms, and a countdown to your next birthday. Private.",
    tagline: "Exact years, months and days.",
    category: "calc",
    icon: "cake",
    keywords:
      "age calculator how old am i calculate age in months and days age in years months days days until my next birthday birthday countdown date of birth age difference chronological age school admission age exact age age as on date age as of date age on specific date age calculator for form",
    intro:
      "Enter a date of birth and get the exact age in years, months and days — plus a countdown to the next birthday, with the day of the week it falls on. Need the age on a specific cut-off date instead of today? Fill in the as-on-date field and the age is calculated as of that day — the mode school admissions, exam forms and visa applications actually ask for. Leap-year birthdays are handled correctly.",
    howTo: [
      "Pick the date of birth.",
      "Read the exact age in years, months and days.",
      "For a cut-off age, fill in “Age as on” with the form's date — the age is recalculated as of that day.",
      "With the as-on field empty, check the line below for how long until the next birthday.",
    ],
    faq: [
      {
        q: "Which birthdays does it count correctly?",
        a: "All of them — including leap-year babies: February 29 is handled explicitly, and ages are computed with real calendar month lengths.",
      },
      {
        q: "Why do forms ask for age in years, months and days?",
        a: "School admissions, visas and some medical forms require exact age on a specific date. Enter that cut-off date in the “Age as on” field and the calculator gives you the age as of that day — not today's.",
      },
      {
        q: "What does “age as on date” mean?",
        a: "It is the age the person has reached on a particular date — for example “age as on 1 January 2027” on an admission form. The calculator computes the years/months/days between the date of birth and whatever date you put in the as-on field.",
      },
      {
        q: "How does it handle February 29 birthdays?",
        a: "In non-leap years the next birthday is counted on February 28, the last day of the birthday month — the convention most official forms use.",
      },
    ],
  },
  {
    /* v1.16.11 — the shared calculator (mode 1, FULL). One engine, three
       surfaces: this page, the estimator's popup and the pop-out window
       all run lib/calculator-engine through components/tools/calculator. */
    id: "calculator",
    name: "Calculator",
    seoTitle: "Calculator Online Free — Pop-out Desktop Window",
    short:
      "Free online calculator with a pop-out window that floats over your work — memory, history, percent key, keyboard support. No sign-up, nothing uploaded.",
    tagline: "Everyday maths — plus a pop-out that floats on your desktop.",
    links: [
      { href: "/tools/punjab-registry-estimator", label: "Estimate Punjab registry costs" },
      { href: "/tools/percentage-calculator", label: "Percentage questions, answered" },
    ],
    category: "calc",
    icon: "calculator",
    keywords:
      "calculator online calculator free online calculator basic calculator simple calculator pop out calculator floating calculator desktop calculator always on top calculator calculator window maths calculator math calculator percent calculator with percent key calculator with memory calculator with history keyboard calculator number cruncher quick calculator overlay calculator chrome edge firefox",
    intro:
      "The everyday calculator, with the feature that makes it stick: a Pop out button that lifts it into a small always-on-top window floating over whatever you are working on — a form, a spreadsheet, a listing — so the sums happen beside the work instead of in another tab. Stretch the window to any size, minimise it to a pill that sits in the corner, click it when you need it again. The maths is honest and standard: × and ÷ before + and −, a percent key that behaves the way desktop calculators taught you (200 + 10% = 220, 5,000,000 × 1% = 50,000), brackets, square, square root, reciprocal, π, a memory row, a tap-to-reuse history tape and full keyboard support. The pop-out works in Chrome, Edge and Firefox on desktop; Safari and phones use the excellent in-page calculator instead. History and memory live on this device only — nothing you type is uploaded anywhere.",
    howTo: [
      "Type or tap your calculation — the result updates live as you go, and = finalises it.",
      "For the always-on-top version, press Pop out (Chrome, Edge or Firefox on desktop): the calculator lifts into a small window you can stretch, minimise to a pill, and click to expand.",
      "Use the memory row (MC, MR, M−, M+) and the history tape to keep running totals — tap any past result to reuse it.",
      "On a keyboard, type naturally: digits, + − * / % ( ), Enter for equals, Backspace to undo, Esc or Delete to clear.",
    ],
    faq: [
      {
        q: "What does the pop-out do, and which browsers support it?",
        a: "Pop out lifts the calculator into a small always-on-top window (a browser Picture-in-Picture window) that floats over your other work — stretch it from any edge, minimise it to a pill showing the last result, click the pill to bring it back. It works in Chrome and Edge on desktop and in Firefox on desktop; Safari and mobile browsers do not offer the feature, so there the in-page calculator is the experience — the button simply does not appear where it cannot work.",
      },
      {
        q: "Does 200 + 10% give 220 here, like my desktop calculator?",
        a: "Yes — the percent key is contextual, exactly the way desktop calculators behave: as the right side of + or − it is a share of the number before it (200 + 10% = 220, 200 − 10% = 180); inside a × or ÷ chain it is a plain percent (200 × 10% = 20; 5,000,000 × 1% = 50,000 — the registry case). 50% on its own is 0.5. Multiplication binds before addition, so 100 + 50 × 2 = 200.",
      },
      {
        q: "Is my calculation history private?",
        a: "It lives in this browser's local storage on your own device — the last 20 calculations, tap any entry to reuse its result, clear it whenever you like. Nothing is uploaded, there is no account, and the registry popup never writes history at all. Close the tab and the working state is gone.",
      },
      {
        q: "Does the pop-out survive closing the FreeSeak tab?",
        a: "No — and that is a browser rule, not a choice: a Picture-in-Picture window belongs to the tab that opened it, so closing or refreshing the tab closes the pop-out too. Keep the FreeSeak tab open while the calculator floats. The browser's own title bar on the pop-out always shows the site's address; that is a security rule no website can change.",
      },
      {
        q: "Can I type instead of tapping?",
        a: "Yes — digits, + − * / % and brackets type straight into the calculator, Enter presses =, Backspace deletes the last character, and Esc or Delete clears. The keyboard works in the pop-out window too, while it is focused.",
      },
      {
        q: "How is the division by zero handled?",
        a: "With a friendly Error instead of a crash — 100 ÷ 0 shows Error and you carry on; nothing turns into NaN or Infinity on screen. The same guard covers √ of a negative number and 1/x of zero.",
      },
    ],
  },
  {
    id: "punjab-registry-estimator",
    name: "Punjab Registry Estimator",
    seoTitle: "Punjab Registry Estimator / Calculator — 236K & PLRA",
    short:
      "Punjab registry calculator & estimator — stamp duty, PLRA, mutation and FBR 236K/236C, filer or non-filer. Free, private, English & اردو.",
    tagline: "Registry costs before you reach the sub-registrar.",
    hideHeaderShort: true,
    category: "calc",
    icon: "landmark",
    keywords:
      "punjab registry calculator registry fee calculator pakistan stamp duty calculator punjab property registry fees stamp duty 1 percent plra fee mutation fee intkaal registry expenses property transfer charges punjabi registry cost calculator punjab registry cost estimator fbr 236k 236c filer non filer buyer seller withholding tax gift deed registry charges legal heir gift registry fee fard moqa kanal marla calculator registry area to value registry estimate urdu registry calculator zameen registry fees registry kharcha",
    intro:
      "Know your registry bill before you reach the sub-registrar. Enter the land and construction values (or let the built-in kanal/marla area calculator do it from the plot size and your rate), pick urban or rural, conveyance or gift, and list every buyer and seller with their share and filer status. The estimator then breaks down the complete 32-A challan — stamp duty, district council fee, PLRA fee, BOR, mutation — plus each person's FBR withholding (236K for buyers, 236C for sellers) at their exact filer or non-filer rate, the other expenses you add yourself, and how much a non-filer would save by becoming a filer. Special cases are covered: a gift to a legal heir pays a fixed Rs. 4,200 in 32-A fees (urban or rural, whatever the property value), and FBR taxes are skipped where the law skips them. Rates updated: December 2026 (rate set effective Nov 2026 — the date is printed under every result). Registry ka poora kharcha — stamp duty, PLRA fee aur mutation charges — yahin calculate karein, phir breakdown PDF, image ya WhatsApp par bhej dein. Every rate lives in one editable file, it works in English and اردو, exports with your own firm header — and like every FreeSeak tool, it runs entirely on your device.",
    howTo: [
      "Enter the land value and construction value — or click the ruler button and convert the plot from kanals and marlas at your rate per marla.",
      "Choose urban or rural, conveyance or gift deed, and constructed or non-constructed property; for gifts, say whether the receiver is a legal heir.",
      "List buyers and sellers with each person's share percentage and filer status — taxes are calculated per person, exactly as FBR charges them.",
      "Press Calculate for the full breakdown, then export it as a branded PDF, image or print sheet, send it on WhatsApp, or save it to history.",
    ],
    faq: [
      {
        q: "Registry kharcha kitna hoga — can I see it before visiting the office?",
        a: "Yes — that is exactly what this calculator is for. Fill in the property value (DC rate), urban or rural, sale or gift, and each party's share and filer status; the full bill appears on screen before you go: 32-A challan fees, FBR 236K/236C per person, and the filer-vs-non-filer difference. Export the PDF and carry it to the sub-registrar or your document writer.",
      },
      {
        q: "How is stamp duty calculated in Punjab?",
        a: "For a constructed property it is 1% of the total value plus 2% of the land value, plus a small base fee (Rs. 500 up to Rs. 5 lakh, Rs. 1,000 above). Non-constructed property pays 1% of the total value plus the same base fee. A gift to a legal heir is the special case: no stamp duty at all — a fixed Rs. 4,200 in 32-A fees (urban or rural, at any value).",
      },
      {
        q: "What is the PLRA fee on my property value?",
        a: "The PLRA charges a Rs. 3,600 base, then Rs. 100 for every full Rs. 100,000 of value above Rs. 36 lakh — so a Rs. 50 lakh plot pays Rs. 5,000 and a Rs. 10 lakh plot pays only the Rs. 3,600 base. Enter your value and the tool shows your exact PLRA line; on a gift to a legal heir it stays at the Rs. 3,600 base no matter the value.",
      },
      {
        q: "What are the FBR taxes 236K and 236C?",
        a: "They are the advance (withholding) income taxes on property transfers: section 236K is charged from the buyer and 236C from the seller, at different rates for filers and non-filers. This calculator applies them per person, on each person's exact share of the property value — the way they are actually charged — and shows how much each side would save by being a filer. Gifts to legal heirs are exempt from these taxes, and the estimator applies that exemption automatically.",
      },
      {
        q: "Are the estimates exact?",
        a: "They are careful estimates based on the rates shown next to every result (the effective date is always printed there, so it can never go stale), not a substitute for the sub-registrar's office. Actual challans can differ with district council variations, DC-rate assessments and rounding at the counter — always confirm the final figures with your sub-registrar or PLRA office before transacting.",
      },
      {
        q: "Does the calculator work in Urdu?",
        a: "Yes — toggle to اردو at the top of the tool and the entire interface switches, rendered in proper Nastaliq (Jameel Noori Nastaleeq, loaded only when you need it). PDF, image, print and WhatsApp exports come out in whichever language you are using, with your firm's name and details on the header if you set them in My Profile.",
      },
    ],
    links: [
      { href: "/punjab-registry-costs", label: "See the full Punjab registry costs breakdown" },
      /* v1.16.10: guide chips — dormant until each guide's publish flag
         flips in lib/guides.ts (tool-page gates unpublished guide links) */
      { href: "/guides/filer-vs-non-filer-registry-saving-punjab", label: "Filer vs non-filer: the registry saving explained" },
      { href: "/guides/mutation-intiqal-charges-punjab", label: "Mutation (intiqal) charges explained" },
    ],
  },
  {
    id: "qr-generator",
    name: "QR Code Generator",
    seoTitle: "Free QR Code Generator — No Expiration, Logo",
    short:
      "Free QR code generator with no expiration and no sign-up — static codes that never expire, your logo in the middle, photo art, animated codes, print sheets, test-scanned on your device.",
    tagline: "Design a QR code that matches your brand — and actually scans.",
    category: "prod",
    icon: "qr",
    keywords:
      "qr code generator free qr code generator make a qr code create qr code online qr maker custom qr code generator qr code with custom shapes qr code art photo qr code generator picture qr code halftone qr code qr code from image design animated qr code generator qr code gif apng qr code moving qr code qr code with logo gradient qr code colorful qr code round qr code dots qr code design colored corner eyes qr code qr code eye style wifi qr code generator qr code for wifi password vcard qr code business card qr mecard qr code email qr code sms qr code whatsapp qr code generator telegram qr code zoom meeting qr code qr code with phone number google maps qr code location qr code scan me qr code with text under it qr code with word in middle verified scannable qr code test scan qr code batch qr code generator multiple qr codes at once qr code sticker sheet qr code labels printable avery qr code sheet printable qr code labels qr code print size calculator url qr code png svg jpg webp download no watermark no sign up static qr code qr code for menu calendar event qr code add to calendar qr bitcoin qr code generator ethereum qr code crypto payment qr upi qr code generator upi payment qr code quiet zone qr code ascii qr code text qr code save qr code design qr code presets",
    intro:
      "Create a free QR code in seconds — and make it unmistakably yours. Encode a link, plain text, a Wi-Fi network your guests join with one scan, a contact card (vCard or MECARD), an e-mail draft, an SMS, a WhatsApp or Telegram chat, a Zoom meeting, a phone call, a map pin, a calendar event, a Bitcoin or Ethereum payment, or a UPI payment. Then design it: rounded, dotted, classy or diamond modules, corner eyes in their own colours, solid colours or gradients, a transparent background, your logo in the middle, word art built into the pattern — or turn a photo into the code itself with halftone art where every dark module's size follows the picture. Animate the colours as a looping GIF for chats, print a whole A4 sheet of labels in one click, and save your brand look as a preset for next time. Every single code is test-scanned on your device before you download it, so artistic never means broken. Download in print quality as PNG, JPG, WebP or scalable SVG, copy it straight to the clipboard, or make hundreds of codes at once as a zip. Everything is generated on your device — no sign-up, no watermark, and no expiry: these are static QR codes, so the data is encoded directly into the image and works forever, even offline.",
    howTo: [
      "Pick the QR type — link or text, Wi-Fi, contact card, e-mail, SMS, WhatsApp, Telegram, Zoom, phone call, map location, calendar event, crypto payment or UPI payment — and fill in the fields.",
      "Open the Design panel and make it yours: module shapes, corner-eye styles and colours, colours or gradients, a transparent background, a logo, a caption, word art — or pick Photo halftone and let a picture shape the code itself.",
      "Check the “Verified scannable” badge — every code is decoded back on your device before you download; if a design could not scan reliably, the tool tells you exactly what it did about it.",
      "Export your way: PNG, JPG, WebP or SVG; an animated GIF or APNG; a print-size PNG; a whole A4 sheet of labels; copy the image or a text version — or open Batch mode and make a whole numbered set as one zip. Save the look as a preset for next time.",
    ],
    faq: [
      {
        q: "Is this QR code generator really free?",
        a: "Yes — unlimited codes, unlimited downloads, no account, no watermark. FreeSeak tools run in your browser, so generating a QR code costs nothing to serve.",
      },
      {
        q: "Do QR codes from this generator expire?",
        a: "Never. These are static QR codes: the data is encoded directly into the image, so the code keeps working forever — there is no redirect service that can shut down, no expiry date and no tracking. You can even print one on paper and it scans decades later. And because everything is generated on your device, there is no sign-up and no account.",
      },
      {
        q: "What does a Wi-Fi QR code do when scanned?",
        a: "The phone offers to join that network instantly — no reading the password out loud, no typing it character by character. It works with Android and iOS cameras, and guests love it on café tables, guest rooms and reception desks.",
      },
      {
        q: "What do the SMS, WhatsApp, phone and map codes do when scanned?",
        a: "Each one opens the matching action instead of raw text: an SMS code opens the messages app with your number and draft pre-filled, a WhatsApp code opens a chat to your number (with your pre-filled message ready to send), a phone code opens the dialer with the number ready, and a map-location code opens Google Maps at the pin — perfect for shop signs, delivery notes and event invitations.",
      },
      {
        q: "What do the calendar, crypto and UPI codes do when scanned?",
        a: "A calendar code offers to save the event to the phone's calendar with the title, time and place already filled in — ideal on invitations and posters. A crypto code (Bitcoin, Litecoin or Ethereum) opens a wallet with the address and requested amount pre-filled, so nobody has to retype — or mistype — a long address. A UPI code opens any Indian UPI app (GPay, PhonePe, Paytm) with the payee's UPI ID and amount ready to confirm.",
      },
      {
        q: "Can I put my logo inside the QR code?",
        a: "Yes. Drop in a PNG or JPG and it is placed on a clean patch in the middle of the code. Error correction is raised to High automatically, so up to 30% of the code can be covered and it still scans — that is what the resilience rating is for. Keep the logo to roughly a quarter of the width; the preview shows exactly what scanners will see.",
      },
      {
        q: "How does the photo halftone art work?",
        a: "Pick Photo halftone in the art menu and drop in any picture. The photo is laid over the whole code and every dark module's size follows the brightness of the picture beneath it — bright areas shrink the dots, dark areas grow them — so the picture reads like newspaper halftone while the QR pattern stays intact. Error correction rises to High, and the on-device test scan verifies the result before you can download it; if the picture is too busy, the tool tells you instead of shipping a dead code.",
      },
      {
        q: "How does the animated code work — will it still scan mid-animation?",
        a: "Yes. Every frame of the animation encodes exactly the same payload — only the colours cycle around the wheel — so a phone reads the code at any moment, exactly like the static preview. Frame one is test-scanned before the file is made, the export comes as a looping GIF (for chat apps) or an APNG (full-colour, saved as .png), and the whole animation is encoded on your device.",
      },
      {
        q: "Can I print a whole sheet of the same code?",
        a: "Yes — open Print label sheets and pick a layout: 2 × 2 poster blocks, 3 × 3 flyers, 4 × 4 label sheets or 5 × 5 stickers, all on A4. The PDF carries the same verified design in every cell, with your caption printed under each label in the built-in Noto Sans. Print at 100% / “actual size” and the labels come out true to design.",
      },
      {
        q: "Can I save my brand look and reuse it?",
        a: "Yes — open Saved designs inside the Design panel. Name a preset to keep the whole look (shapes, eye colours, gradient, art word, caption, size) in this browser, and every downloaded code also lands in the recents list. Presets and recents never leave your device, and loading one restores the design instantly — logos and photos are re-picked since they are binary.",
      },
      {
        q: "How do the custom shapes and word art work?",
        a: "A QR code is a container — the art can bend it, never replace it. Module shapes (rounded, dots, classy, diamond), corner-eye styles, gradients and a transparent background re-style every cell while keeping the pattern intact. Word art draws the dark modules as the letters of your word, sets your word into the middle, or (beta) dithers the word into the middle modules like newspaper print. Error correction rises to High for art, and the on-device test scan verifies the result before you can download it — if a look could not be made to scan, the tool says so instead of handing you a dead code.",
      },
      {
        q: "What does “Verified scannable” mean?",
        a: "Before a code reaches your download button, this page decodes its own pixels with the same scanner technology phones use and checks that the result is exactly what you typed. A green badge means the picture in front of you has already been read successfully — not once by chance, but on your device, with your design, just now.",
      },
      {
        q: "Can I make many QR codes at once?",
        a: "Yes — Batch mode. Paste a list (one payload per line, optional file names) or use a serial pattern like https://shop.com/p/{n} over a numbered range, and every code is rendered in your current design, test-scanned and packed into a single zip — a few hundred at a time, entirely on your device.",
      },
      {
        q: "How big should I print the code?",
        a: "Open Print sizing and type how far people will scan from. The rule of thumb is distance ÷ 10 for the minimum width (40 cm away → at least 4 cm), and the panel gives both a minimum and a comfortable size in cm and inches. You can also export an exact physical size: a 4 cm code at 300 DPI comes out pixel-perfect for your print shop.",
      },
      {
        q: "Do the QR codes I create ever expire?",
        a: "Never. These are static QR codes — the content is encoded directly into the image, so there is no server that could go away. A code you print today still works in ten years.",
      },
      {
        q: "What is the difference between static and dynamic QR codes?",
        a: "A static QR code encodes your text or link directly into the image — it works forever but cannot be changed afterwards. A dynamic QR code points at a redirect service that can be updated, but it stops working the day that service shuts down. FreeSeak generates static codes: what you print is what it does, permanently.",
      },
      {
        q: "Can I use the codes commercially?",
        a: "Yes. QR codes you generate are yours — use them on business cards, menus, packaging or posters with no restrictions.",
      },
    ],
    /* v1.6.0 (SEO brief): deep content below the tool — the honest
       explainer the thin tool pages lack, plus keyword-bearing links to
       the use-case landing pages. */
    guide: [
      {
        h: "Why these QR codes never expire",
        p: [
          "There are two kinds of QR code in the world, and the difference is worth more than any feature list. A static code — what this generator makes — carries your text or link inside the image itself, like ink on paper: print it today, and it scans identically in ten years, offline, from a stained sticker on a wall. A dynamic code points at a redirect service that owns where the code goes; it can be updated, and it usually costs a monthly fee — and the day the subscription lapses, every printed code quietly goes dead.",
          "That expiry trap is not hypothetical: menu codes, business-card codes and “free trial” codes fail exactly this way every day. FreeSeak's answer is architectural, not a promise: there is no account to lapse and no server in the middle, because the whole generator runs in your browser and the code you download is self-contained. The only thing that can break a static code is the destination changing — which is why our use-case guides teach the one honest pattern: keep the address stable, change what lives behind it.",
        ],
      },
      {
        h: "Design a QR code that matches your brand",
        p: [
          "A QR code is a container, and containers can be dressed. The Design panel re-styles every module — rounded, dotted, classy or diamond — styles the three corner eyes separately (square, rounded, circle or leaf frames in their own colours), fills the code with a solid colour or a gradient at any angle, and clears the background to transparency so the code sits on your own artwork. A logo sits on a clean patch in the middle while error correction rises to High, so up to 30% of the pattern can be covered and the scan survives. A caption under the code — “Scan to order”, “Save my contact” — prints with it on the label sheets.",
          "Once the look is right, save it as a preset: every downloaded code also lands in your recents, and a preset restores the entire design in one click next time. For teams, Batch mode renders a whole numbered list in the current design — one brand look, a hundred codes, one zip.",
        ],
      },
      {
        h: "Photo QR codes: the picture becomes the code",
        p: [
          "Photo halftone is the v1.5 signature trick: drop in any picture — a face, a logo, a product shot — and the code rebuilds itself around it. The photo lies over the whole pattern and every dark module's size follows the brightness beneath it: bright areas shrink the dots, dark areas grow them, and the picture reads like newspaper halftone while the QR structure stays intact. Error correction rises to High for the job, and the on-device test scan has the final word — if the picture is too busy to scan reliably, the tool tells you and suggests a calmer photo instead of shipping a dead code.",
          "It works best on portraits and simple shapes with clear contrast, on prints of 4–5 cm and up. Searchers know it as a “photo QR code” or “picture QR code”; either way, the result is a code nobody mistakes for a utility square — which is precisely the point on invitations, merchandise and packaging.",
        ],
      },
      {
        h: "Animated QR codes: GIF and APNG",
        p: [
          "The animation export cycles the code's colours around a wheel while the pattern itself never changes a single module — so a phone reads frame 50 exactly as reliably as the static preview, because under the colour show it is the same code. Frame one is test-scanned before the file is encoded, and the export comes as a looping GIF (the format chat apps and e-mail actually play) or an APNG (full-colour, saved as .png) — both encoders written from scratch for v1.5, with the whole story in the guide to how animated QR codes work.",
          "Where it earns its keep: menu boards and counter screens where a moving code pulls the eye, story posts and chat headers, digital signage that would otherwise show a frozen square. For paper, stay static — motion is for screens.",
        ],
      },
      {
        h: "Print it right: label sheets, sizing and DPI",
        p: [
          "The export menu is print-shop fluent: PNG at 1024 or 2048 px for crisp raster, SVG for infinite scaling in layout tools, and a dedicated print-size export that renders your code at an exact physical size — a 4 cm code at 300 DPI is pixel-perfect, no guesswork for the print shop. Print label sheets turn one verified design into a full A4: 2 × 2 poster blocks, 3 × 3 flyers, 4 × 4 label sheets or 5 × 5 stickers, captions printed under every cell in the built-in Noto Sans. Print at 100% / “actual size” so the quiet zone survives the printer's margins.",
          "Sizing has one rule of thumb: minimum width ≈ scanning distance ÷ 10 — a code read from 40 cm wants at least 4 cm, a street poster read from 3 metres wants 30 cm. The Print sizing panel does the arithmetic and hands you minimum and comfortable sizes in centimetres and inches.",
        ],
      },
    ],
    links: [
      { href: "/wifi-qr-code-generator", label: "Wi-Fi QR codes" },
      { href: "/qr-code-menu-generator", label: "Restaurant menu QR codes" },
      { href: "/wedding-qr-code-generator", label: "Wedding QR codes" },
      { href: "/vcard-qr-code-generator", label: "vCard contact QR codes" },
      { href: "/event-qr-code-generator", label: "Event QR codes" },
      { href: "/guides/how-animated-qr-codes-work", label: "How animated QR codes work" },
    ],
  },
  {
    id: "qr-scanner",
    name: "QR Code Scanner",
    /* v1.6.0 retarget (SEO brief): lead with the "qr code scanner online"
       cluster — the phrase people actually type — keep ≤49 chars. */
    seoTitle: "QR Code Scanner Online — Read Any Code, Free",
    short:
      "Scan a QR code online free — decode any code from a photo, screenshot or camera, repair blurry or damaged codes, and see what it hides. Nothing uploaded.",
    tagline: "See what a code says before you scan it with your phone.",
    category: "prod",
    icon: "qr",
    keywords:
      "qr code scanner scan qr code online online qr scanner qr scanner online free qr code scanner online free qr code reader qr reader online read qr code from image qr scanner free scan qr from photo scan qr code from photo online decode qr code qr code decoder check qr code before scanning check qr code online what does this qr code do is this qr code safe qr code phishing check fix blurry qr code repair damaged qr code read faint qr code qr doctor regenerate qr code clean qr code qr scanner from screenshot camera qr scanner online no app qr scanner no upload scan qr with camera online free",
    intro:
      "Point this online scanner at any QR code — from a photo, a screenshot or your camera — and it tells you what the code actually contains before you commit your phone to it. Scanning an unknown code in the wild is a small act of trust: codes can hide subscription traps, phishing pages or payment requests behind a harmless-looking square. Here the code is decoded on your device and shown as plain text with a friendly label (website link, Wi-Fi, contact card, calendar event, payment and more), and nothing is opened automatically. Blurry or damaged codes get the QR Doctor's repair ladder — larger scales, contrast restoration and thresholding — and any readable code can be re-encoded into a clean, fresh QR or opened straight in the generator to restyle, right on the spot. Every link is also checked locally for the classic tricks: unencrypted http, “@”-in-address disguises, punycode look-alike domains and raw IP hosts. Works on codes you generated here too — a handy way to double-check a print proof. Nothing is uploaded; the decoding runs entirely in your browser.",
    howTo: [
      "Upload a photo or screenshot of the QR code, or press Start camera and point the lens at it. A front/rear switch appears when the device has more than one camera, and if the camera can't start (permission refused, another app holding it, or an insecure page) the tool says exactly why with a Retry button — the photo upload always works as the fallback.",
      "The decoded content appears as plain text with a label saying what kind of code it is — link, Wi-Fi, contact card, payment and more — plus any safety notes the text itself raises.",
      "Blurry or faint code? The QR Doctor tries larger scales and contrast fixes automatically; press Clean QR to re-encode anything readable into a fresh, working code — or Open in Generator to restyle and re-export it with the full design studio.",
      "Copy the text to check or share it — links are never opened automatically; press Open link only when you trust the address.",
    ],
    faq: [
      {
        q: "Can I scan a QR code from a photo or screenshot?",
        a: "Yes — that is often the easiest way. Photograph the code with any camera, or take a screenshot on the device that shows it, and upload the image here. The code is decoded on your device in a second or two; the photo itself never leaves your browser.",
      },
      {
        q: "The photo is blurry, faint or damaged — can it still be read?",
        a: "Often, yes. If the plain read fails, the QR Doctor re-runs the image at up to 2.4× its size and through contrast restoration and three threshold levels — the classic rescues for washed-out screenshots and worn prints. When a code is recovered you are told exactly which rescue worked, and Clean QR re-encodes the decoded text into a fresh code that rescans reliably.",
      },
      {
        q: "What do the safety warnings check?",
        a: "The text itself, on your device — no lookups. It flags browser-executing schemes (javascript:, data:), unencrypted http:// links, addresses that hide a “@” trick, punycode domains (xn--…) that imitate real names, and raw IP-address hosts. It is a first line of defence, not a verdict: treat anything suspicious with a healthy dose of doubt.",
      },
      {
        q: "Is it safe to check unknown QR codes with this?",
        a: "That is exactly what it is for. The scanner only decodes — it never opens links, joins networks or runs anything, so a malicious code cannot do anything here. You see the raw content first and decide what to do with it; treat unexpected payment or login links inside a code with particular suspicion.",
      },
      {
        q: "Does the camera scanner upload my video?",
        a: "No. The camera stream is processed frame by frame inside your browser and dropped the moment a code is found or you press Stop — no video or image ever leaves your device. If your browser refuses the camera (it needs a secure HTTPS page), the photo upload does the same job.",
      },
      {
        q: "What kinds of QR codes can it read?",
        a: "Every common static type: website links, plain text, Wi-Fi credentials, contact cards (vCard and MECARD), calendar events, e-mail, SMS and phone drafts, WhatsApp and Telegram chats, Zoom meetings, map pins, crypto payment addresses and UPI payments — each shown with a plain-language label so you always know what the code does before you scan it for real.",
      },
    ],
    /* v1.6.0 (SEO brief): depth sections for the scanner-online cluster */
    guide: [
      {
        h: "How to read a QR code from a photo or screenshot",
        p: [
          "Most “scan this” moments happen with a camera, not in front of a screen — a code on a poster, a menu, a sticker on a parcel — and photographing it is the safest way to see what it says without committing your phone to it. Take the photo (or screenshot the code on the device showing it), drop the image here, and the decoded content appears in a second or two: the raw text plus a plain-language label saying what kind of code it is. Nothing opens automatically, nothing joins anything, and the image itself never leaves your browser.",
          "The same flow doubles as a print-proof checker: photograph a proof sheet of codes you generated here, and each one is read back exactly the way a guest's phone will read it — the last honest test before a print run.",
        ],
      },
      {
        h: "The QR Doctor: repairing codes that refuse to read",
        p: [
          "Real-world codes are worn, washed, crumpled, photographed at an angle or screenshotted too many times. When the plain read fails, the QR Doctor escalates instead of giving up: the image is retried at up to 2.4× its size (small codes have few pixels per module — enlarging gives the decoder more to work with), then through contrast restoration for faint prints, then through three threshold levels that strip away shadows and grey wash. When a rescue works, the tool tells you which one did.",
          "Anything readable can then be re-encoded: Clean QR builds a fresh, working code from the decoded text, and Open in Generator hands it to the design studio to restyle and re-export. A code rescued from a damaged sticker comes out better than new.",
        ],
      },
    ],
  },
  {
    id: "word-counter",
    name: "Word Counter",
    seoTitle: "Word Counter — Words, Characters, Read Time",
    short:
      "Free online word counter — words, characters, sentences and reading time update live as you type. No sign-up, no limits, nothing uploaded.",
    tagline: "Words, characters, sentences, reading time.",
    category: "prod",
    icon: "type",
    keywords:
      "word counter word count character counter count characters online sentence counter paragraph counter reading time essay word limit twitter character count meta description length blog post length",
    intro:
      "Paste or type your text and watch words, characters, sentences, paragraphs and reading time update instantly. Handy for essays with word limits, tweets and social posts, meta descriptions, cover letters and articles — and your text is counted entirely in your browser, so it never leaves the page.",
    howTo: [
      "Type or paste your text into the box.",
      "Watch every number update live as you edit — words, characters with and without spaces, sentences, paragraphs and reading time.",
      "Use Clear to start over — nothing is stored anywhere.",
    ],
    faq: [
      {
        q: "Is my text uploaded anywhere?",
        a: "No. Counting happens in your browser as you type. Close the tab and everything is gone — there is no server copy, ever.",
      },
      {
        q: "How is reading time calculated?",
        a: "At an average silent-reading pace of 200 words per minute, which is the standard used by most publishers.",
      },
      {
        q: "How many characters fit in a tweet or a meta description?",
        a: "A post on X (Twitter) allows 280 characters. A meta description is typically kept to about 150-160 characters before search engines truncate it. The characters-without-spaces counter above helps you fit both.",
      },
    ],
  },
];

export function getTool(id: string): ToolDef | undefined {
  return TOOLS.find((t) => t.id === id);
}
