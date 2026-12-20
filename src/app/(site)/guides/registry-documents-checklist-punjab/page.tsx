import type { Metadata } from "next";
import Link from "next/link";
import { Calculator, Square } from "lucide-react";
import { PageSection, StaticPage } from "@/components/site/static-page";
import { OPERATOR_NAME, SITE_URL } from "@/lib/site";
import { SR_RATES } from "@/lib/punjab-rates";
import { GUIDES, guideHref, isGuidePublished } from "@/lib/guides";

/**
 * Guide brief 3 of 6 (owner briefs, 19 Dec 2026) — registry documents
 * checklist, Roman Urdu first. PUBLISH GATE — BLOCKED: this page ships
 * `published: false` in lib/guides.ts and MUST stay that way until the
 * owner has collected their Tehsil Office's actual document lists and
 * confirmed every item below against them. Nothing in this page is
 * guessed as "official": every list item carries the confirm-with-your-
 * Tehsil wording, and the three stop-reasons are the owner-experience
 * items named in the brief (missing fard, expired CNIC, missing
 * witnesses). Do not publish a guessed checklist.
 */

const G = GUIDES.find((g) => g.slug === "guides/registry-documents-checklist-punjab")!;
const PUBLISHED = isGuidePublished(G.slug);

export const metadata: Metadata = {
  title: "Punjab Registry Documents Checklist — Registry Ke Liye Kya Kya Chahiye",
  description:
    "Registry wale din ye documents lazmi le kar jayen — the one-screen checklist for a Punjab sale registry, shorter lists for gift and legal-heir deeds, and the three things that stop a registry at the counter.",
  ...(PUBLISHED
    ? { alternates: { canonical: "/guides/registry-documents-checklist-punjab" } }
    : { robots: { index: false, follow: true } }),
  openGraph: {
    title: "Punjab Registry Documents Checklist — Registry Ke Liye Kya Kya Chahiye",
    description:
      "The sale-registry checklist on one screen, gift and legal-heir short lists, and the common reasons a registry stops — with the estimator linked so the kharcha is settled before the day.",
    ...(PUBLISHED ? { url: guideHref(G) } : {}),
    type: "article",
    images: [
      {
        url: "/og/punjab-registry-estimator.png",
        width: 1200,
        height: 630,
        alt: "Punjab registry documents checklist — FreeSeak guide",
      },
    ],
  },
};

const rs = (n: number) => n.toLocaleString("en-US");

/* the sale (conveyance) checklist — every item is the kind of document a
   Punjab registry day needs; the OWNER verifies the exact list against
   their Tehsil Office collection before this page publishes */
const saleChecklist: { item: string; note: string }[] = [
  { item: "Fard (record of rights) — original + copy", note: "PLRA Arazi Record Centre se; naam seller ka hona chahiye" },
  { item: "Seller aur buyer dono ki CNIC — original + copy", note: "expiry date check kar lein — expired CNIC counter par ruk jata hai" },
  { item: "Dono ke ek-ek passport-size photo", note: "kuch tehsil maangte hain — apne Tehsil office se confirm kar len" },
  { item: "Do gawah (witnesses) — CNIC ke saath hazir", note: "gawah ki CNIC original + copy dono" },
  { item: "Sale deed ka draft (stamp paper par)", note: "document writer/lawyer tayyar karta hai; stamp paper ki qeemat value ke hisaab se hoti hai" },
  { item: "32-A challan (treasury payment)", note: "registry ke din pehle challan bharwate hain — estimate pehle le lein" },
  { item: "DC rate ki tasdeeq (area ki assessed value)", note: "registry DC value par hoti hai, market value par nahi" },
  { item: "Photocopy set — har document ki 2-3 copies", note: "counter par photostat dhoondne mein waqt zaya hota hai" },
];

/* the gift / legal-heir short list — same honesty rule */
const giftChecklist: { item: string; note: string }[] = [
  { item: "Donor aur donee ki CNIC — original + copy", note: "legal heir case mein rishtay ka sabut bhi" },
  { item: "Fard — original + copy", note: "donor ke naam par" },
  { item: "Gift deed (hiba) ka draft", note: "stamp paper par; legal heir case mein 32-A fixed Rs. 4,200 hai" },
  { item: "Do gawah — CNIC ke saath", note: "hazir hona lazmi hai" },
  { item: "Legal heir ka sabut (family record / CNIC ka rishta)", note: "kuch offices rishta sabit karne ke liye extra documents maangte hain — apne Tehsil office se confirm kar len" },
];

