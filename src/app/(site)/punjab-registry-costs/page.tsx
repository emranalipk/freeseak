import type { Metadata } from "next";
import Link from "next/link";
import { Calculator } from "lucide-react";
import { PageSection, StaticPage } from "@/components/site/static-page";
import { OPERATOR_NAME, SITE_URL } from "@/lib/site";
import { SR_RATES } from "@/lib/punjab-rates";
import { calculateRegistry, type SrRegistryInput, type SrRegistryResult } from "@/lib/punjab-registry-engine";
import { GUIDES, guideHref } from "@/lib/guides";
import { TOOLS } from "@/lib/tools";

/**
 * v1.0.3 — the Punjab Registry Costs landing page (SEO brief Task 6a):
 * a full content page that explains what registering property in Punjab
 * actually costs, with worked examples computed by the same engine the
 * estimator runs — not a thin tool wrapper. FAQPage JSON-LD is
 * deliberately absent (deprecated rich result, May 2026) — the FAQs
 * below are visible HTML.
 *
 * v1.16.09 — the Punjab-cluster rework (Search Console: the page sat at
 * position 40 with 0 clicks; the guide owns the informational intent
 * "registry expenses / kharcha", the estimator owns the calculator
 * intent — they must not compete):
 *  - title/meta lead with "Punjab Registry Expenses" + the fiscal year,
 *    with one Roman Urdu line in the description;
 *  - a complete fee table (every 32-A charge + FBR 236K/236C, who pays)
 *    whose every displayed rate is READ FROM SR_RATES, never typed — a
 *    rate change updates this page automatically;
 *  - TWO worked examples (Rs. 10 lakh and Rs. 50 lakh, urban, filers)
 *    computed at build time by calculateRegistry() — the tables cannot
 *    drift from the engine because they ARE engine output;
 *  - a dedicated filer-vs-non-filer section (236K/236C in plain English
 *    with Roman Urdu sentences) using a non-filer engine run;
 *  - the Gift + Legal Heir note shows the engine-verified fixed total
 *    (Rs. 4,200 — owner-confirmed, urban and rural identical), asserted
 *    at build time below;
 *  - prominent estimator links near the top and after the examples.
 */

export const metadata: Metadata = {
  title: "Punjab Registry Expenses 2026-27: Stamp Duty, PLRA & FBR",
  description:
    "Punjab registry expenses 2026-27: stamp duty, PLRA fee, mutation charges and FBR 236K/236C — registry ka total kharcha kitna hoga? Fee table, worked examples, filer vs non-filer, and a free estimator.",
  alternates: { canonical: "/punjab-registry-costs" },
  openGraph: {
    title: "Punjab Registry Expenses 2026-27 — the Complete Fee Breakdown",
    description:
      "Stamp duty, district council fee, PLRA, mutation and FBR 236K/236C explained — registry ka total kharcha kitna hoga — with worked examples on Rs. 10 lakh and Rs. 50 lakh plots. Estimate yours free, no sign-up.",
    url: "/punjab-registry-costs",
    type: "article",
    images: [
      {
        url: "/og/punjab-registry-estimator.png",
        width: 1200,
        height: 630,
        alt: "Punjab Registry Estimator — registry cost breakdown on FreeSeak",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Punjab Registry Expenses 2026-27 | FreeSeak",
    description:
      "Stamp duty, PLRA, mutation and FBR 236K/236C explained, with worked examples on Rs. 10 and 50 lakh plots.",
    images: ["/og/punjab-registry-estimator.png"],
  },
};

const breadcrumbJsonLd = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "FreeSeak", item: SITE_URL },
    { "@type": "ListItem", position: 2, name: "Punjab Registry Costs", item: `${SITE_URL}/punjab-registry-costs` },
  ],
};

