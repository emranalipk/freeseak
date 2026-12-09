import type { Metadata } from "next";
import Link from "next/link";
import { PageSection, StaticPage } from "@/components/site/static-page";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  /* absolute: the title already carries the site name */
  title: { absolute: "Contact FreeSeak — We Read Every Message" },
  description:
    "Reach the FreeSeak team: bug reports, tool suggestions, privacy questions and content corrections. We read every message and usually reply within a few business days.",
  alternates: { canonical: "/contact" },
};

const BUG_MAILTO = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
  "FreeSeak bug report",
)}`;
const IDEA_MAILTO = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
  "FreeSeak tool request",
)}`;
const PRIVACY_MAILTO = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
  "FreeSeak privacy question",
)}`;
const CORRECTION_MAILTO = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
  "FreeSeak content correction",
)}`;

const linkClass = "font-semibold text-primary hover:underline";

export default function ContactPage() {
  return (
    <StaticPage
      title="Contact FreeSeak"
      intro="Questions, bug reports, tool ideas — we read every message and usually reply within a few business days. The fastest way to reach us is e-mail."
    >
      <PageSection heading="Something broken?">
        <p>
          Every tool runs entirely in your browser, so a bug is almost always
          reproducible with just a few details. Write to{" "}
          <a href={BUG_MAILTO} className={linkClass}>
            {CONTACT_EMAIL}
          </a>{" "}
          and tell us: which tool, what you clicked, and which browser and
          device you were on (for example &ldquo;Chrome on Android&rdquo;).
          That is usually all we need to see it on our side too — and to fix
          it in the next update.
        </p>
      </PageSection>

      <PageSection heading="Suggest a tool">
        <p>
          Missing something?{" "}
          <a href={IDEA_MAILTO} className={linkClass}>
            Tell us the job you are trying to get done
          </a>{" "}
          — not just the tool name. The request that became the Punjab
          Registry Estimator started as one e-mail exactly like that. If the
          job can be done privately inside a browser — no uploads, no
          accounts — we will seriously consider building it.
        </p>
      </PageSection>

      <PageSection heading="Privacy questions">
        <p>
          Ask anything about what the site stores (almost nothing) or the
          anonymous page-view analytics:{" "}
          <a href={PRIVACY_MAILTO} className={linkClass}>
            {CONTACT_EMAIL}
          </a>
          . The full details, including the one cookie the analytics can set
          and how to opt out, live in the{" "}
          <Link href="/privacy-policy" className={linkClass}>
            privacy policy
          </Link>{" "}
          — §3 covers analytics specifically.
        </p>
      </PageSection>

      <PageSection heading="Spotted an outdated number?">
        <p>
          Fees, rates and rules change — the{" "}
          <Link href="/punjab-registry-costs" className={linkClass}>
            Punjab Registry Costs
          </Link>{" "}
          guide and its estimator are only as good as their latest
          verification. If a number looks wrong or a rule has changed,{" "}
          <a href={CORRECTION_MAILTO} className={linkClass}>
            send us the correction
          </a>{" "}
          with a source where possible, and the page gets updated.
        </p>
      </PageSection>

      <PageSection heading="What we cannot help with">
        <p>
          We cannot recover your files — tools process everything on your own
          device, so nothing is ever stored on a server we could look in.
          Please keep your originals safe before experimenting. And we cannot
          give legal or tax advice: the Registry Estimator produces an
          estimate from published rates, not an official valuation.
        </p>
      </PageSection>

      <p className="px-1 text-[12px] leading-relaxed text-muted-foreground">
        We only use your e-mail address to reply to you. It is never added to
        any list, shared, or used for anything else.
      </p>
    </StaticPage>
  );
}
