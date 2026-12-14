/**
 * FreeSeak — the door registry (v1.16.03, expanded v1.16.04 by the
 * Master Plan's RESEARCHED DOOR CATALOGUE).
 *
 * "Doors are data, not pages hand-built one by one. One registry file,
 * same discipline as the existing tool catalogue (src/lib/tools.ts)."
 *
 * A DOOR is a job-named entrance: a card, a link, or — since v1.16.04 —
 * a LANDING PAGE (type C, /doors/<slug>) that opens the correct Studio
 * with the correct tool and preset already applied. A door is never a
 * tool and never contains an engine (§1).
 *
 * The v1.16.04 additions, straight from the master plan:
 *  - the researched catalogue's evidence rule: "official figures carry
 *    source + checked date on the door; conflicting official figures →
 *    the preset targets the safe value that passes all versions, and
 *    the door says so";
 *  - LANDING SLUGS for the plan's wave-1 doors (their demand is proven
 *    by the research itself — competitor pages already target these
 *    jobs); wave-2 doors stay cards, wave-3 long-tails are registered
 *    as DRAFT (they generate nothing until Search Console proves them);
 *  - Roman Urdu titles + steps on the Pakistan doors (the plan's
 *    "Roman Urdu where it earns");
 *  - the launch order is the plan's own: wave 1 (8 live landings),
 *    wave 2 (live cards), wave 3 (drafts).
 *
 * The deep-link contract (§6) every Image-studio door rides:
 *   /image-tools?tool=<tool-id>&preset=<preset-id>&<key>=<value>
 * Non-image doors deep-link to their working catalogue pages (the
 * contract grows studio by studio). Unknown values open the studio
 * normally with a gentle notice — never a broken page. A door is an
 * entrance, not a cage.
 */

export type DoorStudio = "image" | "pdf" | "calc" | "prod" | "site";
export type DoorAudience = "pk" | "global";
export type DoorStatus = "live" | "draft" | "retired";
/** the plan's door types: B (homepage card), A (deep link), C (landing page) */
export type DoorType = "card" | "link" | "landing";

export interface DoorSource {
  name: string;
  url?: string;
  /** ISO date — the CI suite refuses a stale official source */
  checked: string;
}

/** the Roman Urdu line the Pakistan doors carry (title + the 3 steps) */
export interface RomanUrdu {
  title: string;
  steps: [string, string, string];
}

/** the landing page's §3 anatomy, for doors that earned a page */
export interface DoorLanding {
  /** the common mistakes the job's people actually make */
  mistakes: string[];
  /** the 3-step how-to (the explanation's core) */
  howto: [string, string, string];
  /** PAA-style questions with honest answers */
  faqs: { q: string; a: string }[];
}

export interface DoorDef {
  id: string;
  studio: DoorStudio;
  /** the tool registry id (image studio doors) or the catalogue id (others) */
  tool: string;
  /** the Studio preset registry id — null when the door only selects the tool */
  preset: string | null;
  /** type-A extra params (validated by the preset that declares them) */
  params?: Record<string, string>;
  type: DoorType;
  /** type C: the landing page at /doors/<slug> (null until demand earns it) */
  slug: string | null;
  /** the search promise, in the user's words (§3.1) */
  title: string;
  /** the card's one-line explanation (§3.2, honest) */
  short: string;
  audience: DoorAudience;
  language: ("en" | "ur")[];
  status: DoorStatus;
  source?: DoorSource;
  /** door ids for the continuation: the jobs before and after (§3.5) */
  related: string[];
  /** the Pakistan doors' Roman Urdu line (the master plan's W2) */
  romanUrdu?: RomanUrdu;
  /** the landing anatomy (only slug doors carry it) */
  landing?: DoorLanding;
}

