import Link from "next/link";
import { StudioCoreProvider } from "@/image-studio/core/bridge";
import { ImageStudioWorkspace } from "@/components/image-studio/workspace/image-studio-workspace";
import { StudioBootstrap } from "./studio-bootstrap";
import { CATEGORY_SLUG } from "@/lib/tools";
import { studioImageTools } from "@/lib/studio";
import { SITE_URL } from "@/lib/site";
import { GateBadge } from "@/components/site/gate-badge";

/**
 * The Image Studio entity page (v1.15.02 — the owner's placement rule,
 * restated): THE TOOL COVERS THE FULL SCREEN. The application frame
 * owns the first viewport exactly (100dvh, its own chrome, no site
 * header/footer), and the SEO article sits BELOW it — real, crawlable
 * content, simply out of the user's vision until they scroll. Nothing
 * is hidden or cloaked: it is normal page flow after a full-height app.
 *
 * The address is unchanged (decision R5 — URLs never change). The
 * <title> leads with the phrase people actually search.
 */

const STUDIO_GUIDES = [
  {
    href: "/guides/online-photo-editor-without-upload",
    label: "How an in-browser photo editor works",
  },
  {
    href: "/guides/remove-photo-metadata-online",
    label: "Remove photo metadata (GPS, EXIF) before sharing",
  },
  {
    href: "/guides/compress-images-without-uploading",
    label: "Compress images without uploading them",
  },
];

const STUDIO_FAQS = [
  {
    q: "Is my photo really never uploaded?",
    a: "Never. The Studio is a program that runs inside your browser tab: the photo is decoded in this tab, edited in this tab and re-encoded back to a file on your own device. You can load the page, disconnect from the internet and keep working — nothing is sent anywhere, which is also why there is no sign-up and no queue.",
  },
  {
    q: "What can the Studio do with one photo?",
    a: "Eleven tools work on one document: enhance with Auto-tune, curves and levels on a live histogram, brush retouching with a clone stamp, metadata inspection and irreversible privacy redaction, crop and straighten, resize with social-platform presets, exact-target compression, format conversion, favicon packs, passport photo sheets and batch runs — every edit a reversible layer you can hide, reorder, undo or delete.",
  },
  {
    q: "What happens to the photo's metadata (GPS, camera, dates)?",
    a: "The Studio's Privacy Guard reads what your file reveals — GPS coordinates, camera make and model, timestamps — directly from its bytes, in this tab. Every export is rebuilt from pixels on your device, so EXIF, GPS and thumbnails do not survive into the download. That is architecture, not an option.",
  },
  {
    q: "Does it work on a phone?",
    a: "Yes — the studio is built mobile-first: the tool panels become slide-over sheets and the stage stays the focus. Bigger jobs simply take longer, because your phone's processor is doing the work a server would normally do.",
  },
];

export function StudioPage() {
  const tools = studioImageTools();

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "FreeSeak", item: SITE_URL },
      {
        "@type": "ListItem",
        position: 2,
        name: "Image Studio",
        item: `${SITE_URL}/${CATEGORY_SLUG.image}`,
      },
    ],
  };

  return (
    <>
      {/* ---- the application frame: the tool covers the full screen ---- */}
      <div className="flex h-[100dvh] flex-col overflow-hidden" data-testid="studio-app-frame">
        <StudioCoreProvider>
          <StudioBootstrap />
          <ImageStudioWorkspace />
        </StudioCoreProvider>
      </div>

      {/* ---- the SEO article: real, crawlable, BELOW the app — out of the
           user's vision until they scroll (the owner's placement rule) ---- */}
      <article className="mx-auto w-full max-w-[860px] px-4 py-14 sm:px-6" data-testid="studio-seo-article">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          <a href="/" className="hover:text-primary hover:underline">FreeSeak</a>
          <span className="mx-1.5" aria-hidden>/</span>
          <span className="text-primary">Image Studio</span>
        </p>
        <h1 className="mt-3 font-display text-[clamp(24px,3.4vw,32px)] font-extrabold tracking-[-0.03em] text-navy dark:text-secondary-foreground">
          The Online Photo Editor Without Uploading
        </h1>
        <p className="mt-3 text-[14.5px] leading-relaxed text-muted-foreground">
          The Image Studio is FreeSeak&apos;s free online photo editor — and the defining
          part is the second half of that sentence: <strong className="text-foreground">without
          uploading</strong>. Drop one photo and the full-screen workspace opens around it,
          where eleven tools edit it as reversible layers. Every pixel is processed by your
          own browser — load the page, cut the internet, and the studio keeps working.
        </p>

        <h2 className="mt-9 font-display text-[19px] font-extrabold text-foreground">
          The eleven tools in the Studio
        </h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {tools.map((t) => {
            /* v1.16.08 — the feature gates: a "soon" tool keeps its card
               with an honest Coming-soon badge; the card does not link
               into a workspace that cannot yet deliver the tool */
            const gated = t.gate === "soon";
            const body = (
              <>
                <span className="flex items-center justify-between gap-2">
                  <span className={`text-[13.5px] font-bold underline-offset-2 ${gated ? "text-foreground" : "text-primary group-hover:underline"}`}>
                    {t.name}
                  </span>
                  <GateBadge gate={t.gate} testId={`studio-landing-gate-${t.id}`} />
                </span>
                <span className="mt-0.5 block text-[12.5px] leading-relaxed text-muted-foreground">
                  {t.studioLine}
                </span>
              </>
            );
            return gated ? (
              <li key={t.id} className="rounded-xl border border-border bg-card px-4 py-3 opacity-80" data-gated="soon">
                {body}
              </li>
            ) : (
              <li key={t.id} className="group rounded-xl border border-border bg-card px-4 py-3">
                <Link href={`/tools/${t.id}`} className="block">
                  {body}
                </Link>
              </li>
            );
          })}
        </ul>

        <h2 className="mt-9 font-display text-[19px] font-extrabold text-foreground">
          Privacy by architecture, not by checkbox
        </h2>
        <p className="mt-2.5 text-[14px] leading-relaxed text-muted-foreground">
          Photos are the most personal files most people own — which is exactly why none of
          this ever uploads one. The decoding, the edits and the re-encode happen in your
          browser&apos;s own memory; closing the tab erases every trace. The export goes further:
          it is rebuilt from pixels on your device, so EXIF, GPS coordinates and thumbnails do
          not survive it. Want proof? Drop a photo into Privacy Guard — it reads the dossier
          your file carries, then lets you redact faces and documents irreversibly before you
          share.
        </p>

        <h2 className="mt-9 font-display text-[19px] font-extrabold text-foreground">
          Questions people ask
        </h2>
        {STUDIO_FAQS.map((f) => (
          <div key={f.q} className="mt-4">
            <h3 className="text-[13.5px] font-bold text-foreground">{f.q}</h3>
            <p className="mt-1 text-[13.5px] leading-relaxed text-muted-foreground">{f.a}</p>
          </div>
        ))}

        <h2 className="mt-9 font-display text-[19px] font-extrabold text-foreground">
          Guides
        </h2>
        <ul className="mt-3 space-y-1.5">
          {STUDIO_GUIDES.map((g) => (
            <li key={g.href}>
              <Link href={g.href} className="text-[13.5px] font-semibold text-primary underline-offset-2 hover:underline">
                {g.label}
              </Link>
            </li>
          ))}
        </ul>
      </article>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
    </>
  );
}
