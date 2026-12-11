#!/usr/bin/env node
/**
 * v1.9.2 — Hard-coded colour audit (M0 methodology, reproducible).
 *
 * The M0 audit counted, across src/**, per file:
 *   - hex literals            /#RGB|#RGBA|#RRGGBB|#RRGGBBAA/ occurrences
 *   - colour functions        rgb()/rgba()/hsl()/hsla() occurrences
 *   - raw Tailwind palette    text-/bg-/border-… utilities that address a
 *     utilities               raw palette colour (white, black, or a numbered
 *                             shade like amber-400) instead of a semantic
 *                             token. Bare names that collide with a brand
 *                             token defined in globals.css (@theme inline,
 *                             e.g. `blue`, `mint`, `band`) count as TOKEN
 *                             usage, not raw palette.
 *
 * M0 baseline (V1.6.0, work/audit/m0/brand_audit.json):
 *   hex_literals_total = 151 across 38 files, 61 distinct values
 *
 * Section 4 of the completion instructions: not every hex is a defect.
 * Colours that ARE the content (processing-engine output, QR modules,
 * OG artwork, chart strokes) are legitimate and are classified
 * "content-colour" here by path so the remaining UI values stay visible.
 *
 * Usage: node scripts/color-audit.mjs [--json <out>]
 * Exit 0 always — this is an evidence script; the REPORT documents the
 * remaining justified values. It is not a pass/fail gate.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname, relative, extname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = join(root, "src");
const jsonOut = (() => {
  const i = process.argv.indexOf("--json");
  return i >= 0 ? process.argv[i + 1] : null;
})();

function walk(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files.push(...walk(p));
    else files.push(p);
  }
  return files;
}

/* brand token names declared via @theme inline — bare utilities named like
   these (text-mint, bg-band, text-blue) are TOKEN usage by definition */
const globals = readFileSync(join(srcDir, "app/globals.css"), "utf8");
const brandTokens = new Set(
  [...globals.matchAll(/--color-([a-z0-9-]+):/g)].map((m) => m[1]),
);

const HEX_RE = /#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{4}\b|#[0-9a-fA-F]{3}\b/g;
const FUNC_RE = /\b(?:rgba?|hsla?)\(/g;
const PALETTE_FAMILIES =
  "white|black|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const UTIL_RE = new RegExp(
  `(?:"|'|\\s|\\()((?:text|bg|border|ring|fill|stroke|decoration|divide|outline|from|to|via|placeholder|accent|caret)-)(${PALETTE_FAMILIES})(-(?:\\d{2,3}))?(\\\/\\d{1,3})?(?=$|"|'|\\s|\\)|;)`,
  "g",
);

/* colours that ARE the content: engine output, QR modules, OG artwork,
   chart strokes, favicon swatches — legitimate per section 4 */
const CONTENT_PATH = /sr-export|qr-|\/og\/|chart|favicon|logo|illustration/i;

const files = walk(srcDir).filter((p) =>
  [".tsx", ".ts", ".css"].includes(extname(p)) && !p.endsWith(".d.ts"),
);

const rows = [];
let hexTotal = 0,
  funcTotal = 0,
  utilTotal = 0,
  hexFiles = 0;
const distinct = new Set();

for (const p of files) {
  const text = readFileSync(p, "utf8");
  const rel = relative(srcDir, p);
  const hexes = [...text.matchAll(HEX_RE)].map((m) => m[0]);
  const funcs = [...text.matchAll(FUNC_RE)].map((m) => m[0]);
  const utils = [];
  for (const m of text.matchAll(UTIL_RE)) {
    const family = m[2];
    const shade = m[3] || "";
    const bare = !shade;
    /* bare family that is a brand token (text-blue → --color-blue): token */
    if (bare && brandTokens.has(family)) continue;
    utils.push(`${m[1]}${family}${shade}${m[4] || ""}`);
  }
  for (const h of hexes) distinct.add(h.toUpperCase());
  hexTotal += hexes.length;
  funcTotal += funcs.length;
  utilTotal += utils.length;
  if (hexes.length > 0) hexFiles += 1;
  if (hexes.length || funcs.length || utils.length) {
    rows.push({
      file: rel,
      hex: hexes.length,
      funcs: funcs.length,
      utils: utils.length,
      content: CONTENT_PATH.test(rel),
      utils_detail: [...new Set(utils)],
      hex_detail: [...new Set(hexes.map((h) => h.toUpperCase()))],
    });
  }
}

rows.sort((a, b) => b.hex + b.funcs + b.utils - (a.hex + a.funcs + a.utils));

const uiRows = rows.filter((r) => !r.content);
const uiHex = uiRows.reduce((s, r) => s + r.hex, 0);
const uiUtils = uiRows.reduce((s, r) => s + r.utils, 0);

console.log("colour-audit: hard-coded colour occurrences in src/ (M0 methodology)");
console.log(
  `  hex literals:        ${hexTotal} across ${hexFiles} files (${distinct.size} distinct)   [M0 baseline: 151 across 38 files, 61 distinct]`,
);
console.log(`  colour functions:    ${funcTotal}`);
console.log(`  raw palette utils:   ${utilTotal}   [M0 baseline: 99 occurrences, 30 distinct]`);
console.log(
  `  content-colour files (engine/QR/OG/chart — justified): ${rows.filter((r) => r.content).length} file(s), ${rows.filter((r) => r.content).reduce((s, r) => s + r.hex + r.funcs, 0)} literal(s)`,
);
console.log(`  UI hex literals outside content files: ${uiHex}; raw palette utilities outside content files: ${uiUtils}`);
console.log("");
for (const r of rows) {
  const tag = r.content ? "  [content-colour]" : "";
  console.log(
    `  ${r.file.padEnd(56)} hex=${String(r.hex).padStart(3)} func=${String(r.funcs).padStart(3)} util=${String(r.utils).padStart(3)}${tag}`,
  );
  if (r.utils_detail.length)
    console.log(`      utils: ${r.utils_detail.join(", ")}`);
}

if (jsonOut) {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(
    jsonOut,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        totals: {
          hex_literals_total: hexTotal,
          colour_functions_total: funcTotal,
          raw_palette_utilities_total: utilTotal,
          files_with_hex: hexFiles,
          distinct_hex_count: distinct.size,
          ui_hex_outside_content_files: uiHex,
        },
        m0_baseline: { hex_literals_total: 151, files_with_hex: 38, distinct_hex_count: 61 },
        files: rows,
      },
      null,
      2,
    ),
  );
  console.log(`\njson written to ${jsonOut}`);
}
