/* FreeSeak v1.16.03 — the Doors system suite
 * run with: bun scripts/test-doors-registry.ts
 * Covers: the Doors plan's §5 (the registry's own rules), §6 (the
 * deep-link contract), §8 (the growth rules) and §9 (the door
 * definition-of-done) — everything the CI is asked to check, plus the
 * behavioural contract on the real store. */
import { DOORS, liveDoors, landingDoors, doorById, doorsForAudience, doorsForTool, doorHref, doorQueryFromSearch, GUIDE_DOORS } from "../src/lib/doors";
import { JOB_PRESETS, jobPresetById, jobPresetsForTool, presetsDeclaringParam } from "../src/image-studio/registry/job-presets";
import { imageToolById } from "../src/image-studio/registry/tool-registry";
import { PASSPORT_SPECS } from "../src/image-studio/engines/passport-engine";
import { TOOLS } from "../src/lib/tools";
import { useStudioDoc } from "../src/image-studio/document/document-store";
import { applyDoor, applyJobToStudio, arriveFromLocation } from "../src/image-studio/doors/apply-door";

let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}
const TODAY = new Date("2026-12-14T00:00:00Z").getTime();

/* 1 — the registry's own shape (§5) */
check("door ids are unique", new Set(DOORS.map((d) => d.id)).size, DOORS.length);
check("door titles are unique (one job, one promise)", new Set(DOORS.map((d) => d.title)).size, DOORS.length);
check("every field the §5 anatomy requires is present", DOORS.every((d) => d.id && d.studio && d.tool && d.type && d.title && d.short && d.audience && d.language.length > 0 && d.status && Array.isArray(d.related)), true);
check("statuses, audiences, languages and types are from the plan's vocabulary", DOORS.every((d) => ["live", "draft", "retired"].includes(d.status) && ["pk", "global"].includes(d.audience) && d.language.every((l) => ["en", "ur"].includes(l)) && ["card", "link", "landing"].includes(d.type)), true);
check("the wave-1 thirteen earned landing pages (the plan's own demand research + the enhance wave)", liveDoors().filter((d) => d.type === "landing").map((d) => d.id), ["enhance-photo", "sharpen-blurry-photo", "fix-dark-photo", "document-photo-enhance", "daraz-product-photo-enhance", "dgip-passport-photo", "ppsc-form-photo", "fpsc-photo", "compress-to-kb", "heic-to-jpg", "daraz-product-image", "hide-cnic", "pdf-cnic-front-back"]);
check("slugs are unique and well-formed", [new Set(DOORS.filter((d) => d.slug).map((d) => d.slug)).size, DOORS.filter((d) => d.slug).every((d) => /^[a-z0-9-]+$/.test(d.slug!))], [DOORS.filter((d) => d.slug).length, true]);
check("every landing door carries its full §3 anatomy (mistakes, 3 steps, FAQs)", landingDoors().every((d) => (d.landing?.mistakes.length ?? 0) >= 2 && (d.landing?.howto.length ?? 0) === 3 && (d.landing?.faqs.length ?? 0) >= 2), true);
check("the wave-3 long-tails are registered as DRAFT — they generate nothing until Search Console proves them", ["army-photo", "navy-photo", "asf-photo", "nts-photo"].every((id) => doorById(id)?.status === "draft"), true);
check("retired doors generate nothing: the audience filters are live-only", DOORS.filter((d) => d.status !== "live").every((d) => !liveDoors().includes(d)), true);

