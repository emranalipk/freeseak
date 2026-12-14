import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { CommandPalette } from "@/components/site/command-palette";
import Script from "next/script";
import { CF_ANALYTICS_TOKEN, GOOGLE_TAG_ID } from "@/lib/site";

/**
 * The SITE chrome layout (v1.15.02): header, footer and the Ctrl+K
 * palette wrap every page in the (site) group — tool pages included.
 *
 * The Image Studio deliberately lives OUTSIDE this group (app/image-tools,
 * no chrome): it is an application frame that owns the whole viewport —
 * the tool covers the full screen on arrival, the SEO article sits BELOW
 * the app (the owner's placement rule). Its shell carries its own header.
 */

export default function SiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div id="top" className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
      <CommandPalette />

      {/* v1.16.04 (the master plan, W1): trackers live HERE, in the site
          group layout — the Image Studio route is outside this group, so
          the application frame loads zero third-party trackers. The
          tokens stay optional (src/lib/site.ts); when unset, nothing
          renders at all. */}
      {CF_ANALYTICS_TOKEN ? (
        <Script
          defer
          src="https://static.cloudflareinsights.com/beacon.min.js"
          strategy="afterInteractive"
          data-cf-beacon={JSON.stringify({ token: CF_ANALYTICS_TOKEN })}
        />
      ) : null}
      {GOOGLE_TAG_ID ? (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${GOOGLE_TAG_ID}`}
            strategy="afterInteractive"
          />
          <Script id="ga-init" strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', '${GOOGLE_TAG_ID}');
            `}
          </Script>
        </>
      ) : null}
    </div>
  );
}
