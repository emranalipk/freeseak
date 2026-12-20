import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { PageSection, StaticPage } from "@/components/site/static-page";
import { OPERATOR_NAME, SITE_URL } from "@/lib/site";
import { GUIDES, guideHref, isGuidePublished } from "@/lib/guides";

/**
 * Guide brief 4 of 6 (owner briefs, 19 Dec 2026) — PPSC & FPSC photo size
 * and KB limits. PUBLISH GATE: re-check the figures directly on the
 * official PPSC/FPSC pages and record source + date in the guide before
 * publishing — the table below records exactly what was checked and when,
 * including what could NOT be opened from this build environment (the
 * FPSC applicant portal is a JS app and ppsc.gop.pk did not respond from
 * the build sandbox; the owner verifies from Pakistan before the flag
 * flips). No figure on this page is invented: each row names its source
 * and the date it was read. Ships noindex until published.
 */

const G = GUIDES.find((g) => g.slug === "guides/ppsc-fpsc-photo-size-kb-guide")!;
const PUBLISHED = isGuidePublished(G.slug);

export const metadata: Metadata = {
  title: "PPSC & FPSC Photo Size and KB Limit — Photo Reject Honay Se Bachayen",
  description:
    "The photo size PPSC and FPSC actually accept, why the official figures seem to conflict, the safe-target rule that satisfies every stated limit, and how to compress your photo to an exact KB free — without uploading it anywhere.",
  ...(PUBLISHED
    ? { alternates: { canonical: "/guides/ppsc-fpsc-photo-size-kb-guide" } }
    : { robots: { index: false, follow: true } }),
  openGraph: {
    title: "PPSC & FPSC Photo Size and KB Limit — Reject Honay Se Bachayen",
    description:
      "FPSC asks for a passport-size photo under 30 KB; PPSC's stated limits vary by notice — here is the safe target that satisfies every figure, and the free tool that hits an exact KB.",
    ...(PUBLISHED ? { url: guideHref(G) } : {}),
    type: "article",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "PPSC and FPSC photo size and KB guide — FreeSeak",
      },
    ],
  },
};

/* sources actually consulted for this page, with the date they were read */
const sources = [
  {
    what: "FPSC photo instruction: “recent passport size picture in (jpg, jpeg) format having size less than 30 Kb”",
    source: "FPSC applicant-portal instruction wording, as reproduced in application guides quoting the portal text",
    date: "2026-12-19",
    status: "quoted wording verified; the portal itself (apply.fpsc.gov.pk) is a JavaScript app that does not serve the text to a plain fetch — owner re-verifies the live page at publish time",
  },
  {
    what: "PPSC: photo target under 25 KB (JPG, 3.5×4.5 cm, white background) cited as satisfying “both PPSC limits”",
    source: "uploadwell.com PPSC photo resizer page (secondary source)",
    date: "2026-12-19 (page dated Nov 8, 2026)",
    status: "secondary source; official PPSC page (ppsc.gop.pk) did not respond from the build sandbox — owner re-verifies at publish time",
  },
  {
    what: "PPSC Punjab Civil Services 2026 notification: photograph and signature “file size: 10 KB to 40 KB each”",
    source: "freejobalert.com report on the PPSC PCS 2026 notification (secondary source)",
    date: "2026-12-19 (report dated Jun 5, 2026)",
    status: "secondary source quoting the recruitment notice — confirms that different PPSC notices state different windows",
  },
];

