import type { Metadata } from "next";
import Link from "next/link";
import { FileImage } from "lucide-react";
import { PageSection, StaticPage } from "@/components/site/static-page";
import { OPERATOR_NAME, SITE_URL } from "@/lib/site";
import { GUIDES, guideHref, isGuidePublished } from "@/lib/guides";

/**
 * Guide brief 5 of 6 (owner briefs, 19 Dec 2026) — CNIC front + back in
 * one PDF. Publish gate: steps must match the live tool exactly — they
 * are written against the images-to-pdf catalogue flow (drop/browse/
 * paste → arrange with arrows → page style fit/A4/Letter → Create PDF)
 * and re-checked against the component before publish. The privacy claim
 * is the tool's own, true one: JPG/PNG embedded without recompression,
 * everything in the browser, nothing uploaded. Ships noindex until
 * published. Works even better once a dedicated CNIC door exists; per
 * the brief it may publish earlier pointing at images-to-pdf if the
 * steps match the real tool — they do.
 */

const G = GUIDES.find((g) => g.slug === "guides/cnic-front-back-one-pdf")!;
const PUBLISHED = isGuidePublished(G.slug);

export const metadata: Metadata = {
  title: "CNIC Front and Back in One PDF — Mobile Se Free Banayen, No Upload",
  description:
    "CNIC ki dono sides ek hi PDF file mein — phone se, free, bina upload kiye: the three steps, the photo tips that keep both sides legible, the A4 option, and where this file is usually asked.",
  ...(PUBLISHED
    ? { alternates: { canonical: "/guides/cnic-front-back-one-pdf" } }
    : { robots: { index: false, follow: true } }),
  openGraph: {
    title: "CNIC Front and Back in One PDF — Mobile Se Free Banayen",
    description:
      "Three steps on your phone: photograph both CNIC sides, drop them into Images to PDF, pick A4 and create — no upload, no sign-up, nothing leaves your device.",
    ...(PUBLISHED ? { url: guideHref(G) } : {}),
    type: "article",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "CNIC front and back in one PDF — FreeSeak guide",
      },
    ],
  },
};

const faqs = [
  {
    q: "PDF ka size zyada ho jaye to kya karein?",
    a: `Do raste hain. Agar portal PDF ka size limit maangta hai to{" "}<Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/tools/compress-pdf">Compress PDF</Link>{" "}se PDF hi compress karein — target KB set karein aur kaam ho gaya. Aur agar masla photo ki wazan mein hai (camera ki bari photo) to pehle{" "}<Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/tools/compress-image">Compress Image</Link>{" "}se har side ko target KB mein lein, phir PDF banayen. Dono tools browser mein chalte hain — file device se bahar nahi jati.`,
  },
  {
    q: "Kya iPhone ki photos (HEIC) bhi chalti hain?",
    a: `Haan — Images to PDF iPhone ki HEIC photos ko bhi accept karta hai (JPG, PNG, WebP, GIF ke saath), aur phone photos ko seedha (upright) rotate kar deta hai, to aapko orientation ke liye koi alag app nahi chahiye. JPG aur PNG bina kisi recompression ke PDF mein embed hote hain, jo quality wahi rehti hai jo aapne shuru mein li thi.`,
  },
  {
    q: "Ek hi page par dono sides kaise aa jayen?",
    a: `A4 page style chunein aur page margin bhi — har photo ek A4 page par center hoti hai, dono sides ke liye do pages bante hain jo ek hi PDF mein hote hain (jo hi portals chahte hain: "front and back in one PDF"). Agar aap chahte hain ke dono sides EK hi page par hon, to pehle dono photos ko ek image mein jod kar us ek image se PDF banayen — lekin aam taur par portal "one PDF, two pages" hi accept karta hai.`,
  },
  {
    q: "Kya ye website CNIC upload karti hai — safe hai?",
    a: `Upload hi nahi hoti. Images to PDF poora kaam browser ke andar karta hai: aapki photos device se bahar nahi jatin, server par koi file nahi pahunchti, koi account nahi chahiye. CNIC jaisi sensitive document ke liye yehi farq sab se zaroori hai — random websites par CNIC upload karne ki zaroorat hi khatam ho jati hai.`,
  },
  {
    q: "Kis kis jagah ye file mangi jati hai?",
    a: `Job applications (PPSC/FPSC jaise portals), bank account opening, university aur college admissions, aur bohot se online forms — jahan "CNIC front and back in a single PDF file" likha hota hai. File ka naam meaningful rakhein (cnic-front-back.pdf) taake reviewer ko dhoondna asaan ho.`,
  },
];

