/* ============================================================================
 * QR wedge pages — the use-case landing pages (v1.6.0, SEO brief Bet A).
 * ----------------------------------------------------------------------------
 * Five shallow-URL landing pages, each targeting one high-intent QR
 * keyword cluster with genuinely useful, unique content:
 *
 *   /wifi-qr-code-generator/   "wifi qr code generator"
 *   /qr-code-menu-generator/   "qr code menu generator" / "menu qr code"
 *   /wedding-qr-code-generator/  "wedding qr code"
 *   /vcard-qr-code-generator/  "vcard qr code generator" / "qr code business card"
 *   /event-qr-code-generator/  "event qr code" / "qr code for posters"
 *
 * Every page links into the generator with pre-built `#d=` design links
 * (see lib/qr-design-link.ts; since v1.6.1 the design travels after the
 * # sign, so it is never sent to the server) — the wedge funnel: land on
 * the use case, click, and the generator opens already in the right mode
 * and already styled for that scenario. Designs use only serialisable
 * fields; logos and photos are re-picked by the visitor, exactly like
 * saved presets.
 *
 * This file is the single source of truth for the wedge pages, the same
 * way lib/tools.ts is the source for the tool pages: the sitemap derives
 * from WEDGES, and each page in app/<slug>/page.tsx renders WedgePage
 * with its entry. No FAQPage JSON-LD anywhere (forbidden project-wide —
 * Google deprecated FAQ rich results on 2026-05-07); the FAQs are plain
 * HTML, which crawlers read.
 * ========================================================================== */

import type { QrDesignFields } from "@/lib/qr-design-link";
import type { FaqItem } from "@/lib/tools";

export interface WedgeSection {
  h: string;
  p: string[];
}

export interface WedgeCta {
  /** button label — what the visitor gets when they click */
  label: string;
  /** one line under the button — what is pre-set for them */
  note: string;
  /** the design record encoded into the ?d= link */
  design: QrDesignFields;
}

export interface WedgeDef {
  /** URL slug — the page lives at /<slug> (shallow, competitor-backed) */
  slug: string;
  /** the H1 and the primary keyword, e.g. "Wi-Fi QR Code Generator" */
  h1: string;
  /** SEO title tag (≤49 chars — " | FreeSeak" is appended by the template) */
  title: string;
  /** meta description, 130–155 characters */
  description: string;
  /**
   * The search cluster this page targets — documentation for the SEO
   * notes, never rendered (meta keywords are dead).
   */
  cluster: string;
  /** hero paragraph under the H1 */
  intro: string;
  /** preset deep-links into the generator, most natural first */
  ctas: WedgeCta[];
  sections: WedgeSection[];
  howTo: string[];
  faq: FaqItem[];
}

/** the shared resolution/ECC baseline of every preset below */
const BASE: QrDesignFields = { v: 1, e: "H", g: 4, s: "512" };

