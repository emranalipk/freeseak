/**
 * FreeSeak — the Help & Guidance search (v1.16.02, the HELP.docx
 * specification §13).
 *
 * One search box, one result list, everything findable: articles, tool
 * documentation, tutorials and troubleshooting, plus the FAQ. It
 * matches tool names, common language ("brighter"), technical terms
 * ("gamma"), settings names and tutorial titles — through the content's
 * own keywords, so the vocabulary grows with the content instead of
 * living in the engine.
 *
 * Defaults to AVAILABLE content only (the specification's §13.3: "the
 * search system should search only available user-facing functionality
 * by default") with an explicit opt-in for planned entries. Pure
 * functions; the UI layers the grouping.
 */

import type { StudioHelpBundle } from "./help-types";
import { helpCategoryLabel } from "./help-registry";

export type HelpSearchKind = "article" | "tool" | "tour" | "troubleshooting" | "faq";

export interface HelpSearchResult {
  kind: HelpSearchKind;
  id: string;
  title: string;
  short: string;
  category: string;
  availability: "available" | "planned";
}

/** the filler words people type that no content should need to contain */
const STOPWORDS = new Set(["how", "to", "do", "does", "did", "make", "makes", "my", "me", "i", "we", "you", "your", "the", "a", "an", "is", "are", "was", "can", "could", "should", "would", "what", "whats", "when", "where", "which", "why", "who", "it", "its", "for", "with", "and", "or", "of", "in", "on", "at", "use", "using", "get", "got", "please", "help"]);

/** every meaningful word of the query must appear in the record's haystack */
function matches(haystack: string, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter((w) => w && !STOPWORDS.has(w));
  if (words.length === 0) return false;
  const hay = haystack.toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** what the user types, normalized: strip the how-to phrases people actually use */
function normalizeQuery(query: string): string {
  return query
    .trim()
    .toLowerCase()
    .replace(/^(how (do|to|can) (i |we |you )?|what('s| is| are)?|where (is|are|do|can)|why (is|does|do|can)|can i|help (me )?(with)?|show me|tell me about)\s+/g, "")
    .replace(/\?+$/g, "")
    .trim();
}

/**
 * search the bundle. `includePlanned` adds Coming-Soon entries (the
 * Help Center's toggle); tool results need the studio's own title
 * resolver because names live in the tool registry.
 */
export function searchHelp(
  bundle: StudioHelpBundle,
  query: string,
  options: { includePlanned?: boolean; toolTitle?: (_toolId: string) => string } = {},
): HelpSearchResult[] {
  const q = normalizeQuery(query);
  if (!q) return [];
  const { includePlanned = false, toolTitle = (id: string) => id } = options;

  const results: HelpSearchResult[] = [];
  const extra = bundle.searchKeywords ?? {};
  const synonymFor = (id: string, base: string): string => {
    const add = extra[id] ?? [];
    return [base, ...add].join(" ");
  };

  for (const a of bundle.articles) {
    if (a.availability !== "available" && !includePlanned) continue;
    const body = a.blocks.map((b) => ("text" in b ? b.text : "items" in b ? b.items.join(" ") : "keys" in b ? b.keys.map((k) => k.join(" ")).join(" ") : "")).join(" ");
    if (matches(synonymFor(a.id, `${a.title} ${a.short} ${a.keywords.join(" ")} ${body}`), q)) {
      results.push({ kind: "article", id: a.id, title: a.title, short: a.short, category: helpCategoryLabel(a.category), availability: a.availability });
    }
  }

  for (const t of bundle.toolHelp) {
    const settings = t.technical.settings.map((s) => `${s.name} ${s.meaning}`).join(" ");
    if (matches(synonymFor(t.toolId, `${toolTitle(t.toolId)} ${t.summary} ${t.simple.what} ${t.technical.detailed} ${t.keywords.join(" ")} ${settings} ${t.recommended} ${t.mistakes.join(" ")} ${t.tips.join(" ")}`), q)) {
      results.push({ kind: "tool", id: t.toolId, title: toolTitle(t.toolId), short: t.summary, category: "Tool Documentation", availability: "available" });
    }
  }

  for (const tr of bundle.tours) {
    if (tr.availability !== "available" && !includePlanned) continue;
    const steps = tr.steps.map((s) => `${s.title} ${s.body}`).join(" ");
    if (matches(synonymFor(tr.id, `${tr.title} ${tr.short} ${tr.keywords.join(" ")} ${steps}`), q)) {
      results.push({ kind: "tour", id: tr.id, title: tr.title, short: tr.short, category: tr.kind === "tutorial" ? "Tutorials" : "Workspace Tour", availability: tr.availability });
    }
  }

  for (const ts of bundle.troubleshooting) {
    if (ts.availability !== "available" && !includePlanned) continue;
    const body = ts.blocks.map((b) => ("text" in b ? b.text : "items" in b ? b.items.join(" ") : "keys" in b ? b.keys.map((k) => k.join(" ")).join(" ") : "")).join(" ");
    if (matches(synonymFor(ts.id, `${ts.title} ${ts.question} ${ts.keywords.join(" ")} ${body}`), q)) {
      results.push({ kind: "troubleshooting", id: ts.id, title: ts.title, short: ts.question, category: "Troubleshooting", availability: ts.availability });
    }
  }

  for (const f of bundle.faqs) {
    if (matches(`${f.question} ${f.answer}`, q)) {
      results.push({ kind: "faq", id: f.id, title: f.question, short: f.answer.slice(0, 140), category: "FAQ", availability: "available" });
    }
  }

  return results;
}