/* 2 — no door without a working tool (§8.1) */
check("every image door's tool is a REAL studio tool (never planned)", DOORS.filter((d) => d.studio === "image").every((d) => imageToolById(d.tool) !== null), true);
check("every non-image door's tool is in the live site catalogue", DOORS.filter((d) => d.studio !== "image").every((d) => TOOLS.some((t) => t.id === d.tool)), true);
check("the guide→door map resolves to live doors", Object.values(GUIDE_DOORS).every((ids) => ids.every((id) => doorById(id)?.status === "live")), true);
check("the researched catalogue's live image doors (the waves + the enhance wave)", liveDoors().filter((d) => d.studio === "image").length, 26);
check("Roman Urdu rides the Pakistan doors (title + 3 steps)", liveDoors().filter((d) => d.audience === "pk" && d.romanUrdu).every((d) => d.romanUrdu!.steps.length === 3 && d.romanUrdu!.title.length > 5), true);
check("the PK landing doors carry their Roman Urdu line", liveDoors().filter((d) => d.type === "landing" && d.audience === "pk").every((d) => d.romanUrdu !== undefined), true);
check("the PDF application doors (the plan's §7.2 + the researched D set + the v1.16.12 JPG-to-PDF target door)", liveDoors().filter((d) => d.studio === "pdf").map((d) => d.id), ["jpg-to-pdf-under-300kb", "pdf-cnic-front-back", "pdf-compress-application", "pdf-images-to-pdf", "pdf-sign", "pdf-ocr", "pdf-metadata"]);

/* 3 — the preset registry (the "must exist in the Studio preset registry" rule) */
check("preset ids are unique", new Set(JOB_PRESETS.map((p) => p.id)).size, JOB_PRESETS.length);
check("every preset's tool is a real studio tool", JOB_PRESETS.every((p) => imageToolById(p.toolId) !== null), true);
check("every image door's preset exists and belongs to its tool", DOORS.filter((d) => d.studio === "image").every((d) => d.preset === null || (jobPresetById(d.preset)?.toolId === d.tool)), true);
check("the passport presets point at specs the catalogue really has", JOB_PRESETS.filter((p) => p.toolId === "passport-photo").every((p) => PASSPORT_SPECS.some((sp) => sp.id === p.seed?.passportSpecId)), true);
check("the two PK specs are in the catalogue with their honest sources", [PASSPORT_SPECS.some((sp) => sp.id === "pk-35x45" && sp.mmW === 35 && sp.mmH === 45), PASSPORT_SPECS.some((sp) => sp.id === "pk-dgip" && Math.round((sp.mmW / 25.4) * 254) === 350 && Math.round((sp.mmH / 25.4) * 254) === 467)], [true, true]);

/* 4 — params are validated, never injected (§6) */
check("every param a door carries is declared by its preset with a valid value (image doors); non-image doors carry plain tool-page params instead (v1.16.12)", DOORS.every((d) => d.studio !== "image" || Object.entries(d.params ?? {}).every(([k, v]) => jobPresetById(d.preset ?? "")?.params?.[k]?.values.includes(v))), true);
check("the compress family is ONE door with the plan's three kb choices", [doorById("compress-to-kb")?.params?.kb, jobPresetById("kb-20")?.params?.kb.values], ["20", ["20", "50", "100"]]);

/* 5 — one job, one door (§8.3, no cannibalisation) */
check("no two live doors share the same tool+preset+params", (() => {
  const sig = (d: { studio: string; tool: string; preset: string | null; params?: Record<string, string> }) => `${d.studio}|${d.tool}|${d.preset}|${JSON.stringify(d.params ?? {})}`;
  const live = liveDoors();
  return new Set(live.map(sig)).size;
})(), liveDoors().length);

/* 6 — sources: official numbers say where they came from (§3) */
check("a door whose title promises a NUMBER carries a source", liveDoors().filter((d) => /\d/.test(d.title)).every((d) => d.source !== undefined), true);
check("no source is stale (checked within 13 months)", DOORS.every((d) => !d.source || (new Date(`${d.source.checked}T00:00:00Z`).getTime() - TODAY) / 86_400_000 > -397), true);
check("the source dates are real ISO dates", DOORS.every((d) => !d.source || /^\d{4}-\d{2}-\d{2}$/.test(d.source.checked)), true);

