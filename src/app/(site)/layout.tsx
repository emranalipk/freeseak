import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { CommandPalette } from "@/components/site/command-palette";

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
    </div>
  );
}
