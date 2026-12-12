/* v1.15.01 (wave V1.19) — the social presets + passport engine
 * run with: bun scripts/test-social-passport.ts
 * Covers: the preset catalogue (ids unique, dims positive, lookups),
 * the passport specs' mm→px maths at 300 DPI, the 4 × 6 print-sheet
 * layout (count, margins, gaps), and the default crop frame. */
import {
  SOCIAL_PRESETS,
  SOCIAL_PRESET_GROUPS,
  presetMatches,
  socialPresetById,
} from "../src/image-studio/engines/social-presets";
import {
  PASSPORT_PRINT_DPI,
  PASSPORT_SPECS,
  computePrintSheet,
  defaultCropFrame,
  passportFileName,
  sheetFileName,
  specPixels,
} from "../src/image-studio/engines/passport-engine";

let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}

/* 1 — the social preset catalogue */
check("the catalogue holds the platform-native sizes", SOCIAL_PRESETS.length >= 15, true);
check("preset ids are unique", new Set(SOCIAL_PRESETS.map((p) => p.id)).size, SOCIAL_PRESETS.length);
check("every preset has positive dims", SOCIAL_PRESETS.every((p) => p.w >= 16 && p.h >= 16), true);
check("every group owns its presets", SOCIAL_PRESET_GROUPS.every((g) => g.presets.every((p) => p.platform === g.platform)), true);
const story = socialPresetById("ig-story");
check("the IG story preset is 1080 × 1920", story ? [story.w, story.h] : null, [1080, 1920]);
check("an unknown id resolves to undefined", socialPresetById("nope"), undefined);
check("presetMatches detects a match", presetMatches(1080, 1920, story!), true);
check("presetMatches rejects a mismatch", presetMatches(800, 600, story!), false);

/* 2 — passport specs: mm → px at 300 DPI (25.4 mm per inch) */
check("the spec catalogue covers the major jurisdictions", PASSPORT_SPECS.length >= 8, true);
check("US 2×2 in = 600 × 600 px at 300 DPI", specPixels(PASSPORT_SPECS[0]!), { w: 600, h: 600 });
const schengen = PASSPORT_SPECS.find((sp) => sp.id === "eu-35x45")!;
check("Schengen 35×45 mm = 413 × 531 px", specPixels(schengen), { w: 413, h: 531 });
check("the print DPI constant is 300", PASSPORT_PRINT_DPI, 300);
check("spec ids are unique", new Set(PASSPORT_SPECS.map((sp) => sp.id)).size, PASSPORT_SPECS.length);

/* 3 — the 4 × 6 print sheet (152.4 × 101.6 mm at 300 DPI = 1800 × 1200 px) */
const sheet = computePrintSheet({ w: 35, h: 45 });
check("the portrait sheet is 1200 × 1800 px (4 × 6 in)", [sheet.sheetW, sheet.sheetH], [1200, 1800]);
check("Schengen cells fit 2 across", sheet.cols, 2);
check("…and 3 down", sheet.rows, 3);
check("the count is the product", sheet.count, sheet.cols * sheet.rows);
check("cells clear the right margin", sheet.marginX + sheet.cols * sheet.cellW + (sheet.cols - 1) * sheet.gapX <= sheet.sheetW, true);
check("cells clear the bottom margin", sheet.marginY + sheet.rows * sheet.cellH + (sheet.rows - 1) * sheet.gapY <= sheet.sheetH, true);
const usSheet = computePrintSheet({ w: 50.8, h: 50.8 });
check("a US 2×2 sheet fits one column, two rows (safe margins)", [usSheet.cols, usSheet.rows], [1, 2]);

/* 4 — the default crop frame */
const frame = defaultCropFrame(schengen, 1200, 900);
check("a landscape image crops to the spec's aspect", Number((frame.w / frame.h).toFixed(3)), Number((413 / 531).toFixed(3)));
check("the frame spans the full height of a wider image", frame.h, 900);
check("the frame is centred", Math.round((1200 - frame.w) / 2), frame.x);
const portraitFrame = defaultCropFrame(schengen, 600, 1000);
check("a portrait image spans the full width", portraitFrame.w, 600);
const names = passportFileName("my-photo.jpg", schengen);
check("the single-photo name carries spec + px", names, "my-photo-eu-35x45-413x531.png");
check("the sheet name is separate", sheetFileName("my-photo.jpg", schengen), "my-photo-eu-35x45-print-sheet.png");

console.log(failures === 0 ? "\nALL SOCIAL + PASSPORT TESTS PASSED" : `\n${failures} SOCIAL/PASSPORT TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
