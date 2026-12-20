import type { Metadata } from "next";
import Link from "next/link";
import { Calculator } from "lucide-react";
import { PageSection, StaticPage } from "@/components/site/static-page";
import { OPERATOR_NAME, SITE_URL } from "@/lib/site";
import { SR_RATES } from "@/lib/punjab-rates";
import { calculateRegistry, type SrRegistryInput } from "@/lib/punjab-registry-engine";
import { GUIDES, guideHref, isGuidePublished } from "@/lib/guides";

/**
 * Guide brief 2 of 6 (owner briefs, 19 Dec 2026) — gift deed / legal heir
 * registry cost in Punjab. Publish gate: the OWNER reads the
 * family-eligibility wording below before publishing (the handoff lists
 * the exact paragraphs). The Rs. 4,200 total is owner-confirmed
 * (14 Dec 2026) and asserted against the engine at build time — the build
 * fails if the config ever stops producing it. Ships noindex until the
 * flag flips in lib/guides.ts.
 */

const G = GUIDES.find((g) => g.slug === "guides/gift-deed-legal-heir-registry-cost-punjab")!;
const PUBLISHED = isGuidePublished(G.slug);

export const metadata: Metadata = {
  title: "Gift Deed Registry Cost in Punjab — Legal Heir (Family Gift) Charges",
  description:
    "What a gift (hiba) of property to a legal heir costs to register in Punjab: the fixed Rs. 4,200 in 32-A fees at any value — the fee breakup, who qualifies as a legal heir, the steps, and when normal charges apply instead.",
  ...(PUBLISHED
    ? { alternates: { canonical: "/guides/gift-deed-legal-heir-registry-cost-punjab" } }
    : { robots: { index: false, follow: true } }),
  openGraph: {
    title: "Gift Deed Registry Cost in Punjab — the Legal Heir Charges",
    description:
      "Walid/walida ya bachon ko property gift karne par registry kharcha kitna hoga? A fixed Rs. 4,200 in 32-A fees — urban and rural, at any property value. The breakup and the steps.",
    ...(PUBLISHED ? { url: guideHref(G) } : {}),
    type: "article",
    images: [
      {
        url: "/og/punjab-registry-estimator.png",
        width: 1200,
        height: 630,
        alt: "Gift deed registry cost in Punjab — FreeSeak guide",
      },
    ],
  },
};

/* ------------------------------------------------------------------ */
/* The gift case, computed by the estimator's own engine at build time */
/* at a deliberately high value (Rs. 2.5 crore) — proving the total is */
/* value-independent. The build FAILS if the config ever stops         */
/* producing the owner-confirmed Rs. 4,200 or if FBR ever applies.     */
/* ------------------------------------------------------------------ */

function run(deed: "gift" | "conveyance", legalHeir: "yes" | "no", landValue: number) {
  const input: SrRegistryInput = {
    loc: "urban",
    deed,
    propType: "nc",
    legalHeir,
    landValue,
    constrValue: 0,
    buyers: [{ name: "Donee", share: 100, status: "non" }],
    sellers: [{ name: "Donor", share: 100, status: "non" }],
    buyerTaxOn: true,
    sellerTaxOn: true,
    others: { reg: 0, fard: 0, photo: 0, misc: 0, stampVendor: 0 },
  };
  const out = calculateRegistry(input);
  if (!out.ok) throw new Error(`gift guide: engine refused the input (${out.error})`);
  return out.result;
}

/* deliberately a non-filer donor/donee at a huge value: nothing may
   change the gift total — if it did, the build throws */
const GIFT = run("gift", "yes", 25_000_000);
const NON_HEIR = run("gift", "no", 5_000_000);
if (GIFT.c32Tot !== 4200 || GIFT.fbrTot !== 0 || !GIFT.gh) {
  throw new Error(`gift guide: engine no longer returns the owner-confirmed Rs. 4,200 (got ${GIFT.c32Tot})`);
}

const GH = SR_RATES.giftHeir;
const rs = (n: number) => n.toLocaleString("en-US");

