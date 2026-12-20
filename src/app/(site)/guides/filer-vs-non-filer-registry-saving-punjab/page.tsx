import type { Metadata } from "next";
import Link from "next/link";
import { Calculator } from "lucide-react";
import { PageSection, StaticPage } from "@/components/site/static-page";
import { OPERATOR_NAME, SITE_URL } from "@/lib/site";
import { SR_RATES } from "@/lib/punjab-rates";
import { calculateRegistry, type SrRegistryInput, type SrRegistryResult } from "@/lib/punjab-registry-engine";
import { GUIDES, guideHref, isGuidePublished } from "@/lib/guides";

/**
 * Guide brief 1 of 6 (owner briefs, 19 Dec 2026) — filer vs non-filer
 * registry saving in Punjab. Publish gate: rates match the engine
 * (satisfied by construction — every number below IS engine output,
 * computed at build time) and the examples are asserted (the build fails
 * if the engine ever refuses an input, and scripts/v11609-punjab-examples.ts
 * prints the same matrix as release evidence). The page still ships
 * noindex until its flag flips in lib/guides.ts — the owner publishes one
 * guide per week.
 */

const G = GUIDES.find((g) => g.slug === "guides/filer-vs-non-filer-registry-saving-punjab")!;
const PUBLISHED = isGuidePublished(G.slug);

export const metadata: Metadata = {
  title: "Filer vs Non-Filer Registry Cost in Punjab — How Much Do You Save?",
  description:
    "What FBR's 236K and 236C withholding really costs a non-filer in Punjab property registry — engine-verified examples at Rs. 10 lakh, 50 lakh and 1 crore, the filer rate table, and the ATL check to make before registry day.",
  ...(PUBLISHED
    ? { alternates: { canonical: "/guides/filer-vs-non-filer-registry-saving-punjab" } }
    : { robots: { index: false, follow: true } }),
  openGraph: {
    title: "Filer vs Non-Filer Registry Cost in Punjab — the Real Difference",
    description:
      "236K and 236C explained in plain words, with engine-verified worked examples at three plot values. Filer honay se registry par kitni bachat hoti hai? Lakhs.",
    ...(PUBLISHED ? { url: guideHref(G) } : {}),
    type: "article",
    images: [
      {
        url: "/og/punjab-registry-estimator.png",
        width: 1200,
        height: 630,
        alt: "Filer vs non-filer registry cost in Punjab — FreeSeak guide",
      },
    ],
  },
};

/* ------------------------------------------------------------------ */
/* THE NINE SCENARIOS — three plot values × three filer combinations,  */
/* all computed at build time by the estimator's own engine. Nothing   */
/* hand-typed: if a rate changes in punjab-rates.ts, this table        */
/* changes with the next build. Inputs mirror the estimator UI: urban, */
/* conveyance, non-constructed, one buyer + one seller at 100%, no     */
/* user-entered expenses — the only variable is filer status.          */
/* ------------------------------------------------------------------ */

const party = (status: "filer" | "non") => ({ name: "Party", share: 100, status });

function run(landValue: number, buyerStatus: "filer" | "non", sellerStatus: "filer" | "non"): SrRegistryResult {
  const input: SrRegistryInput = {
    loc: "urban",
    deed: "conveyance",
    propType: "nc",
    legalHeir: "no",
    landValue,
    constrValue: 0,
    buyers: [party(buyerStatus)],
    sellers: [party(sellerStatus)],
    buyerTaxOn: true,
    sellerTaxOn: true,
    others: { reg: 0, fard: 0, photo: 0, misc: 0, stampVendor: 0 },
  };
  const out = calculateRegistry(input);
  if (!out.ok) throw new Error(`filer guide: engine refused a scenario (${out.error})`);
  return out.result;
}

const VALUES: [string, number][] = [
  ["Rs. 10 lakh", 1_000_000],
  ["Rs. 50 lakh", 5_000_000],
  ["Rs. 1 crore", 10_000_000],
];
const SCENARIOS: { key: string; label: string }[] = [
  { key: "ff", label: "Both filers" },
  { key: "nf", label: "Buyer non-filer" },
  { key: "nn", label: "Both non-filers" },
];
const MATRIX: Record<string, Record<string, SrRegistryResult>> = Object.fromEntries(
  VALUES.map(([label, v]) => [
    label,
    {
      ff: run(v, "filer", "filer"),
      nf: run(v, "non", "filer"),
      nn: run(v, "non", "non"),
    },
  ]),
);

