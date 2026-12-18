/**
 * FreeSeak — the FEATURE GATES (v1.16.08, the owner's three decisions).
 *
 * The problem they answer: the doors send real traffic into the Studio,
 * and a door must never promise a thing the Studio cannot yet deliver.
 * So every Image-Studio tool carries a GATE, and every entrance in the
 * whole site reads the same truth from this one file:
 *
 *   "live"  — audited end-to-end; the door is open, traffic is welcome.
 *   "beta"  — working but rough; the door is open and the tool says so.
 *   "soon"  — not ready; every entrance shows it with a Coming-soon
 *             badge and refuses to open it — for everyone except the
 *             owner's private preview (the ?open= key below).
 *
 * The strict rule (the owner's decision): a tool is marked "live" only
 * when it does its job end-to-end with no broken flows. Every id in
 * IMAGE_TOOL_DEFINITIONS must appear in STUDIO_TOOL_GATES with an
 * explicit gate — the feature-gates suite refuses an unlisted tool, so
 * a future tool lands gated and goes live only when the audit proves
 * it. Flipping a gate is one word here, and the catalogue cards, the
 * door cards, the landing pages, the sitemap, the search index, the
 * Studio landing grid, the workspace panels and the deep-link arrival
 * all move together — because they all read this file and nothing else.
 *
 * Pure data and pure functions — no React, no browser interfaces — so
 * the bun suite can pin the whole contract with plain imports.
 */

/** the three gate states (the owner's vocabulary) */
export type FeatureGate = "live" | "beta" | "soon";

/**
 * The gate of every Image-Studio tool, by registry id. The strict
 * audit (v1.16.08): every shipped tool was verified end-to-end —
 * engines by the bun suites, the user flows by the browser audits of
 * v1.16.05–07 (selection + pixel edits, Auto Tune, Close, Move, the
 * deliver tools' existing suites) — so each one reads "live" today.
 * The map is still explicit, per the rule above: the first unproven
 * tool arrives here as "soon" (or "beta") and shows Coming soon
 * everywhere until its flip.
 */
export const STUDIO_TOOL_GATES: Record<string, FeatureGate> = {
  /* the Selection System (v1.16.05–07: real regions, actions, Move) */
  "selection-rectangle": "live",
  "selection-ellipse": "live",
  "selection-lasso": "live",
  "selection-wand": "live",
  "selection-brush": "live",
  /* the eleven catalogue tools */
  "enhance-image": "live",
  "tone-image": "live",
  "crop-image": "live",
  "retouch-image": "live",
  "privacy-guard": "live",
  "resize-image": "live",
  "compress-image": "live",
  "convert-image": "live",
  "favicon-generator": "live",
  "passport-photo": "live",
  "batch-image": "live",
};

/**
 * The gate of a catalogue/site tool. The Studio gates govern the image
 * group; every other group (PDF, calculators, productivity) ships
 * complete pages today and reads "live".
 */
export function siteToolGate(toolId: string): FeatureGate {
  return STUDIO_TOOL_GATES[toolId] ?? "live";
}

/** the gate of an in-studio tool — an id outside the map is "soon"
 *  (a tool the registry knows but the audit never passed) */
export function studioToolGate(toolId: string): FeatureGate {
  return STUDIO_TOOL_GATES[toolId] ?? "soon";
}

/**
 * Does this gate open the entrance for THIS visitor? A live gate is
 * open, a beta gate is open (the tool says "Beta"), and a soon gate is
 * open for the owner's preview only. Pure: the caller passes whether
 * the visitor holds the unlocked owner session.
 */
export function gateAllows(gate: FeatureGate, ownerUnlocked: boolean): boolean {
  if (gate === "live") return true;
  if (gate === "beta") return true;
  return ownerUnlocked;
}

/** the badge text a gate shows at the entrances (null = no badge) */
export function gateLabel(gate: FeatureGate): string | null {
  if (gate === "soon") return "Coming soon";
  if (gate === "beta") return "Beta";
  return null;
}

/* ------------------------------------------------------------------ */
/* the owner's private preview — the second decision                   */
/* ------------------------------------------------------------------ */

/**
 * The secret door. The KEY ITSELF IS NOT IN THE BUNDLE — only its
 * SHA-256 is. Visiting any Studio page with ?open=<key> (or posting
 * the key into the ?open= field on any page carrying this module's
 * client shim) unlocks the gated tools for that browser (a localStorage
 * flag — weeks, not a login). ?open=off clears it. A visitor without
 * the key sees exactly what everyone sees; a curious one who reads the
 * bundle finds a hash, not a key.
 *
 * This is honest obscurity, stated as such: it keeps an unfinished
 * tool out of the public's way, it does not resist a determined
 * reverse-engineer — for a hard stop there is Cloudflare Access, a
 * decision the owner can take later without touching this code.
 */
export const OWNER_KEY_SHA256 = "f8a0d75ed41438a7703359adae5ddb75b83b06e9921b2d0729c2b576dd25ed3f";

/** the query parameter and the localStorage flag of the private door */
export const OWNER_QUERY_PARAM = "open";
export const OWNER_STORAGE_KEY = "freeseak.owner-preview";
/** the value that clears an unlocked session (?open=off) */
export const OWNER_OFF_VALUE = "off";

/** SHA-256 of the candidate key, hex — Web Crypto in the browser and
 *  in the bun test runner alike; a non-string simply fails */
export async function isOwnerKey(candidate: unknown): Promise<boolean> {
  if (typeof candidate !== "string" || candidate.length === 0) return false;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(candidate));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return hex === OWNER_KEY_SHA256;
}

/** what the ?open= param asks for, parsed OUT of the rest of the query:
 *  "off" → clear the flag; anything else → a key attempt; null → no
 *  private-door business on this arrival */
export function ownerQueryAction(search: string): "off" | "attempt" | null {
  if (!search) return null;
  const sp = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const value = sp.get(OWNER_QUERY_PARAM);
  if (value === null) return null;
  return value.trim().toLowerCase() === OWNER_OFF_VALUE ? "off" : "attempt";
}

/** the same search with the private-door param stripped — the URL the
 *  address bar is cleaned to after the flag is handled, so the owner
 *  never copies an unlock link into a chat */
export function searchWithoutOwnerParam(search: string): string {
  if (!search) return search;
  const sp = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (!sp.has(OWNER_QUERY_PARAM)) return search;
  sp.delete(OWNER_QUERY_PARAM);
  const rest = sp.toString();
  return rest ? `?${rest}` : "";
}

/** the stored flag's meaning — a truthy value unlocks, anything else
 *  (missing, cleared, tampered) does not */
export function storedFlagUnlocks(stored: string | null): boolean {
  return stored === "1";
}