const breakup = [
  { lbl: "Stamp duty", v: 0, note: "not charged on a gift to a legal heir" },
  { lbl: "District council / committee fee", v: 0, note: "not charged on this deed" },
  { lbl: "PLRA fee", v: GH.plra, note: "the base fee — no value surcharge at any plot size" },
  { lbl: "Board of Revenue fee", v: GH.borFee, note: "fixed" },
  { lbl: "Mutation (intqaal) fee", v: GH.mutationFee, note: "fixed" },
  { lbl: "PLRA mutation fee", v: GH.plraMutation, note: "fixed" },
];

const faqs = [
  {
    q: "Value zyada ho to gift ke charges barhte hain?",
    a: `Nahi — legal heir ko gift par 32-A fees fixed hain: Rs. ${rs(GIFT.c32Tot)}, chahe plot ki value Rs. 5 lakh ho ya Rs. 5 crore. Stamp duty aur committee fee is deed par lagti hi nahi, aur PLRA ka surcharge bhi nahi — sirf base fee. Wazan sirf tab barhta hai jab aap stamp paper, fard, photocopies ya document-writer ke apne kharche shamil karein, jo aap khud chunte hain.`,
  },
  {
    q: "Gift ke liye filer hona zaroori hai?",
    a: `Nahi — legal heir ko gift par FBR ka 236K/236C withholding lagta hi nahi, to filer ya non-filer hona is deed ke charges par farq nahi dalta (upar wali example mein dono sides jaan-boojh kar non-filer rakhi gayi hain aur total phir bhi Rs. ${rs(GIFT.c32Tot)} hai). Filer status sirf tab matter karta hai jab deed sale/conveyance ho ya gift kisi ghair-legal-heir ko ho.`,
  },
  {
    q: "Mutation (intiqal) alag se hota hai ya registry mein shamil hai?",
    a: `Mutation ke do chhote fees (Rs. ${rs(GH.mutationFee)} + Rs. ${rs(GH.plraMutation)}) is 32-A total ka hissa hain — registry ke din hi intiqal ka process shuru hota hai aur record-of-rights mein naam transfer ho jata hai. Alag se koi bari "intiqal fee" nahi hoti jab registry ke saath mutation ho raha ho. Agar mutation bilkul alag scenario mein ho (jaise wirasat — inheritance), to woh process PLRA/Tehsil ke through hota hai aur uski fees sub-registrar se poochein — har tehsil ka amal thora mukhtalif ho sakta hai.`,
  },
  {
    q: "Does this fixed cost apply to a gift between cousins or friends?",
    a: `No. The fixed Rs. ${rs(GIFT.c32Tot)} applies to gifts to a legal heir only. A gift to someone outside that circle is treated closer to a normal transfer: stamp duty and the committee fee return, and FBR's withholding taxes apply — on the Rs. 50 lakh example in our costs guide that difference is measured in lakhs, not thousands. The estimator switches to this automatically when you untick "legal heir".`,
  },
  {
    q: "What documents does a gift registry need?",
    a: `The core set is the donor's and donee's CNICs, the fard (record of rights) of the property, the gift deed drafted on stamp paper, and two witnesses at the counter. Every tehsil office has its own working list and some ask for extras — take the original documents plus copies and confirm the exact list with your own Tehsil office before the appointment. A fuller document guide is on this site's guides page.`,
  },
];

