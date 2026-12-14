"use client";

/**
 * FreeSeak Image Studio — the Central Help Center (v1.16.02, the
 * HELP.docx specification §7).
 *
 * A side drawer over the workspace — never a second page, never a
 * closed document. One search box that finds everything (§13), the
 * specification's ten categories, an article reader (structured blocks
 * + related links), tool documentation derived from the tool-help
 * records, the tutorials, the searchable shortcuts, troubleshooting,
 * the FAQ, What's New — and the guidance settings (§15) in the footer,
 * including replaying the workspace tour and the welcome.
 *
 * Honesty rules: availability is always labelled (Available Now /
 * Planned — §11.3's three states, with "Not Yet Available" covered by
 * the planned articles' warnings), search defaults to available
 * content, and every entry describes the studio as it actually is.

 * This component is the studio INTEGRATION; the content comes from the
 * registered bundle, the rendering from the framework — a future studio
 * swaps the bundle and reuses everything.
 */

import { useMemo, useState } from "react";
import { ArrowLeft, BookOpen, ChevronRight, Clock, HelpCircle, Play, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useStudioDoc } from "@/image-studio/document/document-store";
import {
  articlesInCategory,
  availableOnly,
  helpArticleById,
  helpCategoryLabel,
  tourById,
  toolHelpFor,
  troubleshootingById,
  HELP_CATEGORY_ORDER,
} from "@/lib/help/help-registry";
import { searchHelp } from "@/lib/help/help-search";
import { HelpBlocks } from "@/components/help/help-blocks";
import { IMAGE_STUDIO_HELP, imageToolAreaId, imageToolIsAvailable, imageToolTitle } from "@/image-studio/help";
import type { HelpCategoryId } from "@/lib/help/help-types";

export function HelpCenter() {
  const helpOpen = useStudioDoc((s) => s.helpOpen);
  /* the drawer component mounts on every open and unmounts on every
     close, so its search field starts fresh each time — no reset effect */
  if (!helpOpen) return null;
  return <HelpCenterDrawer />;
}