/* the Rs. 50 lakh buyer-non-filer breakdown the section walks through */
const EX = MATRIX["Rs. 50 lakh"].nf;
const EX_FF = MATRIX["Rs. 50 lakh"].ff;
const EX_10L_FF = MATRIX["Rs. 10 lakh"].ff;
const EX_10L_NN = MATRIX["Rs. 10 lakh"].nn;
const EX_1CR_FF = MATRIX["Rs. 1 crore"].ff;
const EX_1CR_NN = MATRIX["Rs. 1 crore"].nn;

const rs = (n: number) => n.toLocaleString("en-US");
const pct = (d: number) => `${d * 100}%`;
const B = SR_RATES.buyerTax;
const S = SR_RATES.sellerTax;

const faqs = [
  {
    q: "Is the filer saving automatic?",
    a: `The saving is not a rebate you claim later — the lower rate is applied at the counter only if the person's name is on FBR's Active Taxpayer List (ATL) on the day the deed is registered. If a buyer files their return this month but the list update lags past the registration date, the non-filer rate is what the sub-registrar must charge. Check the ATL on fbr.gov.pk before booking the appointment, not after.`,
  },
  {
    q: "What if only the seller is a non-filer?",
    a: `Then only 236C rises: the seller pays ${pct(S.non)} instead of ${pct(S.filer)} of their share, while the buyer's 236K stays at the filer rate. On the Rs. 50 lakh example the seller's tax becomes Rs. ${rs(EX.stTot)} at the filer rate — a seller on the non-filer rate pays the difference shown in the table above. The buyer's bill does not change; each side's status affects only that side's tax.`,
  },
  {
    q: "Gift par 236K lagta hai?",
    a: `Jab gift kisi legal heir (walidain, biwi, aulad) ke naam ho to nahi — 236K aur 236C dono maaf hain, aur 32-A fees bhi fixed Rs. 4,200 hain. Magar gift agar ghair-qareeb darj-e-hal shakhs ko ho (jo legal heir na ho) to FBR taxes lagte hain aur baqi charges bhi normal sale jaise hote hain. Tafseel ke liye gift deed guide parhein.`,
  },
  {
    q: "How much does a filer save on a Rs. 10 lakh plot?",
    a: `At Rs. 10 lakh the filer bill is Rs. ${rs(EX_10L_FF.grand)} while both-non-filers pay Rs. ${rs(EX_10L_NN.grand)} — a difference of Rs. ${rs(EX_10L_NN.grand - EX_10L_FF.grand)}. The percentage gap is identical at every value (the withholding rates are fixed); the rupee gap simply scales with the property value, which is why the difference matters most on expensive transfers.`,
  },
  {
    q: "Do I pay 236K on the market value or the DC value?",
    a: `On the value written in the deed, which should be the DC (district collector) rate for your area — the same value the 32-A challan is computed on. Enter the DC-rate value in the estimator, not the open-market price, or both the challan and the tax estimates will read higher than your actual bill.`,
  },
];