export default function Page() {
  return (
    <>
      <StaticPage
        title="Gift Deed Registry Cost in Punjab — Legal Heir (Family Gift) Charges"
        updated={`${G.updatedOn} · figures verified against the estimator engine (rate set ${SR_RATES.ratesEffective})`}
        intro={
          <>
            Gifting property to a legal heir in Punjab costs a fixed{" "}
            <strong>Rs. {rs(GIFT.c32Tot)}</strong> in 32-A challan fees — the same in urban and
            rural areas, and the same at every property value, because stamp duty, the district
            council fee and FBR withholding simply do not apply to this deed. Walid/walida ya
            bachon ko property gift karne par registry kharcha kitna hoga? Rs. {rs(GIFT.c32Tot)}{" "}
            — value jitni bari ho, ye total nahi badalta. Below is the fee breakup, who counts as
            a legal heir, the steps at the Tehsil office, and the moment the bill stops being
            fixed.
          </>
        }
      >
        <div className="mt-1 flex flex-wrap items-center gap-3 rounded-xl border border-mint/45 bg-mint/5 px-4 py-3">
          <Calculator className="size-4 shrink-0 text-mint-deep dark:text-mint" aria-hidden />
          <p className="text-[13px] leading-snug text-muted-foreground">
            <Link
              href="/tools/punjab-registry-estimator"
              className="font-bold text-mint-deep underline decoration-mint/60 underline-offset-2 dark:text-mint"
            >
              Estimate your gift deed registry cost
            </Link>{" "}
            — pick Gift + legal heir and the estimator applies the fixed case automatically.
          </p>
        </div>

        <PageSection heading="The fee breakup — where Rs. 4,200 comes from">
          <p>
            Every line below is read from the same rates file the estimator uses, and the engine's
            output for this exact deed is asserted every time the site builds — the page cannot
            drift from the tool. The figure was also confirmed against an actual sub-registrar
            challan in December 2026.
          </p>
          <div className="overflow-x-auto" tabIndex={0} aria-label="Gift deed fee breakup table, scrollable sideways">
            <table className="w-full min-w-[520px] border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="py-2 pr-3 font-semibold">32-A challan line</th>
                  <th className="py-2 pr-3 text-right font-semibold">Amount</th>
                  <th className="py-2 font-semibold">Why</th>
                </tr>
              </thead>
              <tbody className="text-muted-foreground">
                {breakup.map((r) => (
                  <tr key={r.lbl} className="border-b border-border/60">
                    <td className="py-2 pr-3 font-semibold text-foreground">{r.lbl}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{r.v === 0 ? "Rs. 0" : `Rs. ${rs(r.v)}`}</td>
                    <td className="py-2">{r.note}</td>
                  </tr>
                ))}
                <tr className="border-b border-border/60">
                  <td className="py-2 pr-3 font-semibold text-foreground">FBR 236K / 236C</td>
                  <td className="py-2 pr-3 text-right tabular-nums">Rs. 0</td>
                  <td className="py-2">withholding does not apply to a legal-heir gift, for filers and non-filers alike</td>
                </tr>
                <tr className="font-bold text-navy dark:text-secondary-foreground">
                  <td className="py-2 pr-3">Fixed total</td>
                  <td className="py-2 pr-3 text-right tabular-nums">Rs. {rs(GIFT.c32Tot)}</td>
                  <td className="py-2">urban and rural identical, any property value</td>
                </tr>
              </tbody>
            </table>
          </div>
        </PageSection>

        <PageSection heading="Who counts as a legal heir for the fixed fee?">
          <p>
            {/* OWNER GATE: this paragraph is the family-eligibility wording the
                owner reads before publishing (handoff §2, Guide 2). */}
            The fixed case covers the close family circle Punjab practice recognises for a hiba
            within legal heirs: a husband or wife, a mother or father, and children — the people
            who would stand in the inheritance line. A grandchild sits in a special position: the
            law lets a grandchild represent a predeceased parent in inheritance, but some
            sub-registrar offices accept the gift at the fixed fee and some treat it more
            carefully, so the honest answer is{" "}
            <strong>confirm the grandchild case at your own Sub-Registrar office before the
            appointment</strong> — this page deliberately does not promise it. Brothers, sisters,
            nephews, nieces, cousins and friends are not legal heirs: a gift to them is possible,
            but it is charged like an ordinary transfer (see below), and FBR taxes apply.
          </p>
        </PageSection>

        <PageSection heading="A gift to a non-heir — when the bill stops being fixed">
          <p>
            The moment the donee is not a legal heir, the favourable treatment ends: stamp duty
            and the district council fee come back, and FBR's 236K (buyer) and 236C (seller)
            withholding apply at the person's filer or non-filer rates — for non-filers that is
            the expensive combination described in our filer guide. On a Rs. 50 lakh plot the
            engine prices a non-heir gift at Rs. {rs(NON_HEIR.grand)} against the heir gift's
            fixed Rs. {rs(GIFT.c32Tot)} — a difference worth knowing before the deed is drafted,
            because the choice of donee changes the charges, not just the paperwork. Run both
            cases through the estimator before you decide who the deed names.
          </p>
        </PageSection>

        <PageSection heading="The steps at the Tehsil / PLRA office">
          <p>
            {/* OWNER GATE: the order below is the general flow — confirm the
                exact local sequence with your own Tehsil office (some steps
                and office names differ between tehsils). */}
            The working sequence most families follow, in plain order:
          </p>
          <ol className="ml-4 list-decimal space-y-1.5">
            <li>Get the <strong>fard</strong> (record of rights) for the property from the PLRA Arazi Record Centre — the donor's name must match the record.</li>
            <li>Arrange CNIC copies of donor, donee and the two witnesses; check expiry dates.</li>
            <li>Have the <strong>gift deed (hiba)</strong> drafted on stamp paper — a document writer or lawyer does this for a fee you negotiate.</li>
            <li>Pay the 32-A challan (the fixed Rs. {rs(GIFT.c32Tot)} lines) at the treasury/counter.</li>
            <li>Appear at the <strong>Sub-Registrar's office</strong> with donor, donee and witnesses; the deed is read, signed and attested.</li>
            <li>The <strong>mutation (intiqal)</strong> follows in the PLRA records so the donee's name sits in the record-of-rights — keep the registered deed copy until the record shows the change.</li>
          </ol>
          <p>
            Offices differ in small procedural ways — which counter first, whether photos are
            needed, how many copies — so confirm the local sequence at your own Tehsil office,
            and bring originals plus one photocopy set of everything.
          </p>
        </PageSection>

        <PageSection heading="Roman Urdu summary">
          <p className="text-[13px] leading-relaxed">
            <strong>Khulasa:</strong> legal heir (walidain, biwi, aulad) ko property gift karne
            par 32-A challan fixed Rs. {rs(GIFT.c32Tot)} hai — shehri ho ya dehati, value jitni bari ho, farq nahi parta. Stamp duty aur committee fee is deed par nahi lagti, FBR tax bhi nahi; sirf PLRA fee Rs. {rs(GH.plra)}, BOR Rs. {rs(GH.borFee)} aur mutation fees Rs. {rs(GH.mutationFee)} + Rs. {rs(GH.plraMutation)}. Nawasa/nawasi ka case Sub-Registrar office se confirm karein — har tehsil ka amal thora mukhtalif hai. Ghair-legal-heir ko gift par normal charges lagte hain (stamp duty, committee fee aur FBR tax) — pehle estimator mein dono cases compare kar lein.
          </p>
        </PageSection>

        <PageSection heading="Frequently asked questions">
          <div className="flex flex-col gap-4">
            {faqs.map((f) => (
              <div key={f.q}>
                <h3 className="text-[13.5px] font-bold text-foreground">{f.q}</h3>
                <p className="mt-1">{f.a}</p>
              </div>
            ))}
          </div>
        </PageSection>

        <PageSection heading="See your own numbers">
          <p>
            The{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/tools/punjab-registry-estimator">
              Punjab Registry Estimator
            </Link>{" "}
            has the gift + legal heir case built in — pick the deed type, say the receiver is a
            legal heir, and the fixed case applies itself, in English or اردو, on your device.
            For the full sale-deed picture read{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/punjab-registry-costs">
              the complete Punjab registry expenses breakdown
            </Link>
            {isGuidePublished("guides/filer-vs-non-filer-registry-saving-punjab") ? (
              <>
                , and the{" "}
                <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href={guideHref(GUIDES.find((g) => g.slug === "guides/filer-vs-non-filer-registry-saving-punjab")!)}>
                  filer vs non-filer saving guide
                </Link>{" "}
                if any part of the transfer is a sale.
              </>
            ) : (
              " — the challan lines explained line by line."
            )}{" "}
            This guide is general information, not legal advice; only the Sub-Registrar's office
            rules on your deed.
          </p>
        </PageSection>
      </StaticPage>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Article",
            headline: "Gift Deed Registry Cost in Punjab — Legal Heir (Family Gift) Charges",
            description: metadata.description,
            author: { "@type": "Organization", name: OPERATOR_NAME },
            publisher: { "@type": "Organization", name: OPERATOR_NAME },
            ...(PUBLISHED ? { datePublished: G.publishedOn } : {}),
            mainEntityOfPage: `${SITE_URL}/guides/gift-deed-legal-heir-registry-cost-punjab`,
            image: `${SITE_URL}/og/punjab-registry-estimator.png`,
          }),
        }}
      />
    </>
  );
}
