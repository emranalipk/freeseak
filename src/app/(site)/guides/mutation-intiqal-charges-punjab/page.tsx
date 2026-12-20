import type { Metadata } from "next";
import Link from "next/link";
import { Calculator } from "lucide-react";
import { PageSection, StaticPage } from "@/components/site/static-page";
import { OPERATOR_NAME, SITE_URL } from "@/lib/site";
import { SR_RATES } from "@/lib/punjab-rates";
import { GUIDES, guideHref, isGuidePublished } from "@/lib/guides";

/**
 * Guide brief 6 of 6 (owner briefs, 19 Dec 2026) — mutation (intiqal)
 * charges in Punjab. PUBLISH GATE: the owner verifies the inheritance
 * wording (the wirasat section deliberately describes the process in
 * general terms only — no fee figure is claimed for standalone
 * inheritance mutations, because that is not part of the estimator's
 * rates; the page says to confirm at the Tehsil office). Every fee figure
 * on this page comes from the rates config or the engine; none invented.
 * Ships noindex until published.
 */

const G = GUIDES.find((g) => g.slug === "guides/mutation-intiqal-charges-punjab")!;
const PUBLISHED = isGuidePublished(G.slug);

export const metadata: Metadata = {
  title: "Mutation (Intiqal) Charges in Punjab — PLRA and Mutation Fees Explained",
  description:
    "Registry ke baad intiqal par kitna kharcha aata hai — the Rs. 300 mutation fee and Rs. 200 PLRA mutation fee inside every registry estimate, how registry differs from intiqal, and when a mutation stands alone.",
  ...(PUBLISHED
    ? { alternates: { canonical: "/guides/mutation-intiqal-charges-punjab" } }
    : { robots: { index: false, follow: true } }),
  openGraph: {
    title: "Mutation (Intiqal) Charges in Punjab — PLRA and Mutation Fees Explained",
    description:
      "Registry vs intiqal in plain words and Roman Urdu: the two small mutation fees in every 32-A challan, the fard-to-record sequence, and the inheritance case where a mutation stands alone.",
    ...(PUBLISHED ? { url: guideHref(G) } : {}),
    type: "article",
    images: [
      {
        url: "/og/punjab-registry-estimator.png",
        width: 1200,
        height: 630,
        alt: "Mutation (intiqal) charges in Punjab — FreeSeak guide",
      },
    ],
  },
};

const rs = (n: number) => n.toLocaleString("en-US");
const MUT = SR_RATES.mutationFee;
const PMUT = SR_RATES.plraMutation;

const faqs = [
  {
    q: "Mutation ke charges kitne hain Punjab mein?",
    a: `Registry ke saath hone wale intiqal ke do fixed fees hain: mutation fee Rs. ${rs(MUT)} aur PLRA mutation fee Rs. ${rs(PMUT)} — dono 32-A challan ke andar aati hain, shehri ho ya dehati, har normal deed par yehi hain. Legal-heir gift ke case mein yeh dono fixed Rs. 4,200 ke total ke hisse hain. Sale case mein bhi yehi two lines hain — estimator ke breakdown mein mutation ke naam se dikh jati hain.`,
  },
  {
    q: "Registry ke baad mutation kab hota hai?",
    a: `Registry ke din hi mutation ka process shuru ho jata hai — deed register hone ke baad PLRA record-of-rights mein naam transfer kiya jata hai (intiqal). Aam taur par kuch dinon se kuch hafton mein record update ho jata hai, ilaqay ke hisaab se. Jab tak naya fard aapke naam se aata hai, registered deed ki copy apne paas rakhein — wohi aapka saboot hai ke transfer ho chuka hai. Timing ke bare mein apne Arazi Record Centre se poochein, kyunke har tehsil ki speed mukhtalif hoti hai.`,
  },
  {
    q: "Kya mutation ke liye dobara fard nikaalna parta hai?",
    a: `Haan — fard (record of rights) mutation ke baad dobara nikaal kar dekhna hi sab se pakka tareeqa hai ke naam transfer ho gaya. Naya fard PLRA ke Arazi Record Centre se milta hai aur usme donee ya buyer ka naam hona chahiye. Registry ke waqt jo fard le kar gaye thay woh seller ke naam par hota hai; mutation ke baad ka fard aapka asli dastaveez hai.`,
  },
  {
    q: "Wirasat (inheritance) ka mutation kaise hota hai — fees kya hain?",
    a: `Jab kisi ki wafat ho jaye to property ke legal heirs ke naam ka intiqal (wirasan ka intiqal) PLRA/Tehsil office ke through hota hai — ye deed registry ke bina hota hai, aur iska amal alag hai: wafat ka sabut, warison ka sabut aur fard ki zaroorat hoti hai. Is page par is case ki koi fee figure nahi di gayi kyunke wirasat ke mutation ki fees estimator ke rates ka hissa nahi — sub-registrar ya Arazi Record Centre se apne case ki exact raqam confirm karein, kyunke har ilaqay ka amal thora mukhtalif hai.`,
  },
  {
    q: "Mutation fee alag se jama karni parti hai ya registry challan mein hoti hai?",
    a: `Registry ke saath wale intiqal ke liye mutation aur PLRA mutation fees 32-A challan ke andar hi jama hoti hain — alag se koi dusri receipt nahi banti (isliye estimator ke breakdown mein yeh do lines challan ke sath dikhti hain). Agar mutation kisi aur scenario mein ho (jaise wirasat), to us process ki fees aur jama karne ka tareeqa Tehsil office batata hai.`,
  },
];

