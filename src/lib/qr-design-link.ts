/* ============================================================================
 * QR design-link codec — one shape for "a saved QR design" everywhere.
 * ----------------------------------------------------------------------------
 * v1.5.0. The generator's shareable `?d=` link (v1.4.0), the scanner's
 * "Open in Generator" handoff and the generator's saved presets/recents
 * all carry the same compact design record, so one encoder/decoder keeps
 * them compatible. Records are base64url-safe base64 of JSON — they ride
 * in URLs and in localStorage alike, and nothing is ever sent anywhere
 * (rule 5: the design lives in the link or in this browser only).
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