function HelpCenterDrawer() {
  const helpArticleId = useStudioDoc((s) => s.helpArticleId);
  const closeHelpCenter = useStudioDoc((s) => s.closeHelpCenter);
  const openHelpCenter = useStudioDoc((s) => s.openHelpCenter);
  const startTour = useStudioDoc((s) => s.startTour);
  const selectTool = useStudioDoc((s) => s.selectTool);
  const [query, setQuery] = useState("");
  const [includePlanned, setIncludePlanned] = useState(false);

  const results = query.trim() ? searchHelp(IMAGE_STUDIO_HELP, query, { includePlanned, toolTitle: imageToolTitle }) : [];
  const article = helpArticleId ? helpArticleById(IMAGE_STUDIO_HELP, helpArticleId) : null;
  const toolRecord = helpArticleId?.startsWith("tool:") ? toolHelpFor(IMAGE_STUDIO_HELP, helpArticleId.slice(5)) : null;
  const tourRecord = helpArticleId?.startsWith("tour:") ? tourById(IMAGE_STUDIO_HELP, helpArticleId.slice(5)) : null;
  const tsRecord = helpArticleId?.startsWith("ts:") ? troubleshootingById(IMAGE_STUDIO_HELP, helpArticleId.slice(3)) : null;

  return (
    <div
      className="fixed inset-0 z-50"
      data-testid="help-center-overlay"
      role="dialog"
      aria-label="Help Center"
      onKeyDown={(e) => {
        /* Esc closes the Help Center from anywhere inside it (§12.6) */
        if (e.key === "Escape") closeHelpCenter();
      }}
    >
      {/* the scrim (phones): the document stays behind, untouched */}
      <button
        type="button"
        aria-label="Close the Help Center"
        onClick={closeHelpCenter}
        className="absolute inset-0 bg-black/40 lg:hidden"
      />
      <aside
        className="absolute inset-y-0 right-0 flex w-full max-w-[480px] flex-col border-l border-border bg-card shadow-[0_-0_60px_rgba(2,6,16,0.35)]"
        data-testid="help-center"
      >
        {/* the search bar (§7.2) */}
        <div className="flex-none border-b border-border px-4 pb-2.5 pt-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <HelpCircle className="size-4 text-primary" aria-hidden />
              <h2 className="font-serif text-[19px] font-semibold text-foreground">Help Center</h2>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={closeHelpCenter} aria-label="Close the Help Center" data-testid="help-center-close">
              <X className="size-4" aria-hidden />
            </Button>
          </div>
          <div className="relative mt-2.5">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search help — tools, settings, tutorials, problems…"
              aria-label="Search the help documentation"
              className="h-9 pl-8 text-[12.5px]"
              data-testid="help-center-search"
            />
          </div>
          <label className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
            <input
              type="checkbox"
              checked={includePlanned}
              onChange={(e) => setIncludePlanned(e.target.checked)}
              className="size-3 accent-primary"
            />
            Include planned features (clearly labelled)
          </label>
        </div>

        {/* the body: search results, one article, or the categories */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-3">
          {query.trim() ? (
            <SearchResults
              results={results}
              onArticle={(id) => openHelpCenter(id)}
              onClear={() => setQuery("")}
            />
          ) : article || toolRecord || tourRecord || tsRecord ? (
            <ArticleView
              articleId={helpArticleId!}
              onBack={() => openHelpCenter()}
              onOpenArticle={(id) => openHelpCenter(id)}
              onSelectTool={(toolId) => {
                selectTool(toolId);
              }}
              onStartTour={(tourId, demo) => startTour(tourId, demo)}
            />
          ) : (
            <CategoryRail
              onOpenArticle={(id) => openHelpCenter(id)}
              onStartTour={(tourId, demo) => startTour(tourId, demo)}
            />
          )}
        </div>

        {/* the guidance settings (§15) — guidance, never access */}
        <GuidanceSettings />
      </aside>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* the category rail                                                   */
/* ------------------------------------------------------------------ */

function CategoryRail({ onOpenArticle, onStartTour }: { onOpenArticle: (_id: string) => void; onStartTour: (_tourId: string, _demo?: boolean) => void }) {
  /* v1.16.05 fix: the selector must return a STABLE reference — the old
     inline `availableOnly(...).slice(0, 4)` built a fresh array on every
     store read, which zustand v5 treats as a changed snapshot and React
     turned into an infinite re-render (minified error #185) that crashed
     the whole page the moment the Help Center opened. */
  const showRecommended = useStudioDoc((s) => s.helpPreferences.showRecommendedTutorials);
  const recommended = useMemo(
    () => (showRecommended ? availableOnly(IMAGE_STUDIO_HELP.tours).slice(0, 4) : []),
    [showRecommended],
  );
  return (
    <nav aria-label="Help categories" className="flex flex-col gap-4" data-testid="help-categories">
      {recommended.length > 0 && (
        <section>
          <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Recommended tutorials</p>
          <ul className="mt-1.5 flex flex-col gap-1">
            {recommended.map((t) => (
              <TourRow key={t.id} tour={t} onStart={onStartTour} />
            ))}
          </ul>
        </section>
      )}
      {HELP_CATEGORY_ORDER.map((c) => (
        <CategorySection key={c.id} id={c.id} onOpenArticle={onOpenArticle} />
      ))}
    </nav>
  );
}

function CategorySection({ id, onOpenArticle }: { id: HelpCategoryId; onOpenArticle: (_id: string) => void }) {
  let entries: { key: string; title: string; short: string; planned?: boolean; onOpen: () => void; minutes?: number }[] = [];

  if (id === "tools") {
    entries = IMAGE_STUDIO_HELP.toolHelp.map((t) => ({
      key: `tool:${t.toolId}`,
      title: imageToolTitle(t.toolId),
      short: t.summary,
      planned: !imageToolIsAvailable(t.toolId),
      onOpen: () => onOpenArticle(`tool:${t.toolId}`),
    }));
  } else if (id === "tutorials") {
    entries = availableOnly(IMAGE_STUDIO_HELP.tours).map((t) => ({
      key: `tour:${t.id}`,
      title: t.title,
      short: t.short,
      minutes: t.minutes,
      onOpen: () => onOpenArticle(`tour:${t.id}`),
    }));
  } else if (id === "shortcuts") {
    return <ShortcutsSection />;
  } else if (id === "tips") {
    return <TipsSection />;
  } else if (id === "faq") {
    return <FaqSection />;
  } else if (id === "whats-new") {
    return <WhatsNewSection />;
  } else if (id === "troubleshooting") {
    entries = IMAGE_STUDIO_HELP.troubleshooting.map((t) => ({
      key: `ts:${t.id}`,
      title: t.title,
      short: t.question,
      planned: t.availability !== "available",
      onOpen: () => onOpenArticle(`ts:${t.id}`),
    }));
  } else {
    entries = articlesInCategory(IMAGE_STUDIO_HELP, id).map((a) => ({
      key: a.id,
      title: a.title,
      short: a.short,
      planned: a.availability !== "available",
      onOpen: () => onOpenArticle(a.id),
    }));
  }

  if (entries.length === 0) return null;
  return (
    <section data-testid={`help-category-${id}`}>
      <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{helpCategoryLabel(id)}</p>
      <ul className="mt-1.5 flex flex-col gap-1">
        {entries.map((e) => (
          <li key={e.key}>
            <button
              type="button"
              onClick={e.onOpen}
              className={`flex w-full items-start gap-2 rounded-[11px] border px-3 py-2 text-left transition ${
                e.planned ? "border-dashed border-border bg-muted/40 hover:border-primary/30" : "border-border bg-card hover:border-primary/40"
              }`}
            >
              <span className="min-w-0 flex-1">
                <span className={`block text-[12.5px] font-semibold ${e.planned ? "text-muted-foreground" : "text-foreground"}`}>
                  {e.title}
                  {e.planned && (
                    <span className="ml-1.5 rounded-full border border-border px-1.5 py-0.5 font-mono text-[8.5px] font-bold uppercase tracking-wide text-muted-foreground">
                      planned
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">{e.short}</span>
              </span>
              {typeof e.minutes === "number" && (
                <span className="mt-0.5 flex shrink-0 items-center gap-1 font-mono text-[9.5px] text-muted-foreground">
                  <Clock className="size-3" aria-hidden />
                  {e.minutes}m
                </span>
              )}
              <ChevronRight className="mt-1 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TourRow({ tour, onStart }: { tour: { id: string; title: string; short: string; minutes: number; demo?: boolean }; onStart: (_tourId: string, _demo?: boolean) => void }) {
  return (
    <li>
      <div className="flex items-center gap-2 rounded-[11px] border border-border bg-card px-3 py-2">
        <button type="button" onClick={() => onStart(tour.id)} className="min-w-0 flex-1 text-left">
          <span className="block text-[12.5px] font-semibold text-foreground">{tour.title}</span>
          <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
            {tour.short} · {tour.minutes} min
          </span>
        </button>
        <button
          type="button"
          onClick={() => onStart(tour.id)}
          aria-label={`Start ${tour.title}`}
          className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition hover:opacity-90"
          data-testid="help-start-tutorial"
        >
          <Play className="size-3.5" aria-hidden />
        </button>
      </div>
    </li>
  );
}

function ShortcutsSection() {
  return (
    <section data-testid="help-category-shortcuts">
      <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Keyboard Shortcuts</p>
      <div className="mt-1.5 rounded-[11px] border border-border bg-secondary/40 px-3.5 py-3">
        <dl className="flex flex-col gap-1.5">
          {IMAGE_STUDIO_HELP.shortcuts.map((s) => (
            <div key={s.action} className="flex items-baseline justify-between gap-3">
              <dt className="min-w-0">
                <span className="block text-[12.5px] font-semibold text-foreground">{s.action}</span>
                <span className="block text-[10.5px] leading-snug text-muted-foreground">{s.description}</span>
              </dt>
              <dd className="shrink-0 rounded-md border border-border bg-card px-2 py-0.5 font-mono text-[10.5px] font-bold text-foreground">
                {s.keys}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function TipsSection() {
  return (
    <section data-testid="help-category-tips">
      <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Tips and Best Practices</p>
      <ul className="mt-1.5 flex flex-col gap-1">
        {IMAGE_STUDIO_HELP.tips.map((t) => (
          <li key={t.id} className="rounded-[11px] border border-border bg-card px-3 py-2 text-[12px] leading-relaxed text-foreground/90">
            {t.text}
          </li>
        ))}
      </ul>
    </section>
  );
}

function FaqSection() {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <section data-testid="help-category-faq">
      <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Frequently Asked Questions</p>
      <ul className="mt-1.5 flex flex-col gap-1">
        {IMAGE_STUDIO_HELP.faqs.map((f) => (
          <li key={f.id} className="rounded-[11px] border border-border bg-card">
            <button
              type="button"
              onClick={() => setOpenId(openId === f.id ? null : f.id)}
              aria-expanded={openId === f.id}
              className="flex w-full items-start justify-between gap-2 px-3 py-2 text-left"
            >
              <span className="text-[12.5px] font-semibold text-foreground">{f.question}</span>
              <ChevronRight className={`mt-0.5 size-3.5 shrink-0 text-muted-foreground transition ${openId === f.id ? "rotate-90" : ""}`} aria-hidden />
            </button>
            {openId === f.id && <p className="px-3 pb-2.5 text-[12px] leading-relaxed text-muted-foreground">{f.answer}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function WhatsNewSection() {
  return (
    <section data-testid="help-category-whats-new">
      <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">What's New</p>
      <ul className="mt-1.5 flex flex-col gap-2">
        {IMAGE_STUDIO_HELP.whatsNew.map((w) => (
          <li key={w.version} className="rounded-[11px] border border-border bg-card px-3 py-2.5">
            <p className="flex items-baseline gap-2">
              <span className="font-mono text-[12px] font-bold text-primary">{w.version}</span>
              <span className="font-mono text-[10px] text-muted-foreground">{w.date}</span>
            </p>
            <ul className="mt-1 flex flex-col gap-1">
              {w.highlights.map((h, i) => (
                <li key={i} className="flex gap-2 text-[12px] leading-relaxed text-foreground/90">
                  <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary/70" aria-hidden />
                  <span className="min-w-0">{h}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* the article reader                                                  */
/* ------------------------------------------------------------------ */

function ArticleView({
  articleId,
  onBack,
  onOpenArticle,
  onSelectTool,
  onStartTour,
}: {
  articleId: string;
  onBack: () => void;
  onOpenArticle: (_id: string) => void;
  onSelectTool: (_toolId: string) => void;
  onStartTour: (_tourId: string, _demo?: boolean) => void;
}) {
  const bundle = IMAGE_STUDIO_HELP;
  const article = helpArticleById(bundle, articleId);
  const tool = articleId.startsWith("tool:") ? toolHelpFor(bundle, articleId.slice(5)) : null;
  const tour = articleId.startsWith("tour:") ? tourById(bundle, articleId.slice(5)) : null;
  const ts = articleId.startsWith("ts:") ? troubleshootingById(bundle, articleId.slice(3)) : null;
  const guidanceLevel = useStudioDoc((s) => s.guidanceLevel);
  const [showTechnical, setShowTechnical] = useState(guidanceLevel === "advanced");

  const title =
    article?.title ??
    (tool ? imageToolTitle(tool.toolId) : null) ??
    tour?.title ??
    ts?.title ??
    "Help";
  const short = article?.short ?? tool?.summary ?? tour?.short ?? ts?.question ?? "";
  const planned = article?.availability === "planned";

  const blocks = useMemo(() => {
    if (article) return article.blocks;
    if (ts) return ts.blocks;
    return [];
  }, [article, ts]);

  return (
    <article className="flex flex-col gap-3" data-testid="help-article">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1 self-start rounded-lg px-1 py-0.5 text-[11.5px] font-semibold text-muted-foreground transition hover:text-foreground"
        data-testid="help-back"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        All help
      </button>

      <div>
        {article && (
          <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-primary">{helpCategoryLabel(article.category)}</p>
        )}
        <h3 className="mt-1 font-serif text-[21px] font-semibold leading-[1.15] text-foreground">{title}</h3>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">{short}</p>
        {planned && (
          <p className="mt-2 rounded-[11px] border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11.5px] leading-relaxed text-foreground">
            This area is planned for a future update — the article describes the plan, never a working feature.
          </p>
        )}
      </div>

      <HelpBlocks blocks={blocks} />

      {/* tool documentation: derived from the tool-help record (§14.2) */}
      {tool && (
        <ToolDocSections tool={tool} showTechnical={showTechnical} onToggleTechnical={() => setShowTechnical((v) => !v)} onSelectTool={onSelectTool} onStartTour={onStartTour} />
      )}

      {/* a tutorial's card: start it (guided) or run it on the demo photo */}
      {tour && tour.availability === "available" && (
        <div className="rounded-[13px] border border-border bg-secondary px-3.5 py-3">
          <p className="text-[12.5px] leading-relaxed text-foreground">
            {tour.steps.length} steps · about {tour.minutes} minutes. In guided mode YOU press the buttons; nothing
            happens to your photo without your action.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <Button type="button" size="sm" onClick={() => onStartTour(tour.id)} data-testid="help-article-start">
              <Play className="size-3.5" aria-hidden />
              Start guided
            </Button>
            {tour.demo && (
              <Button type="button" variant="outline" size="sm" onClick={() => onStartTour(tour.id, true)} data-testid="help-article-start-demo">
                Try on a demo photo
              </Button>
            )}
          </div>
        </div>
      )}

      {/* related links — cross-links to articles, tools and troubleshooting,
          never duplicated content (§14.2) */}
      {article && article.related.length > 0 && (
        <div>
          <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Related</p>
          <ul className="mt-1.5 flex flex-col gap-1">
            {article.related
              .map((id) => {
                const a = helpArticleById(bundle, id);
                if (a) return { id, title: a.title };
                if (id.startsWith("tool:")) {
                  const record = toolHelpFor(bundle, id.slice(5));
                  if (record) return { id, title: imageToolTitle(record.toolId) };
                }
                if (id.startsWith("ts:")) {
                  const record = troubleshootingById(bundle, id.slice(3));
                  if (record) return { id, title: record.title };
                }
                return null;
              })
              .filter((r): r is { id: string; title: string } => Boolean(r))
              .map(({ id, title }) => (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => onOpenArticle(id)}
                    className="flex w-full items-center gap-2 rounded-[11px] border border-border bg-card px-3 py-2 text-left text-[12.5px] font-semibold text-foreground transition hover:border-primary/40"
                  >
                    <BookOpen className="size-3.5 shrink-0 text-primary" aria-hidden />
                    {title}
                    <ChevronRight className="ml-auto size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                </li>
              ))}
          </ul>
        </div>
      )}

      {(article || ts) && (
        <p className="mt-1 font-mono text-[9.5px] text-muted-foreground">
          Updated {article?.lastUpdated ?? "2026-12-14"} · content v{article?.contentVersion ?? 1}
        </p>
      )}
    </article>
  );
}

function ToolDocSections({
  tool,
  showTechnical,
  onToggleTechnical,
  onSelectTool,
  onStartTour,
}: {
  tool: NonNullable<ReturnType<typeof toolHelpFor>>;
  showTechnical: boolean;
  onToggleTechnical: () => void;
  onSelectTool: (_toolId: string) => void;
  onStartTour: (_tourId: string, _demo?: boolean) => void;
}) {
  const area = imageToolAreaId(tool.toolId);
  return (
    <>
      <section className="rounded-[13px] border border-border bg-secondary px-3.5 py-3">
        <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">What it does</p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-foreground/90">{tool.simple.what}</p>
        <p className="mt-2 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">How to use it</p>
        <ol className="mt-1 flex list-none flex-col gap-1.5">
          {tool.simple.howToUse.map((s, i) => (
            <li key={i} className="flex gap-2 text-[12px] leading-relaxed text-foreground/90">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-card font-mono text-[10px] font-bold text-primary" aria-hidden>
                {i + 1}
              </span>
              <span className="min-w-0">{s}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="rounded-[13px] border border-border bg-card px-3.5 py-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Every setting, explained</p>
          <button
            type="button"
            onClick={onToggleTechnical}
            aria-expanded={showTechnical}
            className="rounded-full border border-border bg-secondary px-2.5 py-1 text-[10.5px] font-semibold text-foreground/80 transition hover:border-primary/40"
          >
            {showTechnical ? "Hide technical details" : "Show technical details"}
          </button>
        </div>
        {showTechnical ? (
          <>
            <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">{tool.technical.detailed}</p>
            <dl className="mt-2 flex flex-col gap-1.5">
              {tool.technical.settings.map((s) => (
                <div key={s.name} className="rounded-[10px] border border-border bg-secondary/50 px-2.5 py-1.5">
                  <dt className="text-[11.5px] font-semibold text-foreground">{s.name}</dt>
                  <dd className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{s.meaning}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
            {tool.technical.settings.length} settings, each explained — open for the full mechanics.
          </p>
        )}
      </section>

      <section className="flex flex-col gap-2 rounded-[13px] border border-primary/30 bg-secondary px-3.5 py-3">
        <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Recommended usage</p>
        <p className="text-[12.5px] leading-relaxed text-foreground/90">{tool.recommended}</p>
        {tool.mistakes.length > 0 && (
          <>
            <p className="mt-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Common mistakes</p>
            <ul className="flex list-none flex-col gap-1">
              {tool.mistakes.map((m, i) => (
                <li key={i} className="flex gap-2 text-[12px] leading-relaxed text-foreground/90">
                  <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden />
                  <span className="min-w-0">{m}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {tool.tips.length > 0 && (
          <>
            <p className="mt-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Tips</p>
            <ul className="flex list-none flex-col gap-1">
              {tool.tips.map((m, i) => (
                <li key={i} className="flex gap-2 text-[12px] leading-relaxed text-foreground/90">
                  <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary/70" aria-hidden />
                  <span className="min-w-0">{m}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {tool.limitations && (
          <p className="rounded-[10px] border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11.5px] leading-relaxed text-foreground">
            {tool.limitations}
          </p>
        )}
      </section>

      {tool.relatedTools.length > 0 && (
        <section>
          <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Related tools</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {tool.relatedTools.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTool(id)}
                title={`Select ${imageToolTitle(id)}${area ? ` in the ${area} tab` : ""}`}
                className="rounded-full border border-border bg-card px-3 py-1.5 text-[11.5px] font-semibold text-foreground/85 transition hover:border-primary/40"
              >
                {imageToolTitle(id)}
              </button>
            ))}
          </div>
        </section>
      )}

      {tool.relatedTutorials.length > 0 && (
        <section>
          <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Related tutorials</p>
          <ul className="mt-1.5 flex flex-col gap-1">
            {tool.relatedTutorials
              .map((id) => tourById(IMAGE_STUDIO_HELP, id))
              .filter((t): t is NonNullable<typeof t> => Boolean(t))
              .map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => onStartTour(t.id)}
                    className="flex w-full items-center gap-2 rounded-[11px] border border-border bg-card px-3 py-2 text-left transition hover:border-primary/40"
                  >
                    <Play className="size-3.5 shrink-0 text-primary" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12.5px] font-semibold text-foreground">{t.title}</span>
                      <span className="block text-[11px] text-muted-foreground">{t.short} · {t.minutes} min</span>
                    </span>
                  </button>
                </li>
              ))}
          </ul>
        </section>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* search results                                                      */
/* ------------------------------------------------------------------ */

function SearchResults({
  results,
  onArticle,
  onClear,
}: {
  results: ReturnType<typeof searchHelp>;
  onArticle: (_id: string) => void;
  onClear: () => void;
}) {
  if (results.length === 0) {
    return (
      <div className="rounded-[13px] border border-dashed border-border bg-muted/40 px-3.5 py-4 text-center" data-testid="help-search-empty">
        <p className="text-[12.5px] font-semibold text-foreground">Nothing matches that yet.</p>
        <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
          Try a tool's name, a setting (“gamma”), a problem (“slow”), or a task (“brighter”). Planned features
          appear when “Include planned features” is checked, always labelled.
        </p>
        <Button type="button" variant="outline" size="sm" className="mt-2.5" onClick={onClear}>
          Clear the search
        </Button>
      </div>
    );
  }
  return (
    <ul className="flex flex-col gap-1.5" data-testid="help-search-results">
      {results.map((r) => (
        <li key={`${r.kind}:${r.id}`}>
          <button
            type="button"
            onClick={() => onArticle(r.kind === "tool" ? `tool:${r.id}` : r.kind === "tour" ? `tour:${r.id}` : r.kind === "troubleshooting" ? `ts:${r.id}` : r.id)}
            className={`flex w-full flex-col gap-0.5 rounded-[11px] border px-3 py-2 text-left transition ${
              r.availability === "planned" ? "border-dashed border-border bg-muted/40" : "border-border bg-card hover:border-primary/40"
            }`}
          >
            <span className="flex items-baseline justify-between gap-2">
              <span className={`text-[12.5px] font-semibold ${r.availability === "planned" ? "text-muted-foreground" : "text-foreground"}`}>
                {r.title}
              </span>
              <span className="shrink-0 font-mono text-[9px] uppercase tracking-wide text-muted-foreground">{r.category}</span>
            </span>
            <span className="text-[11px] leading-snug text-muted-foreground">{r.short}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* the guidance settings (§15)                                         */
/* ------------------------------------------------------------------ */

function GuidanceSettings() {
  const guidanceLevel = useStudioDoc((s) => s.guidanceLevel);
  const setGuidanceLevel = useStudioDoc((s) => s.setGuidanceLevel);
  const prefs = useStudioDoc((s) => s.helpPreferences);
  const setHelpPreference = useStudioDoc((s) => s.setHelpPreference);
  const onboarding = useStudioDoc((s) => s.onboarding);
  const startTour = useStudioDoc((s) => s.startTour);
  const setTourState = useStudioDoc((s) => s.setTourState);
  const setWelcomeOpen = useStudioDoc((s) => s.setWelcomeOpen);
  const [open, setOpen] = useState(false);

  return (
    <div className="flex-none border-t border-border bg-secondary/40 px-4 py-2.5" data-testid="help-guidance-settings">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="text-[11.5px] font-semibold text-foreground/85">
          Guidance settings — {guidanceLevel}
        </span>
        <ChevronRight className={`size-3.5 text-muted-foreground transition ${open ? "rotate-90" : ""}`} aria-hidden />
      </button>
      {open && (
        <div className="mt-2.5 flex flex-col gap-2.5">
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Explanation depth</p>
            <div className="mt-1 flex gap-1" role="radiogroup" aria-label="Guidance level">
              {(["beginner", "standard", "advanced"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={guidanceLevel === l}
                  onClick={() => setGuidanceLevel(l)}
                  className={`flex-1 rounded-[10px] border px-2 py-1.5 text-[11.5px] font-semibold capitalize transition ${
                    guidanceLevel === l ? "border-primary bg-secondary text-primary" : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">
              Wording and detail only — every tool stays available at every level.
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <ToggleRow label="Show tips of the day" checked={prefs.showTips} onChange={(v) => setHelpPreference("showTips", v)} />
            <ToggleRow label="Show recommended tutorials" checked={prefs.showRecommendedTutorials} onChange={(v) => setHelpPreference("showRecommendedTutorials", v)} />
            <ToggleRow label="Show new-feature introductions" checked={prefs.showNewFeatureIntros} onChange={(v) => setHelpPreference("showNewFeatureIntros", v)} />
            <ToggleRow label="Tooltips on interface controls" checked={prefs.tooltipsEnabled} onChange={(v) => setHelpPreference("tooltipsEnabled", v)} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const resume = onboarding.lastTourStep && !onboarding.tourDone ? onboarding.lastTourStep : null;
                startTour("tour-workspace");
                if (resume) setTourState("tour-workspace", Math.min(resume.step, 7));
              }}
            >
              <Play className="size-3.5" aria-hidden />
              {onboarding.lastTourStep && !onboarding.tourDone ? `Resume the tour (step ${onboarding.lastTourStep.step + 1})` : "Replay the workspace tour"}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setWelcomeOpen(true)}>
              Show the welcome again
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (_v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-2 text-[11.5px] font-semibold text-foreground/85">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 shrink-0 rounded-full transition ${checked ? "bg-primary" : "bg-border"}`}
      >
        <span className={`absolute top-0.5 size-4 rounded-full bg-white transition-all ${checked ? "left-[18px]" : "left-0.5"}`} aria-hidden />
      </button>
    </label>
  );
}
