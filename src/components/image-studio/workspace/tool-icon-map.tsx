"use client";

/**
 * FreeSeak Image Studio — the navigation icon map (v1.14.0; v1.16.01 adds
 * the top-tab icons of the interface specification).
 *
 * Resolves a registry tool id (or a tab id) to its lucide icon. The
 * registries keep METADATA (the catalogue's icon key); this UI map binds
 * the id to the real component — metadata stays React-free, the icon
 * binding stays in one place.
 */

import {
  SquareDashed,
  Circle,
  Lasso,
  Wand2,
  WandSparkles,
  Paintbrush,
  Activity,
  Brush,
  Contact,
  Crop,
  Frame,
  Globe,
  Home,
  ImageDown,
  Layers,
  Package,
  Repeat,
  Scaling,
  Scissors,
  Shield,
  Sparkles,
  Sun,
  Type,
  type LucideIcon,
} from "lucide-react";

const TOOL_ICONS: Record<string, LucideIcon> = {
  "selection-rectangle": SquareDashed,
  "selection-ellipse": Circle,
  "selection-lasso": Lasso,
  "selection-wand": WandSparkles,
  "selection-brush": Paintbrush,
  "enhance-image": Sparkles,
  "tone-image": Activity,
  "crop-image": Crop,
  "retouch-image": Brush,
  "privacy-guard": Shield,
  "resize-image": Scaling,
  "compress-image": ImageDown,
  "convert-image": Repeat,
  "favicon-generator": Globe,
  "passport-photo": Contact,
  "batch-image": Package,
};

/* the top tab strip's icons (the interface specification §3.1: every
   tab has a recognizable icon and a short label) */
const TAB_ICONS: Record<string, LucideIcon> = {
  home: Home,
  edit: Activity,
  transform: Frame,
  background: Scissors,
  retouch: Brush,
  filters: Wand2,
  effects: Sun,
  layers: Layers,
  "text-graphics": Type,
  enhance: Sparkles,
  deliver: Package,
};

export function ImageToolIcon({
  toolId,
  className,
  "aria-hidden": ariaHidden,
}: {
  toolId: string;
  className?: string;
  "aria-hidden"?: boolean | "true" | "false";
}) {
  const Icon = TOOL_ICONS[toolId] ?? Sparkles;
  return <Icon className={className} aria-hidden={ariaHidden} />;
}

export function StudioTabIcon({
  tabId,
  className,
  "aria-hidden": ariaHidden,
}: {
  tabId: string;
  className?: string;
  "aria-hidden"?: boolean | "true" | "false";
}) {
  const Icon = TAB_ICONS[tabId] ?? Sparkles;
  return <Icon className={className} aria-hidden={ariaHidden} />;
}