const faqs = [
  {
    q: "Registry ke liye sab se zaroori document kya hai?",
    a: `Fard — record of rights. Uske baghair counter par kaam shuru hi nahi hota, aur agar fard purana hai ya seller ka naam record se match nahi karta to registry ruk jati hai. Fard PLRA ke Arazi Record Centre se usi din nikaalwa lein jab registry ka din tay ho, taake record fresh ho.`,
  },
  {
    q: "Kya expired CNIC par registry ho sakti hai?",
    a: `Amal taur par nahi — expired CNIC counter par sab se pehla rukne ki wajah hai (ye un tajurbaat mein se hai jo registry din asal mein rok dete hain). NADRA se renewal pehle karwa lein; naya CNIC aane mein din lagte hain, isliye registry se pehle CNIC ki expiry check karna aadat bana lein.`,
  },
  {
    q: "Gawah (witnesses) kitne chahiye aur kaun ho sakte hain?",
    a: `Do gawah am taur par maangay jate hain — jo CNIC rakhte hon aur hazir ho sakein. Har tehsil ki require­ment thori mukhtalif ho sakti hai (kabhi pehchaan ki shart bhi hoti hai), isliye apne Tehsil office se confirm kar len ke gawah kaun ho sakte hain aur kitne.`,
  },
  {
    q: "Registry ka kharcha pehle kaise pata karein?",
    a: `Estimator chalayen — value, deed type aur parties ke shares daal kar poora 32-A challan aur FBR tax breakdown mil jata hai (sale deed ke liye aur legal-heir gift ke liye alag-alag). Phir document-writer, stamp paper aur fard ke apne kharche alag se shamil karein. Poora breakdown chahiye to costs guide parhein.`,
  },
  {
    q: "Kya ye list har tehsil ke liye official hai?",
    a: `Nahi — aur page ye saaf kehta hai. Ye checklist aam amal par bani hai (sale deed ke liye kya kaam aata hai) aur har item ke saath "apne Tehsil office se confirm kar len" ka wahid jawab hai jo imandaari se diya ja sakta hai. Har tehsil ki poorab ke kaagzat thore mukhtalif hote hain; official list wahi hai jo aapka apna Tehsil office bataye.`,
  },
];