export default function Page() {
  return (
    <>
      <StaticPage
        title="Filer vs Non-Filer Registry Cost in Punjab — How Much Do You Save?"
        updated={`${G.updatedOn} · figures verified against the estimator engine (rate set ${SR_RATES.ratesEffective})`}
        intro={
          <>
            A non-filer does not pay slightly more at the registry counter — they pay hundreds of
            thousands more, because FBR's advance taxes on property transfers jump several times
            for anyone not on the Active Taxpayer List. On a Rs. 50 lakh urban plot, two filers pay
            Rs. {rs(EX_FF.grand)} in total; if both sides are non-filers the bill becomes Rs.{" "}
            {rs(MATRIX["Rs. 50 lakh"].nn.grand)} — a difference of Rs.{" "}
            {rs(MATRIX["Rs. 50 lakh"].nn.grand - EX_FF.grand)} on one transaction. Filer honay se
            registry par kitni bachat hoti hai? Neeche har scenario ka engine-verified jawab hai.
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
              Calculate your filer vs non-filer registry cost
            </Link>{" "}
            — set each person's status and see both bills side by side, free.
          </p>
        </div>

        <PageSection heading="What 236K and 236C actually are">
          <p>
            When a property is registered, the sub-registrar also collects two federal advance
            income taxes for FBR. Section <strong>236K</strong> is charged from the{" "}
            <strong>buyer</strong>; section <strong>236C</strong> from the{" "}
            <strong>seller</strong>. Both are percentages of each person's share of the property
            value, and both have two rates: a low one for people on the Active Taxpayer List
            (filers) and a much higher one for everyone else. They are called advance taxes
            because they adjust against the person's annual income-tax return — but the counter
            collects the full amount in cash on registry day, so the rate you qualify for that
            day is the rate you pay that day.
          </p>
        </PageSection>

        <PageSection heading="The rate table — filer vs non-filer, buyer vs seller">
          <p>
            Every rate below is read from the same configuration file the estimator calculates
            with, so the table can never disagree with the tool.
          </p>
          <div className="overflow-x-auto" tabIndex={0} aria-label="FBR withholding rate table, scrollable sideways">
            <table className="w-full min-w-[520px] border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="py-2 pr-3 font-semibold">Tax</th>
                  <th className="py-2 pr-3 font-semibold">Charged from</th>
                  <th className="py-2 pr-3 font-semibold">Filer rate</th>
                  <th className="py-2 font-semibold">Non-filer rate</th>
                </tr>
              </thead>
              <tbody className="text-muted-foreground">
                <tr className="border-b border-border/60">
                  <td className="py-2 pr-3 font-semibold text-foreground">236K — advance tax on purchase</td>
                  <td className="py-2 pr-3">Buyer</td>
                  <td className="py-2 pr-3">{pct(B.filer)} of their share</td>
                  <td className="py-2">{pct(B.non)} of their share</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-semibold text-foreground">236C — advance tax on sale</td>
                  <td className="py-2 pr-3">Seller</td>
                  <td className="py-2 pr-3">{pct(S.filer)} of their share</td>
                  <td className="py-2">{pct(S.non)} of their share</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            The provincial 32-A challan (stamp duty, PLRA fee, mutation and the rest) is identical
            for filers and non-filers — the entire difference between the two bills below is FBR
            withholding. See the{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/punjab-registry-costs">
              full Punjab registry costs breakdown
            </Link>{" "}
            for the challan lines.
          </p>
        </PageSection>

        <PageSection heading="Worked examples at three plot values — engine-verified">
          <p>
            Same simple case at each value: an urban sale deed on a non-constructed plot, one
            buyer and one seller at 100% each, no user-entered expenses. The only variable is
            filer status. Every figure below is the estimator engine's own output, computed when
            this page was built — not typed numbers.
          </p>
          <div className="overflow-x-auto" tabIndex={0} aria-label="Filer versus non-filer worked examples, scrollable sideways">
            <table className="w-full min-w-[560px] border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="py-2 pr-3 font-semibold">Property value</th>
                  {SCENARIOS.map((s) => (
                    <th key={s.key} className="py-2 pr-3 text-right font-semibold">
                      {s.label}
                    </th>
                  ))}
                  <th className="py-2 text-right font-semibold">Non-filers pay extra</th>
                </tr>
              </thead>
              <tbody className="text-muted-foreground">
                {VALUES.map(([label]) => {
                  const m = MATRIX[label];
                  return (
                    <tr key={label} className="border-b border-border/60">
                      <td className="py-2 pr-3 font-semibold text-foreground">{label}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{rs(m.ff.grand)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{rs(m.nf.grand)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{rs(m.nn.grand)}</td>
                      <td className="py-2 text-right font-bold tabular-nums text-navy dark:text-secondary-foreground">
                        {rs(m.nn.grand - m.ff.grand)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p>
            All amounts in rupees, total payable at registration (32-A challan + FBR withholding,
            before your own practical expenses). Where does the extra come from? Walk the Rs. 50
            lakh buyer-non-filer column: the buyer's 236K alone jumps to Rs. {rs(EX.btTot)} at the{" "}
            {pct(B.non)} non-filer rate — against Rs. {rs(EX_FF.btTot)} for a filer — and the
            seller's 236C adds Rs. {rs(EX.stTot)} more. The challan itself is unchanged at Rs.{" "}
            {rs(EX.c32Tot)}.
          </p>
          <p>
            At Rs. 1 crore the filer bill is Rs. {rs(EX_1CR_FF.grand)} and the both-non-filer bill
            is Rs. {rs(EX_1CR_NN.grand)} — the non-filer premium crosses a{" "}
            {rs(Math.round((EX_1CR_NN.grand - EX_1CR_FF.grand) / 100000))} lakh rupees on a single
            transfer. This is why serious buyers and sellers confirm their ATL status{" "}
            <em>before</em> the appointment, not at the counter.
          </p>
        </PageSection>

        <PageSection heading="Who counts as a filer — and the late-filer trap">
          <p>
            A filer, for this purpose, is a person whose name appears on FBR's{" "}
            <strong>Active Taxpayer List (ATL)</strong> on the day of registration — the public
            list on fbr.gov.pk that updates after a tax return is processed. Being a filer in
            spirit (you file your returns) is not enough; being <em>on the list</em> is what the
            sub-registrar's system checks. That is the late-filer trap: a person who files their
            first return this month may not appear on the list for some weeks, and registering
            before their name shows up means paying the non-filer rate at the counter and
            recovering the difference later through their return — slower, and not guaranteed to
            feel painless. Check the list, then book the appointment. If your case is unusual
            (joint shares, overseas Pakistani, company buyer), a tax practitioner should confirm
            your position before registry day.
          </p>
          <p className="text-[12px] italic">
            This guide is general information about which rates apply, not tax advice — only FBR
            and your tax practitioner can rule on your personal filing position. Every figure on
            this page comes from the FreeSeak estimator engine; only the sub-registrar's challan
            is final.
          </p>
        </PageSection>

        <PageSection heading="Roman Urdu summary">
          <p className="text-[13px] leading-relaxed">
            <strong>Khulasa:</strong> registry ke waqt FBR do advance tax collect karta hai — 236K
            buyer se, 236C seller se. Filer par yeh rates {pct(B.filer)} aur {pct(S.filer)} hain;
            non-filer par {pct(B.non)} aur {pct(S.non)}. Rs. 50 lakh ki plot par filer ka total
            bill Rs. {rs(EX_FF.grand)} banta hai, non-filer ka Rs.{" "}
            {rs(MATRIX["Rs. 50 lakh"].nn.grand)} — farq taqreeban Rs.{" "}
            {rs(MATRIX["Rs. 50 lakh"].nn.grand - EX_FF.grand)} ka hai. 32-A challan dono ke liye
            barabar hai; poora farq sirf FBR tax ka hai. Isliye registry se pehle ATL check karein
            — jo shakhs list mein nahi, woh non-filer rate dega. Apni exact value aur shares ke
            liye estimator chalayen aur dono bills compare karein.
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

        <PageSection heading="Check your own numbers">
          <p>
            The{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/tools/punjab-registry-estimator">
              Punjab Registry Estimator
            </Link>{" "}
            applies 236K and 236C per person, at each person's exact share and status, and prints
            the filer-vs-non-filer saving under every result — in English or اردو, entirely in
            your browser. Before you transact, also read{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/punjab-registry-costs">
              the complete Punjab registry expenses breakdown
            </Link>
            {isGuidePublished("guides/gift-deed-legal-heir-registry-cost-punjab") ? (
              <>
                , and if the transfer is a family gift, the{" "}
                <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href={guideHref(GUIDES.find((g) => g.slug === "guides/gift-deed-legal-heir-registry-cost-punjab")!)}>
                  gift deed / legal heir charges guide
                </Link>{" "}
                — gifts to legal heirs skip FBR withholding entirely.
              </>
            ) : (
              " — the challan side of the same bill."
            )}{" "}
            FreeSeak processes nothing on a server; every estimate is computed on your device.
          </p>
        </PageSection>
      </StaticPage>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Article",
            headline: "Filer vs Non-Filer Registry Cost in Punjab — How Much Do You Save?",
            description: metadata.description,
            author: { "@type": "Organization", name: OPERATOR_NAME },
            publisher: { "@type": "Organization", name: OPERATOR_NAME },
            ...(PUBLISHED ? { datePublished: G.publishedOn } : {}),
            mainEntityOfPage: `${SITE_URL}/guides/filer-vs-non-filer-registry-saving-punjab`,
            image: `${SITE_URL}/og/punjab-registry-estimator.png`,
          }),
        }}
      />
    </>
  );
}