const faqs = [
  {
    q: "Online apply karte waqt photo kitne KB ki honi chahiye?",
    a: `FPSC ke portal ki instructions ke mutabiq passport-size photo JPG/JPEG mein 30 KB se kam honi chahiye — hum 29 KB ka target dete hain taake "30 KB" ka koi bhi matlab (30,000 ya 30,720 bytes) clear ho jaye. PPSC ke mukhtalif notices mein alag-alag limits dekhi gayi hain (25 KB aur 10–40 KB ka window), isliye sab se mehfooz target 25 KB se neeche hai. Aur har haal mein apni job ad ki instructions sab se upar rakhein.`,
  },
  {
    q: "Photo 25 KB mein compress karne se quality kharab ho jati hai?",
    a: `Thora sa farq aata hai jo passport-size print par aam taur par nazar nahi aata — modern phone ki photo 25 KB mein baithne ke liye resize + compress hoti hai, aur achha compressor sirf utna hi quality qurban karta hai jitna size mein fit hota hai. FreeSeak ka compressor exact target deta hai: aap 25 KB set karte hain, woh sab se achhi quality dhundta hai jo us size mein aa jaye. Nateeja dekh kar faisla karein — agar photo pehchan mein mushkil ho to dobara naye photo se shuru karein.`,
  },
  {
    q: "CNIC upload ka kya scene hai — woh bhi chahiye?",
    a: `PPSC ke application mein CNIC front ki upload alag requirement hai (photo se mukhtalif section mein) — apni job ad mein iska size/format confirm karein. CNIC ki dono sides ek PDF banane ke liye hamara CNIC guide hai; aur agar form sirf image maangta ho to compress-image tool se CNIC ki photo bhi usi tarah target KB mein fit hoti hai.`,
  },
  {
    q: "Photo upload hi nahi ho rahi — kya check karun?",
    a: `Char cheezein: (1) file size limit se neeche hai? (2) format JPG/JPEG hai? (3) photo recent aur passport-style hai — saaf background, seedha chehra? (4) browser purana ya data slow hai — dobara koshish karein. Zyada tar upload masail inhi chaar mein hal ho jate hain; size aur format sab se aam hain.`,
  },
  {
    q: "Kya ye tool photo server par bhejta hai?",
    a: `Nahi. FreeSeak ka compressor poora browser ke andar chalta hai — photo device se bahar nahi jati, na kisi server par upload hoti hai na kisi queue mein lagti hai. Isliye CNIC jaisi sensitive photos bhi compress kar sakte hain bina ye sochay ke file kahan ja rahi hai.`,
  },
];

