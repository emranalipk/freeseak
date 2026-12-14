/**
 * FreeSeak Image Studio — the top tab registry (v1.16.01, the interface
 * specification "Interface.docx": Top Tabs, Left Panel and Right Panel).
 *
 * The interface model: ONE workspace, one active image document, five
 * areas (top header, top tabs, left tool panel, central canvas, right
 * settings panel) plus a bottom status bar. The top tabs are the primary
 * navigation between FUNCTIONAL AREAS — they are not separate studios,
 * and switching a tab never creates a document, reloads the image or
 * discards a single edit.
 *
 * This file is the tab half of the tool registry: the ten recommended
 * tabs from the specification plus "Deliver" (the honest home of the
 * output/generator tools FreeSeak already ships — Compress, Convert,
 * Favicon, Passport and Batch must stay reachable, and the
 * specification's ten tabs have no group for them). METADATA ONLY: no
 * React, no DOM — importable from engines and plain bun tests alike.
 *
 * Availability honesty (the specification's own rule, §3.11): a feature
 * that needs a processing capability FreeSeak does not ship yet is
 * listed in the interface but is never presented as available. The
 * v1.16.04 (the master plan, W1): tabs whose tools are not built are
 * simply not shown — the strip renders a tab only when the tool
 * registry holds at least one real tool for it, so the planned wall is
 * gone and future tools light their tab the day they ship.
 * groups for the areas whose engines are not built yet (and the
 * not-yet-built members of the areas that exist); the left panel renders
 * them clearly disabled and the right panel explains, tool by tool.
 */

export type StudioTabId =
  | "home"
  | "edit"
  | "transform"
  | "background"
  | "retouch"
  | "filters"
  | "effects"
  | "layers"
  | "text-graphics"
  | "enhance"
  | "deliver";

export interface StudioTabDefinition {
  id: StudioTabId;
  /** short label shown in the tab strip */
  label: string;
  /** the catalogue-style icon key the icon map binds to a real component */
  icon: string;
  /** one line: what type of work this area answers for (the spec's §12) */
  description: string;
}

export const STUDIO_TABS: StudioTabDefinition[] = [
  { id: "home", label: "Home", icon: "home", description: "Document overview and quick access to common operations." },
  { id: "edit", label: "Edit", icon: "sliders", description: "Adjust the appearance, colour, tone, contrast and sharpness of the image." },
  { id: "transform", label: "Transform", icon: "frame", description: "Change the image's dimensions, orientation, proportions and geometry." },
  { id: "background", label: "Background", icon: "scissors", description: "Remove, replace, blur or modify the image's background." },
  { id: "retouch", label: "Retouch", icon: "brush", description: "Remove unwanted visual elements and improve image details." },
  { id: "filters", label: "Filters", icon: "wand", description: "Apply predefined image-processing filters with previews." },
  { id: "effects", label: "Effects", icon: "sun", description: "Add creative visual effects — lighting, texture, artistic and lens." },
  { id: "layers", label: "Layers", icon: "layers", description: "Manage the individual layers that make up the document." },
  { id: "text-graphics", label: "Text & Graphics", icon: "type", description: "Add text, shapes and design components as separate objects." },
  { id: "enhance", label: "Enhance", icon: "sparkles", description: "Improve overall image quality with automatic and manual tools." },
  { id: "deliver", label: "Deliver", icon: "package", description: "Output and deliverables — compress, convert, favicon, passport, batch." },
];

export function studioTabById(id: StudioTabId): StudioTabDefinition {
  const tab = STUDIO_TABS.find((t) => t.id === id);
  if (!tab) throw new Error(`unknown studio tab: ${id}`);
  return tab;
}
