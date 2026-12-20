/**
 * v0.3: shared shell for the static pages (About, Privacy Policy,
 * Terms, Disclaimer) — same card language as the rest of the site.
 *
 * v1.8.0 (M3) — restyled to the M1 system: an optional visible
 * breadcrumb above the H1 (matching the pages' BreadcrumbList schema),
 * a calmer title block with the updated-line as a chip, and every
 * section's running text wrapped in `prose-links`, whose rule in
 * globals.css gives links inside paragraphs a persistent underline —
 * the accessibility engine's link-in-text-block finding is that a link
 * distinguished only by colour is not enough (this is where the
 * /productivity-tools finding came from; the fix applies site-wide).
 */

export function StaticPage({
  title,
  updated,
  intro,
  breadcrumb,
  children,
}: {
  title: string;
  updated?: string;
  intro?: React.ReactNode;
  breadcrumb?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-[760px] px-4 py-8 sm:px-6 sm:py-10">
      {breadcrumb && (
        <nav aria-label="Breadcrumb" className="mb-4">
          <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            <a href="/" className="hover:text-primary hover:underline">
              FreeSeak
            </a>
            <span className="mx-1.5" aria-hidden="true">
              /
            </span>
            <span className="text-primary">{breadcrumb}</span>
          </p>
        </nav>
      )}
      <h1 className="font-display text-[clamp(28px,4vw,36px)] font-extrabold tracking-[-0.03em] text-navy dark:text-secondary-foreground">
        {title}
      </h1>
      {updated && (
        <p className="mt-2.5 inline-block rounded-full border border-border bg-card px-3 py-1 font-mono text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
          Last updated: {updated}
        </p>
      )}
      {intro && (
        <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
          {intro}
        </p>
      )}
      <div className="mt-7 flex flex-col gap-4">{children}</div>
    </div>
  );
}

export function PageSection({
  heading,
  children,
}: {
  heading: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
      <h2 className="font-display text-[15px] font-bold text-foreground">
        {heading}
      </h2>
      <div className="prose-links mt-2.5 flex flex-col gap-2.5 text-[13.5px] leading-relaxed text-muted-foreground">
        {children}
      </div>
    </section>
  );
}