export default function Page() {
  return (
    <>
      <StaticPage
        title="PPSC & FPSC Photo Size and KB Limit — Photo Reject Honay Se Bachayen"
        updated={`${G.updatedOn} · figures checked 19 Dec 2026 against the sources listed on this page — re-check the official pages at apply time`}
        intro={
          <>
            Online apply karte waqt photo kitne KB ki honi chahiye? <strong>FPSC</strong> ke
            portal ki instruction kehti hai: recent passport-size picture, JPG/JPEG format,{" "}
            <strong>30 KB se kam</strong> — hum 29 KB target dete hain. <strong>PPSC</strong> ke
            mukhtalif notices alag figures dikhaate hain (25 KB, aur 10–40 KB ka window), to sab
            se mehfooz target hai <strong>25 KB se neeche</strong> — woh har figure ko satisfy
            karta hai jo humne dekha. Neeche har figure ka source aur check-kiya-gaya-tareekh
            maujood hai, compress karne ka tarika hai (bina upload kiye), aur woh wajah bhi ke
            official pages ittefaq kyun nahi karte.
          </>
        }
      >
        <div className="mt-1 flex flex-wrap items-center gap-3 rounded-xl border border-mint/45 bg-mint/5 px-4 py-3">
          <ShieldCheck className="size-4 shrink-0 text-mint-deep dark:text-mint" aria-hidden />
          <p className="text-[13px] leading-snug text-muted-foreground">
            Photo ready karne ka sab se tez tareeqa:{" "}
            <Link
              href="/tools/compress-image"
              className="font-bold text-mint-deep underline decoration-mint/60 underline-offset-2 dark:text-mint"
            >
              compress your photo to an exact KB — free, no upload
            </Link>{" "}
            — 25 ya 29 KB set karein, tool khud best quality dhundta hai.
          </p>
        </div>

        <PageSection heading="The short answer table — with sources and dates">
          <p>
            No figure on this page is invented. Each row names where it was read and when — and
            says plainly where the official page itself could not be opened from this build
            environment, so you know exactly what to re-check the day you apply.
          </p>
          <div className="overflow-x-auto" tabIndex={0} aria-label="PPSC and FPSC photo requirement sources, scrollable sideways">
            <table className="w-full min-w-[560px] border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="py-2 pr-3 font-semibold">Requirement</th>
                  <th className="py-2 pr-3 font-semibold">Source</th>
                  <th className="py-2 font-semibold">Checked</th>
                </tr>
              </thead>
              <tbody className="text-muted-foreground">
                {sources.map((s) => (
                  <tr key={s.what} className="border-b border-border/60">
                    <td className="py-2 pr-3 font-semibold text-foreground">{s.what}</td>
                    <td className="py-2 pr-3">
                      {s.source}
                      <br />
                      <span className="text-[11.5px] italic">{s.status}</span>
                    </td>
                    <td className="py-2 whitespace-nowrap">{s.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Job-ad override rule: PPSC ke har recruitment notice ke apne numbers hote hain —
            jo ad aap apply kar rahe ho uski instructions sab se upar rakhein; agar woh is page
            ke targets se mukhtalif ho to ad ko maanein.
          </p>
        </PageSection>

        <PageSection heading="Why the official figures seem to conflict">
          <p>
            Two reasons, both ordinary. First, the two commissions are different bodies: FPSC is
            federal, PPSC is Punjab provincial — their portals, notices and upload forms are
            built separately, so one number never governs both. Second, PPSC's own notices have
            not been consistent: a 2026 recruitment notification reported a 10–40 KB window for
            photos, resizer guidance aimed under 25 KB, and applicants report older ads stating
            different values still. When a moving target meets a strict upload validator, the
            only safe play is the <strong>safe-target rule</strong>: pick the lowest figure
            across every source you can see (under 25 KB for PPSC, under 30 KB for FPSC — aim
            29 KB or less so neither 30,000 nor 30,720 bytes can reject you) and you satisfy
            every version of the rule at once. A slightly smaller photo has never rejected
            anyone; a slightly larger one has rejected plenty.
          </p>
        </PageSection>

        <PageSection heading="Photo ko exact KB mein compress karna — step by step">
          <p>
            The compressor finds the highest quality that fits the size you name, and the whole
            thing runs in your browser — the photo never leaves your device.
          </p>
          <ol className="ml-4 list-decimal space-y-1.5">
            <li>Open{" "}
              <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/tools/compress-image">
                Compress Image
              </Link>{" "}
              in your phone's browser — no sign-up, no limit.</li>
            <li>Drop the photo in, browse, or paste it (JPG, PNG, WebP).</li>
            <li>Set an exact target — <strong>25 KB</strong> for PPSC, <strong>29 KB</strong> for FPSC — and let the compressor find the best quality that fits.</li>
            <li>Check the preview: face clear, background plain, nothing cropped at the chin.</li>
            <li>Download and note the file size shown — that number is what the portal will measure.</li>
          </ol>
          <p className="text-[13px] leading-relaxed">
            <strong>Roman Urdu:</strong> Compress Image kholein → photo drop karein → exact
            target set karein (PPSC: 25 KB, FPSC: 29 KB) → preview dekhein → download karein.
            Photo kahin upload nahi hoti — kaam poora aapke phone ke andar hota hai, isliye
            CNIC jaisi photo bhi bila fikar compress kar sakte hain.
          </p>
        </PageSection>

        <PageSection heading="Why photos actually get rejected">
          <p>
            Size is only the most measurable reason. In practice applications stumble on:
            <strong> blur</strong> (a compressed photo magnifies the blur that was already
            there), <strong>background</strong> (busy or coloured backgrounds fail the
            passport-style check), an <strong>old photo</strong> (the face no longer matches you
            at verification), and the <strong>wrong format</strong> (PNG or HEIC where JPG is
            demanded — iPhone photos need converting before upload). Fix the source photo
            first — good light, plain wall, face straight — then compress; compression cannot
            rescue a bad photograph, it only makes a good one small.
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

        <PageSection heading="Related FreeSeak guides">
          <p>
            {isGuidePublished("guides/cnic-front-back-one-pdf") ? (
              <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href={guideHref(GUIDES.find((g) => g.slug === "guides/cnic-front-back-one-pdf")!)}>
                CNIC front and back in one PDF, free from your phone
              </Link>
            ) : (
              "CNIC front and back in one PDF (guide)"
            )}{" "}
            covers the other document job-application portals usually demand, and the{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/tools">
              free tools index
            </Link>{" "}
            lists every compressor and converter — all of them process files on your device
            only. Figures on this page were checked on 19 December 2026 against the sources in
            the table above; always let your own job ad have the final word.
          </p>
        </PageSection>
      </StaticPage>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Article",
            headline: "PPSC & FPSC Photo Size and KB Limit — Photo Reject Honay Se Bachayen",
            description: metadata.description,
            author: { "@type": "Organization", name: OPERATOR_NAME },
            publisher: { "@type": "Organization", name: OPERATOR_NAME },
            ...(PUBLISHED ? { datePublished: G.publishedOn } : {}),
            mainEntityOfPage: `${SITE_URL}/guides/ppsc-fpsc-photo-size-kb-guide`,
            image: `${SITE_URL}/og-image.png`,
          }),
        }}
      />
    </>
  );
}
