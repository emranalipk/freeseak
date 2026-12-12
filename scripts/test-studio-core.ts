/* v1.15.01 — the studio core services verification
 * run with: bun scripts/test-studio-core.ts
 * Covers: SettingsService (round-trip, sanitize, versioning, fallback),
 * JobService (lifecycle, progress, cancel, subscribers), the session
 * storage service (budget, accounting, clear), platform capability
 * detection, the AI SEAM GATE (built, NOT released — and registering
 * against a closed gate fails), and the v1.14.0 draft rank-insertion
 * fix in documentWithDrafts. */
import {
  clearStudioSettings,
  DEFAULT_STUDIO_SETTINGS,
  loadStudioSettings,
  normalizeSettings,
  saveStudioSettings,
  STUDIO_SETTINGS_VERSION,
  type SettingsStorage,
} from "../src/image-studio/core/settings";
import { JobService } from "../src/image-studio/core/jobs";
import { SessionStorageService } from "../src/image-studio/core/storage";
import {
  detectPlatformCapabilities,
  platformCapabilities,
} from "../src/image-studio/core/capability";
import {
  clearAiProvider,
  getAiProvider,
  registerAiProvider,
  type StudioAiProvider,
} from "../src/image-studio/core/ai-provider";
import { createDocument } from "../src/image-studio/document/document-factory";
import { addLayer } from "../src/image-studio/document/commands";
import { documentWithDrafts } from "../src/image-studio/document/drafts";
import type { ImageDocument } from "../src/image-studio/document/document-types";

let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}

/* a tiny in-memory storage double */
function memoryStorage(): SettingsStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

/* 1 — settings: defaults, round-trip, sanitize */
check("defaults carry the schema version", DEFAULT_STUDIO_SETTINGS.schemaVersion, STUDIO_SETTINGS_VERSION);
{
  const store = memoryStorage();
  const settings = loadStudioSettings(store);
  check("empty storage loads the defaults", settings, DEFAULT_STUDIO_SETTINGS);
  saveStudioSettings({ ...settings, defaultFormat: "webp", defaultQualityPct: 72 }, store);
  const reloaded = loadStudioSettings(store);
  check("saved settings round-trip", [reloaded.defaultFormat, reloaded.defaultQualityPct], ["webp", 72]);
  /* corrupt JSON falls back to defaults */
  store.data.set("freeseak.studio.settings.v1", "{not json");
  check("corrupt storage falls back to defaults", loadStudioSettings(store), DEFAULT_STUDIO_SETTINGS);
  /* a future schema is not misread */
  check("a future schema keeps defaults", normalizeSettings({ schemaVersion: 99, defaultFormat: "png" }).defaultFormat, "keep");
  /* out-of-range values reset */
  const bad = normalizeSettings({ schemaVersion: 1, defaultQualityPct: 5, defaultFormat: "tiff" });
  check("out-of-range quality resets", bad.defaultQualityPct, DEFAULT_STUDIO_SETTINGS.defaultQualityPct);
  check("unknown formats reset", bad.defaultFormat, "keep");
  /* null storage is safe */
  clearStudioSettings(null);
  check("null storage loads defaults without crashing", loadStudioSettings(null), DEFAULT_STUDIO_SETTINGS);
}

/* 2 — jobs: lifecycle, progress, cancel, subscribers */
{
  const jobs = new JobService();
  const seen: number[] = [];
  const unsubscribe = jobs.subscribe((list) => seen.push(list.length));
  const job = jobs.create("Batch — 3 files", 3);
  check("a created job is running with 0/3", [jobs.list()[0]!.status, jobs.list()[0]!.done, jobs.list()[0]!.total], ["running", 0, 3]);
  job.step();
  job.step();
  check("two steps report 2/3", [jobs.list()[0]!.done, jobs.list()[0]!.total], [2, 3]);
  job.note("Halfway — 2 of 3 processed");
  check("the note is carried", jobs.list()[0]!.note, "Halfway — 2 of 3 processed");
  job.complete("3 of 3 processed");
  check("completion fills the progress", [jobs.list()[0]!.status, jobs.list()[0]!.done], ["done", 3]);
  check("subscribers heard every transition", seen.length >= 4, true);
  unsubscribe();
  const after = seen.length;
  jobs.clearFinished();
  check("clearFinished drops the done job", jobs.list().length, 0);
  check("unsubscribed listeners stop hearing", seen.length, after);

  const cancelled = jobs.create("Export", 10);
  cancelled.step(4);
  cancelled.cancel();
  check("a cancelled job stops accepting progress", jobs.list()[0]!.done, 4);
  const failed = jobs.create("Export", 1);
  failed.fail("The encoder refused");
  check("a failed job carries the reason", jobs.list()[jobs.list().length - 1]!.note, "The encoder refused");
  check("no job is still running", jobs.running().length, 0);
  const active = jobs.create("Render", 2);
  check("a fresh job is the only running one", jobs.running().length, 1);
  active.complete();
}

