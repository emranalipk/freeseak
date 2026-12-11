/* Image Studio R1 Phase 1 — Studio contract verification
 * run with: bun scripts/test-studio-contracts.ts
 * Covers: contract/catalogue agreement (both directions), the single
 * workspace tool, the R5 unchanged-address rule, the dependency rule
 * (no React in studio.ts, no processing modules imported by the
 * foundation), copy sanity, version sync (Rule 6) and route dates. */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { CATEGORY_LABEL, CATEGORY_SLUG, TOOLS } from "../src/lib/tools";
import {
  IMAGE_STUDIO,
  STUDIO_TOOL_CONTRACTS,
  studioImageTools,
  studioWorkspaceTool,
  studioWorkspaceTools,
} from "../src/lib/studio";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}

/* 1 — the joined list resolves and agrees with the catalogue */
const joined = studioImageTools();
check("studio list resolves to six tools", joined.length, 6);
check("studio list ids unique", new Set(joined.map((t) => t.id)).size, 6);
const catalogueImageIds = TOOLS.filter((t) => t.category === "image").map((t) => t.id).sort();
check("contracts cover exactly the catalogue image tools", STUDIO_TOOL_CONTRACTS.map((c) => c.id).sort(), catalogueImageIds);

/* 2 — every joined record carries the catalogue fields */
check("joined records carry name/short/icon", joined.every((t) => t.name.length > 0 && t.short.length > 0 && t.icon.length > 0), true);

/* 3 — the workspace participation (R2: Enhance + Compress + Resize +
   Convert; R4 adds Crop — five providers) */
const studioStatus = joined.filter((t) => t.status === "studio");
check("five tools open in the workspace (R2+R4)", studioStatus.length, 5);
check("the workspace list contains the expansions", studioStatus.map((t) => t.id).sort(), ["compress-image", "convert-image", "crop-image", "enhance-image", "resize-image"]);
check("studioWorkspaceTool() resolves to the default", studioWorkspaceTool().id, "enhance-image");

/* 3b — the platform workspace contract (v1.11.0) */
const wsTools = studioWorkspaceTools();
check("workspace list non-empty (fail-loud helper)", wsTools.length >= 1, true);
check("default workspace tool is in the workspace list", wsTools.some((t) => t.id === IMAGE_STUDIO.workspaceToolId), true);
const studioSrc2 = readFileSync(join(root, "src/lib/studio.ts"), "utf8");
check("WorkspaceToolProps is part of the platform contract", /export interface WorkspaceToolProps \{[\s\S]*?sessionFile\?: File \| null;[\s\S]*?onSessionEmpty\?: \(\) => void;[\s\S]*?embedded\?: boolean;/.test(studioSrc2), true);
/* the workspace registry must map exactly the studio-status contracts */
const registrySrc = readFileSync(join(root, "src/components/studio/workspace-registry.tsx"), "utf8");
const registryKeys = [...registrySrc.matchAll(/"([a-z0-9-]+)":\s*workspaceTool\(/g)].map((m) => m[1]);
check("workspace registry keys == studio-status contracts", registryKeys.sort(), studioStatus.map((t) => t.id).sort());

/* 4 — the R5 rule: one label flip, unchanged address */
check("group label is now the Studio name", CATEGORY_LABEL.image, "Image Studio");
check("landing address unchanged (decision R5)", CATEGORY_SLUG.image, "image-tools");
check("IMAGE_STUDIO.name follows the catalogue label", IMAGE_STUDIO.name, "Image Studio");
check("IMAGE_STUDIO.slug follows the catalogue slug", IMAGE_STUDIO.slug, "image-tools");

/* 5 — copy sanity: every studio line is real copy, not a stub */
check("studio lines non-empty and bounded", joined.every((t) => t.studioLine.length > 10 && t.studioLine.length <= 140), true);
check("no placeholder markers in studio copy", joined.some((t) => /TODO|XXX|【|lorem/i.test(t.studioLine)), false);

/* 6 — dependency rule: studio.ts is pure (no React, no Next) */
const studioSrc = readFileSync(join(root, "src/lib/studio.ts"), "utf8");
check("studio.ts imports no react", /from\s+["']react["']/.test(studioSrc), false);
check("studio.ts imports no next module", /from\s+["']next\//.test(studioSrc), false);
check("studio.ts imports only the catalogue", /from\s+["']\.\/tools["']/.test(studioSrc), true);

/* 7 — dependency rule: the foundation never imports processing modules */
const offenders: string[] = [];
const scan = (dir: string) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) scan(p);
    else if (/\.(tsx?|mjs)$/.test(name)) {
      const src = readFileSync(p, "utf8");
      if (/from\s+["'][^"']*lib\/enhance-image["']|from\s+["'][^"']*enhance-image\/|enhance-worker\.(js|mjs)["']/.test(src)) {
        offenders.push(p.replace(root + "/", ""));
      }
    }
  }
};
scan(join(root, "src/app"));
scan(join(root, "src/components/site"));
check("no foundation file imports a processing module", offenders, []);

/* 8 — Rule 6: version sync across package.json and version.ts */
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const versionSrc = readFileSync(join(root, "src/lib/version.ts"), "utf8");
const siteVersion = versionSrc.match(/SITE_VERSION = "([^"]+)"/)?.[1];
check("package.json version matches version.ts", pkg.version, siteVersion);
check("release version is 1.13.0", pkg.version, "1.13.0");

/* 9 — route dates: the two Studio-touched routes are dated */
const datesSrc = readFileSync(join(root, "src/lib/route-dates.ts"), "utf8");
check("image-tools route dated", /"image-tools":\s*"2026-12-11"/.test(datesSrc), true);
check("enhance-image route dated", /"tools\/enhance-image":\s*"\d{4}-\d{2}-\d{2}"/.test(datesSrc), true);

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
