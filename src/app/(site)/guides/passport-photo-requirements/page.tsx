import type { Metadata } from "next";
import Link from "next/link";
import { PageSection, StaticPage } from "@/components/site/static-page";
import { OPERATOR_NAME, SITE_URL } from "@/lib/site";
import { GUIDES, guideHref, isGuidePublished } from "@/lib/guides";

/**
 * Part E2's new gated brief (22 Dec 2026) — the "Passport Photo
 * Requirements" hub. PUBLISH GATE: EVERY country row must carry an
 * official-source check made at publish time (source + date, exactly like
 * the PPSC/FPSC gate). The verified column below records what was read
 * from official pages on 2026-12-22; the "commonly reported" column is
 * explicitly NOT verified and is published as such — the whole point of
 * the guide is refusing to state a guessed millimetre. Ships noindex
 * until published.
 */

const G = GUIDES.find((g) => g.slug === "guides/passport-photo-requirements")!;
const PUBLISHED = isGuidePublished(G.slug);

export const metadata: Metadata = {
  title: "Passport Photo Requirements by Country — Official Sizes",
  description:
    "The passport photo size each country's own authority publishes — US, UK, Schengen, India, Canada, Australia, China, UAE, Singapore and Pakistan — with sources, plus the sizes that are only commonly reported.",
  ...(PUBLISHED
    ? { alternates: { canonical: "/guides/passport-photo-requirements" } }
    : { robots: { index: false, follow: true } }),
  openGraph: {
    title: "Passport Photo Requirements by Country — Official Sizes | FreeSeak",
    description:
      "Official passport photo sizes with their sources — and the honest difference between a published specification and a number every photo booth repeats.",
    ...(PUBLISHED ? { url: guideHref(G) } : {}),
    type: "article",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Passport photo requirements by country — FreeSeak",
      },
    ],
  },
};

const articleJsonLd = {
  "@context": "https://schema.org",
  "@type": "Article",
  headline: "Passport Photo Requirements by Country — Official Sizes",
  description:
    "The passport photo size each country's own authority publishes, with sources and read dates — plus the commonly reported sizes this page refuses to state as fact.",
  author: { "@type": "Organization", name: OPERATOR_NAME },
  publisher: { "@type": "Organization", name: OPERATOR_NAME },
  datePublished: "2026-12-22",
  mainEntityOfPage: `${SITE_URL}/guides/passport-photo-requirements`,
  image: `${SITE_URL}/og-image.png`,
};

/* verified against an OFFICIAL page (source + date in the tool itself) */
const verified = [
  { country: "United States", size: "2 × 2 in (51 × 51 mm), digital 600 × 600 px", authority: "U.S. Department of State photo requirements", where: "/tools/passport-photo — US presets" },
  { country: "United Kingdom", size: "35 × 45 mm", authority: "HMPO photo guidance", where: "/tools/passport-photo — UK preset" },
  { country: "Schengen / EU", size: "35 × 45 mm (ICAO)", authority: "ICAO Doc 9303 portrait guidance", where: "/tools/passport-photo — Schengen preset" },
  { country: "India", size: "35 × 45 mm", authority: "Passport Seva photo guidance", where: "/tools/passport-photo — India preset" },
  { country: "Canada", size: "50 × 70 mm", authority: "IRCC / passport program photo requirements", where: "/tools/passport-photo — Canada preset" },
  { country: "Australia", size: "35 × 45 mm", authority: "Australian Passports Office photo guide", where: "/tools/passport-photo — Australia preset" },
  { country: "China (visa)", size: "33 × 48 mm", authority: "Chinese visa application photo specification", where: "/tools/passport-photo — China preset" },
  { country: "UAE (ICP)", size: "35–40 mm width, face 70–80%", authority: "ICP Personal Photo Specifications (icp.gov.ae, ICAO English PDF) — read 2026-12-22", where: "/tools/passport-photo — UAE preset (35 × 45 mm cut)" },
  { country: "Singapore (ICA)", size: "400 × 514 px online submission", authority: "ICA photo-guidelines (ica.gov.sg) — read 2026-12-22", where: "/tools/passport-photo — Singapore preset" },
  { country: "Pakistan", size: "35 × 45 mm; DGIP online 350 × 467 px", authority: "figure from the FreeSeak doors research (owner-provided, 2026-12-14) — re-verify on the portal at publish time", where: "/tools/passport-photo — Pakistan presets" },
];

/* commonly reported by photo vendors, NOT verified on an official page —
   published here as unverified on purpose */
const unverified = [
  { country: "Bangladesh", reported: "35 × 45 mm", note: "widely reported by photo services; no official page was reachable from the build environment — verify before relying on it" },
  { country: "Sri Lanka", reported: "35 × 45 mm", note: "commonly reported; confirm on the Department for Immigration & Emigration site before publishing" },
  { country: "Qatar", reported: "35 × 45 mm or 38 × 48 mm (sources conflict)", note: "conflicting third-party figures; verify on MOI Qatar before relying on it" },
];

export default function PassportPhotoRequirementsGuidePage() {
  return (
    <>
      <StaticPage
        title="Passport Photo Requirements by Country — Official Sizes"
        intro="Most passport-photo pages on the web repeat one another until a wrong millimetre feels official. This hub does the opposite: every size below names its authority, the tool's preset carries the same note, and the sizes nobody verified are labelled exactly that — so your crop is never a guess."
      >
        <PageSection heading="The sizes with an official source">
          <p>
            Each row links the matching preset in the{" "}
            <Link href="/tools/passport-photo" className="text-[14px] font-bold text-primary underline-offset-2 hover:underline">Passport Photo Maker</Link>, which holds the millimetre spec at 300 DPI and composes a ready 4 × 6 print sheet. The note under each preset records its source and the date it was read — the same honesty this table shows.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="py-2 pr-3 font-semibold">Country</th>
                  <th className="py-2 pr-3 font-semibold">Photo size</th>
                  <th className="py-2 font-semibold">Authority / source</th>
                </tr>
              </thead>
              <tbody>
                {verified.map((r) => (
                  <tr key={r.country} className="border-b border-border/60 align-top">
                    <td className="py-2 pr-3 font-semibold text-foreground">{r.country}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{r.size}</td>
                    <td className="py-2 text-muted-foreground">{r.authority}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PageSection>

        <PageSection heading="Reported everywhere — verified nowhere (by us)">
          <p>
            These three are the honest column of this page: photo vendors worldwide repeat the figures below, but no official page was readable from our build environment when this guide was written, so we are not calling them official. Check the authority&apos;s own site (or your application portal) before you crop — and if you work at any of these authorities, we would love a pointer to the published spec.
          </p>
          <ul className="mt-2 space-y-1.5">
            {unverified.map((r) => (
              <li key={r.country} className="text-[13px] leading-relaxed text-muted-foreground">
                <strong className="font-semibold text-foreground">{r.country}:</strong> commonly reported {r.reported} — {r.note}
              </li>
            ))}
          </ul>
        </PageSection>

        <PageSection heading="From selfie to compliant crop — in your browser">
          <p>
            Pick the preset, nudge the crop frame so the head height matches the spec, and download the single photo or a whole 4 × 6 sheet of copies at exactly 100% print scale. The crop and the sheet are computed on your device — a passport photo is the most identity-revealing image most people own, which is exactly why it should never be uploaded to a stranger&apos;s queue. Size compliance is what the tool guarantees; lighting, expression and head-pose rules stay with your authority&apos;s own guide, linked honestly in the tool&apos;s panel.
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