/* 3 — storage: accounting, budget, clear */
{
  const storage = new SessionStorageService(1000);
  const blob = (n: number) => new Blob([new Uint8Array(n)]);
  check("an empty registry uses 0 bytes", storage.bytesUsed(), 0);
  check("the first put lands", storage.put("a", blob(400)), true);
  check("bytes are accounted", storage.bytesUsed(), 400);
  storage.put("b", blob(400));
  check("the budget refuses the overflow honestly", storage.put("c", blob(400)), false);
  check("the refused blob is not stored", storage.get("c"), null);
  check("delete returns the bytes", (() => { storage.delete("a"); return storage.bytesUsed(); })(), 400);
  storage.clear();
  check("clear empties the registry", [storage.bytesUsed(), storage.list().length], [0, 0]);
}

/* 4 — capability detection with injected globals */
{
  const caps = detectPlatformCapabilities({ navigator: { FaceDetector: function F() {} }, window: { OffscreenCanvas: function O() {} } });
  check("FaceDetector is detected when present", caps.faceDetector, true);
  check("fileSystemAccess is absent when not offered", caps.fileSystemAccess, false);
  const bare = detectPlatformCapabilities({});
  check("a bare environment reports no optional APIs", [bare.faceDetector, bare.offscreenCanvas, bare.fileSystemAccess], [false, false, false]);
  check("the AI capability exists in the map", bare.ai.available, true);
  check("THE AI CAPABILITY IS NOT RELEASED", bare.ai.released, false);
  check("the singleton survives without globals", platformCapabilities().ai.released, false);
}

/* 5 — the AI seam: built, gated, unreachable while closed */
{
  check("no provider is registered at boot", getAiProvider(), null);
  const provider: StudioAiProvider = {
    id: "test", label: "Test", processing: "on-device",
    ops: [{ op: "enhance", cost: "free", maxPixels: 1_000_000 }],
    run: async (_op, input) => input,
  };
  let threw = false;
  try {
    registerAiProvider(provider, { available: true, released: false, seam: "capability.ts" });
  } catch {
    threw = true;
  }
  check("registering against a CLOSED gate fails loudly", threw, true);
  check("the closed gate registers nothing", getAiProvider(), null);
  clearAiProvider();
}

/* 6 — the v1.14.0 audit fix: drafts insert at their RANK position */
{
  const doc: ImageDocument = createDocument({
    id: "asset-1",
    fileName: "test.png",
    mimeType: "image/png",
    fileSize: 1000,
    width: 100,
    height: 100,
  });
  const withResize = addLayer(doc, "resize", {
    settings: { mode: "percentage", percent: 50, side: "w", sidePx: 0, exactW: 0, exactH: 0, keepAspect: true, fitW: 0, fitH: 0, presetW: 0, presetH: 0, allowEnlarging: false },
  });
  check("the fixture has a committed resize layer", withResize.ok, true);
  const base = withResize.ok ? withResize.document : doc;
  /* a draft Enhance (no committed enhance layer) must evaluate BEFORE
     the resize layer — in v1.14.0 it was appended AFTER it */
  const drafted = documentWithDrafts(base, {
    enhance: { scale: 1, denoise: 10, sharpen: 10, clarity: 0, brightness: 5, contrast: 5, saturation: 0, temperature: 0, tint: 0, autoLevels: false },
  });
  const types = drafted.layers.map((l) => l.type);
  check("the draft enhance sits before the committed resize", types.indexOf("enhance") < types.indexOf("resize"), true);
  const enhancedFirst = types[0];
  check("the draft enhance is the only other layer", enhancedFirst, "enhance");
  /* a draft TONE (rank 2) also lands before enhance (rank 3) */
  const toneDrafted = documentWithDrafts(base, {
    tone: { mode: "levels", levels: { inBlack: 10, inGamma: 1, inWhite: 240, outBlack: 0, outWhite: 255 }, curve: { master: [], r: [], g: [], b: [] } },
  });
  const toneTypes = toneDrafted.layers.map((l) => l.type);
  check("the draft tone sits before the committed resize", toneTypes.indexOf("tone") < toneTypes.indexOf("resize"), true);
  /* committed enhance + draft enhance → the draft REPLACES, not duplicates */
  const withEnhance = addLayer(doc, "enhance");
  const enhanced = withEnhance.ok ? withEnhance.document : doc;
  const replaced = documentWithDrafts(enhanced, {
    enhance: { scale: 1, denoise: 0, sharpen: 99, clarity: 0, brightness: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, autoLevels: false },
  });
  check("a draft replaces the committed layer's settings", replaced.layers.filter((l) => l.type === "enhance").length, 1);
  check("the document revision is untouched by drafts", replaced.revision, enhanced.revision);
}

console.log(failures === 0 ? "\nALL STUDIO CORE TESTS PASSED" : `\n${failures} CORE TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