export const DOORS: DoorDef[] = [
  /* ============ wave 1 — the eight live landings (proven demand) ============ */
  {
    id: "dgip-passport-photo",
    studio: "image",
    tool: "passport-photo",
    preset: "pk-dgip",
    type: "landing",
    slug: "dgip-passport-photo",
    title: "DGIP Passport Photo 350×467, Under 20 KB",
    short: "Compose at DGIP's online-application frame, head placed to spec — then take the 20 KB door for the portal upload. No upload, no sign-up.",
    audience: "pk",
    language: ["en"],
    status: "live",
    source: { name: "DGIP, via the FreeSeak Master Plan v1.0", checked: "2026-12-14" },
    related: ["compress-to-kb", "pk-form-photo"],
    romanUrdu: {
      title: "DGIP passport photo 350×467, 20 KB se kam",
      steps: [
        "Photo kholen aur DGIP size select karen — sir seedha, safed background",
        "Position theek karen (crown se chin tak frame ke hisaab se)",
        "Export karen 20 KB se kam — portal par upload ke liye ready",
      ],
    },
    landing: {
      mistakes: [
        "Uploading a print-resolution sheet — the portal wants the single digital photo, 350×467 px.",
        "Sending a 2 MB phone original: the form refuses it before it ever opens.",
        "A busy background or a smile — the frame wants plain and neutral.",
      ],
      howto: [
        "Open your photo here — it opens in this tab and never leaves your device.",
        "Pick the DGIP 350×467 frame; the tool places the head to spec and you nudge it.",
        "Export with the 20 KB ceiling applied — the search finds the quality that fits under it.",
      ],
      faqs: [
        { q: "Does DGIP accept larger photos?", a: "The portal's upload field says ≤20 KB while its help page mentions 350×467 under 3 MB — a file under 20 KB passes both, which is exactly what this preset makes." },
        { q: "Is my photo uploaded anywhere?", a: "No. The whole job — framing, head placement, compression — runs in your browser. The file never leaves your device." },
        { q: "Can I use the same photo for the print application?", a: "Yes — the 35×45 print-sheet door next to this one composes the cut-guided sheet from the same photo." },
      ],
    },
  },
  {
    id: "ppsc-form-photo",
    studio: "image",
    tool: "passport-photo",
    preset: "ppsc-25kb",
    type: "landing",
    slug: "ppsc-photo-cnic-front",
    title: "PPSC Photo Under 25 KB & CNIC Front — Free, No Upload",
    short: "The safe PPSC target: 35×45 form photo held under 25 KB (the procedure's own ceiling — under it passes every version), and your CNIC scan the same way.",
    audience: "pk",
    language: ["en"],
    status: "live",
    source: { name: "PPSC application procedure, via the FreeSeak Master Plan v1.0", checked: "2026-12-14" },
    related: ["fpsc-photo", "pk-form-photo"],
    romanUrdu: {
      title: "PPSC photo 25KB se kam — CNIC front bhi",
      steps: [
        "Photo aur CNIC scan dono yahan kholen (kuch bhi upload nahi hota)",
        "Photo par 35×45 PPSC frame lagayen, export 25 KB se kam",
        "CNIC scan ko bhi 25 KB ceiling se compress karen",
      ],
    },
    landing: {
      mistakes: [
        "Trusting an old guide's 60 KB figure — the current procedure refuses anything over 25 KB.",
        "Cropping the photo in a phone gallery app: it re-encodes at full quality and blows the ceiling again.",
        "Blurring the CNIC number before uploading to PPSC — the form needs it readable; redact only what you share elsewhere.",
      ],
      howto: [
        "Open the photo, pick the PPSC preset — the frame is 35×45 and the export ceiling 25 KB.",
        "Check the estimated size before exporting; the honest estimate shows what fits.",
        "Repeat with the CNIC scan: open, the same ceiling, export.",
      ],
      faqs: [
        { q: "Why 25 KB and not 60?", a: "PPSC's own application procedure says under 25 KB; older guide pages say 60. A file under 25 passes both — that is the safe value this preset targets." },
        { q: "What about the CNIC back side?", a: "Same job: open the back scan and run the same 25 KB ceiling. The PDF door merges front and back into one file when the form asks for that instead." },
      ],
    },
  },
  {
    id: "fpsc-photo",
    studio: "image",
    tool: "passport-photo",
    preset: "fpsc-30kb",
    type: "landing",
    slug: "fpsc-photo-30kb",
    title: "FPSC Photo — Passport Size JPG Under 30 KB",
    short: "FPSC's guidelines (Sep 2025): a passport-size photograph as JPG under 30 KB — the frame, the ceiling and the head placement in one preset.",
    audience: "pk",
    language: ["en"],
    status: "live",
    source: { name: "FPSC guidelines (Sep 2025), via the FreeSeak Master Plan v1.0", checked: "2026-12-14" },
    related: ["ppsc-form-photo", "pk-form-photo"],
    romanUrdu: {
      title: "FPSC photo — passport size, 30 KB se kam",
      steps: [
        "Photo kholen, FPSC preset select karen",
        "Frame 35×45 par sir ki position theek karen",
        "Export 30 KB se kam — JPG, form ke liye ready",
      ],
    },
    landing: {
      mistakes: [
        "Using a PNG — the guidelines name JPG, and PNG files rarely fit the ceiling anyway.",
        "A dark or shadowed background: the checker looks for even lighting.",
      ],
      howto: [
        "Open the photo and pick the FPSC preset — 35×45, JPG, 30 KB ceiling.",
        "Nudge the head placement; the guides show the spec's margins.",
        "Export; the estimate confirms the size before the file lands.",
      ],
      faqs: [
        { q: "Is 30 KB enough for good quality?", a: "At 35×45 mm it is: the tool finds the highest quality that fits, and at this size that is typically well above what the form needs." },
        { q: "Do I need a white background?", a: "A plain light background passes; pure white is the safest reading of the guidelines." },
      ],
    },
  },
  {
    id: "compress-to-kb",
    studio: "image",
    tool: "compress-image",
    preset: "kb-20",
    params: { kb: "20" },
    type: "landing",
    slug: "compress-image-to-20kb-50kb-100kb",
    title: "Compress Image to 20 / 50 / 100 KB for an Online Form",
    short: "Type the exact KB ceiling the form demands — the export finds the quality that fits under it, with an honest estimate before you commit.",
    audience: "global",
    language: ["en"],
    status: "live",
    source: { name: "FreeSeak Master Plan v1.0 (owner-provided)", checked: "2026-12-14" },
    related: ["dgip-passport-photo", "strip-metadata"],
    landing: {
      mistakes: [
        "Compressing to 'small' — forms reject a 900 KB file as surely as a 9 MB one; the ceiling is exact.",
        "Re-compressing an already-compressed file: quality stacks badly. Start from the best original you have.",
        "Resizing to shrink KB and losing the form's required pixel dimensions.",
      ],
      howto: [
        "Open the photo — nothing uploads, everything happens in this tab.",
        "Pick the ceiling the form names (20, 50 or 100 KB — the link can carry it: ?tool=compress-image&kb=50).",
        "Export; the estimate under the slider shows the size the search found.",
      ],
      faqs: [
        { q: "Will it hit the exact number?", a: "The engine searches quality levels for the largest file that still fits UNDER the ceiling — a form that says 'under 50 KB' gets 49-something, never 51." },
        { q: "Which formats?", a: "JPG is the safe answer for every form; PNG and WebP export too, but JPG hits small ceilings most reliably." },
        { q: "Does compression remove my GPS metadata?", a: "Yes — every export here is rebuilt from pixels, so EXIF and GPS never survive into the file." },
      ],
    },
  },
  {
    id: "heic-to-jpg",
    studio: "image",
    tool: "convert-image",
    preset: "heic-jpg",
    type: "landing",
    slug: "heic-to-jpg-no-upload",
    title: "HEIC to JPG — No Upload, Nothing Sent Anywhere",
    short: "Open the iPhone photo and export it as JPG on your device. HEIC opens directly on iPhone Safari; other browsers may refuse it — the studio says which.",
    audience: "global",
    language: ["en"],
    status: "live",
    related: ["strip-metadata", "resize-social"],
    landing: {
      mistakes: [
        "Emailing yourself the HEIC and letting the mail service re-compress it — quality lost twice.",
        "Trusting a converter site with a private photo: most of them upload it. This one cannot.",
        "Windows and many marketplaces reject HEIC — that is the job, not a bug in your phone.",
      ],
      howto: [
        "Open the HEIC here (on iPhone Safari it opens directly; elsewhere the studio tells you honestly if the browser can't).",
        "The JPG export setting is already in place.",
        "Export — the file is rebuilt from pixels, metadata gone, JPG everywhere.",
      ],
      faqs: [
        { q: "Why do some sites reject HEIC?", a: "HEIC is Apple's space-saving format; most form portals and Windows tools only read JPG and PNG. Converting before you upload saves the rejection." },
        { q: "Does converting lose quality?", a: "Once, minimally — JPG at high quality is visually identical for photos. Re-converting repeatedly is what actually destroys quality." },
      ],
    },
  },
  {
    id: "daraz-product-image",
    studio: "image",
    tool: "resize-image",
    preset: "daraz-1200",
    type: "landing",
    slug: "daraz-product-image-1200x1200",
    title: "Daraz Product Image — 1200×1200, White Background, JPG",
    short: "The marketplace product photo: an exact 1200×1200 square, centre-crop kept, JPG — Daraz requires 1:1 on pure white and recommends ≥1024 px.",
    audience: "pk",
    language: ["en"],
    status: "live",
    source: { name: "Daraz seller requirements, via the FreeSeak Master Plan v1.0", checked: "2026-12-14" },
    related: ["compress-to-kb", "batch-sellers"],
    romanUrdu: {
      title: "Daraz product photo — 1200×1200, safed background",
      steps: [
        "Product photo kholen, Daraz preset lagayen",
        "1200×1200 square, beech ka crop, safed background check",
        "Export JPG — poora batch sellers' recipe se ek saath bhi ho sakta hai",
      ],
    },
    landing: {
      mistakes: [
        "A background that is off-white or grey — the checker wants pure white (#FFFFFF) and refuses soft greys.",
        "Product cut off at the edges: the 1:1 crop must keep the whole product in frame.",
        "Uploading PNG files that blow the image-count limits — JPG at 1200 px is the marketplace's working format.",
      ],
      howto: [
        "Open the product photo and pick the Daraz preset — exact 1200×1200, centre crop.",
        "Check the background in the preview; shoot on white or clean it first.",
        "Export as JPG; the sellers' batch door handles the whole folder the same way.",
      ],
      faqs: [
        { q: "Why 1200 and not 1024?", a: "Daraz recommends at least 1024 px and accepts larger squares; 1200 gives zoom headroom on every template without hitting file-size limits." },
        { q: "Can I do my whole listing at once?", a: "Yes — the sellers' batch door applies the fit-within-1080 JPG recipe to a folder and returns one ZIP." },
      ],
    },
  },
  {
    id: "hide-cnic",
    studio: "image",
    tool: "privacy-guard",
    preset: "hide-cnic",
    type: "landing",
    slug: "hide-cnic-number-in-photo",
    title: "Hide a CNIC Number or Face in a Photo Before Sharing",
    short: "Pixelate redaction at high strength — draw regions over the numbers and faces; every export rebuilds from pixels so the cover never leaks.",
    audience: "pk",
    language: ["en"],
    status: "live",
    related: ["strip-metadata", "blur-face-plate"],
    romanUrdu: {
      title: "CNIC number chhupayen — photo share karne se pehle",
      steps: [
        "Photo kholen, Privacy Guard mein regions kheench karen number/face par",
        "Pixelate high strength — neeche se ubharta nahi",
        "Export: metadata bhi saath chala jata hai",
      ],
    },
    landing: {
      mistakes: [
        "Blurring with a phone gallery app: the 'blur' is often reversible or the metadata survives.",
        "Drawing a thin stroke over the number — draw over the WHOLE number block, digits and all.",
        "Forgetting the back side: the CNIC's address is as sensitive as the number.",
      ],
      howto: [
        "Open the photo and pick the hide-CNIC preset — pixelate at 85% strength.",
        "Draw regions over every number, address and face you want gone.",
        "Export — the redaction is baked into the pixels and the metadata is stripped with it.",
      ],
      faqs: [
        { q: "Can the pixelation be undone?", a: "Not from the exported file — the pixels are destroyed, not covered. That is why this beats a black rectangle drawn over the original." },
        { q: "Does this remove the photo's metadata too?", a: "Yes — every export rebuilds from pixels, so GPS, device and timestamps never survive." },
      ],
    },
  },
  {
    id: "pdf-cnic-front-back",
    studio: "pdf",
    tool: "merge-pdf",
    preset: null,
    type: "landing",
    slug: "cnic-front-back-one-pdf",
    title: "Combine CNIC Front & Back into One PDF — A4, Under 500 KB",
    short: "Banks, NADRA desks and visa portals ask exactly this: two scans, one PDF, page order front-then-back, size under the portal's cap.",
    audience: "pk",
    language: ["en"],
    status: "live",
    source: { name: "Portal cap figures as researched in the FreeSeak Master Plan v1.0 (banks and NADRA desks vary — the door names the common ceilings)", checked: "2026-12-14" },
    related: ["pdf-compress-application", "ppsc-form-photo"],
    romanUrdu: {
      title: "CNIC front aur back — ek PDF",
      steps: [
        "Dono scans kholen PDF studio mein (browser mein hi kaam hota hai)",
        "Order: pehle front, phir back",
        "Compress last — portal ka cap (500 KB / 2 MB) set karen",
      ],
    },
    landing: {
      mistakes: [
        "Sending two separate PDFs — portals with one upload field want ONE file.",
        "Merging before compressing: compress each scan, then merge, then check the total.",
        "Photographing the card at an angle — the desk reads the number from your scan.",
      ],
      howto: [
        "Open the merge tool and add the front scan, then the back — the order is the page order.",
        "Merge on your device; the PDF never uploads.",
        "If the portal caps the size, run the result through the compress-PDF door with its ceiling.",
      ],
      faqs: [
        { q: "What size should the scans be?", a: "Aim for a clear photo of the full card at 150–300 DPI equivalent; the PDF page keeps the card's aspect whatever the scan size." },
        { q: "Is my CNIC uploaded?", a: "No — the merge runs entirely in your browser, like every tool on this site." },
      ],
    },
  },

  /* ============ wave 1 extras (cards, no landing) ============ */
  {
    id: "pk-form-photo",
    studio: "image",
    tool: "passport-photo",
    preset: "pk-35x45",
    type: "card",
    slug: null,
    title: "FPSC / PPSC / NTS Form Photo & Print Sheet — 35×45 mm",
    short: "The common Pakistan form size with the head placed to spec and the cut-guided print sheet — one photo, every form that asks for 35×45.",
    audience: "pk",
    language: ["en"],
    status: "live",
    source: { name: "FreeSeak Master Plan v1.0 (owner-provided)", checked: "2026-12-14" },
    related: ["dgip-passport-photo", "compress-to-kb"],
    romanUrdu: {
      title: "Form photo 35×45 + print sheet",
      steps: [
        "Photo kholen, Pakistan 35×45 select karen",
        "Head placement spec ke mutabiq theek karen",
        "Print sheet export karen — kaatne ke guides ke saath",
      ],
    },
  },
  {
    id: "strip-metadata",
    studio: "image",
    tool: "convert-image",
    preset: "exif-strip",
    type: "card",
    slug: null,
    title: "Remove Photo Metadata & GPS (EXIF) Before Sharing",
    short: "See what the file reveals in the metadata inspector, then export — every export is rebuilt from pixels on your device, so EXIF and GPS never survive.",
    audience: "global",
    language: ["en"],
    status: "live",
    related: ["hide-cnic", "blur-face-plate"],
  },
  {
    id: "resize-social",
    studio: "image",
    tool: "resize-image",
    preset: "ig-square",
    type: "card",
    slug: null,
    title: "Resize a Photo for Instagram, WhatsApp, Facebook",
    short: "The platform presets know each site's exact dimensions — pick Instagram, WhatsApp or Facebook and the resize draft is already right.",
    audience: "global",
    language: ["en"],
    status: "live",
    related: ["compress-to-kb", "batch-sellers"],
  },
  {
    id: "batch-sellers",
    studio: "image",
    tool: "batch-image",
    preset: "seller-1080",
    type: "card",
    slug: null,
    title: "Batch-Resize Product Photos for Your Shop",
    short: "Drop the whole folder, one recipe — every photo fit within 1080 px as JPG — one ZIP at the end. Your open document is untouched.",
    audience: "pk",
    language: ["en"],
    status: "live",
    related: ["daraz-product-image", "compress-to-kb"],
  },
  {
    id: "favicon-pack",
    studio: "image",
    tool: "favicon-generator",
    preset: null,
    type: "card",
    slug: null,
    title: "Favicon Generator — the Whole Icon Pack",
    short: "Every PNG size, the ICO, the manifest icons and the HTML snippet from one picture — nothing larger than the icons need, safe on a phone.",
    audience: "global",
    language: ["en"],
    status: "live",
    related: [],
  },
  {
    id: "enhance-dark-photo",
    studio: "image",
    tool: "enhance-image",
    preset: "dark-photo",
    type: "card",
    slug: null,
    title: "Fix a Dark Photo — Brighten Without Uploading",
    short: "Auto levels claim the true ends, a gentle brightness lift — the honest starting point for an underexposed picture, all on your device.",
    audience: "global",
    language: ["en"],
    status: "live",
    related: ["resize-social"],
  },

  /* ============ wave 2 — live cards (the plan's launch order) ============ */
  {
    id: "signature-forms",
    studio: "image",
    tool: "compress-image",
    preset: "signature-kb",
    params: { kb: "20" },
    type: "card",
    slug: null,
    title: "Signature for Forms — 10 / 20 / 50 KB, Tight & Clean",
    short: "No Pakistani body publishes a signature size, so this is the honest generic: crop the signature tight on white, then hit the exact KB the form asks for.",
    audience: "pk",
    language: ["en"],
    status: "live",
    source: { name: "No PK body publishes a size — the FreeSeak Master Plan v1.0's own research note; the door says so rather than inventing a rule", checked: "2026-12-14" },
    related: ["compress-to-kb", "pk-form-photo"],
    romanUrdu: {
      title: "Form ke liye signature — 10/20/50 KB",
      steps: [
        "Signature ki photo kholen, white paper par ho to behtar",
        "Crop tight karen (Crop tool) — sirf signature",
        "Compress door se exact KB lagayen",
      ],
    },
  },
  {
    id: "nadra-pakid-photo",
    studio: "image",
    tool: "passport-photo",
    preset: "nadra-60kb",
    type: "card",
    slug: null,
    title: "NADRA Pak-ID Photo — 35×45, White, Under 60 KB",
    short: "Pak-ID's rules: 35×45 on white, the face 70–80% of the frame, the file under 60 KB — the preset sets all three.",
    audience: "pk",
    language: ["en"],
    status: "live",
    source: { name: "NADRA Pak-ID guidance, via the FreeSeak Master Plan v1.0", checked: "2026-12-14" },
    related: ["pk-form-photo", "compress-to-kb"],
  },
  {
    id: "pu-admission-photo",
    studio: "image",
    tool: "passport-photo",
    preset: "pu-admission",
    type: "card",
    slug: null,
    title: "University Admission Photo — Under 200 KB, Light Background",
    short: "Admission season's photo: 35×45 on a light (often blue) background under 200 KB; the CNIC scan rides the same ceiling.",
    audience: "pk",
    language: ["en"],
    status: "live",
    source: { name: "Punjab University admission guidance, via the FreeSeak Master Plan v1.0", checked: "2026-12-14" },
    related: ["pk-form-photo", "signature-forms"],
  },
  {
    id: "whatsapp-dp",
    studio: "image",
    tool: "resize-image",
    preset: "wa-dp",
    type: "card",
    slug: null,
    title: "WhatsApp Profile Picture — 640×640, Circle-Safe",
    short: "A 640×640 square with the subject centre-kept — WhatsApp crops it round and small, so the centre is the only safe place.",
    audience: "global",
    language: ["en"],
    status: "live",
    source: { name: "WhatsApp profile display guidance, via the FreeSeak Master Plan v1.0", checked: "2026-12-14" },
    related: ["whatsapp-status", "resize-social"],
  },
  {
    id: "whatsapp-status",
    studio: "image",
    tool: "resize-image",
    preset: null,
    type: "card",
    slug: null,
    title: "WhatsApp Status — 1080×1920, No Crop Surprise",
    short: "The 9:16 status frame: the resize preset fits your photo into exactly what the status shows — full-screen, nothing cut by surprise.",
    audience: "global",
    language: ["en"],
    status: "live",
    source: { name: "WhatsApp status display guidance, via the FreeSeak Master Plan v1.0", checked: "2026-12-14" },
    related: ["whatsapp-dp", "resize-social"],
  },
  {
    id: "youtube-thumbnail",
    studio: "image",
    tool: "resize-image",
    preset: "yt-thumb",
    type: "card",
    slug: null,
    title: "YouTube Thumbnail — 1280×720, Under 2 MB",
    short: "The 16:9 frame YouTube recommends, centre-crop kept — the export stays well under the 2 MB limit at normal quality.",
    audience: "global",
    language: ["en"],
    status: "live",
    source: { name: "YouTube thumbnail guidance, via the FreeSeak Master Plan v1.0", checked: "2026-12-14" },
    related: ["og-preview", "resize-social"],
  },
  {
    id: "og-preview",
    studio: "image",
    tool: "resize-image",
    preset: "og-preview",
    type: "card",
    slug: null,
    title: "Link Preview Image (OG) — 1200×630, Centre-Safe",
    short: "The card every network shows — Facebook, LinkedIn, WhatsApp — at 1200×630 with the subject placed for the 1.91:1 crop.",
    audience: "global",
    language: ["en"],
    status: "live",
    source: { name: "The Open Graph image standard, via the FreeSeak Master Plan v1.0", checked: "2026-12-14" },
    related: ["youtube-thumbnail", "favicon-pack"],
  },
  {
    id: "blur-face-plate",
    studio: "image",
    tool: "privacy-guard",
    preset: "blur-face",
    type: "card",
    slug: null,
    title: "Blur Faces & Number Plates — Manual, Honest, No AI",
    short: "Soft blur at honest strength — you draw the regions over faces and plates yourself; no auto-detect promise, no AI, no upload.",
    audience: "global",
    language: ["en"],
    status: "live",
    related: ["hide-cnic", "strip-metadata"],
  },
  {
    id: "pdf-compress-application",
    studio: "pdf",
    tool: "compress-pdf",
    preset: null,
    type: "link",
    slug: null,
    title: "Compress a PDF for an Online Application",
    short: "The size ceiling the portal demands (100 / 200 / 500 KB, 1 / 2 MB), met on your device — nothing uploaded, nothing queued.",
    audience: "pk",
    language: ["en"],
    status: "live",
    related: ["pdf-cnic-front-back", "pdf-images-to-pdf"],
  },
  {
    id: "pdf-images-to-pdf",
    studio: "pdf",
    tool: "images-to-pdf",
    preset: null,
    type: "link",
    slug: null,
    title: "Photos to PDF for Submission",
    short: "Certificates, marksheets, CNIC scans — combined into one submission PDF, page order under your control.",
    audience: "global",
    language: ["en"],
    status: "live",
    related: ["pdf-compress-application", "pdf-cnic-front-back"],
  },
  {
    id: "pdf-sign",
    studio: "pdf",
    tool: "edit-pdf",
    preset: null,
    type: "link",
    slug: null,
    title: "Sign a PDF — Place Your Signature Image",
    short: "Make the signature file in the Image Studio (white background, tight crop), then place it on the PDF in the editor — wet-ink honest, no e-signature claims.",
    audience: "global",
    language: ["en"],
    status: "live",
    related: ["signature-forms", "pdf-compress-application"],
  },
  {
    id: "pdf-ocr",
    studio: "pdf",
    tool: "extract-pdf-text",
    preset: null,
    type: "link",
    slug: null,
    title: "Extract Text from a Scanned PDF (OCR)",
    short: "The scanner's text back — OCR runs on your device for the pages you pick; nothing is sent to a recognition cloud.",
    audience: "global",
    language: ["en"],
    status: "live",
    related: ["pdf-images-to-pdf"],
  },
  {
    id: "pdf-metadata",
    studio: "pdf",
    tool: "edit-pdf-metadata",
    preset: null,
    type: "link",
    slug: null,
    title: "Remove PDF Metadata Before Sending",
    short: "Scrub the title, author and producer fields a PDF carries from its maker — see them, clear them, download clean.",
    audience: "global",
    language: ["en"],
    status: "live",
    related: ["strip-metadata", "pdf-cnic-front-back"],
  },
  {
    id: "qr-whatsapp",
    studio: "site",
    tool: "qr-generator",
    preset: null,
    type: "link",
    slug: null,
    title: "WhatsApp Chat QR Code — Scan to Start a Chat",
    short: "The generator's WhatsApp mode: your number and a prefilled message into one QR — for shop counters, stall cards and group joins.",
    audience: "global",
    language: ["en"],
    status: "live",
    related: ["favicon-pack"],
  },
  {
    id: "calc-filer-saving",
    studio: "calc",
    tool: "punjab-registry-estimator",
    preset: null,
    type: "link",
    slug: null,
    title: "Filer vs Non-Filer — What You Save (Punjab Property)",
    short: "The registry costs both ways, filer and non-filer, from the same estimator — the money question, answered side by side.",
    audience: "pk",
    language: ["en"],
    status: "live",
    related: ["marla-converter", "calc-age-on-date"],
  },
  {
    id: "marla-converter",
    studio: "calc",
    tool: "marla-kanal-converter",
    preset: null,
    type: "link",
    slug: null,
    title: "Marla / Kanal / Square Feet Converter (Punjab & Standard)",
    short: "Land units both ways — and the honest split: the Punjab Revenue marla (272.25 sq ft) and the standard 225, because both are used and confused.",
    audience: "pk",
    language: ["en"],
    status: "live",
    related: ["calc-filer-saving", "calc-age-on-date"],
  },
  {
    id: "calc-age-on-date",
    studio: "calc",
    tool: "age-calculator",
    preset: null,
    type: "link",
    slug: null,
    title: "Age on a Closing Date — Admission / Job Eligibility",
    short: "The age calculator read the other way: not how old you are, but how old you will BE on the cut-off date the form names.",
    audience: "pk",
    language: ["en"],
    status: "live",
    related: ["calc-filer-saving", "marla-converter"],
  },
  {
    id: "calc-percentage",
    studio: "calc",
    tool: "percentage-calculator",
    preset: null,
    type: "link",
    slug: null,
    title: "Percentage Calculator — Marks, Discounts, Change",
    short: "The student and seller repeat-use: marks percentage, discount, increase and decrease — one page, every direction.",
    audience: "global",
    language: ["en"],
    status: "live",
    related: ["calc-age-on-date", "word-count-limits"],
  },
  {
    id: "word-count-limits",
    studio: "prod",
    tool: "word-counter",
    preset: null,
    type: "link",
    slug: null,
    title: "Word Count for Essays & Applications (with Limits)",
    short: "Count words, characters and reading time as you type — with the common essay and application limits shown beside the count.",
    audience: "global",
    language: ["en"],
    status: "live",
    related: ["calc-percentage"],
  },

  /* ============ wave 3 — registered as DRAFT (they generate nothing
     until Search Console demand promotes them; the plan's own
     long-tail sequencing). The tools they name are working studio
     presets, so promotion is a one-line status flip. ============ */
  {
    id: "army-photo",
    studio: "image",
    tool: "passport-photo",
    preset: "pk-35x45",
    type: "card",
    slug: null,
    title: "Pak Army Photo — Under 300 KB, Blue/White, Formal",
    short: "Draft — long-tail. Registered on the plan's own wave-3 list; goes live when search demand is proven.",
    audience: "pk",
    language: ["en"],
    status: "draft",
    related: ["pk-form-photo"],
  },
  {
    id: "navy-photo",
    studio: "image",
    tool: "passport-photo",
    preset: "pk-35x45",
    type: "card",
    slug: null,
    title: "Pak Navy Photo — Under 20 KB JPG/PNG",
    short: "Draft — long-tail. Registered on the plan's own wave-3 list; goes live when search demand is proven.",
    audience: "pk",
    language: ["en"],
    status: "draft",
    related: ["pk-form-photo"],
  },
  {
    id: "asf-photo",
    studio: "image",
    tool: "passport-photo",
    preset: "pk-35x45",
    type: "card",
    slug: null,
    title: "ASF Photo — Under 30 KB JPG, No Selfie",
    short: "Draft — long-tail. Registered on the plan's own wave-3 list; goes live when search demand is proven.",
    audience: "pk",
    language: ["en"],
    status: "draft",
    related: ["pk-form-photo"],
  },
  {
    id: "nts-photo",
    studio: "image",
    tool: "passport-photo",
    preset: "pk-35x45",
    type: "card",
    slug: null,
    title: "NTS Photo — Passport Size, Blue/White, ≤5 MB",
    short: "Draft — long-tail. Registered on the plan's own wave-3 list; goes live when search demand is proven.",
    audience: "pk",
    language: ["en"],
    status: "draft",
    related: ["pk-form-photo"],
  },
];