/* ------------------------------------------------------------------ */
/* THE WORKED EXAMPLES — computed at build time by the estimator's     */
/* own engine (src/lib/punjab-registry-engine.ts). Nothing here is     */
/* hand-typed: if a rate changes in punjab-rates.ts, every number on   */
/* this page changes with the next build. The same inputs the          */
/* estimator UI would send: urban, conveyance (sale), non-constructed, */
/* one buyer and one seller at 100% each, FBR toggles on, no           */
/* user-entered expenses.                                              */
/* ------------------------------------------------------------------ */

const buyer = (status: "filer" | "non") => ({ name: "Buyer", share: 100, status });
const seller = (status: "filer" | "non") => ({ name: "Seller", share: 100, status });

function saleInput(landValue: number, buyerStatus: "filer" | "non", sellerStatus: "filer" | "non"): SrRegistryInput {
  return {
    loc: "urban",
    deed: "conveyance",
    propType: "nc",
    legalHeir: "no",
    landValue,
    constrValue: 0,
    buyers: [buyer(buyerStatus)],
    sellers: [seller(sellerStatus)],
    buyerTaxOn: true,
    sellerTaxOn: true,
    others: { reg: 0, fard: 0, photo: 0, misc: 0, stampVendor: 0 },
  };
}

function run(input: SrRegistryInput): SrRegistryResult {
  const out = calculateRegistry(input);
  if (!out.ok) throw new Error(`punjab guide: engine refused the example input (${out.error})`);
  return out.result;
}

const EX_10L = run(saleInput(1_000_000, "filer", "filer"));
const EX_50L = run(saleInput(5_000_000, "filer", "filer"));
/* the filer-vs-non-filer section: the SAME Rs. 50 lakh sale with a
   non-filer on both sides — the only variable the section discusses */
const EX_50L_NON = run(saleInput(5_000_000, "non", "non"));
/* the Gift + Legal Heir case at a high value: the engine must return the
   owner-confirmed fixed Rs. 4,200 at ANY property value — asserted here
   at build time, so the page can never print a stale gift figure */
const GIFT_HEIR = run({ ...saleInput(25_000_000, "filer", "filer"), deed: "gift", legalHeir: "yes" });
if (GIFT_HEIR.c32Tot !== 4200) {
  throw new Error(`punjab guide: gift+legal-heir 32-A total is Rs. ${GIFT_HEIR.c32Tot}, expected the owner-confirmed Rs. 4,200`);
}
if (GIFT_HEIR.fbrTot !== 0 || !GIFT_HEIR.gh) {
  throw new Error("punjab guide: FBR must not apply to a gift to a legal heir (engine rule)");
}

const rs = (n: number) => n.toLocaleString("en-US");
const pct = (d: number) => `${d * 100}%`;

/* the fee table's rate column — every string READ from SR_RATES */
const STAMP = SR_RATES.stamp.urban;
const feeRows = [
  {
    charge: "Stamp duty (32-A)",
    rate: `${pct(STAMP.nonConstrRateTotal)} of value (non-constructed); ${pct(STAMP.constrRateTotal)} of land + construction plus ${pct(STAMP.constrRateLand)} of land (constructed); + Rs. ${rs(STAMP.baseLow)} base up to Rs. ${rs(STAMP.baseThresh)}, Rs. ${rs(STAMP.baseHigh)} above`,
    pays: "Buyer",
  },
  {
    charge: "District council / committee fee",
    rate: `${pct(SR_RATES.committee.urbanRate)} of value (urban; ${pct(SR_RATES.committee.ruralRate)} rural)`,
    pays: "Buyer",
  },
  {
    charge: "PLRA fee",
    rate: `Rs. ${rs(SR_RATES.plra.base)} base + Rs. ${rs(SR_RATES.plra.incAmt)} per full Rs. ${rs(SR_RATES.plra.incStep)} above Rs. ${rs(SR_RATES.plra.thresh)}`,
    pays: "Buyer",
  },
  {
    charge: "Board of Revenue fee",
    rate: `Rs. ${rs(SR_RATES.borFee)} flat`,
    pays: "Buyer",
  },
  {
    charge: "Mutation (intqaal) fee",
    rate: `Rs. ${rs(SR_RATES.mutationFee)} flat`,
    pays: "Buyer",
  },
  {
    charge: "PLRA mutation fee",
    rate: `Rs. ${rs(SR_RATES.plraMutation)} flat`,
    pays: "Buyer",
  },
  {
    charge: "FBR 236K — advance tax, buyer",
    rate: `${pct(SR_RATES.buyerTax.filer)} filer / ${pct(SR_RATES.buyerTax.non)} non-filer — on the buyer's share of the value`,
    pays: "Buyer",
  },
  {
    charge: "FBR 236C — advance tax, seller",
    rate: `${pct(SR_RATES.sellerTax.filer)} filer / ${pct(SR_RATES.sellerTax.non)} non-filer — on the seller's share of the value`,
    pays: "Seller",
  },
];

