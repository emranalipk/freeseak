/**
 * FreeSeak Image Studio — the tool search index (v1.16.01, the interface
 * specification §4.2).
 *
 * "The search function should search across all Image Studio tools, not
 * only the active tab." This module joins the REAL registry tools and
 * the specification's planned-but-unbuilt tools into one searchable
 * list; the left panel renders the results, and picking a result moves
 * the person straight to that tool's tab (searching "Brightness" while
 * on Transform lands in Edit, exactly as the specification describes).
 *
 * Pure data and pure functions — no React, no DOM.
 */

import { IMAGE_TOOL_DEFINITIONS, imageToolById } from "@/image-studio/registry/tool-registry";
import { PLANNED_TAB_CATEGORIES, plannedToolById, type StudioTabId } from "@/image-studio/registry/studio-tabs";

export interface ToolSearchEntry {
  id: string;
  name: string;
  tab: StudioTabId;
  /** left-panel category the tool renders under */
  category: string;
  /** true = the engine exists and the tool works today */
  available: boolean;
  /** extra words the search matches against (category, tab label) */
  keywords: string;
}

export const TOOL_SEARCH_ENTRIES: ToolSearchEntry[] = [
  ...[...IMAGE_TOOL_DEFINITIONS]
    .sort((a, b) => a.order - b.order)
    .map((t) => ({
      id: t.id,
      name: t.name,
      tab: t.tab,
      category: t.panel,
      available: true,
      keywords: `${t.panel} ${t.description}`,
    })),
  ...Object.entries(PLANNED_TAB_CATEGORIES).flatMap(([tab, cats]) =>
    (cats ?? []).flatMap((c) =>
      c.tools.map((t) => ({
        id: t.id,
        name: t.name,
        tab: tab as StudioTabId,
        category: c.category,
        available: false,
        keywords: c.category,
      })),
    ),
  ),
];

export function searchTools(query: string): ToolSearchEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const words = q.split(/\s+/);
  return TOOL_SEARCH_ENTRIES.filter((e) => {
    const haystack = `${e.name} ${e.category} ${e.keywords} ${e.tab}`.toLowerCase();
    return words.every((w) => haystack.includes(w));
  });
}

/**
 * the tab a selection belongs to — registry tools know it, planned tools
 * know it, and the two panel-shaped pseudo selections ("home", the tab's
 * own overview; "layer-properties", the Layers tab's property sheet)
 * answer for themselves.
 */
export function tabForSelection(selectedToolId: string): StudioTabId | null {
  if (selectedToolId === "home") return "home";
  if (selectedToolId === "layer-properties") return "layers";
  const tool = imageToolById(selectedToolId);
  if (tool) return tool.tab;
  const planned = plannedToolById(selectedToolId);
  if (planned) return planned.tab;
  return null;
}

/** the display name of whatever is selected (tool, pseudo panel or planned tool) */
export function selectionName(selectedToolId: string): string {
  if (selectedToolId === "home") return "Home";
  if (selectedToolId === "layer-properties") return "Layer properties";
  const tool = imageToolById(selectedToolId);
  if (tool) return tool.name;
  const planned = plannedToolById(selectedToolId);
  if (planned) return planned.tool.name;
  return "FreeSeak Image Studio";
}
