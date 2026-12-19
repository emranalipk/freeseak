/**
 * FreeSeak — regenerate the slim client search index (v1.16.04, the
 * master plan's W2 "split the 117 KB catalogue").
 *
 * usage: bun scripts/gen-search-index.ts
 * Imports the REAL catalogue and writes src/lib/search-index.ts — the
 * gate suite runs the same generation in memory and refuses drift, so
 * the slim index can never fall behind tools.ts.
 */
import { TOOLS } from "../src/lib/tools";
import { writeFileSync } from "node:fs";

const slim = TOOLS.map((t) => ({
  id: t.id,
  name: t.name,
  short: t.short,
  ...(t.tagline ? { tagline: t.tagline } : {}),
  category: t.category,
  icon: t.icon,
  keywords: t.keywords,
}));

const body = slim.map((t) => `  ${JSON.stringify(t).replace(/",/g, '",\n    ')},`).join("\n");

const file = `/**
 * FreeSeak — the slim client search index (v1.16.04, the master plan's
 * W2: "Split 117 KB catalogue: slim client search index").
 *
 * GENERATED — do not edit by hand. Regenerate with:
 *   bun scripts/gen-search-index.ts
 * The master-plan gate suite regenerates it in memory and refuses drift,
 * so this file can never fall behind the catalogue.
 *
 * What this is: the ONLY tool data the client-side search needs — id,
 * name, the search blurb, tagline, category, icon, keywords. The full
 * catalogue (intro copy, how-tos, FAQs — the weight searchers never
 * type) stays server-side, imported by server components alone.
 */

export interface SlimTool {
  id: string;
  name: string;
  short: string;
  tagline?: string;
  category: "pdf" | "image" | "calc" | "prod";
  icon: string;
  keywords: string;
}

export const SEARCH_INDEX: SlimTool[] = [
${body}
];

/** the slim half of the catalogue's getTool — enough for chips, rows
 *  and grids; the full record stays server-side */
export function getSlimTool(id: string): SlimTool | undefined {
  return SEARCH_INDEX.find((t) => t.id === id);
}
`;

writeFileSync("src/lib/search-index.ts", file);
console.log(`gen-search-index: ${slim.length} tools written to src/lib/search-index.ts`);