/* the two worked examples as one small table: fee line × the two values.
   Built FROM the engine results, line by line. */
const exampleRows = [
  { lbl: "Stamp duty", a: EX_10L.stamp, b: EX_50L.stamp },
  { lbl: "District council fee", a: EX_10L.committee, b: EX_50L.committee },
  { lbl: "PLRA fee", a: EX_10L.plra, b: EX_50L.plra },
  { lbl: "Board of Revenue fee", a: EX_10L.borFee, b: EX_50L.borFee },
  { lbl: "Mutation fee", a: EX_10L.mutFee, b: EX_50L.mutFee },
  { lbl: "PLRA mutation fee", a: EX_10L.plraMut, b: EX_50L.plraMut },
];

const faqs = [
  {
    q: "Registry kharcha kitna hota hai in Punjab?",
    a: `Sale deed par do hisse hain: 32-A challan fees (stamp duty, district council fee, PLRA fee, BOR, mutation) aur FBR withholding tax. Ek Rs. 10 lakh ki urban plot par dono filer buyer aur filer seller ka total Rs. ${rs(EX_10L.grand)} banta hai, aur Rs. 50 lakh par Rs. ${rs(EX_50L.grand)}. Non-filers ka FBR tax kaafi zyada hota hai — poora comparison is page par filer vs non-filer section mein hai. Apni exact value ke liye estimator chalayein.`,
  },
  {
    q: "How much does property registry cost in Punjab (e.g. in Lahore)?",
    a: `For a typical Rs. 50 lakh urban plot bought and sold by filers, the registry bill works out to about Rs. ${rs(EX_50L.grand)}: Rs. ${rs(EX_50L.c32Tot)} in 32-A challan fees (stamp duty, district council fee, PLRA fee, BOR, mutation) plus Rs. ${rs(EX_50L.fbrTot)} in FBR withholding tax. A smaller Rs. 10 lakh plot totals about Rs. ${rs(EX_10L.grand)} for filers. Run your exact case — value, shares, filer status, gift or sale — through the free estimator for a per-line breakdown.`,
  },
  {
    q: "What is the stamp duty rate in Punjab?",
    a: `${pct(STAMP.nonConstrRateTotal)} of the property value for non-constructed property, plus a small base fee (Rs. ${rs(STAMP.baseLow)} for values up to Rs. ${rs(STAMP.baseThresh)}, Rs. ${rs(STAMP.baseHigh)} above). For constructed property, stamp duty is ${pct(STAMP.constrRateTotal)} of the combined land + construction value plus ${pct(STAMP.constrRateLand)} of the land value alone, plus the same base fee. A gift to a legal heir is the special case: no stamp duty at all — see the gift question below for the full breakdown.`,
  },
  {
    q: "What is the PLRA fee for registry?",
    a: `The Punjab Land Records Authority charges Rs. ${rs(SR_RATES.plra.base)} base, plus Rs. ${rs(SR_RATES.plra.incAmt)} for every full Rs. ${rs(SR_RATES.plra.incStep)} of property value above Rs. ${rs(SR_RATES.plra.thresh)}. A Rs. 50 lakh plot therefore pays Rs. ${rs(EX_50L.plra)}; a Rs. 10 lakh plot pays only the Rs. ${rs(EX_10L.plra)} base. On a gift to a legal heir the PLRA fee is the same Rs. ${rs(SR_RATES.giftHeir.plra)} base with no surcharge at any value.`,
  },
  {
    q: "What are the mutation charges (intqaal fees)?",
    a: `Two small fixed charges move the ownership into the land records: the Rs. ${rs(SR_RATES.mutationFee)} mutation fee and the Rs. ${rs(SR_RATES.plraMutation)} PLRA mutation fee. They are the same on every normal deed, urban or rural, and on a gift to a legal heir they are unchanged — they are part of every Rs. 4,200 gift total. The intqaal itself is what makes you the recorded owner, so these two small fees matter more than their size suggests.`,
  },
  {
    q: "What is the CVT rate in Punjab — is it included?",
    a: `No — capital value tax / the Punjab urban immovable property taxes are separate levies outside the 32-A challan estimated here, and they depend on federal finance acts and provincial rules that change between budgets, so this page and the estimator do not guess them. The Punjab Excise & Taxation department publishes its own official property tax calculator; check there, and read the "What is NOT included" section below before comparing any online estimate with a real challan.`,
  },
  {
    q: "How much does a filer save on registry?",
    a: `The 32-A challan fees are identical for filers and non-filers — the whole difference is the FBR withholding: 236K on the buyer (${pct(SR_RATES.buyerTax.filer)} vs ${pct(SR_RATES.buyerTax.non)}) and 236C on the seller (${pct(SR_RATES.sellerTax.filer)} vs ${pct(SR_RATES.sellerTax.non)}). On the Rs. 50 lakh example below, filers pay Rs. ${rs(EX_50L.grand)} while non-filers pay Rs. ${rs(EX_50L_NON.grand)} — a saving of Rs. ${rs(EX_50L_NON.grand - EX_50L.grand)} on one transaction. The estimator shows this saving line with every result.`,
  },
  {
    q: "Do I pay these fees on the DC value or the market value?",
    a: `On the DC (district collector) rate — the government's assessed value for your area and property class — which is usually lower than the open market price. The estimator estimates from whatever value you enter, so enter the DC-rate value of your property for a realistic challan estimate. The gap between DC rate and market value is exactly why estimates built on market value can look several times too high.`,
  },
  {
    q: "What is the registry cost for a gift to a legal heir?",
    a: `Far less than a sale — and the same in urban and rural Punjab. A gift to a legal heir pays no stamp duty and no district council fee: just the PLRA fee (Rs. ${rs(SR_RATES.giftHeir.plra)}), the Board of Revenue fee (Rs. ${rs(SR_RATES.giftHeir.borFee)}), the mutation fee (Rs. ${rs(SR_RATES.giftHeir.mutationFee)}) and the PLRA mutation fee (Rs. ${rs(SR_RATES.giftHeir.plraMutation)}) — a fixed Rs. ${rs(GIFT_HEIR.c32Tot)} in 32-A challan fees at any property value, verified against the estimator's own engine when this page was built. FBR's 236K/236C withholding never applies to this deed. The estimator applies all of these automatically once you pick Gift + legal heir.`,
  },
  {
    q: "Who charges each fee on the 32-A challan?",
    a: `The stamp duty and BOR fee go to the Board of Revenue via the sub-registrar; the district council fee belongs to your local district council; the PLRA fee and PLRA mutation fee go to the Punjab Land Records Authority for the record-of-rights and intqaal work; the FBR taxes are advance income tax collected at registration under sections 236K and 236C of the Income Tax Ordinance — 236K from the buyer, 236C from the seller.`,
  },
  {
    q: "Is this page an official government calculator?",
    a: `No. It is an independent guide by ${OPERATOR_NAME}, built on the same rates the FreeSeak estimator uses (with the effective date always shown), and it links the relevant official sources — e-Stamping Punjab, PLRA, the Board of Revenue and FBR — so you can verify every figure yourself. Only the sub-registrar's own challan calculation is final.`,
  },
];

