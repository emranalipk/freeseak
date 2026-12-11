/**
 * FreeSeak Image Studio — the Studio definition and tool contracts.
 *
 * v1.10.0 (Image Studio R1, Phase 1 — data foundation): the Studio layer
 * on top of the catalogue, which stays the single source of truth: no
 * second registry and no Studio-specific routing
 * (docs/architecture/tool-registration-and-routes.md, decisions R4/R5).
 * It records how each tool of the image group participates in the Studio
 * and provides the joined records the landing grid and the workspace
 * render from.
 *
 * v1.11.0 (Image Studio R2, Phase 1 — the platform layer): the contract
 * a tool component satisfies to run inside the workspace
 * (WorkspaceToolProps) is defined HERE, next to the participation
 * contracts. Adding a workspace tool is then: one contract status, one
 * entry in the workspace registry, and the standard props on the
 * component — no foundation changes (the platform suite proves it).
 *
 * Pure data and pure functions — no React, no browser interfaces — so the
 * module stays testable with plain bun scripts (the dependency rule in
 * docs/architecture/platform-and-studio-boundary.md).
 */
import { CATEGORY_LABEL, CATEGORY_SLUG, TOOLS } from "./tools";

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

/**
 * v1.11.0 — the provider contract: the props every tool component
 * accepts to run inside the Studio workspace. Deliberately structural —
 * a tool satisfies it by accepting these optional props, not by
 * importing anything; the workspace host and the tests treat it as the
 * seam between the shared session/intake and any tool body.
 */
export interface WorkspaceToolProps {
  /** the session photo — the workspace hands it in once per mount */
  sessionFile?: File | null;
  /** the tool emptied itself; the workspace returns to its intake */
  onSessionEmpty?: () => void;
  /** hosted mode: the workspace owns intake, so trim the tool's own hero */
  embedded?: boolean;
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
    status: "tool",
    studioLine: "The complete 15-file favicon pack from one picture.",
  },
];

export interface StudioTool extends StudioToolContract {
  name: string;
  short: string;
  icon: string;
  /** the catalogue tagline — shown on tool-status cards (falls back to short) */
  tagline?: string;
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
    return { ...contract, name: tool.name, short: tool.short, icon: tool.icon, tagline: tool.tagline };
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