export function doorById(id: string): DoorDef | null {
  return DOORS.find((d) => d.id === id) ?? null;
}

/** the doors a page may show: live only (retired AND DRAFT generate nothing) */
export function liveDoors(): DoorDef[] {
  return DOORS.filter((d) => d.status === "live");
}

export function doorsForAudience(audience: DoorAudience): DoorDef[] {
  return liveDoors().filter((d) => d.audience === audience);
}

export function doorsForTool(studio: DoorStudio, toolId: string): DoorDef[] {
  return liveDoors().filter((d) => d.studio === studio && d.tool === toolId);
}

/** the doors that earned a landing page (type C) */
export function landingDoors(): DoorDef[] {
  return liveDoors().filter((d) => d.type === "landing" && d.slug);
}

export function doorBySlug(slug: string): DoorDef | null {
  return DOORS.find((d) => d.slug === slug && d.status === "live") ?? null;
}

/** the guide→door continuation map (the master plan's internal-link
 *  pass: every guide ends in the doors its job-seeker needs next) */
export const GUIDE_DOORS: Record<string, string[]> = {
  "online-photo-editor-without-upload": ["enhance-dark-photo", "hide-cnic", "resize-social"],
  "remove-photo-metadata-online": ["strip-metadata", "hide-cnic", "blur-face-plate"],
  "compress-images-without-uploading": ["compress-to-kb", "signature-forms", "daraz-product-image"],
  "how-animated-qr-codes-work": ["qr-whatsapp", "favicon-pack"],
};