export default function Page() {
  return (
    <>
      <StaticPage
        title="Punjab Property Registry Expenses — the Complete Fee Breakdown"
        updated={`Rates updated: December 2026 · rate set effective ${SR_RATES.ratesEffective}`}
        intro="What you actually pay to register a property transfer in Punjab, Pakistan — every line of the 32-A challan and the FBR withholding taxes, explained in plain words with a complete fee table and two fully worked examples (Rs. 10 lakh and Rs. 50 lakh), all computed by the same engine that powers the free FreeSeak estimator. Registry ka total kharcha kitna hoga — stamp duty, PLRA fee aur mutation charges ki mukammal tafseel, neeche table aur examples mein. Nothing on this page is guessed: every rate matches the estimator's effective date, and the official sources are linked at the bottom."
      >
        {/* the calculator intent gets one clear hand-off, near the top */}
        <div className="mt-1 flex flex-wrap items-center gap-3 rounded-xl border border-mint/45 bg-mint/5 px-4 py-3">
          <Calculator className="size-4 shrink-0 text-mint-deep dark:text-mint" aria-hidden />
          <p className="text-[13px] leading-snug text-muted-foreground">
            Know your numbers already?{" "}
            <Link
              href="/tools/punjab-registry-estimator"
              className="font-bold text-mint-deep underline decoration-mint/60 underline-offset-2 dark:text-mint"
            >
              Calculate your exact registry expenses
            </Link>{" "}
            — free, in English or اردو, nothing uploaded.
          </p>
        </div>

        <PageSection heading="What registry expenses consist of">
          <p>
            Registering a property transfer in Punjab means paying two distinct stacks of money at
            the sub-registrar's counter: the <strong>32-A challan</strong> (the provincial fees that
            legally complete the transfer) and the <strong>FBR withholding taxes</strong> (federal
            advance income tax, collected at the same counter). On top of both come your own
            practical expenses — stamp paper, the fard/moqa record, photocopies, and any stamp
            vendor or document-writer charges.
          </p>
        </PageSection>

        <PageSection heading="The complete fee table — every charge, and who pays it">
          <p>
            Every rate below is read from the same configuration file the estimator calculates with,
            so this table can never disagree with the tool. The 32-A challan lines are paid by the
            buyer at the counter; the FBR advance taxes are split by law — 236K from the buyer, 236C
            from the seller.
          </p>
          <div className="overflow-x-auto" tabIndex={0} aria-label="Punjab registry fee table, scrollable sideways">
            <table className="w-full min-w-[560px] border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="py-2 pr-3 font-semibold">Charge</th>
                  <th className="py-2 pr-3 font-semibold">Rate / amount</th>
                  <th className="py-2 font-semibold">Who pays</th>
                </tr>
              </thead>
              <tbody className="text-muted-foreground">
                {feeRows.map((r) => (
                  <tr key={r.charge} className="border-b border-border/60">
                    <td className="py-2 pr-3 font-semibold text-foreground">{r.charge}</td>
                    <td className="py-2 pr-3">{r.rate}</td>
                    <td className="py-2">{r.pays}</td>
                  </tr>
                ))}
                <tr className="border-b border-border/60">
                  <td className="py-2 pr-3 font-semibold text-foreground">Gift to a legal heir — the whole 32-A challan</td>
                  <td className="py-2 pr-3">
                    Fixed Rs. {rs(GIFT_HEIR.c32Tot)} at any value (stamp Rs. 0 · committee Rs. 0 · PLRA Rs. {rs(SR_RATES.giftHeir.plra)} · BOR Rs. {rs(SR_RATES.giftHeir.borFee)} · mutation Rs. {rs(SR_RATES.giftHeir.mutationFee)} · PLRA mutation Rs. {rs(SR_RATES.giftHeir.plraMutation)}) — no FBR taxes on this deed
                  </td>
                  <td className="py-2">Donor / donee</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            The FBR taxes apply per person on each person's exact share — a buyer holding half the
            property pays half the 236K. Gifts between people who are NOT legal heirs still attract
            FBR taxes; only the gift-to-legal-heir deed is exempt.
          </p>
        </PageSection>

        <PageSection heading="Two worked examples — Rs. 10 lakh and Rs. 50 lakh, urban, filers">
          <p>
            Both examples are the same simple case at two values: an urban sale deed (conveyance) on
            a non-constructed plot, one buyer and one seller at 100% each, all filers, no
            user-entered expenses. The numbers below are the estimator engine's own output —{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/tools/punjab-registry-estimator">
              calculate your exact registry expenses
            </Link>{" "}
            with your real value, shares and filer status and you will get the same line-by-line
            shape.
          </p>
          <div className="overflow-x-auto" tabIndex={0} aria-label="Worked registry examples table, scrollable sideways">
            <table className="w-full min-w-[440px] border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="py-2 pr-3 font-semibold">Fee line</th>
                  <th className="py-2 pr-3 text-right font-semibold">Rs. 10 lakh plot</th>
                  <th className="py-2 text-right font-semibold">Rs. 50 lakh plot</th>
                </tr>
              </thead>
              <tbody className="text-muted-foreground">
                {exampleRows.map((r) => (
                  <tr key={r.lbl} className="border-b border-border/60">
                    <td className="py-1.5 pr-3">{r.lbl}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{rs(r.a)}</td>
                    <td className="py-1.5 text-right tabular-nums">{rs(r.b)}</td>
                  </tr>
                ))}
                <tr className="border-b border-border/60 font-semibold text-foreground">
                  <td className="py-1.5 pr-3">32-A challan subtotal</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{rs(EX_10L.c32Tot)}</td>
                  <td className="py-1.5 text-right tabular-nums">{rs(EX_50L.c32Tot)}</td>
                </tr>
                <tr className="border-b border-border/60">
                  <td className="py-1.5 pr-3">FBR 236K (buyer, filer 1.25%)</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{rs(EX_10L.btTot)}</td>
                  <td className="py-1.5 text-right tabular-nums">{rs(EX_50L.btTot)}</td>
                </tr>
                <tr className="border-b border-border/60">
                  <td className="py-1.5 pr-3">FBR 236C (seller, filer 2.75%)</td>
                  <td className="py-1.5 pr-3 text-right tabular-nums">{rs(EX_10L.stTot)}</td>
                  <td className="py-1.5 text-right tabular-nums">{rs(EX_50L.stTot)}</td>
                </tr>
                <tr className="font-bold text-navy dark:text-secondary-foreground">
                  <td className="py-2 pr-3">Total payable at registration</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{rs(EX_10L.grand)}</td>
                  <td className="py-2 text-right tabular-nums">{rs(EX_50L.grand)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            All amounts in rupees, before the user-entered practical expenses (stamp paper, fard,
            photocopies, document writer). The PLRA surcharge is why the challan more than
            quintuples between the two plots while the percentage fees scale exactly five times.
          </p>
        </PageSection>

        <PageSection heading="Filer vs non-filer — what 236K and 236C actually cost you">
          <p>
            The provincial challan does not ask about your tax status — the FBR withholding does.
            Section 236K is an advance income tax collected from the <strong>buyer</strong> at
            registration: {pct(SR_RATES.buyerTax.filer)} of their share if they are on the Active
            Taxpayer List (a filer), {pct(SR_RATES.buyerTax.non)} if not. Section 236C is the
            same idea for the <strong>seller</strong>: {pct(SR_RATES.sellerTax.filer)} filer,{" "}
            {pct(SR_RATES.sellerTax.non)} non-filer. These are advance taxes — they adjust against
            the person's annual income tax return, which is exactly why filers pay so much less.
          </p>
          <p>
            On the same Rs. 50 lakh sale, the non-filer bill reaches Rs. {rs(EX_50L_NON.grand)}{" "}
            against the filers' Rs. {rs(EX_50L.grand)} — a difference of Rs.{" "}
            {rs(EX_50L_NON.grand - EX_50L.grand)} on one transaction. That gap is the real cost of
            staying off the filer list, and the estimator prints it under every result as a
            filer-vs-non-filer saving line.
          </p>
          <p className="text-[13px] leading-relaxed">
            <strong>Roman Urdu:</strong> Filer honay par 236K buyer par sirf {pct(SR_RATES.buyerTax.filer)} lagta
            hai, magar non-filer par yeh {pct(SR_RATES.buyerTax.non)} ho jata hai — seller ka 236C bhi
            yehi farq rakhta hai ({pct(SR_RATES.sellerTax.filer)} vs {pct(SR_RATES.sellerTax.non)}). Isliye
            registry se pehle apni filer status check kar lein — Rs. 50 lakh ki property par yeh farq
            lakhon rupay ka hota hai, aur advance tax baad mein return se adjust hota hai.
          </p>
        </PageSection>

        <PageSection heading="Gift to a legal heir — the fixed Rs. 4,200 case">
          <p>
            The cheapest registry in Punjab is a gift deed to a legal heir — and it costs the same
            in urban and rural areas, at every property value: <strong>Rs. {rs(GIFT_HEIR.c32Tot)}</strong>{" "}
            in 32-A challan fees (stamp duty Rs. 0, district council fee Rs. 0, PLRA fee Rs.{" "}
            {rs(SR_RATES.giftHeir.plra)}, Board of Revenue Rs. {rs(SR_RATES.giftHeir.borFee)}, mutation Rs.{" "}
            {rs(SR_RATES.giftHeir.mutationFee)}, PLRA mutation Rs. {rs(SR_RATES.giftHeir.plraMutation)}), with
            no FBR 236K/236C on this deed at all. This total was owner-confirmed against the
            sub-registrar's actual challan in December 2026, and the estimator's engine returns
            exactly these figures — the page you are reading verifies that against the engine every
            time the site builds.
          </p>
        </PageSection>

        <PageSection heading="What this estimate does NOT include">
          <p>
            An estimate that hides its blind spots is worse than no estimate. These are the real
            gaps, stated plainly:
          </p>
          <ul className="ml-4 list-disc space-y-1.5">
            <li>
              <strong>Capital value tax / UIPT</strong> — provincial and federal property taxes
              outside the 32-A challan that change with finance acts and budgets. Check the official
              Punjab Excise calculator linked below rather than trusting any one-page figure.
            </li>
            <li>
              <strong>DC-rate vs market value</strong> — the challan is computed on the DC (district
              collector) value, usually well below the market price. Enter the DC value in the
              estimator, not the market price, or the estimate will read too high.
            </li>
            <li>
              <strong>Professional fees</strong> — document writers, stamp vendors, lawyers and
              agents are paid at whatever you negotiate; only the ones you enter yourself appear in
              the result.
            </li>
            <li>
              <strong>District variations and counter rounding</strong> — some district councils
              surcharge differently, and the counter rounds; the final challan is always the
              sub-registrar's own math, not any website's.
            </li>
            <li>
              <strong>Court fees and litigation costs</strong> — if the transfer is under dispute,
              inheritance partition or auction, separate processes apply entirely.
            </li>
          </ul>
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

        <PageSection heading="Official sources — verify every number yourself">
          <p>
            Rates updated December 2026, rate set effective {SR_RATES.ratesEffective} — the same
            effective date the estimator prints under every result. When a budget or notification
            changes the rates, this page and the estimator are updated together from one rates
            file.
          </p>
          <ul className="ml-4 list-disc space-y-1.5">
            <li>
              <a className="font-semibold text-navy underline dark:text-secondary-foreground" href="https://estamp.punjab.gov.pk" target="_blank" rel="noopener noreferrer">
                e-Stamping Punjab
              </a>{" "}
              — the official e-stamp portal: calculate and verify stamp paper for any deed.
            </li>
            <li>
              <a className="font-semibold text-navy underline dark:text-secondary-foreground" href="https://plra.punjab.gov.pk" target="_blank" rel="noopener noreferrer">
                Punjab Land Records Authority (PLRA)
              </a>{" "}
              — fard, registry record and the mutation (intqaal) process.
            </li>
            <li>
              <a className="font-semibold text-navy underline dark:text-secondary-foreground" href="https://bor.punjab.gov.pk" target="_blank" rel="noopener noreferrer">
                Board of Revenue Punjab
              </a>{" "}
              — the department behind stamp duty and the sub-registrar offices.
            </li>
            <li>
              <a className="font-semibold text-navy underline dark:text-secondary-foreground" href="https://www.fbr.gov.pk" target="_blank" rel="noopener noreferrer">
                Federal Board of Revenue (FBR)
              </a>{" "}
              — sections 236K/236C withholding rules and filer status (Active Taxpayer List).
            </li>
            <li>
              <a className="font-semibold text-navy underline dark:text-secondary-foreground" href="https://excise.punjab.gov.pk/upit-property-tax-calculator" target="_blank" rel="noopener noreferrer">
                Punjab Excise &amp; Taxation — property tax calculator
              </a>{" "}
              — the official tool for the urban immovable property taxes that sit outside this
              estimate.
            </li>
          </ul>
        </PageSection>

        {/* v1.16.10: the registry-cluster guides, rendered from the lib/guides
            registry — only PUBLISHED guides appear, so the weekly publishing
            flow lights these links up automatically as each flag flips */}
        <PageSection heading="Related guides">
          <ul className="ml-4 list-disc space-y-1.5">
            {GUIDES.filter((g) => g.registry && g.published).map((g) => (
              <li key={g.slug}>
                <Link
                  className="font-semibold text-navy underline dark:text-secondary-foreground"
                  href={guideHref(g)}
                >
                  {g.title}
                </Link>
              </li>
            ))}
          </ul>
        </PageSection>

        <PageSection heading="Estimate your own registry bill — free, private, in Urdu too">
          <p>
            Reading about rates is one thing; seeing your own numbers is another. The{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/tools/punjab-registry-estimator">
              Punjab Registry Estimator
            </Link>{" "}
            runs entirely in your browser — enter the value, pick sale or gift, list every buyer
            and seller with their share and filer status, and get the complete per-line breakdown
            in English or اردو. Export it as a PDF, image or print sheet for your
            document-writer, or send it straight to WhatsApp. Nothing is uploaded, no account is
            needed, and like every FreeSeak tool it works offline once loaded. You can also{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/tools">
              {/* v1.8.0 (M5): the count is computed — the M0 audit and the
                  strengthened preflight both caught the hand-written "22". */}
              browse all {TOOLS.length} free tools
            </Link>{" "}
            — every one of them processes files on your device only.
          </p>
          <p className="text-[12px] italic">
            Disclaimer: this page and the estimator provide an informational estimate only — they
            are not legal, tax or financial advice, and they are not affiliated with any
            government department. Only the sub-registrar's official challan is final; confirm
            every figure there before you transact.
          </p>
        </PageSection>
      </StaticPage>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
    </>
  );
}