/* 7 — related doors exist and are live (the continuation, §3.5) */
check("every related id resolves to a live door", DOORS.every((d) => d.related.every((id) => doorById(id)?.status === "live")), true);
check("no door relates to itself", DOORS.every((d) => !d.related.includes(d.id)), true);
check("the DGIP continuation is the 20 KB door (the plan's own example)", doorById("dgip-passport-photo")?.related.includes("compress-to-kb"), true);

/* 8 — the deep-link hrefs (§6) */
check("image doors ride the contract: /tools/<id>?preset=… (v1.16.12 — the tool's own page; old /image-tools?tool=… links are forwarded by the category page's mapper)", liveDoors().filter((d) => d.studio === "image").every((d) => {
  const href = doorHref(d);
  return href.startsWith(`/tools/${d.tool}`) && (d.preset ? href.includes(`preset=${d.preset}`) : !href.includes("preset="));
}), true);
check("the compress door's href carries its kb param", doorHref(doorById("compress-to-kb")!), "/tools/compress-image?preset=kb-20&kb=20");
check("non-image doors link to their catalogue pages (their param contracts come with their turns)", [doorHref(doorById("pdf-cnic-front-back")!), doorHref(doorById("pdf-compress-application")!), doorHref(doorById("marla-converter")!), doorHref(doorById("qr-whatsapp")!)], ["/tools/merge-pdf", "/tools/compress-pdf", "/tools/marla-kanal-converter", "/tools/qr-generator"]);
check("both audiences ship in the same phase (§5): pk and global each have a card grid", [doorsForAudience("pk").filter((d) => d.type === "card").length >= 4, doorsForAudience("global").filter((d) => d.type === "card").length >= 4], [true, true]);
check("the global homepage's tools and the /pk homepage's tools overlap honestly (neither hides the other)", doorsForAudience("pk").some((d) => doorsForAudience("global").some((g) => g.id === d.id)) === false && liveDoors().length === doorsForAudience("pk").length + doorsForAudience("global").length, true);

/* 9 — the parser (the location bar's half of the contract) */
check("doorQueryFromSearch parses tool, preset and params", doorQueryFromSearch("?tool=compress-image&preset=kb-20&kb=50"), { tool: "compress-image", preset: "kb-20", params: { kb: "50" } });
check("an empty, utm-only or tool-less search is not an arrival", [doorQueryFromSearch(""), doorQueryFromSearch("?utm_source=x"), doorQueryFromSearch("?tool=")], [null, null, null]);
check("extra junk params are kept for validation (never silently injected)", doorQueryFromSearch("?tool=compress-image&evil=1")?.params, { evil: "1" });

