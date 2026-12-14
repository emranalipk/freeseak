/**
 * FreeSeak — the Help & Guidance registry (v1.16.02, the HELP.docx
 * specification §14.1/§16).
 *
 * Pure lookup and filtering over a StudioHelpBundle: resolution by id,
 * availability filtering, category grouping, and the cross-link
 * resolution the Help Center renders. No React, no DOM, no studio
 * specifics — a new studio or a new tool adds CONTENT, never code here.
 *
 * The availability contract (the specification's §11.3): "available"
 * records describe features that work in THIS release; "planned"
 * records are shown but always labelled — never presented as usable.
 * Availability lives in the content (it changes per release), not in
 * the framework.
 */

import type {
  HelpArticle,
  HelpCategoryId,
  StudioHelpBundle,
  TourRecord,
  ToolHelpRecord,
  TooltipTerm,
  TroubleshootingArticle,
} from "./help-types";

export function helpArticleById(bundle: StudioHelpBundle, id: string): HelpArticle | null {
  return bundle.articles.find((a) => a.id === id) ?? null;
}

export function toolHelpFor(bundle: StudioHelpBundle, toolId: string): ToolHelpRecord | null {
  return bundle.toolHelp.find((t) => t.toolId === toolId) ?? null;
}

export function tourById(bundle: StudioHelpBundle, id: string): TourRecord | null {
  return bundle.tours.find((t) => t.id === id) ?? null;
}

export function tooltipById(bundle: StudioHelpBundle, id: string): TooltipTerm | null {
  return bundle.tooltips.find((t) => t.id === id) ?? null;
}

export function troubleshootingById(bundle: StudioHelpBundle, id: string): TroubleshootingArticle | null {
  return bundle.troubleshooting.find((t) => t.id === id) ?? null;
}

/** only records whose feature works in this release (the default view) */
export function availableOnly<T extends { availability: "available" | "planned" }>(records: T[]): T[] {
  return records.filter((r) => r.availability === "available");
}

/** the Help Center's category rail, in the specification's §7.2 order */
export const HELP_CATEGORY_ORDER: { id: HelpCategoryId; label: string }[] = [
  { id: "getting-started", label: "Getting Started" },
  { id: "workspace", label: "Workspace Guide" },
  { id: "areas", label: "Functional Areas" },
  { id: "tools", label: "Tool Documentation" },
  { id: "tutorials", label: "Tutorials" },
  { id: "tips", label: "Tips and Best Practices" },
  { id: "shortcuts", label: "Keyboard Shortcuts" },
  { id: "troubleshooting", label: "Troubleshooting" },
  { id: "faq", label: "Frequently Asked Questions" },
  { id: "whats-new", label: "What's New" },
];

export function helpCategoryLabel(id: HelpCategoryId): string {
  return HELP_CATEGORY_ORDER.find((c) => c.id === id)?.label ?? id;
}

/** the articles of one category, available first */
export function articlesInCategory(bundle: StudioHelpBundle, category: HelpCategoryId): HelpArticle[] {
  const records = bundle.articles.filter((a) => a.category === category);
  return [...availableOnly(records), ...records.filter((r) => r.availability !== "available")];
}

/**
 * the tool-documentation list is DERIVED from the tool-help records —
 * one record per registered tool means one article-shaped entry, with
 * no second copy to keep in step (the specification's §14.2 rule).
 * `toolTitle` and `isToolAvailable` come from the studio integration,
 * because only the studio's own registry knows tool names and which
 * tools are real.
 */
export function toolDocEntries(
  bundle: StudioHelpBundle,
  resolve: { title: (_toolId: string) => string; available: (_toolId: string) => boolean; areaId?: (_toolId: string) => string | undefined },
): { toolId: string; title: string; short: string; availability: "available" | "planned"; areaId?: string }[] {
  return bundle.toolHelp.map((t) => ({
    toolId: t.toolId,
    title: resolve.title(t.toolId),
    short: t.summary,
    availability: resolve.available(t.toolId) ? "available" : "planned",
    areaId: resolve.areaId?.(t.toolId),
  }));
}
