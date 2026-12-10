import { HeroSearch } from "./hero-search";
import { TOOLS } from "@/lib/tools";

/**
 * v1.8.0 (M2) — the homepage hero, built to the owner-approved reference
 * composition: privacy pill, keyword headline, short benefit line, a
 * prominent search over the real catalogue, three audited trust signals
 * and an original palette-only illustration of the product family.
 *
 * Layout-shift safe by construction: every element has a final height
 * from the first paint — the headline and paragraph are static text, the
 * search dropdown overlays (absolute) and the illustration is an SVG
 * with explicit dimensions. (The v1.7 hero's live counter grew 20 px
 * after load and measured CLS 0.1248 on mobile — the reason it had to
 * be replaced rather than patched.)
 */

/* audited trust signals — each one is checked against the M0 network and
   code audit: file processing never touches a server, there is no sign-up
   anywhere in the codebase, and every tool runs on-device once loaded.
   v1.9.0: the privacy pill no longer says "100% private" — that phrasing
   could read as a claim that the site collects nothing at all, which is
   not true (cookieless analytics measure visits). The wording now says
   exactly what IS true: your FILES are processed on your device and are
   never uploaded; visit analytics are separate from file contents. */
const TRUST = [
  "No uploads — ever",
  "No sign-up",
  "Works offline once loaded",
];