export default function Page() {
  return (
    <>
      <StaticPage
        title="CNIC Front and Back in One PDF — Mobile Se Free Banayen, No Upload"
        updated={G.updatedOn}
        intro={
          <>
            CNIC ki dono sides ek hi PDF file mein banane ke sirf 3 steps hain: dono sides ki
            saaf photos lein, {" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/tools/images-to-pdf">
              Images to PDF
            </Link>{" "}
            mein drop karein, A4 page style chunein aur Create PDF dabayen — file aapke device
            par ban jati hai, bina upload kiye. CNIC kabhi random websites par upload na karein:
            ye kaam poora browser ke andar hota hai, file device se bahar nahi jati. Neeche
            photo lene ke tips hain (roshni, seedha angle, charon corners), file-size ka note,
            aur ye ke kaun si jagah ye file mangi jati hai.
          </>
        }
      >
        <div className="mt-1 flex flex-wrap items-center gap-3 rounded-xl border border-mint/45 bg-mint/5 px-4 py-3">
          <FileImage className="size-4 shrink-0 text-mint-deep dark:text-mint" aria-hidden />
          <p className="text-[13px] leading-snug text-muted-foreground">
            The tool:{" "}
            <Link
              href="/tools/images-to-pdf"
              className="font-bold text-mint-deep underline decoration-mint/60 underline-offset-2 dark:text-mint"
            >
              Images to PDF — photos to one PDF, free, no upload
            </Link>{" "}
            — JPG, PNG, WebP aur iPhone HEIC sab chalte hain.
          </p>
        </div>

        <PageSection heading="Photo lene ke tips — pehle ye, phir tool">
          <p>
            Achi photo = legible PDF. Chaar cheezein yaad rakhein: <strong>roshni</strong> aam
            ho (flash se hue ya zyada dark photo scanner jaisi nahi banti); <strong>angle seedha</strong> ho — card table par rakhein, phone upar se seedha, tirchi photo ka aakhir mein pata chalta hai; <strong>charon corners visible</strong> hon — frame mein poora card, koi ungli corner par nahi; aur <strong>reflection na ho</strong> — card ki chamak plastic par roshni ke saath aati hai, thora sa side change karein. Pehle front, phir back — dono ek jaisi roshni mein.
          </p>
        </PageSection>

        <PageSection heading="The three steps — exactly what the tool does">
          <ol className="ml-4 list-decimal space-y-1.5">
            <li>
              Open{" "}
              <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/tools/images-to-pdf">
                Images to PDF
              </Link>{" "}
              and drop both photos in — browse from the gallery or paste them; front pehle, back baad mein (order wahi banega jo aap dikhayenge).
            </li>
            <li>
              Arrange the order with the arrows — each image becomes one page, in the order shown. Front page 1, back page 2.
            </li>
            <li>
              Pick the page style — <strong>fit to image</strong> (no borders) or <strong>A4 / Letter with a margin</strong> (card centered, printer-friendly) — and press <strong>Create PDF</strong>. The file downloads to your device.
            </li>
          </ol>
          <p>
            Bas — ek PDF, dono sides. JPG/PNG bina recompression ke embed hote hain aur phone
            photos khud seedhi rotate hoti hain, jo quality aapne capture ki thi wohi PDF mein
            aati hai.
          </p>
        </PageSection>

        <PageSection heading="A4 par dono sides, aur file-size ka note">
          <p>
            Zyada tar portals "one PDF" chahte hain aur A4 style sab se safe choice hai — card
            page par center hota hai, print par bhi sahi aata hai. File size ka masla tab hota
            hai jab camera ki bari photos (4–8 MB) seedhe PDF mein jayen: JPG embed hota hai to
            size wahi rahega jo photo ka tha. Agar form ka limit chota hai (1 MB, 500 KB) to
            pehle har side ko{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/tools/compress-image">
              Compress Image
            </Link>{" "}
            se target KB mein lein (200–400 KB per side aam taur par kaafi hai), phir PDF
            banayen — aur agar PDF ban gayi hai aur size phir bhi bara hai to{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/tools/compress-pdf">
              Compress PDF
            </Link>{" "}
            usko exact target par le aata hai. Dono tools bhi browser mein chalte hain — koi
            upload nahi.
          </p>
        </PageSection>

        <PageSection heading="Privacy warning — CNIC aur random websites">
          <p>
            CNIC Pakistan ki sab se sensitive document hai — uski photo kisi ajnabi server par
            jaana should never be the price of a form. FreeSeak ka nara yehi hai:{" "}
            <strong>images-to-pdf tool browser ke andar kaam karta hai — aapki photos device se
            bahar nahi jatin, koi server upload nahi, koi account nahi, koi file queue nahi.</strong>{" "}
            Yehi wajah hai ke ye guide ka pehla usool hai: agar koi site CNIC upload karne par
            majboor kare aur privacy policy ke bina file ka anjaam na bataye, to browser mein
            chalne wala tool chunein. FreeSeak ke tools ka poora model yehi hai — files aapke
            device par, kaam aapke browser mein.
          </p>
        </PageSection>

        <PageSection heading="Roman Urdu summary">
          <p className="text-[13px] leading-relaxed">
            <strong>Khulasa:</strong> CNIC front aur back ki saaf photos lein (roshni aam, angle
            seedha, charon corners dikhein) → Images to PDF mein dono drop karein → arrows se
            order set karein → A4 style chunein → Create PDF dabayen. File device par download
            ho jati hai, upload kahin nahi hoti. Size limit aaye to pehle Compress Image (har
            side) ya baad mein Compress PDF (poori file) se target par le aayen. Job portals,
            bank aur admissions — sab ko yehi "one PDF, front + back" chahiye hota hai.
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

        <PageSection heading="More document jobs, done privately">
          <p>
            {isGuidePublished("guides/ppsc-fpsc-photo-size-kb-guide") ? (
              <>
                Job-application files ka doosra hissa photo hai —{" "}
                <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href={guideHref(GUIDES.find((g) => g.slug === "guides/ppsc-fpsc-photo-size-kb-guide")!)}>
                  PPSC &amp; FPSC photo size aur KB limit ka guide
                </Link>{" "}
                batata hai kya target maangu.{" "}
              </>
            ) : (
              "Job application photos ke KB targets ke liye PPSC/FPSC photo guide dekhein. "
            )}
            Aur agar aap documents ko jodna, split karna ya page numbers lagana chahein to{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/tools/merge-pdf">
              Merge PDF
            </Link>
            ,{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/tools/split-pdf">
              Split PDF
            </Link>{" "}
            aur{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/tools/add-page-numbers">
              Add Page Numbers
            </Link>{" "}
            — sab free, sab browser mein. FreeSeak ka{" "}
            <Link className="font-semibold text-navy underline dark:text-secondary-foreground" href="/pdf-tools">
              PDF tools page
            </Link>{" "}
            poora collection ek jagah dikhata hai.
          </p>
        </PageSection>
      </StaticPage>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Article",
            headline: "CNIC Front and Back in One PDF — Mobile Se Free Banayen, No Upload",
            description: metadata.description,
            author: { "@type": "Organization", name: OPERATOR_NAME },
            publisher: { "@type": "Organization", name: OPERATOR_NAME },
            ...(PUBLISHED ? { datePublished: G.publishedOn } : {}),
            mainEntityOfPage: `${SITE_URL}/guides/cnic-front-back-one-pdf`,
            image: `${SITE_URL}/og-image.png`,
          }),
        }}
      />
    </>
  );
}
