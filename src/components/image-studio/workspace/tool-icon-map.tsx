"use client";

/**
 * FreeSeak Image Studio — the navigation icon map (v1.14.0).
 *
 * Resolves a registry tool id to its lucide icon. The registry keeps
 * METADATA (the catalogue's icon key); this UI map binds the id to the
 * real component — metadata stays React-free, the icon binding stays
 * in one place.
 */

import {
  Activity,
  Brush,
  Contact,
  Crop,
  Globe,
  ImageDown,
  Package,
  Repeat,
  Scaling,
  Shield,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

const TOOL_ICONS: Record<string, LucideIcon> = {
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