export function HomeHero() {
  return (
    <section className="relative overflow-hidden px-4 pb-12 pt-10 sm:px-6 sm:pt-14">
      {/* soft blue atmosphere, derived only from existing palette tokens */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
      >
        <div className="absolute -top-24 left-1/2 h-[420px] w-[820px] -translate-x-1/2 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute -bottom-32 right-[8%] h-[300px] w-[460px] rounded-full bg-mint/10 blur-3xl" />
      </div>

      <div className="mx-auto grid w-full max-w-[1120px] items-center gap-10 lg:grid-cols-[1.08fr_0.92fr]">
        <div className="text-center lg:text-left">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-card px-3.5 py-1.5 font-mono text-[10.5px] font-bold uppercase tracking-[0.13em] text-primary shadow-sm">
            <span className="relative flex size-2" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full rounded-full bg-mint opacity-60 motion-safe:animate-pulse" />
              <span className="relative inline-flex size-2 rounded-full bg-mint" />
            </span>
            Your files never leave this browser — no uploads, no cloud
          </span>

          <h1 className="mt-5 font-display text-[clamp(33px,5.4vw,58px)] font-extrabold leading-[1.06] tracking-[-0.035em] text-navy dark:text-secondary-foreground">
            Free online tools for PDF, images &amp; everyday tasks.
            <span className="mt-2 block text-[clamp(20px,2.6vw,30px)] font-bold tracking-[-0.02em] text-primary dark:text-primary-soft">
              Edit. Enhance. Create. All in one place.
            </span>
          </h1>

          <p className="mx-auto mt-4.5 max-w-[52ch] text-[clamp(14.5px,1.5vw,16.5px)] leading-relaxed text-muted-foreground lg:mx-0">
            {TOOLS.length} free tools that run entirely in this tab — merge
            PDFs, sharpen photos, design QR codes, calculate anything. No
            sign-up, no uploads, no watermarks.
          </p>

          <div className="mt-7">
            <HeroSearch />
          </div>

          <ul className="mt-6 flex flex-wrap items-center justify-center gap-2.5 lg:justify-start">
            {TRUST.map((t) => (
              <li
                key={t}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-[12.5px] font-semibold text-foreground shadow-sm"
              >
                <svg
                  viewBox="0 0 16 16"
                  className="size-3.5 text-mint-deep dark:text-mint"
                  aria-hidden="true"
                >
                  <path
                    fill="currentColor"
                    d="M6.2 11.6 2.8 8.2l1.4-1.4 2 2 5.6-5.6L13.2 4.6z"
                  />
                </svg>
                {t}
              </li>
            ))}
          </ul>
        </div>

        <HeroIllustration />
      </div>
    </section>
  );
}

/**
 * The product family as one original illustration: a document, a photo
 * and a media strip — the three things FreeSeak works on — drawn only in
 * palette tokens. Pure decoration (aria-hidden) with fixed dimensions.
 */
function HeroIllustration() {
  return (
    <div
      aria-hidden="true"
      className="mx-auto w-full max-w-[420px] lg:max-w-none"
    >
      <svg
        viewBox="0 0 440 380"
        width="440"
        height="380"
        className="h-auto w-full drop-shadow-xl"
        role="presentation"
      >
        {/* backdrop blob */}
        <rect x="26" y="18" width="388" height="344" rx="48" className="fill-card" />
        <rect x="26" y="18" width="388" height="344" rx="48" className="fill-primary/8" />
        <circle cx="76" cy="70" r="34" className="fill-mint/25" />
        <circle cx="392" cy="330" r="46" className="fill-primary/15" />

        {/* the document (PDF) — back card */}
        <g transform="translate(78 52) rotate(-5 120 150)">
          <rect width="150" height="196" rx="14" className="fill-card" />
          <rect width="150" height="196" rx="14" className="fill-primary/10" />
          <rect x="16" y="18" width="118" height="20" rx="6" className="fill-navy" />
          <rect x="16" y="54" width="94" height="8" rx="4" className="fill-band-line" />
          <rect x="16" y="70" width="118" height="8" rx="4" className="fill-band-line" />
          <rect x="16" y="86" width="80" height="8" rx="4" className="fill-band-line" />
          <rect x="16" y="112" width="118" height="34" rx="8" className="fill-mint/30" />
          <rect x="16" y="158" width="70" height="8" rx="4" className="fill-primary/35" />
        </g>

        {/* the photo (image tools) — middle card */}
        <g transform="translate(216 108) rotate(4 130 104)">
          <rect width="164" height="124" rx="14" className="fill-card" />
          <rect width="164" height="124" rx="14" className="fill-primary/10" />
          <rect x="10" y="10" width="144" height="104" rx="10" className="fill-mist" />
          <circle cx="44" cy="42" r="12" className="fill-mint" />
          <path d="M14 108 52 68l26 26 30-38 36 52z" className="fill-primary/45" />
          <path d="M60 112l30-30 22 22 26-28 18 36z" className="fill-navy/70" />
        </g>

        {/* the media strip — front card */}
        <g transform="translate(96 250) rotate(-3 250 76)">
          <rect width="264" height="84" rx="14" className="fill-card" />
          <rect width="264" height="84" rx="14" className="fill-primary/10" />
          {/* waveform */}
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => {
            const h = [18, 34, 26, 44, 30, 52, 24, 40, 20, 36, 28, 16][i];
            const x = 24 + i * 15;
            return (
              <rect
                key={i}
                x={x}
                y={62 - h}
                width="7"
                height={h}
                rx="3.5"
                className={i % 3 === 0 ? "fill-mint" : i % 3 === 1 ? "fill-primary" : "fill-navy"}
              />
            );
          })}
          {/* a small QR finder pattern */}
          <g transform="translate(214 24)">
            <rect width="36" height="36" rx="7" className="fill-navy" />
            <rect x="7" y="7" width="22" height="22" rx="4" className="fill-card" />
            <rect x="12" y="12" width="12" height="12" rx="2.5" className="fill-navy" />
          </g>
        </g>

        {/* floating badges */}
        <g transform="translate(352 66)">
          <circle r="22" className="fill-mint" />
          <path d="M-8 0.5 -2.5 6 8 -5.5" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none" className="stroke-band-ink" />
        </g>
        <g transform="translate(56 322)">
          <circle r="22" className="fill-primary" />
          <path d="M2.5 -11 -7 2.5h7l-2 8.5L8 -2.5H1z" className="fill-white" />
        </g>
      </svg>
    </div>
  );
}