export const WEDGES: WedgeDef[] = [
  {
    slug: "wifi-qr-code-generator",
    h1: "Wi-Fi QR Code Generator",
    title: "Wi-Fi QR Code Generator — Free, No Sign-Up",
    description:
      "Free Wi-Fi QR code generator — guests join your network with one scan, no password typing. Café, Airbnb, hotel and home. No sign-up, nothing uploaded.",
    cluster:
      "wifi qr code generator · wifi password qr code · qr code for guest wifi · free wifi qr",
    intro:
      "Turn your Wi-Fi name and password into a QR code that guests join with one scan — no reading the password out loud, no typing a 24-character key, no “is that an l or an I?”. The phone offers to join the network the moment the camera settles on the code, on both Android and iPhone. Make it for a café table tent, an Airbnb welcome card, a hotel room key card, a clinic waiting room or the family fridge. Design it to match your room: rounded modules, your colours, a caption like “Scan to join our Wi-Fi”. Everything is generated in your browser — your network name and password never touch a server — and the code is static, so it works forever. If you ever change the Wi-Fi password, generate a fresh code in a minute and reprint.",
    ctas: [
      {
        label: "Open the Wi-Fi generator — guest-friendly design",
        note: "Wi-Fi mode, rounded modules, teal gradient, “Scan to join our Wi-Fi” caption.",
        design: {
          ...BASE,
          m: "wifi",
          st: "rounded",
          ed: "rounded",
          eb: "circle",
          fm: "linear",
          fc: "#1F4E79",
          ft: "#35D0A0",
          fa: 45,
          cp: "Scan to join our Wi-Fi",
        },
      },
      {
        label: "Café table tent — warm dark design",
        note: "Wi-Fi mode, classy dots, deep navy, caption “Wi-Fi — scan & connect”.",
        design: {
          ...BASE,
          m: "wifi",
          st: "classy",
          ed: "leaf",
          eb: "rounded",
          fm: "solid",
          fc: "#173B70",
          cp: "Wi-Fi — scan & connect",
        },
      },
      {
        label: "Home fridge card — friendly dots",
        note: "Wi-Fi mode, dotted modules, circle eyes, caption “Home Wi-Fi”.",
        design: {
          ...BASE,
          m: "wifi",
          st: "dots",
          ed: "circle",
          eb: "diamond",
          fm: "solid",
          fc: "#0E7C5B",
          cp: "Home Wi-Fi",
        },
      },
    ],
    sections: [
      {
        h: "How a Wi-Fi QR code works",
        p: [
          "A Wi-Fi QR code encodes the network name (SSID), the security type and the password in the standard format phones already understand — the same format Android and iOS cameras have supported for years. There is no app to install and no service in the middle: the code contains the network details directly, so scanning it is purely a conversation between the guest's phone and your router.",
          "On Android, the camera offers to join the network immediately. On iPhone and iPad (iOS 11 and later), the camera recognises the code and offers the same one-tap join. Hidden networks work too — tick the “hidden network” option and the SSID is marked hidden so the phone connects the right way. WPA2/WPA3 and open (no-password) networks are all supported.",
        ],
      },
      {
        h: "Where to put the code",
        p: [
          "Cafés and restaurants: a small table tent per table beats one poster by the door — guests scan from where they sit. Airbnb and holiday lets: the welcome card by the kettle, plus a copy on the fridge. Hotels: room key cards and the desk. Waiting rooms, salons, co-working spaces: anywhere people sit and wait with a phone in hand. At home: the fridge door ends the “what's the Wi-Fi?” ritual for visitors for good.",
          "Size matters less than contrast and quiet zone. The rule of thumb from the generator's print panel: minimum width ≈ scanning distance ÷ 10 — a code scanned from 40 cm away should be at least 4 cm wide, and double that never hurts. Print at 100% / “actual size” so the quiet zone survives.",
        ],
      },
      {
        h: "Designing a code guests can actually scan",
        p: [
          "Art and reliability are not enemies, but contrast is the law: dark modules on a light background, always. A warm-coloured code on cream card works; pale gold on white often fails in dim café light. Rounded modules and coloured corner eyes are safe — every code on these pages is test-scanned on your device before download, and the tool tells you honestly when a design is marginal instead of handing you a dead code.",
          "Use error correction High (the presets do): it survives a scratch, a coffee ring or a slightly crooked print. Keep the caption short — the words under the code are printed with it on the label sheets, so “Scan to join our Wi-Fi” does the explaining for you.",
        ],
      },
      {
        h: "Your password never leaves your device",
        p: [
          "The Wi-Fi details are typed into the page, encoded into the image by your own browser, and forgotten the moment you close the tab. There is no account, no history on a server, no “saved networks” list somewhere in the cloud — the only copies are the code file you download and, optionally, a preset in your own browser. That is the difference between generating a Wi-Fi code and pasting your password into a random web form.",
        ],
      },
    ],
    howTo: [
      "Pick a preset above — the generator opens in Wi-Fi mode with the design already set.",
      "Type your network name (SSID), password and security type. Tick “hidden network” if the SSID is hidden.",
      "Check the “Verified scannable” badge — the code is test-scanned on your device before download.",
      "Download a PNG/SVG, or open Print label sheets for a whole A4 sheet of table tents or stickers.",
    ],
    faq: [
      {
        q: "Do guests need an app to scan a Wi-Fi QR code?",
        a: "No. The camera apps on Android and iPhone (iOS 11+) both understand Wi-Fi QR codes natively — the phone offers to join the network the moment it reads the code. Older Android phones that only show the raw text are the rare exception.",
      },
      {
        q: "Can guests see my password after scanning?",
        a: "The password is inside the code, so a technically curious guest could extract it from the image — the same way they'd get it from a card on the wall. If that bothers you, put a guest network on a separate password (a separate SSID on most routers), and let the main network keep its secrets.",
      },
      {
        q: "What happens when I change the Wi-Fi password?",
        a: "The printed code keeps the old password forever — static codes are permanent, that is their strength. Generate a fresh code with the new password (a minute of work) and reprint the cards. One honest tip: print the date on the card so staff know which version is live.",
      },
      {
        q: "Does it work with hidden networks and WPA3?",
        a: "Yes — tick the hidden-network option and the code marks the SSID hidden so phones connect correctly. WPA/WPA2/WPA3 and open networks are all supported, as is the “no password” café-style open network.",
      },
      {
        q: "Is the Wi-Fi password sent to your server?",
        a: "Never. The code is drawn by your browser and test-scanned on your device; nothing is uploaded anywhere. Close the tab and the details are gone — the only copy left is the file you downloaded.",
      },
    ],
  },
  {
    slug: "qr-code-menu-generator",
    h1: "QR Code Menu Generator",
    title: "QR Code Menu Generator — Free, Never Expires",
    description:
      "Free QR code menu generator — put your menu online with a static code that never expires, no subscription, no monthly fee. No sign-up, nothing uploaded.",
    cluster:
      "qr code menu generator · menu qr code · qr code for restaurant menu · digital menu qr · free menu qr code no subscription",
    intro:
      "Put your menu behind a QR code — without renting it. Table QR menus took over in 2020, but most of them came with a catch: the “free” code was really a subscription, and the day you stop paying, the code on every table goes dead. A static QR code has no such trap. It encodes your menu's address directly into the image — there is no redirect service to renew, no monthly invoice, no expiry date. Point it at your menu PDF or your own menu page, print the code on table tents or stickers, and it works for as long as that address exists. Design it to match the room — rounded dots for a café, classy frames for a bistro — with a caption that does the inviting. Generated in your browser, test-scanned before download, free forever.",
    ctas: [
      {
        label: "Open the menu generator — bistro design",
        note: "Link mode, classy modules, leaf eyes, warm brown, caption “Our menu — scan”.",
        design: {
          ...BASE,
          m: "link",
          st: "classy",
          ed: "leaf",
          eb: "rounded",
          fm: "solid",
          fc: "#5B3A1E",
          cp: "Our menu — scan",
        },
      },
      {
        label: "Café counter — modern rounded design",
        note: "Link mode, rounded modules, circle eyes, espresso gradient, caption “Scan for the menu”.",
        design: {
          ...BASE,
          m: "link",
          st: "rounded",
          ed: "rounded",
          eb: "circle",
          fm: "linear",
          fc: "#3E2A20",
          ft: "#C08552",
          fa: 45,
          cp: "Scan for the menu",
        },
      },
      {
        label: "Bar coaster — minimal dots",
        note: "Link mode, dotted modules, diamond centre, deep charcoal, caption “Drinks menu”.",
        design: {
          ...BASE,
          m: "link",
          st: "dots",
          ed: "circle",
          eb: "diamond",
          fm: "solid",
          fc: "#26221E",
          cp: "Drinks menu",
        },
      },
    ],
    sections: [
      {
        h: "Why a static menu code beats a subscription",
        p: [
          "Dynamic QR menu services do two things for their monthly fee: they host a redirect and let you edit where the code points. What they also do, quietly, is own your tables — stop paying and every printed code stops working, usually with a renewal deadline nobody at the restaurant remembers. A static code inverts the ownership: the menu address is baked into the image, so the only thing that can break it is the menu address itself changing.",
          "Keep the address stable and the code is immortal. Host the menu PDF on your own site (or any file host you control), and treat that URL like the menu's home address: the food changes, the URL stays. Updating the menu then costs nothing — you edit the file behind the same link and every printed code on every table serves the new menu instantly.",
        ],
      },
      {
        h: "Making the menu itself",
        p: [
          "The cleanest target for a table code is a single-page PDF: it opens fast on any phone, needs no app, and pinch-zooms properly. Photograph your menu cards or drop your design exports into the free Images to PDF tool on this site and you have a menu PDF in a minute — it runs entirely in your browser, so your prices never touch a server either. Keep the page light: compressed photos load instantly on café Wi-Fi and cheap data plans alike.",
          "If your menu lives on a website you built with a page builder, link the code to the page visitors should actually see — the menu, not the homepage. Every extra tap between “scan” and “starters” loses a share of guests.",
        ],
      },
      {
        h: "Printing: tents, stickers and laminates",
        p: [
          "Table tents want a code around 4–5 cm wide — reachable from a seated position without handling the tent. Stickers on the table surface survive the busiest service; laminate them or print on waterproof stock for wipe-down cleaning. The generator's label sheets print a full A4 of identical codes in one click — 3×3 flyers for tents, 4×4 or 5×5 for stickers — with your caption under every copy.",
          "Laminated surfaces glare under counter lights: a matte laminate keeps the code readable. Scratched codes are not the end — the QR Code Scanner on this site has a repair mode that reads faint and damaged codes, handy for checking whether a worn sticker still works before you reprint.",
        ],
      },
      {
        h: "Design that fits the room",
        p: [
          "A menu code is part of the table's furniture, so dress it accordingly: classy modules and leaf eyes for a bistro, rounded dots for a modern café, quiet charcoal dots for a bar. Contrast still rules the roost — dark code on light surface scans best in dim rooms. And put the caption to work: “Scan for the menu” outsells a naked square, because it tells the guest what happens before they commit their camera.",
        ],
      },
    ],
    howTo: [
      "Pick a preset above — the generator opens in link mode with the design already set.",
      "Paste your menu's address (a PDF or page URL that you control and plan to keep stable).",
      "Check the “Verified scannable” badge, then open Print label sheets for a full A4 of table codes.",
      "Print at 100% / “actual size”, mount, done — the code never expires and owes you nothing monthly.",
    ],
    faq: [
      {
        q: "Can I change the menu without reprinting the codes?",
        a: "Yes — that is what the menu's URL is for. Keep the address the same and update the file or page behind it: every printed code keeps working and serves the new menu the moment you upload it. Reprinting is only needed if the address itself changes.",
      },
      {
        q: "What happens if I stop using this generator?",
        a: "Nothing. The codes are static — your menu's address is encoded directly into the images, not into an account here. Delete your FreeSeak history, close the site, and every code you printed keeps opening your menu for as long as the address exists.",
      },
      {
        q: "Should the code open a PDF or a menu webpage?",
        a: "Whichever loads faster and needs no scrolling past headers. A single-page PDF is the most reliable on every phone; a dedicated menu page works too if it opens directly. Either way, link the menu itself — not a homepage guests must navigate.",
      },
      {
        q: "Can one code cover food, drinks and specials?",
        a: "Yes — point the code at a single page or PDF with all sections, or link a tiny index page with a link per menu. Separate codes (one per tent) are also common: a drinks code on the bar, a food code on the tables.",
      },
      {
        q: "How big should a table menu code be?",
        a: "The rule of thumb: minimum width ≈ scanning distance ÷ 10. Tables are scanned from roughly 40 cm, so 4 cm minimum, 5 cm comfortable. The generator's Print sizing panel converts your scanning distance into exact cm/inches and can export an exact 300 DPI print file.",
      },
    ],
  },
  {
    slug: "wedding-qr-code-generator",
    h1: "Wedding QR Code Generator",
    title: "Wedding QR Code Generator — Free & Elegant",
    description:
      "Free wedding QR code generator — RSVP, registry, guest photos and venue Wi-Fi on elegant printable codes. Photo-halftone designs. No sign-up, no expiry.",
    cluster:
      "wedding qr code · qr code for wedding invitation · qr code wedding sign · wedding registry qr · guest photo qr code",
    intro:
      "A wedding is a weekend of small logistics — and a QR code quietly solves each one. On the invitation: a code that opens the RSVP form or your wedding page. On the welcome sign: the venue map and the day's schedule. On the tables: the guest Wi-Fi, so nobody asks the DJ for the password. On the gift table: your registry. After the day: a code on the thank-you cards that opens the shared photo album. The design studio makes codes worthy of the paper they are printed on — rounded dots, circle eyes, your palette, a caption in the same tone as your stationery — and the photo-halftone art can turn an engagement portrait into the code itself. Every code is static and free: no subscription that dies before the anniversary, no watermark, nothing uploaded. Generated on your device and test-scanned before you download.",
    ctas: [
      {
        label: "Elegant invitation code — blush design",
        note: "Link mode, dotted modules, circle eyes, soft rose, caption “Scan for wedding details”.",
        design: {
          ...BASE,
          m: "link",
          st: "dots",
          ed: "circle",
          eb: "diamond",
          fm: "solid",
          fc: "#A15E5E",
          cp: "Scan for wedding details",
        },
      },
      {
        label: "Guest Wi-Fi card — sage design",
        note: "Wi-Fi mode, rounded modules, sage green, caption “Venue Wi-Fi — scan to join”.",
        design: {
          ...BASE,
          m: "wifi",
          st: "rounded",
          ed: "rounded",
          eb: "circle",
          fm: "linear",
          fc: "#5A7256",
          ft: "#A7C4A0",
          fa: 45,
          cp: "Venue Wi-Fi — scan to join",
        },
      },
      {
        label: "Registry / thank-you card — gold-on-ivory",
        note: "Link mode, classy modules, leaf eyes, muted gold, caption “A note from the newlyweds”.",
        design: {
          ...BASE,
          m: "link",
          st: "classy",
          ed: "leaf",
          eb: "rounded",
          fm: "solid",
          fc: "#9A7B4F",
          cp: "A note from the newlyweds",
        },
      },
    ],
    sections: [
      {
        h: "Where QR codes fit in a wedding",
        p: [
          "Invitations: one code to the RSVP form or the wedding website, printed on the card or the enclosure. Welcome signs and itineraries: the day's schedule, the venue map, transport notes. Table cards: guest Wi-Fi (pair it with a small “scan to join” tent) or the menu. Gift table: the registry or the honeymoon fund. Photo sharing: a code on each table linking to the shared album, so guests' photos land in one place instead of scattered group chats. Thank-you cards after the day: the finished album, one last scan.",
          "One rule keeps it all civilised: one job per code. A code that tries to be RSVP, registry and map at once becomes a menu nobody reads. Print each job where it happens — the Wi-Fi code lives on the tables, the registry code lives by the gifts.",
        ],
      },
      {
        h: "The photo-halftone invitation trick",
        p: [
          "The generator's photo-halftone art lays an engagement photo over the whole code and lets the picture's brightness shape every dot — bright areas shrink the modules, dark areas grow them — so the portrait reads like fine newspaper print while the QR pattern stays intact. Error correction rises to High automatically, and the on-device test scan refuses to ship a code it cannot read back. Busy, low-contrast photos get honest warnings; portraits with clear faces and simple backgrounds work beautifully.",
          "Use it where the paper is larger than a business card — invitation enclosures, welcome-sign corners, the album card. A 3 cm code is too small for a detailed photo; give halftone codes room to breathe (5 cm and up on printed cards).",
        ],
      },
      {
        h: "Colours that photograph well and scan well",
        p: [
          "Wedding palettes drift pale — blush, ivory, sage — and pale-on-ivory is where QR codes go to die in candlelight. The trick is contrast between modules and background, not within the palette: a deep sage code on ivory scans; a pale sage code on white barely whispers. The Verified scannable badge settles it — if the design cannot be read back on your device, the tool says so before you print 120 invitations.",
          "Match the stationery instead of the ink: print the code in a darker shade of your theme colour, keep the quiet zone clear of florals, and let the caption carry the romance (“Scan for wedding details”) while the code itself stays disciplined.",
        ],
      },
      {
        h: "Printing small codes on card stock",
        p: [
          "Invitation cards want codes 2.5–3.5 cm wide (scanned at arm's length); table tents and welcome signs can go bigger. Print at 100% / “actual size” so the quiet zone survives the printer's margins, and prefer matte card stock — glossy stock under venue lights is glare city. The label-sheet export prints a full A4 of identical codes for tent cards, and the print-size calculator converts “scanned from a metre away” into exact centimetres at 300 DPI for your print shop.",
        ],
      },
    ],
    howTo: [
      "Pick a preset above — invitation blush, venue Wi-Fi sage, or thank-you gold.",
      "Type your wedding page, RSVP form, album or registry address (Wi-Fi preset: the venue network details).",
      "Optionally open Photo halftone and let an engagement portrait shape the code — the test scan verifies it.",
      "Download PNG/SVG for your stationery designer, or print a whole A4 of table-tent codes from the label sheets.",
    ],
    faq: [
      {
        q: "Can guests RSVP by scanning the code without a website?",
        a: "The code needs somewhere to point — a form is the usual answer, and free form builders (Google Forms, Typeform and friends) all give you a link the QR code can open. Build the form, copy its address into the generator, and RSVP answers collect themselves in a spreadsheet.",
      },
      {
        q: "How do guests add photos to the shared album?",
        a: "The code opens whatever album or cloud folder you already use — Google Photos, Dropbox, iCloud — provided the service allows guest uploads via its link. The QR code itself does the pointing; your album does the collecting. Test the guest-upload flow with your own phone before printing 150 cards.",
      },
      {
        q: "Will the codes still work for our anniversary reprints?",
        a: "Yes — the codes are static and free, with no subscription that can lapse between now and the anniversary. What matters is the address behind the code: keep the wedding page or album alive and the printed codes keep working.",
      },
      {
        q: "Can the code match our exact wedding colours?",
        a: "The design studio takes any solid or gradient colour for the modules and separate colours for the corner eyes. The one rule it enforces honestly is contrast: whatever the palette, the code must be dark-on-light enough for the Verified scannable badge to turn green before you can download it.",
      },
      {
        q: "Can I put the couple's photo inside the code?",
        a: "Two ways: the photo-halftone art makes the photo the code itself (best on larger prints), or the logo option places a photo in the middle of a regular code with error correction raised to High. Both are test-scanned on your device before download.",
      },
    ],
  },
  {
    slug: "vcard-qr-code-generator",
    h1: "vCard QR Code Generator",
    title: "vCard QR Code Generator — One Scan, Saved",
    description:
      "Free vCard QR code generator — one scan saves your contact card, no typos, no app. vCard and MECARD, business-card ready. No sign-up, nothing uploaded.",
    cluster:
      "vcard qr code generator · qr code business card · contact card qr code · digital business card qr · mecard qr",
    intro:
      "The pointy end of networking: nobody types phone numbers from paper cards anymore — they photograph them, misplace them, or bin them. A vCard QR code ends the friction: one scan and your name, role, company, phone, e-mail and website land in the contact list, correctly spelled, ready to call. Put it on the printed business card, the e-mail signature, the conference badge, the shop counter, the CV. Choose the compact MECARD format when the card is small or the details are long — both are understood by every modern phone. The design studio gives the code the same polish as the card: classy modules, your brand colour, your logo in the middle (error correction rises to High so the logo never breaks the scan), a caption like “Scan to save my contact”. Static, free, test-scanned on your device, and your contact details never touch a server.",
    ctas: [
      {
        label: "Open the vCard generator — corporate navy",
        note: "vCard mode, classy modules, navy, caption “Save my contact”.",
        design: {
          ...BASE,
          m: "vcard",
          st: "classy",
          ed: "square",
          eb: "rounded",
          fm: "solid",
          fc: "#0F2A52",
          cp: "Save my contact",
        },
      },
      {
        label: "Consultant card — teal gradient",
        note: "vCard mode, rounded modules, teal gradient, caption “Scan to connect”.",
        design: {
          ...BASE,
          m: "vcard",
          st: "rounded",
          ed: "rounded",
          eb: "circle",
          fm: "linear",
          fc: "#115E59",
          ft: "#2DD4BF",
          fa: 45,
          cp: "Scan to connect",
        },
      },
      {
        label: "Compact MECARD — sticker-friendly",
        note: "MECARD mode (smaller code), dots, charcoal, caption “Scan — my card”.",
        design: {
          ...BASE,
          m: "mecard",
          st: "dots",
          ed: "circle",
          eb: "diamond",
          fm: "solid",
          fc: "#26221E",
          cp: "Scan — my card",
        },
      },
    ],
    sections: [
      {
        h: "What belongs in a contact-card code",
        p: [
          "The essentials carry the value: full name, job title and company, one phone number, one e-mail, and the website people actually need. The vCard format also understands address, note and organisation fields — useful on a badge, dead weight on a sticker. Every extra field makes the code denser: more modules in the same square centimetre, harder for a phone to read at arm's length.",
          "The honest trade-off to remember: a shorter payload is a bigger, bolder, easier-scanning code. If the code must fit a tiny sticker, lead with name, phone and e-mail and let the website live on the printed card beside it.",
        ],
      },
      {
        h: "vCard or MECARD?",
        p: [
          "vCard is the full-featured standard — more fields, wider support, the default choice for business cards and e-mail signatures. MECARD is its compact cousin: fewer fields, shorter encoding, a visibly sparser code that scans from further away and survives small print sizes. Both open identically on the guest's phone — a contact card with a save button — so the choice is purely about how much data you carry and how small the code must be.",
          "A practical rule: business cards and badges get vCard (room for the full story), tiny stickers and engraved tags get MECARD (every module counts). Either way, the on-device test scan confirms the result before you send anything to the printer.",
        ],
      },
      {
        h: "Printing codes on business cards",
        p: [
          "A standard 85 × 55 mm business card comfortably fits a 2 cm code on the back beside the caption — 2.5 cm if the card is scanned from a handshake distance rather than a table. The print-size calculator turns your scanning distance into an exact size, and the 300 DPI export hands your print shop a pixel-perfect file. Matte finishes outscan glossy laminates under office lighting; if the card must be glossy, keep the code away from the glare zone (usually the centre-left where light lands).",
          "One test before the print run: download the code, print a proof at actual size, and scan it with the QR Code Scanner — the same tool doubles as your print-proof checker, and its repair ladder tells you how much margin a marginal print really has.",
        ],
      },
      {
        h: "Batch mode: a card per colleague",
        p: [
          "A team of ten does not need ten manual sessions. The generator's Batch mode takes a list of payloads — one vCard per line — and renders every code in the current design, test-scans each one and packs the whole set into a single zip. Ten colleagues, ten brand-matched codes, one minute. The same trick prints numbered table codes for restaurants or serial asset tags; here it simply gives every person on the team the same well-dressed code with their own details inside.",
        ],
      },
    ],
    howTo: [
      "Pick a preset above — the generator opens in vCard (or MECARD) mode with the design set.",
      "Fill in the contact card: name, title, company, phone, e-mail, website — the fields map straight onto the code.",
      "Add your logo if you like (error correction rises to High automatically) and check the Verified scannable badge.",
      "Export at print size for the card, or open Batch mode to make one code per teammate in a single zip.",
    ],
    faq: [
      {
        q: "Can I update the code after the cards are printed?",
        a: "No — and that is the honest nature of a static code: the details are baked into the image, which is also why it can never expire or be revoked. Change your number, reprint the card. If you expect details to change often, point the printed code at a web page you control and keep that page's address stable.",
      },
      {
        q: "Do iPhones and Androids both save the contact?",
        a: "Yes — both platforms' cameras read vCard and MECARD codes and offer a contact card with the details filled in. Some phone setups open a preview first and save on tap; the data is the same either way.",
      },
      {
        q: "Is my contact information sent anywhere?",
        a: "No. The card is encoded by your browser into an image on your device — there is no account, no stored copy, no server list of anyone's details. The only copy is the file you download and the code you print.",
      },
      {
        q: "Why does my code look denser than a link code?",
        a: "A contact card carries more characters than a short URL, and each character adds modules. Keep the payload lean (§ What belongs in a contact-card code), prefer MECARD for tiny prints, and bump the export size to 512 or 1024 px for a crisper file — density in pixels is fine; density on paper is what bites.",
      },
      {
        q: "Can the logo sit in the middle without breaking the scan?",
        a: "Yes — drop in a PNG or JPG and the generator raises error correction to High, which lets up to about 30% of the code be covered and still scan. Keep the logo within roughly a quarter of the code's width; the preview and the test scan show exactly what a phone will see.",
      },
    ],
  },
  {
    slug: "event-qr-code-generator",
    h1: "Event QR Code Generator",
    title: "Event QR Code Generator — Posters to Wi-Fi",
    description:
      "Free event QR code generator — posters, tickets, schedules and guest Wi-Fi. Batch codes for a whole event, print-ready sheets. No sign-up, no expiry.",
    cluster:
      "event qr code · qr code for event poster · conference qr code · concert qr code · qr code tickets · event wifi qr",
    intro:
      "An event is a hundred small handoffs — find the room, join the Wi-Fi, see the schedule, leave feedback — and every one of them can be a QR code that does its job without staff, signage marathons or a software subscription. Posters and flyers carry the registration link. Tickets and badges carry seat or attendee info. Table cards and stage slides carry the schedule, the venue map, the feedback form and the guest Wi-Fi. Because every code is static, the poster in the window keeps working after the budget cycle closes, and because Batch mode renders a whole numbered set in one pass, you can print 200 door codes in the time it takes to argue with a subscription dashboard. Design each touchpoint to match the room — diamond dots for the party, classy frames for the conference — and let the Verified scannable badge clear every print before it goes to the shop.",
    ctas: [
      {
        label: "Poster & flyer code — bold gradient",
        note: "Link mode, diamond modules, violet→amber gradient, caption “Scan for event info”.",
        design: {
          ...BASE,
          m: "link",
          st: "diamond",
          ed: "circle",
          eb: "diamond",
          fm: "linear",
          fc: "#6D28D9",
          ft: "#F59E0B",
          fa: 45,
          cp: "Scan for event info",
        },
      },
      {
        label: "Venue Wi-Fi card — electric blue",
        note: "Wi-Fi mode, rounded modules, caption “Event Wi-Fi — scan to join”.",
        design: {
          ...BASE,
          m: "wifi",
          st: "rounded",
          ed: "rounded",
          eb: "circle",
          fm: "solid",
          fc: "#1D4ED8",
          cp: "Event Wi-Fi — scan to join",
        },
      },
      {
        label: "Stage & slide code — high-contrast dots",
        note: "Link mode, dotted modules, charcoal on white, caption “Tonight's schedule”.",
        design: {
          ...BASE,
          m: "link",
          st: "dots",
          ed: "circle",
          eb: "diamond",
          fm: "solid",
          fc: "#26221E",
          cp: "Tonight's schedule",
        },
      },
    ],
    sections: [
      {
        h: "Map the touchpoints: one code per job",
        p: [
          "Walk the venue in your head and list every moment a guest needs information: the poster they photograph from the street (registration page), the flyer in their hand (line-up), the badge on their chest (your vCard — open the vCard generator for that), the table card at lunch (menu and schedule), the screen before the keynote (Wi-Fi and slides), the exit (feedback form). Assign one code to each moment and print each code where the moment happens.",
          "The same logic sizes them: street-distance posters need 8–10 cm codes (distance ÷ 10 again), table cards 4–5 cm, badges 1.5–2 cm. The print-size calculator converts every scanning distance into exact centimetres and a 300 DPI file your print shop can drop straight into the layout.",
        ],
      },
      {
        h: "Schedules change — design for it honestly",
        p: [
          "The one honest limitation of static codes: a printed code always opens the same address. Events live on changes, so aim every code at an address you control — your event page, a schedule page, a pinned document — and update the content behind the address instead of the printed codes. The poster never knows the headline act changed; the page it opens always tells the truth.",
          "For the same reason, avoid pointing codes at addresses that die when the event ends (micro-sites on trial domains, form builders on free tiers that sleep). Your own page or a host you plan to keep is what makes the “no expiry” promise real.",
        ],
      },
      {
        h: "Batch mode: a whole event in one zip",
        p: [
          "Door codes, table numbers, workshop rooms, raffle entries — events run on numbered sets. Batch mode takes a list or a serial pattern (one payload per line, optional file names) and renders every code in the current design, test-scans each and packs them into a single zip, a few hundred at a time, entirely on your device. Numbered door codes for three rooms and a courtyard stop being a project and become a print job.",
          "Pair the batch with the label sheets: the same A4 layouts (2×2 posters, 3×3 flyers, 4×4 or 5×5 stickers) print identical codes by default and batch outputs drop straight into the sheet workflow when you need one code per cell.",
        ],
      },
      {
        h: "Codes that survive the venue",
        p: [
          "Events are hard on prints: rain on street posters, hands on table cards, badges through the wash (sometimes). Error correction High — the presets' default — keeps a code readable through scratches and scuffs that would kill a low-ECC print. Matte lamination beats gloss under stage lights; white stickers outscan clear ones on dark surfaces (put a white patch behind the code if the surface is dark). And when a worn code comes back from the field unreadable, the QR Code Scanner's repair ladder reads what phones cannot — then Clean QR re-encodes it fresh.",
        ],
      },
    ],
    howTo: [
      "Pick a preset above — poster bold, venue Wi-Fi, or stage schedule.",
      "Point it at the right address: registration for posters, schedule page for tables, the form for feedback.",
      "Open Batch mode for numbered sets — door codes, table numbers, room signs — one zip, every code test-scanned.",
      "Print at actual size with the label sheets; the print-size calculator sizes street posters and badges alike.",
    ],
    faq: [
      {
        q: "Can one code serve as the ticket?",
        a: "A static code can carry the ticket's text — a booking reference, a serial number, a URL to the attendee's ticket page. What it cannot do is server-side validation (one scan, then invalid); that needs a dynamic system by definition. Small events happily run on static codes plus a checklist; the Batch mode zip makes each ticket's code unique in minutes.",
      },
      {
        q: "What if the schedule changes after printing?",
        a: "Point the printed codes at a schedule page you control and update that page — every code serves the new schedule instantly. That is the honest pattern for events: printed codes stay permanent, the page behind them stays current.",
      },
      {
        q: "How big should a poster code be?",
        a: "The rule of thumb is minimum width ≈ scanning distance ÷ 10: a poster read from 3 metres wants a 30 cm code; from a metre, 10 cm. The print-size panel converts the distance you expect into exact centimetres and can export the code at an exact 300 DPI physical size.",
      },
      {
        q: "How do I make 200 numbered door codes?",
        a: "Batch mode. Paste the list or use a serial pattern like https://your-event.example/door/{n} over the range you need — every code renders in the current design, is test-scanned on your device, and lands in one zip named per code. A few hundred at a time, no account, no upload.",
      },
      {
        q: "Will the codes work after the event?",
        a: "The codes themselves never expire — they are static. Whether they still open something useful depends on the address behind them, which is exactly why every preset here aims at pages you control rather than trial services that vanish.",
      },
    ],
  },
];
