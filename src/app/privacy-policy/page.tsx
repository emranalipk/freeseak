import type { Metadata } from "next";
import { PageSection, StaticPage } from "@/components/site/static-page";
import { CONTACT_EMAIL, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  /* absolute: the title already carries the site + operator names */
  title: { absolute: "Privacy Policy — FreeSeak by Bluefrog" },
  description:
    "FreeSeak privacy policy: tools run in your browser, files never leave your device and there are no accounts. Read exactly what is and is not collected.",
  alternates: { canonical: "/privacy-policy" },
};

export default function PrivacyPolicyPage() {
  return (
    <StaticPage
      title="Privacy Policy"
      updated="10 December 2026"
      intro="The short version: FreeSeak tools run entirely in your browser. Your files and text are never uploaded and are never part of any statistics. We count anonymous pageviews to see which tools are popular — section 3 has the details."
    >
      <PageSection heading="1. What FreeSeak does not collect">
        <p>
          FreeSeak (freeseak.com) is operated by Bluefrog. The site has no
          accounts, no sign-up forms and no file servers. When you use a tool
          — generating a QR code, counting words, calculating a percentage or
          an age, compressing or resizing an image — the work happens on your
          device, inside your browser. The text you type and the files you
          work on are{" "}
          <strong>never transmitted to us or to any third party</strong>,
          never stored on our servers, and are gone the moment you close the
          tab.
        </p>
      </PageSection>

      <PageSection heading="2. Information stored on your device">
        <p>
          A handful of small things can be kept in your browser&apos;s local
          storage — all of them stay on your device, never leave it, and can
          be removed at any time by clearing your browser storage for
          freeseak.com. The complete list (checked against the source in the
          December 2026 review):
        </p>
        <ul className="ml-4 list-disc space-y-1.5">
          <li>
            The list of tools you used recently (<code>freeseak_recent_tools</code>),
            so the &quot;pick up where you left off&quot; row can show them.
          </li>
          <li>
            The Punjab Registry Estimator&apos;s saved details (<code>freeseak.registry.v1</code>):
            your My&nbsp;Profile fields (name, firm, phone, address — only if
            you fill them in) and an estimate history that can include the
            names and shares of buyers and sellers you typed. These exist only
            on your device because the estimator runs there; nothing is synced
            or backed up anywhere.
          </li>
          <li>
            The Enhance Image tool&apos;s slider settings (<code>freeseak.enhance.v1</code>),
            so your preferred look is remembered next time.
          </li>
          <li>
            The QR design studio&apos;s named presets and recent designs
            (<code>freeseak.qr.presets.v1</code>, <code>freeseak.qr.recent.v1</code>)
            — the QR content and colours you last designed, on this browser
            only, never uploaded.
          </li>
          <li>
            Your theme choice — light, dark or follow-the-system (<code>theme</code>),
            so the site opens the way you left it.
          </li>
        </ul>
        <p>
          No cookies are set for any of these purposes. Nothing here is read
          by, or sent to, any server.
        </p>
        <p>
          One cookie sits outside that list, and it is set by the site itself,
          not a tracker: <code>fs_home</code> remembers which homepage you
          chose if you use the &quot;Global homepage / Pakistan homepage&quot;
          buttons (FreeSeak guesses your region from your connection and that
          guess can be wrong — the buttons correct it). It stores one word —
          <code>global</code> or <code>pk</code> — for one year, contains no
          identifier, and deleting it just returns your homepage to automatic.
        </p>
      </PageSection>

      <PageSection heading="2b. Shared QR design links">
        <p>
          The QR generator&apos;s &quot;Design link copied&quot; button and the
          scanner&apos;s &quot;Open in Generator&quot; handoff encode the
          design <em>after the # sign</em> of the address (the URL fragment).
          Browsers never send the fragment to any server — not to FreeSeak&apos;s,
          not to the analytics scripts — so a shared design cannot end up in a
          server log or a pageview report. This has been the only form new
          design links are built in since v1.6.1 (10 December 2026).
        </p>
        <p>
          An honest note about links created before that fix (v1.4.0–v1.6.0):
          those carried the design as a <code>?d=</code> query value, and a
          query value <strong>does</strong> reach the server with the initial
          page request — so those old links were exposed in transit and in
          server logs at the moment the page was opened. FreeSeak cannot undo
          that initial exposure, and does not claim otherwise. What the site
          does now: the moment an old-style link opens, a snippet that runs
          before any other script (Google Analytics included) moves the value
          into the fragment and erases it from the address, so the design is
          not re-sent on any later request, reload or pageview. If you still
          have old-style links to your own designs, opening them once is
          enough to clean the address — after that, share fresh links made by
          the current button.
        </p>
      </PageSection>

      <PageSection heading="3. Website analytics">
        <p>
          To understand which tools are popular (so we can build more of what
          people actually use), the site counts pageviews with Google
          Analytics (GA4). It records which pages are opened, roughly where
          visitors are located (country/city level) and technical details
          such as browser type. GA4 sets a small cookie (<code>_ga</code>)
          that gives your browser a random ID so repeat visits can be counted
          — it never contains your name or anything you typed.
        </p>
        <p>
          What analytics never sees: the files you open in a tool, the text
          you type, the estimates you calculate or anything you produce —
          those exist only on your device (section 1). You can block these
          counts at any time: any browser setting or extension that blocks
          third-party cookies, or scripts from{" "}
          <code>googletagmanager.com</code>, stops them — or use Google&apos;s
          official opt-out:{" "}
          <a
            href="https://tools.google.com/dlpage/gaoptout"
            className="font-semibold text-primary hover:underline"
          >
            Google Analytics Opt-out Browser Add-on
          </a>
          . If we ever change this measurement system, this policy will be
          updated first.
        </p>
        <p>
          The site can also count pageviews with Cloudflare Web Analytics
          (<code>cloudflareinsights.com</code>), which the network capture
          taken in the December 2026 review confirms. It is cookieless by
          design — no cookie is set and no browser fingerprint is taken — and
          it sees the same thing Google Analytics does: which page was opened,
          never any file, text or calculation. Blocking requests to{" "}
          <code>cloudflareinsights.com</code> (or running any script blocker)
          stops it.
        </p>
      </PageSection>

      <PageSection heading="4. Advertising">
        <p>
          FreeSeak may display advertising in the future (for example, via
          Google AdSense) to cover hosting costs while keeping every tool
          free. If and when advertising is enabled:
        </p>
        <ul className="ml-4 list-disc space-y-1.5">
          <li>
            Third-party vendors, including Google, use cookies to serve ads
            based on prior visits to this and other websites.
          </li>
          <li>
            Google&apos;s use of advertising cookies (such as the DoubleClick
            DART cookie) enables it and its partners to serve ads based on
            your visits to this site and/or other sites on the internet.
          </li>
          <li>
            You can opt out of personalised advertising at{" "}
            <a
              href="https://www.google.com/settings/ads"
              className="font-semibold text-primary hover:underline"
            >
              Google Ads Settings
            </a>{" "}
            or via{" "}
            <a
              href="https://www.aboutads.info/choices/"
              className="font-semibold text-primary hover:underline"
            >
              aboutads.info/choices
            </a>
            .
          </li>
        </ul>
        <p>
          Ads will never appear inside a tool, and tool results will never be
          gated behind ads.
        </p>
      </PageSection>

      <PageSection heading="5. Hosting and server logs">
        <p>
          The website itself is served by Cloudflare. As with any web host,
          Cloudflare processes standard technical request data (such as IP
          address and browser type) to deliver pages and to protect against
          abuse. This data is governed by Cloudflare&apos;s own privacy
          policy. FreeSeak does not build user profiles from it.
        </p>
      </PageSection>

      <PageSection heading="6. Children&apos;s privacy">
        <p>
          FreeSeak is a general-audience utility website and does not knowingly
          collect personal information from children. Because we do not
          collect personal information from anyone, no such information is
          stored or shared.
        </p>
      </PageSection>

      <PageSection heading="7. Changes to this policy">
        <p>
          If this policy changes, the new version will be published on this
          page with an updated date. Material changes (for example, enabling
          advertising) will be described in plain language, as above.
        </p>
      </PageSection>

      <PageSection heading="8. Contact">
        <p>
          Questions about this policy:{" "}
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="font-semibold text-primary hover:underline"
          >
            {CONTACT_EMAIL}
          </a>
        </p>
        <p className="text-[12px]">
          {SITE_NAME} · freeseak.com
        </p>
      </PageSection>
    </StaticPage>
  );
}
