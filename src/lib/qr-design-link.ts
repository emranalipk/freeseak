/* ============================================================================
 * QR design-link codec — one shape for "a saved QR design" everywhere.
 * ----------------------------------------------------------------------------
 * v1.5.0. The generator's design link (v1.4.0), the scanner's
 * "Open in Generator" handoff and the generator's saved presets/recents
 * all carry the same compact design record, so one encoder/decoder keeps
 * them compatible. Records are base64url-safe base64 of JSON — they ride
 * in URLs and in localStorage alike, and nothing is ever sent anywhere
 * (rule 5: the design lives in the link or in this browser only).
 *
 * v1.6.1 privacy fix: a shared design travels AFTER the # sign (the URL
 * fragment). Per RFC 3986 §3.5 a fragment is never sent to the server, so
 * the design no longer reaches any server log, the Google tag or the
 * Cloudflare beacon. Links in the old `?d=` form keep working: the root
 * layout's before-anything snippet (LEGACY_DESIGN_STRIP_SNIPPET) moves the
 * value into the fragment before any analytics script runs, and the
 * generator's mount code reads both forms and cleans up the query form.
 *
 * Not serialisable by design: uploaded logos and halftone photos are
 * binary, so a restored design keeps every colour/shape/setting and asks
 * the user to re-pick the image.
 * ========================================================================== */

export interface QrDesignFields {
  v: number;
  /** QR type (link, wifi, …) and, for link/text codes, the payload */
  m?: string;
  d?: string;
  /** error correction level, quiet zone, export size */
  e?: string;
  g?: number;
  s?: string;
  /** module style, eye frame, eye ball */
  st?: string;
  ed?: string;
  eb?: string;
  /** custom eye colours (null = follow the code colour) */
  ef?: string | null;
  ec?: string | null;
  /** fill mode + colours + gradient angle */
  fm?: string;
  fc?: string;
  ft?: string;
  fa?: number;
  /** transparent background + background colour */
  bt?: boolean;
  bl?: string;
  /** art mode + the art word (photos are not serialisable) */
  am?: string;
  aw?: string;
  /** caption under the code */
  cp?: string;
}

/** encode a design record to URL/localStorage-safe base64 */
export function encodeDesign(design: QrDesignFields): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify(design))));
}

/** decode a design record — null when broken or foreign */
export function decodeDesign(raw: string): QrDesignFields | null {
  try {
    const j = JSON.parse(decodeURIComponent(escape(atob(raw))));
    if (j && typeof j === "object" && (j as QrDesignFields).v === 1) {
      return j as QrDesignFields;
    }
    return null;
  } catch {
    return null;
  }
}

/* v1.6.1: fragment-form share links. The fragment is separated from the rest
   of the URL before a page is requested (RFC 3986 §3.5) and is read only by
   the page itself, so the design cannot reach a server, a server log or any
   analytics beacon through the address. */

export const DESIGN_FRAGMENT_PREFIX = "#d=";

/** build a share link that carries the design after the # sign */
export function buildDesignHref(path: string, design: QrDesignFields): string {
  return `${path}${DESIGN_FRAGMENT_PREFIX}${encodeDesign(design)}`;
}

/** read a design record from a search string and a hash — the fragment wins;
    `legacy` is true when the value arrived in the old `?d=` query form */
export function parseDesignAddress(search: string, hash: string): { design: QrDesignFields | null; legacy: boolean } {
  if (hash.startsWith(DESIGN_FRAGMENT_PREFIX)) {
    return { design: decodeDesign(hash.slice(DESIGN_FRAGMENT_PREFIX.length)), legacy: false };
  }
  const raw = new URLSearchParams(search).get("d");
  return { design: raw ? decodeDesign(raw) : null, legacy: raw != null };
}

/** browser form of parseDesignAddress for the current address */
export function readDesignFromAddress(): { design: QrDesignFields | null; legacy: boolean } {
  if (typeof window === "undefined") return { design: null, legacy: false };
  return parseDesignAddress(window.location.search, window.location.hash);
}

/** pure form of the legacy clean-up: given a search string and a hash, move a
    `d` query value into an empty hash and drop it from the query, keeping every
    other parameter. Returns null when there is nothing to do. */
export function moveLegacyDesignQuery(search: string, hash: string): { query: string; hash: string } | null {
  const params = new URLSearchParams(search);
  if (!params.has("d")) return null;
  const value = params.get("d") ?? "";
  params.delete("d");
  const rest = params.toString();
  const nextHash = value && !hash ? DESIGN_FRAGMENT_PREFIX + value : hash;
  return { query: rest ? `?${rest}` : "", hash: nextHash };
}

/** browser clean-up of the old `?d=` form on the current address */
export function stripDesignQuery(): void {
  if (typeof window === "undefined") return;
  const moved = moveLegacyDesignQuery(window.location.search, window.location.hash);
  if (!moved) return;
  window.history.replaceState(null, "", window.location.pathname + moved.query + moved.hash);
}

/** the before-anything snippet the root layout runs (beforeInteractive): it
    mirrors moveLegacyDesignQuery on the live address so an old-style link is
    rewritten before any analytics script can observe it. Kept as one exported
    string so the layout injects exactly what the payload test verifies. */
export const LEGACY_DESIGN_STRIP_SNIPPET = `(function () {
  try {
    var params = new URLSearchParams(location.search);
    if (!params.has('d')) return;
    var value = params.get('d') || '';
    params.delete('d');
    var rest = params.toString();
    var hash = location.hash || '';
    if (value && !hash) hash = '#d=' + value;
    history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + hash);
  } catch (e) { /* a malformed address is left untouched */ }
})();`;
