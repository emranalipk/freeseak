/**
 * FreeSeak Image Studio — the help CONTENT bundle (v1.16.02).
 *
 * Everything above assembles into ONE StudioHelpBundle — the studio's
 * entire registration with the studio-agnostic Help framework
 * (src/lib/help). This file is the ONLY place the studio's help
 * touches the framework: a future studio (PDF, Audio, Video) writes
 * its own content modules and its own one of these, and the Help
 * Center, tooltips, tour runner and search work unchanged.
 *
 * GROWING THE SYSTEM (the specification's §11/§14): a new tool adds a
 * ToolHelpRecord + a registry entry; a new functional area adds an
 * area article + its records' availability flips to "available" when
 * the engine ships; a new tutorial is one TourRecord. Nothing else
 * changes — the Help Center derives its categories from this data.
 *
 * The `searchKeywords` map adds the common-language layer (§13.3):
 * people search "brighter", the content says "brightness" — the map
 * bridges without polluting the articles.
 */

import type { StudioHelpBundle } from "@/lib/help/help-types";
import { WORKSPACE_ARTICLES, GETTING_STARTED_ARTICLES, AREA_ARTICLES } from "./articles";
import { IMAGE_STUDIO_TOOL_HELP } from "./tool-help";
import { growToolHelp } from "./grow";
import { IMAGE_STUDIO_TOURS } from "./tours";
import {
  IMAGE_STUDIO_TOOLTIPS,
  IMAGE_STUDIO_SHORTCUTS,
  IMAGE_STUDIO_TIPS,
  IMAGE_STUDIO_FAQS,
  IMAGE_STUDIO_TROUBLESHOOTING,
  IMAGE_STUDIO_WHATS_NEW,
} from "./support";
import { imageToolById } from "@/image-studio/registry/tool-registry";

export const IMAGE_STUDIO_HELP: StudioHelpBundle = {
  studioId: "image-studio",
  studioName: "FreeSeak Image Studio",
  articles: [...GETTING_STARTED_ARTICLES, ...WORKSPACE_ARTICLES, ...AREA_ARTICLES],
  /* v1.16.05: the growing help — every registry tool gets a record;
     hand-written ones stay, the rest grow from the definitions */
  toolHelp: growToolHelp(IMAGE_STUDIO_TOOL_HELP),
  tours: IMAGE_STUDIO_TOURS,
  tooltips: IMAGE_STUDIO_TOOLTIPS,
  shortcuts: IMAGE_STUDIO_SHORTCUTS,
  tips: IMAGE_STUDIO_TIPS,
  faqs: IMAGE_STUDIO_FAQS,
  troubleshooting: IMAGE_STUDIO_TROUBLESHOOTING,
  whatsNew: IMAGE_STUDIO_WHATS_NEW,
  searchKeywords: {
    /* common language → the articles and records people mean (§13.2) */
    "gs-first-edit": ["brighter", "darker", "better", "improve", "edit my photo", "how do i use"],
    "tut-dark-photo": ["brighter", "too dark", "lighten", "underexposed", "make image brighter"],
    "tone-image": ["brighter", "exposure", "histogram", "tonemap", "levels", "tone curve"],
    "enhance-image": ["brighter", "improve", "auto", "fix", "enhance quality", "noise", "grainy"],
    "gs-save-export": ["transparent image", "transparent background", "alpha"],
    "ws-export": ["transparent image", "transparent background", "alpha", "download"],
    "convert-image": ["transparent image", "transparent background", "alpha", "png", "save png", "save as png", "save transparent"],
    "compress-image": ["smaller file", "smaller", "file size", "kb", "mb", "reduce size", "compress for web", "20kb", "50kb", "100kb", "signature", "form upload", "online form"],
    "privacy-guard": ["location", "gps", "face", "hide face", "remove person", "blurr face", "personal information", "plate", "licence plate"],
    "retouch-image": ["remove person", "remove object", "remove", "stranger", "blemish", "pimple", "scratch", "heal"],
    "resize-image": ["smaller", "bigger", "larger", "instagram size", "post size", "dimensions", "pixels"],
    "favicon-generator": ["website icon", "browser icon", "tab icon", "ico"],
    "passport-photo": ["passport size", "visa photo", "id photo", "application photo", "dgip", "nadra", "350 467", "fpsc", "ppsc", "nts", "form photo", "pk passport", "pakistan photo"],
    "gs-doors": ["dgip", "nadra", "350 467", "20kb", "50kb", "100kb", "fpsc", "ppsc", "nts", "cnic", "daraz", "heic", "job", "job link", "preset link", "form photo", "signature"],
    "batch-image": ["many files", "all at once", "bulk", "multiple", "folder of images", "zip"],
    "selection-rectangle": ["select area", "selection", "marquee", "select part", "select region"],
    "selection-ellipse": ["select circle", "select face", "oval selection", "elliptical"],
    "selection-lasso": ["select by hand", "draw selection", "freehand select", "lasso"],
    "selection-wand": ["select colour", "select background", "magic wand", "similar pixels", "click select"],
    "selection-brush": ["paint selection", "select by brush", "refine selection", "brush select"],
    "ts-memory": ["memory", "ram", "crash", "slow", "degraded"],
    "ws-undo-redo": ["go back", "revert", "undo"],
    "area-background": ["remove background", "background remover", "cut out", "transparent"],
    "area-filters": ["filter", "vintage", "look", "preset look"],
  },
};

/* ---- the studio integration seam ------------------------------------
 * Only the studio's own registries know tool names and availability;
 * these resolvers are handed to the framework's helpers and the UI. */

export function imageToolTitle(toolId: string): string {
  return imageToolById(toolId)?.name ?? toolId;
}

export function imageToolIsAvailable(toolId: string): boolean {
  return Boolean(imageToolById(toolId));
}

export function imageToolAreaId(toolId: string): string | undefined {
  return imageToolById(toolId)?.tab;
}
