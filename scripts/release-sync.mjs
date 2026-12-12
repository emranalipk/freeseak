#!/usr/bin/env node
/**
 * v1.11.0 — the release-synchronization guard (delivery sync).
 *
 * Validates the invariants that keep every delivery coherent, in plain
 * node (no bun needed, so it runs in any CI):
 *   1. the version trio agrees: package.json === src/lib/version.ts ===
 *      the newest CHANGELOG.md row (Rule 6, mechanically enforced)
 *   2. the Studio workspace registry maps exactly the studio-status
 *      contracts (source-level agreement — the CI mirror of the bun
 *      platform suite)
 *   3. the CI workflow exists at .github/workflows/ci.yml
 *   4. the engine/platform test suites are discoverable (CI globs them)
 *
 * Exit 0 = in sync. Exit 1 = drift, with every offending pair printed.
 */
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let bad = 0;
const check = (label, ok, detail = "") => {
  console.log(`${ok ? "✓" : "✗"} ${label}${ok || !detail ? "" : ` — ${detail}`}`);
  if (!ok) bad++;
};

/* 1 — the version trio (Rule 6) */
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const versionTs = readFileSync(join(root, "src/lib/version.ts"), "utf8");
const siteVersion = versionTs.match(/SITE_VERSION = "([^"]+)"/)?.[1];
check(
  "package.json version === version.ts SITE_VERSION",
  pkg.version === siteVersion,
  `${pkg.version} vs ${siteVersion}`,
);
const changelog = readFileSync(join(root, "CHANGELOG.md"), "utf8");
const newestRow = [...changelog.matchAll(/^\| (\d+\.\d+\.\d+) \|/gm)].map((m) => m[1])[0];
check(
  "CHANGELOG newest row matches the release version",
  newestRow === pkg.version,
  `newest row ${newestRow} vs package.json ${pkg.version}`,
);

/* 2 — the workspace settings host maps exactly the studio-status contracts
   (v1.14.0: the unified shell's tool-settings-host is the registry's UI half) */
const studioTs = readFileSync(join(root, "src/lib/studio.ts"), "utf8");
const contractIds = [...studioTs.matchAll(/id: "([a-z0-9-]+)",\s*\n\s*status: "studio"/g)]
  .map((m) => m[1])
  .sort();
const host = readFileSync(join(root, "src/components/image-studio/workspace/tool-settings-host.tsx"), "utf8");
const hostKeys = [...host.matchAll(/"([a-z0-9-]+)": /g)]
  .map((m) => m[1])
  .sort();
check(
  "settings host keys == studio-status contracts",
  JSON.stringify(hostKeys) === JSON.stringify(contractIds),
  `host [${hostKeys}] vs contracts [${contractIds}]`,
);

/* 3 — the CI workflow ships in the repo (not a helper txt) */
check(
  "CI workflow exists at .github/workflows/ci.yml",
  existsSync(join(root, ".github/workflows/ci.yml")),
);
check(
  "no CI helper txt remains (Rule 1)",
  !existsSync(join(root, "github-workflow-ci.yml.txt")),
);

/* 4 — the test suites CI auto-discovers actually exist */
const suites = readdirSync(join(root, "scripts")).filter((f) => /^test-.*\.ts$/.test(f));
check(
  "engine/platform test suites discoverable (>= 10)",
  suites.length >= 10,
  `found ${suites.length}: ${suites.join(", ")}`,
);

/* 5 — the layer-direction rule (v1.12.0): src/lib never imports the UI
   layer. The R3 pipeline promotion fixed the one historical violation
   (the enhance engine importing @/components/tools/image-utils); this
   is the CI-side mirror of the bun pipeline suite's scan. */
const libOffenders = [];
for (const f of readdirSync(join(root, "src/lib"))) {
  if (!/\.tsx?$/.test(f)) continue;
  const s = readFileSync(join(root, "src/lib", f), "utf8");
  if (/from\s+["']@\/components|from\s+["'](\.\.\/)+components/.test(s)) {
    libOffenders.push(`src/lib/${f}`);
  }
}
check(
  "layer direction: no src/lib module imports the UI layer",
  libOffenders.length === 0,
  libOffenders.join(", "),
);

if (bad > 0) {
  console.error(`\nrelease-sync: ${bad} drift check(s) FAILED — fix the code, do not weaken the rules`);
  process.exit(1);
}
console.log(`\nrelease-sync: all checks passed (release ${pkg.version})`);
