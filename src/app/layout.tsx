import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { CommandPalette } from "@/components/site/command-palette";
import { TOOLS } from "@/lib/tools";
import {
  CF_ANALYTICS_TOKEN,
  GOOGLE_TAG_ID,
  IS_PREVIEW,
  SITE_NAME,
  SITE_URL,
} from "@/lib/site";
import { LEGACY_DESIGN_STRIP_SNIPPET } from "@/lib/qr-design-link";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-jakarta",
});

export const metadata: Metadata = {
  /* v0.3: SITE_URL (freeseak.com) is the single source — see src/lib/site.ts */
  metadataBase: new URL(SITE_URL),
  title: {
    /* v1.1.0: matches the homepage's search-category title (the default
       is what pages without their own title fall back to) */
    default: "Free Online PDF & Image Tools, Calculators | FreeSeak",
    template: "%s | FreeSeak",
  },
  /* v1.9.0 (Priority 4): the tool count is computed from the catalogue —
     the hand-written "22" here was exactly the M0-audit drift class (the
     catalogue had moved on to 23). Same rule as the homepage description. */
  description: `Use ${TOOLS.length} free online tools to edit PDFs, compress images, create QR codes and calculate everyday tasks. No sign-up — files processed privately in your browser.`,
  /* v1.0.3: preview builds (workers.dev / localhost) are noindexed from the
     layout down — launch day flips SITE_MODE=production and this disappears
     (docs/LAUNCH_CHECKLIST.md). The meta-keywords tag was removed: no search
     engine has read it in years. */
  robots: IS_PREVIEW ? { index: false, follow: false } : undefined,
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
  openGraph: {
    title: "FreeSeak — Free Private Online Tools, No Uploads",
    description:
      "Free, privacy-first tools that run entirely in your browser. No files uploaded, no account needed. Built by Bluefrog.",
    siteName: SITE_NAME,
    type: "website",
    url: SITE_URL,
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "FreeSeak — free online tools that run in your browser",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "FreeSeak — Free Private Online Tools, No Uploads",
    description:
      "Free, privacy-first tools that run entirely in your browser. No files uploaded, no account needed.",
    images: ["/og-image.png"],
  },
};

export const viewport: Viewport = {
  /* media-scoped so the phone/browser chrome follows the dark theme too */
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F3F6FA" },
    { media: "(prefers-color-scheme: dark)", color: "#0E1626" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${inter.variable} ${jakarta.variable} font-sans antialiased bg-background text-foreground min-h-screen flex flex-col`}
      >
        {/* v1.6.1: a design link in the old `?d=` form (v1.4.0–v1.6.0 share
            links, landing-page presets) is rewritten after the # sign before
            ANY script runs, so no server log, the Google tag or the Cloudflare
            beacon can observe the design in the address. New share links are
            built in the fragment form by lib/qr-design-link.ts; the snippet
            mirrors moveLegacyDesignQuery there and the payload test verifies
            it. Runs on every page but acts only when a `d` value is present. */}
        <Script id="qr-design-strip" strategy="beforeInteractive">
          {LEGACY_DESIGN_STRIP_SNIPPET}
        </Script>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {/* v0.2: header, footer and the Ctrl+K palette moved here so
              they wrap EVERY page — tool pages included */}
          <div id="top" className="flex min-h-screen flex-col">
            <SiteHeader />
            <main className="flex-1">{children}</main>
            <SiteFooter />
          </div>
          <CommandPalette />
          <Toaster position="bottom-center" />
        </ThemeProvider>

        {/* v0.3: Cloudflare Web Analytics — cookieless, so it fits the
            privacy promise. Rendered only when a token is set in
            src/lib/site.ts. */}
        {CF_ANALYTICS_TOKEN ? (
          <Script
            defer
            src="https://static.cloudflareinsights.com/beacon.min.js"
            strategy="afterInteractive"
            data-cf-beacon={JSON.stringify({ token: CF_ANALYTICS_TOKEN })}
          />
        ) : null}

        {/* Launch day (Nov 2026): Google Analytics (GA4) — the Google tag
            (gtag.js). Rendered only when GOOGLE_TAG_ID is set in
            src/lib/site.ts. Counts pageviews only; files and text typed
            into tools are never part of it (privacy policy §3). */}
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
      </body>
    </html>
  );
}