export function doorsForGuide(slug: string): DoorDef[] {
  return (GUIDE_DOORS[slug] ?? []).map((id) => doorById(id)).filter((d): d is DoorDef => Boolean(d) && d!.status === "live");
}

/**
 * the deep link (§6). Image-studio doors ride the contract:
 * /image-tools?tool=…&preset=…&key=value. Every other door points at
 * the catalogue's own tool pages — their param contracts arrive as
 * those studios grow (the plan's D0 scoped the contract to the Image
 * Studio, exactly what shipped).
 */
export function doorHref(door: DoorDef): string {
  if (door.studio !== "image") {
    return `/tools/${door.tool}`;
  }
  const params = new URLSearchParams();
  params.set("tool", door.tool);
  if (door.preset) params.set("preset", door.preset);
  for (const [k, v] of Object.entries(door.params ?? {})) params.set(k, v);
  return `/image-tools?${params.toString()}`;
}

/** the door's page URL — its landing page when it earned one, the deep
 *  link otherwise (cards and links both work) */
export function doorPageHref(door: DoorDef): string {
  return door.slug ? `/doors/${door.slug}` : doorHref(door);
}

/** what the location bar handed the studio (§6 — raw; the studio validates) */
export interface ParsedDoorQuery {
  tool: string | null;
  preset: string | null;
  params: Record<string, string>;
}

export function doorQueryFromSearch(search: string): ParsedDoorQuery | null {
  if (!search) return null;
  const sp = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const tool = sp.get("tool");
  const preset = sp.get("preset");
  /* an arrival needs a tool or a preset — sharing cruft (utm_*) and
     empty values are not door params; the studio validates the rest */
  if (!tool && !preset) return null;
  const rest: Record<string, string> = {};
  for (const [k, v] of sp.entries()) {
    if (k !== "tool" && k !== "preset" && v !== "") rest[k] = v;
  }
  return { tool, preset, params: rest };
}
