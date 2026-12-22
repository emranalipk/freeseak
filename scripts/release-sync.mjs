#!/usr/bin/env node
/* release-sync.mjs — the release-consistency gate (v1.16.04 rebuild).
 * Reconstructed after the sandbox recycle dropped the file: the same
 * contract the release has always enforced — the version trio, the
 * changelog row, the handoff file, the help "What's New", the contracts
 * suite's expectation and the shipped security headers can never drift
 * apart. Exit 1 on any drift; fix the code, never weaken the rules. */
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(join(root, rel), "utf8");

const pkg = JSON.parse(read("package.json"));
const version = pkg.version;
let failed = 0;
const ok = (label) => console.log(`  ✓ ${label}`);
const bad = (label, detail) => {
  failed++;
  console.error(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`);
};

console.log(`release-sync: checking release ${version}`);

/* 1 — the version constant and the package agree */
const versionTs = read("src/lib/version.ts");
const siteVersion = /export const SITE_VERSION = "([^"]+)"/.exec(versionTs)?.[1];
siteVersion === version
  ? ok("site version constant matches package.json")
  : bad("site version constant matches package.json", `version.ts ${siteVersion} vs package.json ${version}`);

/* 2 — the CHANGELOG's newest row is this release */
const changelog = read("CHANGELOG.md");
const newestRow = /^\| (\d+\.\d+\.\d+) \|/m.exec(changelog)?.[1];
newestRow === version
  ? ok("CHANGELOG newest row matches the release version")
  : bad("CHANGELOG newest row matches the release version", `newest row ${newestRow} vs package.json ${version}`);

/* 3 — the master-plan suite pins this release (v1.16.12: the contracts
   suite retired with the shell; the pin now lives in the master plan) */
const masterPlan = read("scripts/test-master-plan.ts");
masterPlan.includes(`check("release version is ${version}"`)
  ? ok("the master-plan suite pins this release")
  : bad("the master-plan suite pins this release", `expected a check for ${version}`);

/* 4 — the help centre's What's New leads with this release */
const support = read("src/image-studio/help/support.ts");
const newestWhatsNew = /version: "([^"]+)",/.exec(support)?.[1];
newestWhatsNew === version
  ? ok("What's New leads with this release")
  : bad("What's New leads with this release", `newest entry ${newestWhatsNew} vs ${version}`);

/* 5 — the handoff document for this release exists */
existsSync(join(root, `HANDOFF-V${version}.md`))
  ? ok(`HANDOFF-V${version}.md exists`)
  : bad(`HANDOFF-V${version}.md exists`);

/* 6 — the shipped security headers exist and stay generated */
const headers = read("public/_headers");
headers.includes("Strict-Transport-Security: max-age=31536000") && headers.includes("Content-Security-Policy: default-src 'self'")
  ? ok("HSTS + the enforced CSP are in _headers")
  : bad("HSTS + the enforced CSP are in _headers");

/* 7 — the production site URL is set */
const siteTs = read("src/lib/site.ts");
/export const SITE_URL = "https:\/\/[^"]+"/.test(siteTs)
  ? ok("SITE_URL is the production origin")
  : bad("SITE_URL is the production origin");

/* 8 — the estimator rates carry the owner-confirmed gift-heir case */
const rates = read("src/lib/punjab-rates.ts");
rates.includes("giftHeir:") && rates.includes("plra: 3600")
  ? ok("the registry rates carry the shared gift-heir case")
  : bad("the registry rates carry the shared gift-heir case");

if (failed > 0) {
  console.error(`release-sync: ${failed} drift check(s) FAILED — fix the code, do not weaken the rules`);
  process.exit(1);
}
console.log(`release-sync: all checks passed (release ${version})`);
