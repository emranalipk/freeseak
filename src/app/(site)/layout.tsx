import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { CommandPalette } from "@/components/site/command-palette";
import { ServiceWorkerRegistrar } from "@/components/site/service-worker-registrar";
import { OwnerModeBootstrap } from "@/components/site/owner-bootstrap";
import Script from "next/script";
import { CF_ANALYTICS_TOKEN, GOOGLE_TAG_ID } from "@/lib/site";

/**
 * The SITE chrome layout (v1.15.02): header, footer and the Ctrl+K
 * palette wrap every page in the (site) group — tool pages included.
 *
 * v1.16.12: the whole site lives in this group now — the studio shell
 * is retired and /image-tools is an ordinary category page, so every
 * route shares this chrome and this single tracker mount.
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
      <ServiceWorkerRegistrar />
      <OwnerModeBootstrap />

      {/* v1.16.04 (the master plan, W1): trackers live HERE, in the site
          group layout — one mount for the whole site (v1.16.12: every
          route is in the group now). The tokens stay optional
          (src/lib/site.ts); when unset, nothing renders at all. */}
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
