/**
 * FreeSeak Image Studio — the Studio definition and tool contracts.
 *
 * v1.15.01 (the platform waves): eleven image tools in the unified
 * workspace — the V1.16–V1.20 waves (Tone, Retouch, Privacy Guard,
 * Passport, Batch) join the original six. The contract structure is
 * unchanged: catalogue + contracts + workspace registry + settings host
 * must agree, and the platform suites prove it in both directions.
 *
 * v1.10.0 (Image Studio R1, Phase 1 — data foundation): the Studio layer
 * on top of the catalogue, which stays the single source of truth: no
 * second registry and no Studio-specific routing
 * (docs/architecture/tool-registration-and-routes.md, decisions R4/R5).
 * It records how each tool of the image group participates in the Studio
 * and provides the joined records the landing grid and the workspace
 * render from.
 *
 * v1.14.0 (the foundation directive): the participation contract is the
 * whole integration — status "studio" puts the tool in the unified
 * workspace, whose tool registry (src/image-studio/registry/
 * tool-registry.ts) and settings host must agree with this list (the
 * platform suite proves the agreement). The old per-component provider
 * props are retired.
 *
 * Pure data and pure functions — no React, no browser interfaces — so the
 * module stays testable with plain bun scripts (the dependency rule in
 * docs/architecture/platform-and-studio-boundary.md).
 */
import { CATEGORY_LABEL, CATEGORY_SLUG, TOOLS } from "./tools";
import { siteToolGate, type FeatureGate } from "./feature-gates";

/** how a tool participates in the Studio in this release */
export type StudioToolStatus =
  | "studio" // opens inside the Studio workspace on the landing page
  | "tool"; // opens on its own tool page (the unchanged /tools/<id> route)

export interface StudioToolContract {
  /** catalogue id — must exist in TOOLS with category "image" */
  id: string;
  status: StudioToolStatus;
  /** one line shown under the tool name on the Studio landing grid */
  studioLine: string;
}

export const IMAGE_STUDIO = {
  id: "image" as const,
  /** the visible Studio name — the catalogue group label (one label flip) */
  name: CATEGORY_LABEL.image,
  /** the landing address — the unchanged category route (decision R5) */
  slug: CATEGORY_SLUG.image,
  /** the DEFAULT workspace tool — the first provider, opened on arrival */
  workspaceToolId: "enhance-image",
} as const;

/**
 * The participation of every image tool. "tool" entries keep their
 * standalone pages; they are still part of the Studio family on the
 * landing grid — a tool is not advertised as "coming soon" (that flag
 * was removed in v0.4 and stays gone), it simply opens where it lives
 * today. Flipping a status to "studio" is the whole contract change a
 * workspace expansion needs.
 */
export const STUDIO_TOOL_CONTRACTS: StudioToolContract[] = [
  {
    id: "enhance-image",
    status: "studio",
    studioLine:
      "Auto-tune, 4× upscale, colour and clarity — the flagship, opens in the workspace on this page.",
  },
  {
    id: "compress-image",
    status: "studio",
    studioLine: "Hit an exact target like 100 KB, with an honest result note.",
  },
  {
    id: "resize-image",
    status: "studio",
    studioLine: "Pixel-exact dimensions for portals, print and social platforms.",
  },
  {
    id: "convert-image",
    status: "studio",
    studioLine: "JPG, PNG, WebP and AVIF — HEIC in, any of them out.",
  },
  {
    id: "crop-image",
    status: "studio",
    studioLine:
      "Drag a crop box, straighten crooked scans and flip — the geometry is engine-tested, opens in the workspace below.",
  },
  {
    id: "favicon-generator",
    status: "studio",
    studioLine:
      "The complete 15-file favicon pack, generated from the current document without touching it.",
  },
  {
    id: "tone-image",
    status: "studio",
    studioLine: "Levels, gamma and a per-channel curve editor, driven by the live histogram.",
  },
  {
    id: "retouch-image",
    status: "studio",
    studioLine: "Brush away flaws — blur, sharpen, desaturate or clone, scoped to a selection.",
  },
  {
    id: "privacy-guard",
    status: "studio",
    studioLine: "See what your photo reveals, then blur, pixelate or blackout it — before export.",
  },
  {
    id: "passport-photo",
    status: "studio",
    studioLine: "Official passport sizes at 300 DPI with a ready-to-print 4 × 6 sheet.",
  },
  {
    id: "batch-image",
    status: "studio",
    studioLine: "One recipe for a whole folder of photos — sizes, formats, one zip download.",
  },
];

export interface StudioTool extends StudioToolContract {
  name: string;
  short: string;
  icon: string;
  /** the catalogue tagline — shown on tool-status cards (falls back to short) */
  tagline?: string;
  /**
   * v1.16.08 — the feature gate (src/lib/feature-gates.ts). The landing
   * grid reads it like every other entrance: a "soon" tool keeps its
   * card with a Coming-soon badge and no workspace link; "beta" opens
   * with a Beta badge.
   */
  gate: FeatureGate;
}

/**
 * The image-group catalogue records joined with their Studio contracts,
 * in catalogue order. Throws when the contracts and the catalogue drift
 * apart — a broken Studio page must fail loudly, not silently drop a tool
 * (the M0 drift class the v1.8.0 audits were built for).
 */
export function studioImageTools(): StudioTool[] {
  const contracts = new Map(STUDIO_TOOL_CONTRACTS.map((c) => [c.id, c]));
  const tools = TOOLS.filter((t) => t.category === IMAGE_STUDIO.id);
  if (contracts.size !== tools.length) {
    throw new Error(
      `studio: contract/tool mismatch — ${contracts.size} contracts for ${tools.length} image tools`,
    );
  }
  return tools.map((tool) => {
    const contract = contracts.get(tool.id);
    if (!contract) {
      throw new Error(`studio: image tool "${tool.id}" has no Studio contract`);
    }
    return { ...contract, name: tool.name, short: tool.short, icon: tool.icon, tagline: tool.tagline, gate: siteToolGate(tool.id) };
  });
}

/** the DEFAULT tool that opens inside the workspace (R1: Enhance) */
export function studioWorkspaceTool(): StudioTool {
  const tool = studioImageTools().find((t) => t.id === IMAGE_STUDIO.workspaceToolId);
  if (!tool) {
    throw new Error("studio: the workspace tool is not in the image catalogue");
  }
  return tool;
}

/**
 * v1.11.0 — the tools contracted to open inside the workspace, in
 * catalogue order. The workspace switcher and the host render from this
 * list; an empty list is a build-time error because an empty workspace
 * is not a state this page is allowed to ship.
 */
export function studioWorkspaceTools(): StudioTool[] {
  const tools = studioImageTools().filter((t) => t.status === "studio");
  if (tools.length === 0) {
    throw new Error("studio: no tool is contracted to open in the workspace");
  }
  return tools;
}
