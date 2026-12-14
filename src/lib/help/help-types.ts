/**
 * FreeSeak — the Help & Guidance framework (v1.16.02, the HELP.docx
 * specification, §1.1/§2.1/§14/§16).
 *
 * "Build the Help System once, then continuously expand its content as
 * Image Studio and other Studios grow." This module is the FRAMEWORK
 * half: pure content types and pure functions, no React, no studio
 * specifics, no DOM — importable from any test. Every FreeSeak Studio
 * (Image today; PDF, Audio and Video when they exist) owns exactly one
 * CONTENT bundle built from these types; the framework never changes
 * when a studio adds an area, a tool or a tutorial.
 *
 * The framework's honesty rules (the specification's own):
 *   - every record carries an AVAILABILITY status; a planned record is
 *     never rendered as though it worked today (§11.3);
 *   - content is DATA addressed by stable ids, not by screen layout, so
 *     adding a tool never rebuilds the Help Center (§14.1);
 *   - records cross-link by id — one explanation lives in one place
 *     (§14.2);
 *   - blocks are structured (headings, paragraphs, numbered steps,
 *     lists, warnings, tips, shortcut tables and images) so a future
 *     localization pass can translate content without touching the UI
 *     (§14.3);
 *   - everything here is local data: basic help works offline and never
 *     depends on AI or cloud services (§16).
 */

/** whether the record describes something that works today */
export type HelpAvailability = "available" | "planned";

/**
 * the Help Center's category rail — the specification's §7.2 list.
 * "tools" content is DERIVED from ToolHelpRecords (one record per
 * registered tool), so the category exists without per-tool articles
 * being written twice.
 */
export type HelpCategoryId =
  | "getting-started"
  | "workspace"
  | "areas"
  | "tools"
  | "tutorials"
  | "tips"
  | "shortcuts"
  | "troubleshooting"
  | "faq"
  | "whats-new";

/** structured content blocks (the specification's §14.3) */
export type HelpBlock =
  | { kind: "p"; text: string }
  | { kind: "h"; text: string }
  | { kind: "steps"; items: string[] }
  | { kind: "list"; items: string[] }
  | { kind: "warning"; text: string }
  | { kind: "tip"; text: string }
  | { kind: "keys"; keys: [action: string, keys: string][] }
  | { kind: "image"; src: string; alt: string };

/** a Help Center article — the specification's §14.1 field list */
export interface HelpArticle {
  id: string;
  title: string;
  short: string;
  category: HelpCategoryId;
  /** the functional area (top tab) this article belongs to, if any */
  areaId?: string;
  keywords: string[];
  availability: HelpAvailability;
  /** article ids this one points at (cross-links, never duplicates) */
  related: string[];
  contentVersion: number;
  lastUpdated: string;
  blocks: HelpBlock[];
}

/**
 * the contextual Tool Help record (the specification's §6.3) — the
 * single source for BOTH the right panel's in-tool help section and the
 * Help Center's tool documentation. Two explanation depths (the
 * §9.2 beginner/advanced choice): `simple` is what a first-time editor
 * needs, `technical` explains every setting.
 */
export interface ToolHelpRecord {
  toolId: string;
  /** one-line what-it-is (shown above the fold) */
  summary: string;
  simple: {
    /** "What the tool does", in plain words */
    what: string;
    /** "How to use it" — a short numbered path */
    howToUse: string[];
  };
  technical: {
    /** the deeper explanation of the engine's behaviour */
    detailed: string;
    /** "Explanation of each setting" — name → meaning */
    settings: { name: string; meaning: string }[];
  };
  /** "Recommended usage" */
  recommended: string;
  /** "Common mistakes" */
  mistakes: string[];
  /** "Tips and best practices" */
  tips: string[];
  /** registry tool ids (resolved to names by the studio integration) */
  relatedTools: string[];
  /** tour/tutorial ids in this bundle */
  relatedTutorials: string[];
  /** "Limitations, where applicable" — honesty, never filler */
  limitations?: string;
  keywords: string[];
}

/**
 * a tour or a tutorial (the specification's §4 and §8). One runner
 * drives both: a workspace/area tour explains interface areas; a
 * tutorial walks a real task. Steps may TARGET a real interface element
 * (a stable data-testid the spotlight measures) and may FOCUS the
 * interface first (switch the active tab / select a tool) so their
 * subject is actually on screen — the guided experience the
 * specification describes in §8.3.
 */
export type TourKind = "workspace" | "area" | "tool" | "tutorial";

export interface TourStep {
  id: string;
  title: string;
  body: string;
  /** a data-testid to spotlight (measured live, so responsive layouts just work) */
  target?: string;
  /** move the interface so the step's subject is visible before it is explained:
   *  switch the active tab, select a tool, open a panel */
  focus?: { tab?: string; tool?: string; openLeft?: boolean; openRight?: boolean };
}

export interface TourRecord {
  id: string;
  kind: TourKind;
  title: string;
  short: string;
  /** the honest time estimate shown in lists */
  minutes: number;
  availability: HelpAvailability;
  keywords: string[];
  /** true when the tour can run on a generated demonstration document */
  demo?: boolean;
  steps: TourStep[];
}

/** a short explanation for a control (the specification's §5.3) */
export interface TooltipTerm {
  id: string;
  term: string;
  definition: string;
  /** the article with the full story, if one exists */
  articleId?: string;
}

/** a real keyboard shortcut (the specification's §7.7: action + keys + description) */
export interface ShortcutEntry {
  action: string;
  keys: string;
  description: string;
}

/** a tip of the day (the specification's §9.2, small and optional) */
export interface TipEntry {
  id: string;
  text: string;
}

export interface FaqEntry {
  id: string;
  question: string;
  answer: string;
}

/** a troubleshooting article (the specification's §10, practical not generic) */
export interface TroubleshootingArticle {
  id: string;
  title: string;
  /** the question as a person would ask it (searchable) */
  question: string;
  keywords: string[];
  availability: HelpAvailability;
  blocks: HelpBlock[];
}

/** a release's highlights (the specification's §7.8 What's New) */
export interface WhatsNewEntry {
  version: string;
  date: string;
  highlights: string[];
}

/**
 * one studio's entire help content. The framework is generic over this;
 * a future studio registers its own bundle and the same Help Center,
 * tooltip system, tour runner and search work unchanged.
 */
export interface StudioHelpBundle {
  studioId: string;
  studioName: string;
  articles: HelpArticle[];
  toolHelp: ToolHelpRecord[];
  tours: TourRecord[];
  tooltips: TooltipTerm[];
  shortcuts: ShortcutEntry[];
  tips: TipEntry[];
  faqs: FaqEntry[];
  troubleshooting: TroubleshootingArticle[];
  whatsNew: WhatsNewEntry[];
  /** the search index also matches these extra words (studio's own synonyms) */
  searchKeywords?: Record<string, string[]>;
}
