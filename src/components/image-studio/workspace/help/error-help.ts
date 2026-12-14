/**
 * FreeSeak Image Studio — error-specific help routing (v1.16.02, the
 * HELP.docx specification §10.4).
 *
 * "Where practical, error messages should include a Help link." The
 * studio's error notices are plain sentences written by the store;
 * this module maps the sentences we KNOW the cause of onto their
 * troubleshooting articles, so the toast can offer "Get help" that
 * lands on the real explanation. The rule it keeps: it explains the
 * actual cause when known and never invents one for an unknown error —
 * an unmatched notice simply has no button.
 */

import type { StudioNotice } from "@/image-studio/document/document-store";

/** the article id whose explanation matches this notice, or null */
export function articleForNotice(notice: StudioNotice): string | null {
  if (notice.kind !== "error") return null;
  const t = notice.text.toLowerCase();
  if (/(memory|budget|megapixel|pixels than|larger than)/.test(t) && /(export|picture|photo|encode)/.test(t)) return "ts-export-failed";
  if (/memory|budget|ladder|spare/.test(t)) return "ts-memory";
  if (/couldn't be opened|could not be opened|not an image|blocked the canvas/.test(t)) return "ts-open-failed";
  if (/export|download|encode/.test(t)) return "ts-export-failed";
  if (/format/.test(t)) return "ts-unsupported-format";
  if (/preview couldn't|couldn't be rendered/.test(t)) return "ts-preview-stuck";
  return null;
}