export default function Page() {
  return (
    <>
      <StaticPage
        title="Punjab Registry Documents Checklist — Registry Ke Liye Kya Kya Chahiye"
        updated={`${G.updatedOn} · checklist pending the owner's Tehsil Office verification — see the confirm notes on every item`}
        intro={
          <>
            Registry wale din ye documents lazmi le kar jayen: fard, dono parties ki CNICs
            (expiry-checked), gawahon ki CNICs, deed ka draft aur challan — neeche poora ek-screen
            checklist hai, sale deed ke liye, aur chhote lists gift / legal-heir ke liye. Do
            cheezein pehle hi tay kar lein: DC rate par value aur pehle se calculate kiya hua
            kharcha — registry din kisi nayi baat ka intezar nahi karta. Har list ke saath ek
            imandaari wali baat: <strong>har tehsil ka apna amal hota hai</strong>, isliye har
            item ke saath "apne Tehsil office se confirm kar len" bhi likha hai — ye page
            kisi tehsil ki official list ka bahana nahi hai.
          </>
        }
      >
        <div className="mt-1 flex flex-wrap items-center gap-3 rounded-xl border border-mint/45 bg-mint/5 px-4 py-3">
          <Calculator className="size-4 shrink-0 text-mint-deep dark:text-mint" aria-hidden />
          <p className="text-[13px] leading-snug text-muted-foreground">
            Documents se pehle kharcha:{" "}
            <Link
              href="/tools/punjab-registry-estimator"
              className="font-bold text-mint-deep underline decoration-mint/60 underline-offset-2 dark:text-mint"
            >
              pehle registry ka kharcha calculate kar len
            </Link>{" "}
            — taake challan ki raqam tay ho aur din bhar mein paison ki tangi na aaye.
          </p>
        </div>

        <PageSection heading="The one-screen checklist — sale (conveyance) deed">
          <p>
            Tick each item as it goes into the folder. The list is the common working set for a
            Punjab sale registry — items marked with a confirm note are the ones tehsils handle
            differently.
          </p>
          <ul className="flex flex-col gap-2.5">
            {saleChecklist.map((r) => (
              <li key={r.item} className="flex items-start gap-2.5">
                <Square className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                <span className="text-[13px] leading-relaxed text-muted-foreground">
                  <strong className="text-foreground">{r.item}</strong> — {r.note}
                </span>
              </li>
            ))}
          </ul>
        </PageSection>

        <PageSection heading="Gift / legal-heir deed — the short list">
          <p>
            Family transfers carry fewer documents — but the relationship proof matters, and the
            fixed Rs. 4,200 case only applies when the donee really is a legal heir.
          </p>
          <ul className="flex flex-col gap-2.5">
            {giftChecklist.map((r) => (
              <li key={r.item} className="flex items-start gap-2.5">
                <Square className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                <span className="text-[13px] leading-relaxed text-muted-foreground">
                  <strong className="text-foreground">{r.item}</strong> — {r.note}
                </span>
              </li>
            ))}
          </ul>
          <p>
            Gift ke poora fee breakup aur eligibility ke ahkaam ke liye{" "}
            {isGuidePublished("guides/gift-deed-legal-heir-registry-cost-punjab") ? (
              <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href={guideHref(GUIDES.find((g) => g.slug === "guides/gift-deed-legal-heir-registry-cost-punjab")!)}>
                gift deed / legal heir charges guide
              </Link>
            ) : (
              "gift deed charges guide (site ke guides page par)"
            )}{" "}
            dekhein.
          </p>
        </PageSection>

        <PageSection heading="Registry kis kis cheez se ruk jati hai">
          <p>
            {/* OWNER-EXPERIENCE items, per the brief: missing fard, CNIC
                expiry, witnesses. No other stop-reasons are claimed. */}
            These are the three reasons a registry day turns into a second visit — all three are
            checkable the night before:
          </p>
          <ul className="ml-4 list-disc space-y-1.5">
            <li>
              <strong>Missing or stale fard</strong> — no fard, no registry; and an old fard that
              no longer matches the record sends you back to the Arazi Record Centre mid-day.
            </li>
            <li>
              <strong>Expired CNIC</strong> — any party's expired CNIC stops the deed at the
              counter; check every CNIC's expiry date, including the witnesses'.
            </li>
            <li>
              <strong>Witnesses missing or short</strong> — two witnesses with CNICs must be
              present; a witness who "will come later" has delayed many registries.
            </li>
          </ul>
          <p>
            Kisi aur rukawat ke baare mein apne Tehsil office se poochein — tehsil dar tehsil
            farq hota hai, aur jo page aapko doosri jagah mila ho woh aapke tehsil ka amal na ho.
          </p>
        </PageSection>

        <PageSection heading="Fees — what the money side looks like">
          <p>
            Documents are half the preparation; the other half is knowing what the counter will
            ask you to pay. The 32-A challan (stamp duty, district council fee, PLRA fee, BOR,
            mutation) plus FBR withholding is what the estimator computes — for a sale deed the
            mutation lines are Rs. {rs(SR_RATES.mutationFee)} + Rs. {rs(SR_RATES.plraMutation)},
            and for a legal-heir gift the whole challan is fixed at Rs. 4,200. Stamp paper,
            document-writer and photocopy charges are yours to negotiate and add on top. Read the{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/punjab-registry-costs">
              complete Punjab registry expenses breakdown
            </Link>{" "}
            for every line with who pays it.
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

        <PageSection heading="Before you go — the one-page routine">
          <p>
            Raat ko ek kaam karein: folder mein har document original + copy ke saath rakhein,
            har CNIC ki expiry dekhein, gawahon se pakka karein, aur estimator ka breakdown print
            ya screenshot le kar rakhein. Subah sirf do kaam hain — challan aur hazri. FreeSeak
            ka{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/tools/punjab-registry-estimator">
              Punjab Registry Estimator
            </Link>{" "}
            offline bhi chalta hai (browser mein load hone ke baad), to counter par bhi
            breakdown wapas dekh sakte hain. Ye guide ammal maloomat hai, legal advice nahi —
            aapke Tehsil office ka kaha final hai.
          </p>
        </PageSection>
      </StaticPage>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Article",
            headline: "Punjab Registry Documents Checklist — Registry Ke Liye Kya Kya Chahiye",
            description: metadata.description,
            author: { "@type": "Organization", name: OPERATOR_NAME },
            publisher: { "@type": "Organization", name: OPERATOR_NAME },
            ...(PUBLISHED ? { datePublished: G.publishedOn } : {}),
            mainEntityOfPage: `${SITE_URL}/guides/registry-documents-checklist-punjab`,
            image: `${SITE_URL}/og/punjab-registry-estimator.png`,
          }),
        }}
      />
    </>
  );
}