export default function Page() {
  return (
    <>
      <StaticPage
        title="Mutation (Intiqal) Charges in Punjab — PLRA and Mutation Fees Explained"
        updated={`${G.updatedOn} · figures verified against the estimator engine (rate set ${SR_RATES.ratesEffective})`}
        intro={
          <>
            Registry ke baad intiqal/mutation par kitna kharcha aata hai? Jab mutation registry
            ke saath hota hai to uske apne do chhote fixed fees hain — <strong>Rs. {rs(MUT)}{" "}
            mutation fee</strong> aur <strong>Rs. {rs(PMUT)} PLRA mutation fee</strong> — jo 32-A
            challan ke andar hi jama hoti hain, alag se koi bari intiqal fee nahi hoti (legal-heir
            gift case mein dono fixed Rs. 4,200 ke andar shamil hain). Neeche registry aur
            intiqal ka farq plain words aur Roman Urdu mein hai, fard se record-update tak ka
            sequence, aur woh scenario jab mutation bilkul alag hota hai — wirasat.
          </>
        }
      >
        <div className="mt-1 flex flex-wrap items-center gap-3 rounded-xl border border-mint/45 bg-mint/5 px-4 py-3">
          <Calculator className="size-4 shrink-0 text-mint-deep dark:text-mint" aria-hidden />
          <p className="text-[13px] leading-snug text-muted-foreground">
            Apne case ke numbers:{" "}
            <Link
              href="/tools/punjab-registry-estimator"
              className="font-bold text-mint-deep underline decoration-mint/60 underline-offset-2 dark:text-mint"
            >
              calculate your registry estimate
            </Link>{" "}
            — mutation ke do lines breakdown mein dikh jayengi.
          </p>
        </div>

        <PageSection heading="Registry vs mutation — the difference in plain words">
          <p>
            <strong>Registry</strong> is the event at the Sub-Registrar's counter: the deed —
            sale, gift, mortgage — is read, signed, witnesses confirm, and the document becomes
            legally registered. <strong>Mutation (intiqal)</strong> is what happens in the land
            records afterwards: the Punjab Land Records Authority updates the record-of-rights so
            the new owner's name replaces the old one. The registry makes the transfer legally
            real; the mutation makes it visible in the government record that future buyers,
            banks and courts will read. One without the other leaves you holding a beautiful
            deed that the record does not yet believe in.
          </p>
          <p className="text-[13px] leading-relaxed">
            <strong>Roman Urdu:</strong> registry sub-registrar ke counter par hone wala amal hai
            — deed parhe jati hai, gawah hote hain, document register hota hai. Intiqal uske baad
            ka record ka amal hai — PLRA ke record-of-rights mein naye maalik ka naam aa jata
            hai. Registry legal haqeeqat banati hai, intiqal sarkari record mein tasdeeq karta
            hai. Dono ke bina zameen ki mukammal transfer nahi hoti.
          </p>
        </PageSection>

        <PageSection heading="The two mutation fees inside every registry estimate">
          <p>
            Every normal deed's 32-A challan carries the two mutation lines, read here from the
            same rates file the estimator calculates with:
          </p>
          <div className="overflow-x-auto" tabIndex={0} aria-label="Mutation fee lines table, scrollable sideways">
            <table className="w-full min-w-[520px] border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="py-2 pr-3 font-semibold">Challan line</th>
                  <th className="py-2 pr-3 text-right font-semibold">Amount</th>
                  <th className="py-2 font-semibold">What it does</th>
                </tr>
              </thead>
              <tbody className="text-muted-foreground">
                <tr className="border-b border-border/60">
                  <td className="py-2 pr-3 font-semibold text-foreground">Mutation (intqaal) fee</td>
                  <td className="py-2 pr-3 text-right tabular-nums">Rs. {rs(MUT)}</td>
                  <td className="py-2">the mutation charge collected with the deed's other 32-A lines</td>
                </tr>
                <tr className="border-b border-border/60">
                  <td className="py-2 pr-3 font-semibold text-foreground">PLRA mutation fee</td>
                  <td className="py-2 pr-3 text-right tabular-nums">Rs. {rs(PMUT)}</td>
                  <td className="py-2">the Punjab Land Records Authority's charge for the record-of-rights update</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-semibold text-foreground">On a gift to a legal heir</td>
                  <td className="py-2 pr-3 text-right tabular-nums">unchanged</td>
                  <td className="py-2">both lines sit inside the fixed Rs. 4,200 total — same at any value, urban and rural</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            Both fees are flat — they do not scale with the property value, unlike stamp duty or
            the district council fee. That is why a Rs. 10 lakh plot and a Rs. 1 crore plot pay
            the same Rs. {rs(MUT + PMUT)} for the mutation work; only the percentage-based lines
            change. Where the fees sit in the whole bill, see{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/punjab-registry-costs">
              the complete Punjab registry expenses breakdown
            </Link>
            .
          </p>
        </PageSection>

        <PageSection heading="The sequence — fard, registry, PLRA record update">
          <p>
            The working order families follow, in simple steps: (1) get the{" "}
            <strong>fard</strong> from the Arazi Record Centre — it names the current owner;
            (2) registry day — the deed is registered at the Sub-Registrar's counter and the 32-A
            challan, including both mutation lines, is paid; (3) the{" "}
            <strong>intiqal</strong> proceeds in the PLRA records — the new name enters the
            record-of-rights; (4) collect a <strong>fresh fard</strong> showing your name — that
            document is the proof banks and future buyers will ask for. Timing for step 3 varies
            by tehsil (days to weeks); your registered deed copy is your evidence in the
            meantime. Confirm local timings at your own Arazi Record Centre — the sequence is
            general practice, not a service-level promise.
          </p>
        </PageSection>

        <PageSection heading="When mutation stands alone — the inheritance (wirasat) case">
          <p>
            {/* OWNER GATE: inheritance wording — general description only; no
                fee figure claimed, per the brief. Owner verifies before publish. */}
            Most mutations ride along with a registry, but one big family of mutations has no
            deed at all: after an owner passes away, the <strong>legal heirs' names are entered
            by inheritance mutation (intiqal-e-wirasat)</strong> directly in the land records.
            That process runs through the Tehsil/PLRA offices on the strength of the death
            record, the heirs' documents and the fard — not through a registered sale or gift
            deed. This page deliberately does <strong>not</strong> quote a fee for that case:
            inheritance-mutation charges and their procedure sit outside the estimator's rates
            config, they vary in practice, and guessing them would be the kind of invented
            number this site refuses to print. If you are handling wirasat, take the death
            record and the heirs' CNICs to your Tehsil office or Arazi Record Centre and confirm
            the exact charges and steps there — and be alert that anyone promising a fixed
            "wirasat fee" online without a source is guessing too.
          </p>
        </PageSection>

        <PageSection heading="Roman Urdu summary">
          <p className="text-[13px] leading-relaxed">
            <strong>Khulasa:</strong> intiqal ke do fixed fees hain — mutation Rs. {rs(MUT)} aur
            PLRA mutation Rs. {rs(PMUT)} — dono 32-A challan ke andar, registry ke din hi jama
            hoti hain, aur value ke saath nahi barhti. Registry deed ka amal hai, intiqal record
            ka amal — dono zaroori. Registry ke baad naya fard nikaal kar dekhein ke naam aapka
            aa gaya. Wirasat ka intiqal alag amal hai (deed ke bina) aur uski fees apne Tehsil
            office se confirm karein — online koi bhi bina source ke figure maanein nahi.
            Estimate ke liye estimator chalayen — mutation ke lines breakdown mein nazar
            aayengi.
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

        <PageSection heading="Run your own numbers">
          <p>
            The{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/tools/punjab-registry-estimator">
              Punjab Registry Estimator
            </Link>{" "}
            shows the mutation lines inside every breakdown — sale or gift, English or اردو,
            entirely on your device. For the deed-side costs read{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/punjab-registry-costs">
              the full registry expenses guide
            </Link>
            {isGuidePublished("guides/gift-deed-legal-heir-registry-cost-punjab") ? (
              <>
                , and for family transfers the{" "}
                <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href={guideHref(GUIDES.find((g) => g.slug === "guides/gift-deed-legal-heir-registry-cost-punjab")!)}>
                  gift deed / legal heir charges guide
                </Link>
              </>
            ) : (
              " — the deed-side lines with who pays them"
            )}
            {isGuidePublished("guides/registry-documents-checklist-punjab") ? (
              <>
                , plus the{" "}
                <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href={guideHref(GUIDES.find((g) => g.slug === "guides/registry-documents-checklist-punjab")!)}>
                  registry documents checklist
                </Link>{" "}
                before the appointment day.
              </>
            ) : (
              " — and prepare the day's documents from the checklist guide when it lands."
            )}{" "}
            General information only — the Sub-Registrar and PLRA offices rule on real cases.
          </p>
        </PageSection>
      </StaticPage>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Article",
            headline: "Mutation (Intiqal) Charges in Punjab — PLRA and Mutation Fees Explained",
            description: metadata.description,
            author: { "@type": "Organization", name: OPERATOR_NAME },
            publisher: { "@type": "Organization", name: OPERATOR_NAME },
            ...(PUBLISHED ? { datePublished: G.publishedOn } : {}),
            mainEntityOfPage: `${SITE_URL}/guides/mutation-intiqal-charges-punjab`,
            image: `${SITE_URL}/og/punjab-registry-estimator.png`,
          }),
        }}
      />
    </>
  );
}