/* 10 — the contract's behaviour on the real store */
const S = () => useStudioDoc.getState();
check("initial state: no job arrived", S().job, null);
check("a valid door applies: tool selected, tab moved, job recorded with its pending patches", (() => {
  const r = applyDoor(doorById("compress-to-kb")!);
  const st = S();
  return [r, st.selectedToolId, st.activeTab, st.job?.doorId, st.job?.presetId, st.job?.pending.export];
})(), [
  { ok: true },
  "compress-image",
  "deliver",
  "compress-to-kb",
  "kb-20",
  { format: "jpeg", targetKB: 20 },
]);
check("the arrival with kb=50 overrides the ceiling (the plan's type-A example)", (() => {
  const r = arriveFromLocation("?tool=compress-image&preset=kb-20&kb=50");
  return [r, S().job?.pending.export?.targetKB];
})(), [{ ok: true }, 50]);
check("a param-only arrival resolves its declaring preset (?tool=compress&kb=50)", (() => {
  const r = arriveFromLocation("?tool=compress-image&kb=50");
  return [r, S().job?.presetId, S().job?.pending.export?.targetKB];
})(), [{ ok: true }, "kb-20", 50]);
check("the DGIP door seeds the passport spec", (() => {
  const r = applyDoor(doorById("dgip-passport-photo")!);
  const st = S();
  return [r, st.selectedToolId, st.activeTab, st.job?.seed, st.job?.pending.export ?? null];
})(), [
  { ok: true },
  "passport-photo",
  "deliver",
  { passportSpecId: "pk-dgip" },
  null,
]);
check("the dark-photo door's draft WAITS for the photo, then applies (the open path)", (() => {
  const r = applyDoor(doorById("enhance-dark-photo")!);
  return [r, S().drafts.enhance ?? null, S().job?.pending.drafts?.enhance?.brightness, S().job?.pending.drafts?.enhance?.autoLevels];
})(), [{ ok: true }, null, 8, true]);
check("the hide-CNIC door's brush defaults WAIT for the photo (the open resets interaction, so pending is the honest path)", (() => {
  const r = applyDoor(doorById("hide-cnic")!);
  return [r, S().job?.pending.privacyBrush ?? null];
})(), [{ ok: true }, { kind: "pixelate", strength: 85 }]);
check("an unknown tool is gentle: no job, nothing applied", (() => {
  const r = applyJobToStudio({ doorId: "x", title: "X", toolId: "no-such-tool", presetId: null, params: {} });
  return [r, S().job?.doorId];
})(), [{ ok: false, reason: "tool" }, "hide-cnic"]);
check("an unknown preset is gentle: no job for it", (() => {
  const r = applyJobToStudio({ doorId: "x", title: "X", toolId: "compress-image", presetId: "no-such-preset", params: {} });
  return [r, S().job?.presetId === "no-such-preset"];
})(), [{ ok: false, reason: "preset" }, false]);
check("an undeclared param is refused (no arbitrary values into engines)", (() => {
  const r = applyJobToStudio({ doorId: "x", title: "X", toolId: "compress-image", presetId: "kb-20", params: { evil: "1" } });
  return r;
})(), { ok: false, reason: "param" });
check("an out-of-range param value is refused", applyJobToStudio({ doorId: "x", title: "X", toolId: "compress-image", presetId: "kb-20", params: { kb: "7" } }), { ok: false, reason: "param" });
check("leaving the job is real: dismissJob clears it (an entrance, not a cage)", (() => {
  S().dismissJob();
  return S().job;
})(), null);
check("a seed is consumed once, by its own tool only", (() => {
  applyDoor(doorById("dgip-passport-photo")!);
  S().consumeJobSeed("resize-image");
  const before = S().job?.seed;
  S().consumeJobSeed("passport-photo");
  return [before, S().job?.seed];
})(), [{ passportSpecId: "pk-dgip" }, null]);
check("the presets of a tool are discoverable for the panels", jobPresetsForTool("convert-image").map((p) => p.id), ["heic-jpg", "exif-strip"]);
check("param declaration lookup finds the declaring presets in registry order (kb-20 answers type-A arrivals first)", presetsDeclaringParam("compress-image", ["kb"]).map((p) => p.id), ["kb-20", "signature-kb"]);

/* 11 — the growth rules (§8) recorded as checks */
check("no door advertises a planned neighbour in its related list", liveDoors().every((d) => d.related.every((id) => imageToolById(doorById(id)?.tool ?? "") !== null)), true);
check("the §8.2 rule for THIS release's tools: the plan's §7.1 first-doors cover 8 of the 11 (crop, curves and retouch are the D2 queue, not new tools)", new Set(liveDoors().filter((d) => d.studio === "image").map((d) => d.tool)).size, 8);
check("every tool the doors touch is reachable both ways (door → tool → doors)", liveDoors().filter((d) => d.studio === "image").every((d) => doorsForTool("image", d.tool).length >= 1), true);

console.log(failures === 0 ? "\nALL DOORS SYSTEM TESTS PASSED" : `\n${failures} DOORS SYSTEM TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
