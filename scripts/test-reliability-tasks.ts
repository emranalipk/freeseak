/* v1.16.0 — the reliability plan's engine-level tests
 * run with: bun scripts/test-reliability-tasks.ts
 *
 * The pure engines behind tasks 1, 2, 3 and 5 of STEP ONE.docx, with NO
 * doubles: the asset manager (ownership, leases, disposal), the memory
 * budget (byte estimates, limits, the admission gates, the plan's exact
 * message), the job service (the cancellation POLICY table — a slider
 * can never cancel an export), the document/layer validation and the
 * transactional gate, and the real renderer's memory-aware preview
 * edge. The store flows that tie them together (the plan's nine
 * asset-lifecycle tests, the preview commit guard, dirty state, undo and
 * redo, the export job) live in scripts/test-studio-store.ts.
 */
import {
  AssetManager,
  liveSource,
  type AssetDecoder,
  type DecodedSource,
} from "../src/image-studio/assets/asset-manager";
import {
  MEMORY_CLASSES,
  MemoryBudgetError,
  MemoryLedger,
  TOO_LARGE_EDITING_MESSAGE,
  admitRenderAllocation,
  admitRenderBytes,
  admitSource,
  choosePreviewEdge,
  defaultMemoryLimits,
  detectDeviceProfile,
  estimateDocumentBytes,
  estimateRgbaBytes,
  formatMb,
  isAllocationError,
  memoryFailureMessage,
  resetMemoryServices,
  rgbaBytesOrNull,
  sourceTooLargeMessage,
  studioMemory,
  studioMemoryLimits,
  MAX_SAFE_PIXELS,
  type MemoryLimits,
} from "../src/image-studio/core/memory-budget";
import {
  CANCELLED_NOTE,
  JobService,
  isCancelledBy,
  type CancelCause,
  type JobPolicy,
} from "../src/image-studio/core/jobs";
import { createAbortError } from "../src/lib/cancel";
import { createDocument, migrateDocument } from "../src/image-studio/document/document-factory";
import {
  addLayer,
  renameDocument,
  renameLayer,
  setExportSettings,
  updateLayerSettings,
} from "../src/image-studio/document/commands";
import {
  isRegisteredLayerType,
  nameProblem,
  refusalFor,
  validateDocument,
  validateExportSettings,
  validateLayer,
  MAX_NAME_LENGTH,
} from "../src/image-studio/document/validate";
import { planRender } from "../src/image-studio/rendering/render-plan";
import {
  PREVIEW_EDGE,
  PREVIEW_EDGE_LADDER,
  StudioRenderer,
  EXPORT_MAX_PIXELS,
  largestExportStage,
} from "../src/image-studio/rendering/render-engine";
import type { ImageDocument, ImageLayer, LayerType } from "../src/image-studio/document/document-types";

let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}

/** the budget refusal of an operation (sync or async), or null when it went through */
async function budgetError(fn: () => unknown): Promise<{ message: string; code: string } | null> {
  try {
    await fn();
    return null;
  } catch (err) {
    if (err instanceof MemoryBudgetError) return { message: err.message, code: err.code };
    return { message: `NOT A MemoryBudgetError: ${String(err)}`, code: "?" };
  }
}

function throwsKind(fn: () => unknown): string {
  try {
    fn();
    return "no throw";
  } catch (err) {
    return err instanceof Error ? err.name : typeof err;
  }
}

const MIB = 1024 * 1024;
const UNKNOWN_DEVICE = { deviceMemoryGiB: null };

function limitsWith(patch: Partial<MemoryLimits>): MemoryLimits {
  return { ...defaultMemoryLimits(UNKNOWN_DEVICE), ...patch };
}

/** a file the tests "open" — the decoder below never reads its bytes */
const photoFile = (name = "a.png"): File => new File([new Uint8Array(12)], name, { type: "image/png" });

/**
 * a decoder the tests control: it answers with fixed dimensions, or
 * waits for the test to let it finish (a slow decode), or fails.
 */
function fakeDecoder(width = 400, height = 300) {
  const state = { calls: 0, waits: false, gate: null as (() => void) | null, failWith: null as unknown };
  const decoder: AssetDecoder = async () => {
    state.calls += 1;
    if (state.waits) await new Promise<void>((resolve) => void (state.gate = resolve));
    if (state.failWith !== null) throw state.failWith;
    return { img: { width, height } as never, width, height } satisfies DecodedSource;
  };
  return { state, decoder };
}

/* the plan's figure: a 6000 × 4000 photo, one RGBA buffer */
check("6000 × 4000 RGBA bytes are 96,000,000", estimateRgbaBytes(6000, 4000), 96_000_000);
check("that is 91.6 MiB", estimateRgbaBytes(6000, 4000) / MIB, 91.552734375);

/* ================================================================== */
/* 0 — the asset manager (task 1): ownership, leases, disposal        */
/* ================================================================== */

const allLimits = (): MemoryLimits => limitsWith({});

/* — open, register, replace */
{
  resetMemoryServices();
  const { decoder, state } = fakeDecoder(400, 300);
  const manager = new AssetManager({ decoder, limits: allLimits });
  const a = await manager.open(photoFile("a.png"));
  check("open registers one asset with its dimensions", [a.width, a.height, a.file.name], [400, 300, "a.png"]);
  check("the asset arrives holding ONE reference (the caller's)", [a.refs, a.released], [1, false]);
  check("the decoded bytes are booked in the ledger", [a.bytes, studioMemory().used("source")], [480_000, 480_000]);
  check("the asset is live and readable", [manager.live().length, liveSource(a) === a.img, manager.get(a.id) === a], [1, true, true]);

  /* open A, then B — A is untouched until its own owner lets it go */
  const b = await manager.open(photoFile("b.png"));
  check("a second open holds a second asset", [manager.live().length, state.calls], [2, 2]);
  check("the first asset survived the second open intact", [a.released, a.refs, liveSource(a) === a.img], [false, 1, true]);
  manager.release(a);
  check("releasing A leaves B on", [manager.live().length, b.released], [1, false]);
  check("A is disposed, and can never be read again", [a.released, a.img, liveSource(a), manager.get(a.id)], [true, null, null, null]);
  check("A's bytes went back to the budget", studioMemory().used("source"), 480_000);
  manager.release(b);
  check("the last release empties the books", [manager.live().length, studioMemory().total()], [0, 0]);
  check("both disposals were counted", manager.releasedCount, 2);

  /* — a failing decode leaves no orphan */
  const broken = new AssetManager({
    decoder: async () => {
      throw new Error("heic-decode-failed");
    },
    limits: allLimits,
  });
  let outcome = "resolved";
  try {
    await broken.open(photoFile("bad.heic"));
  } catch (err) {
    outcome = err instanceof Error ? err.message : String(err);
  }
  check("a decode failure rejects with its own error", outcome, "heic-decode-failed");
  check("a failed decode registers nothing", [broken.live().length, studioMemory().used("source"), broken.releasedCount], [0, 0, 0]);

  /* — a decode that returns garbage is an error, not an asset */
  for (const [label, garbage] of [
    ["no pixels", { img: {} as never, width: 0, height: 0 }],
    ["no image", { img: null as never, width: 400, height: 300 }],
    ["a fractional width", { img: {} as never, width: 400.5, height: 300 }],
    ["a NaN height", { img: {} as never, width: 400, height: NaN }],
  ] as const) {
    const junk = new AssetManager({ decoder: async () => garbage, limits: allLimits });
    let message = "resolved";
    try {
      await junk.open(photoFile());
    } catch (err) {
      message = err instanceof Error ? err.message : String(err);
    }
    check(`a decode with ${label} throws decode-failed and registers nothing`, [message, junk.live().length, studioMemory().used("source")], ["decode-failed", 0, 0]);
  }

  /* — cancel while decoding. The decoder here ignores its signal and
     finishes anyway — the manager still refuses to register it */
  const slow = fakeDecoder();
  slow.state.waits = true;
  const slowManager = new AssetManager({ decoder: slow.decoder, limits: allLimits });
  const controller = new AbortController();
  const callsBefore = slow.state.calls;
  const pending = slowManager.open(photoFile("slow.png"), controller.signal);
  await Promise.resolve();
  check("the slow decode started", slow.state.calls, callsBefore + 1);
  controller.abort();
  slow.state.gate?.();
  let cancelled = "resolved";
  try {
    await pending;
  } catch (err) {
    cancelled = err instanceof Error ? err.name : String(err);
  }
  check("an open cancelled while decoding rejects with AbortError", cancelled, "AbortError");
  check("the cancelled open registered nothing, though the decode finished", [slowManager.live().length, studioMemory().used("source"), slowManager.releasedCount], [0, 0, 0]);

  /* an already-cancelled open never starts decoding */
  const eager = fakeDecoder();
  const eagerManager = new AssetManager({ decoder: eager.decoder, limits: allLimits });
  let eagerOutcome = "resolved";
  try {
    await eagerManager.open(photoFile(), AbortSignal.abort());
  } catch (err) {
    eagerOutcome = err instanceof Error ? err.name : String(err);
  }
  check("an open with a fired signal rejects without decoding", [eagerOutcome, eager.state.calls, eagerManager.live().length], ["AbortError", 0, 0]);
  check("cancelling never cost the budget anything", studioMemory().total(), 0);
}

/* — too large for this device: refused, nothing registered */
{
  resetMemoryServices();
  const { decoder } = fakeDecoder(400, 300);
  const smallBudget = new AssetManager({ decoder, limits: () => limitsWith({ sourceBytes: 300_000 }) });
  const refused = await budgetError(() => smallBudget.open(photoFile()));
  check("a source above the per-device budget is refused", [refused?.code, studioMemory().used("source")], ["source", 0]);
  check(
    "the refusal is the plan's honest memory sentence",
    refused?.message,
    "This photo is 400 × 300 (0.1 MP) — about 0.46 MB of memory once decoded, more than this browser tab can safely hold (0.29 MB). Try a smaller image.",
  );
  check("the refused open is live nowhere", [smallBudget.live().length, smallBudget.releasedCount], [0, 0]);

  /* the session rule: the pixels already live count against the new one */
  const tight = new AssetManager({ decoder, limits: () => limitsWith({ sessionBytes: 640_000 }) });
  const first = await tight.open(photoFile("first.png"));
  const second = await budgetError(() => tight.open(photoFile("second.png")));
  check("a second source that overflows the SESSION budget is refused", second?.code, "session");
  check("the first document's pixels are untouched by the refusal", [first.released, tight.live().length], [false, 1]);
  check("the refusal booked nothing", studioMemory().used("source"), 480_000);
  tight.release(first);
}

/* — leases: a render keeps its pixels through a close or a replacement */
{
  resetMemoryServices();
  const { decoder } = fakeDecoder(400, 300);
  const manager = new AssetManager({ decoder, limits: allLimits });
  const a = await manager.open(photoFile("a.png"));
  const b = await manager.open(photoFile("b.png"));

  /* the document is replaced: the OLD asset's owner reference goes back,
     but a render job still holds a lease on it */
  manager.acquire(a);
  manager.release(a);
  check("a leased asset survives its owner letting go", [manager.live().length, a.refs, a.released, liveSource(a) === a.img], [2, 1, false, true]);
  check("the leased pixels stay booked", studioMemory().used("source"), 960_000);
  manager.release(a);
  check("the last lease returning disposes the asset", [a.released, liveSource(a), manager.live().length], [true, null, 1]);
  check("only the live asset's bytes remain booked", studioMemory().used("source"), 480_000);

  /* disposal is idempotent */
  let threw = false;
  try {
    manager.release(a);
    manager.release(a);
    manager.release(null);
    manager.acquire(a);
    manager.acquire(null);
  } catch {
    threw = true;
  }
  check("releasing a disposed asset twice, or null, throws nothing", threw, false);
  check("the double release took nothing more from the budget", [studioMemory().total(), manager.releasedCount], [480_000, 1]);

  /* two leases: the pixels go when the LAST one returns */
  manager.acquire(b);
  manager.acquire(b);
  manager.release(b);
  check("two leases keep the pixels alive after the owner leaves", [b.released, b.refs], [false, 2]);
  manager.release(b);
  check("one lease left keeps them alive", [b.released, b.refs], [false, 1]);
  manager.release(b);
  check("the last lease disposes", [b.released, studioMemory().total()], [true, 0]);
  check("an acquire on a released asset does nothing", [manager.acquire(b), b.refs], [undefined, 0]);
}

/* — close releases everything, leases included; URLs are revoked */
{
  resetMemoryServices();
  const { decoder } = fakeDecoder(400, 300);
  const manager = new AssetManager({ decoder, limits: allLimits });
  const a = await manager.open(photoFile("a.png"));
  const b = await manager.open(photoFile("b.png"));
  manager.acquire(a);
  const revoked: string[] = [];
  const original = URL.revokeObjectURL;
  (URL as unknown as { revokeObjectURL: (_url: string) => void }).revokeObjectURL = (url) => void revoked.push(url);
  a.url = "blob:freeseak/a";
  try {
    let threw = false;
    try {
      manager.releaseAll();
      manager.releaseAll();
    } catch {
      threw = true;
    }
    check("releaseAll disposes every asset, leased or not — twice is safe", [threw, a.released, b.released, a.refs, b.refs], [false, true, true, 0, 0]);
    check("nothing is live after a close", [manager.live().length, liveSource(a), liveSource(b)], [0, null, null]);
    check("every byte went back", studioMemory().total(), 0);
    check("the asset's object URL was revoked exactly once", revoked, ["blob:freeseak/a"]);
    check("the URL is forgotten with the asset", a.url, null);
  } finally {
    URL.revokeObjectURL = original;
  }
  check("the disposals were counted once each", manager.releasedCount, 2);
}

/* — replace repeatedly: no growth */
{
  resetMemoryServices();
  const { decoder } = fakeDecoder(600, 450);
  const manager = new AssetManager({ decoder, limits: allLimits });
  let held = await manager.open(photoFile());
  let peak = 0;
  for (let i = 0; i < 250; i += 1) {
    const next = await manager.open(photoFile());
    manager.release(held);
    held = next;
    peak = Math.max(peak, studioMemory().total());
  }
  manager.release(held);
  check("250 replacements never held more than one photo's pixels", [peak, 600 * 450 * 4], [1_080_000, 1_080_000]);
  check("after 250 replacements nothing is live", [manager.live().length, studioMemory().total()], [0, 0]);
  check("every one was disposed", manager.releasedCount, 251);
}

/* ================================================================== */
/* 1 — byte estimates                                                 */
/* ================================================================== */

check("a 1 × 1 buffer is 4 bytes", estimateRgbaBytes(1, 1), 4);
check("a 0 × 0 buffer is 0 bytes", estimateRgbaBytes(0, 0), 0);
check("the safe pixel ceiling is MAX_SAFE_INTEGER / 4", MAX_SAFE_PIXELS, Math.floor(Number.MAX_SAFE_INTEGER / 4));
check("the safe ceiling itself is expressible", estimateRgbaBytes(MAX_SAFE_PIXELS, 1), Number.MAX_SAFE_INTEGER - 3);

/* "Do all arithmetic with code": the ceiling is verified, not trusted */
check(
  "ceiling + 1 pixel is refused",
  throwsKind(() => estimateRgbaBytes(MAX_SAFE_PIXELS + 1, 1)),
  "RangeError",
);
check("a negative width throws a RangeError", throwsKind(() => estimateRgbaBytes(-1, 10)), "RangeError");
check("a negative height throws a RangeError", throwsKind(() => estimateRgbaBytes(10, -1)), "RangeError");
check("a fractional width throws a RangeError", throwsKind(() => estimateRgbaBytes(1.5, 10)), "RangeError");
check("NaN throws a RangeError (a NaN budget passes every comparison)", throwsKind(() => estimateRgbaBytes(NaN, 10)), "RangeError");
check("Infinity throws a RangeError", throwsKind(() => estimateRgbaBytes(Infinity, 10)), "RangeError");
check("a string width throws a RangeError", throwsKind(() => estimateRgbaBytes("10" as never, 10)), "RangeError");
check("an unsafe pixel count throws a RangeError", throwsKind(() => estimateRgbaBytes(Number.MAX_SAFE_INTEGER, 2)), "RangeError");
check("rgbaBytesOrNull returns the bytes", rgbaBytesOrNull(3, 2), 24);
check("rgbaBytesOrNull returns null for NaN", rgbaBytesOrNull(NaN, 2), null);
check("rgbaBytesOrNull returns null for a fraction", rgbaBytesOrNull(1.5, 2), null);

/* ================================================================== */
/* 2 — limits for this device                                        */
/* ================================================================== */

check(
  "unknown device (Safari, Firefox): 384 MiB source and working budgets",
  (() => {
    const l = defaultMemoryLimits(UNKNOWN_DEVICE);
    return { sourceBytes: l.sourceBytes, workingBytes: l.workingBytes, previewBytes: l.previewBytes, sessionBytes: l.sessionBytes, historyBytes: l.historyBytes, maxRenderJobs: l.maxRenderJobs };
  })(),
  { sourceBytes: 384 * MIB, workingBytes: 384 * MIB, previewBytes: 32 * MIB, sessionBytes: 832 * MIB, historyBytes: 8 * MIB, maxRenderJobs: 1 },
);
check("an 8 GiB device gets 1024 MiB per budget", defaultMemoryLimits({ deviceMemoryGiB: 8 }).sourceBytes, 1024 * MIB);
check("an 8 GiB device session budget is 2112 MiB", defaultMemoryLimits({ deviceMemoryGiB: 8 }).sessionBytes, 2112 * MIB);
check("a 1 GiB device gets the 128 MiB floor", defaultMemoryLimits({ deviceMemoryGiB: 1 }).sourceBytes, 128 * MIB);
check("a 4 GiB device gets 512 MiB", defaultMemoryLimits({ deviceMemoryGiB: 4 }).sourceBytes, 512 * MIB);
check("a 16 GiB report is capped at 1024 MiB", defaultMemoryLimits({ deviceMemoryGiB: 16 }).sourceBytes, 1024 * MIB);
check("the preview and history budgets do not scale with the device", [defaultMemoryLimits({ deviceMemoryGiB: 8 }).previewBytes, defaultMemoryLimits({ deviceMemoryGiB: 8 }).historyBytes], [32 * MIB, 8 * MIB]);
check("every profile allows exactly one render per lane", defaultMemoryLimits({ deviceMemoryGiB: 8 }).maxRenderJobs, 1);

check("deviceMemory 4 is read", detectDeviceProfile({ navigator: { deviceMemory: 4 } }), { deviceMemoryGiB: 4 });
check("deviceMemory 16 is capped at 8", detectDeviceProfile({ navigator: { deviceMemory: 16 } }), { deviceMemoryGiB: 8 });
check("a missing deviceMemory is unknown", detectDeviceProfile({ navigator: {} }), { deviceMemoryGiB: null });
check("no navigator at all is unknown", detectDeviceProfile({}), { deviceMemoryGiB: null });
check("a string deviceMemory is unknown", detectDeviceProfile({ navigator: { deviceMemory: "4" } }), { deviceMemoryGiB: null });
check("a zero deviceMemory is unknown", detectDeviceProfile({ navigator: { deviceMemory: 0 } }), { deviceMemoryGiB: null });
check("a negative deviceMemory is unknown", detectDeviceProfile({ navigator: { deviceMemory: -2 } }), { deviceMemoryGiB: null });
check("a NaN deviceMemory is unknown", detectDeviceProfile({ navigator: { deviceMemory: NaN } }), { deviceMemoryGiB: null });

/* the "48 MP opens, 108 MP is refused" promise holds for the numbers it quotes */
check("a 48 MP photo fits the unknown-device source budget", 8000 * 6000 * 4 <= defaultMemoryLimits(UNKNOWN_DEVICE).sourceBytes, true);
check("a 108 MP photo exceeds it", 12000 * 9000 * 4 > defaultMemoryLimits(UNKNOWN_DEVICE).sourceBytes, true);

/* ================================================================== */
/* 3 — the ledger                                                     */
/* ================================================================== */

{
  const ledger = new MemoryLedger();
  check("a new ledger is empty", ledger.total(), 0);
  check("all seven classes start at zero", MEMORY_CLASSES.map((k) => ledger.used(k)), MEMORY_CLASSES.map(() => 0));
  ledger.reserve("source", 100);
  ledger.reserve("working", 40);
  ledger.reserve("source", 60);
  check("reserve adds per class", [ledger.used("source"), ledger.used("working")], [160, 40]);
  check("total sums every class", ledger.total(), 200);
  check("snapshot carries each class and the total", ledger.snapshot(), { source: 160, working: 40, preview: 0, intermediate: 0, cache: 0, history: 0, export: 0, total: 200 });
  ledger.release("source", 60);
  check("release subtracts", ledger.used("source"), 100);
  ledger.release("source", 1000);
  check("a class never goes below zero", ledger.used("source"), 0);
  check("total follows", ledger.total(), 40);
  ledger.releaseAll("working");
  check("releaseAll empties one class", ledger.used("working"), 0);
  ledger.reserve("preview", 5);
  ledger.releaseAll();
  check("releaseAll with no class empties everything", ledger.total(), 0);

  check("reserving NaN is refused", throwsKind(() => ledger.reserve("source", NaN)), "RangeError");
  check("reserving a negative count is refused", throwsKind(() => ledger.reserve("source", -1)), "RangeError");
  check("reserving Infinity is refused", throwsKind(() => ledger.reserve("source", Infinity)), "RangeError");
  check("releasing NaN is refused", throwsKind(() => ledger.release("source", NaN)), "RangeError");
  check("the refused reservations never entered the books", ledger.total(), 0);

  const seen: number[] = [];
  let brokenCalls = 0;
  const unsubscribe = ledger.subscribe((snap) => seen.push(snap.total));
  ledger.subscribe(() => {
    brokenCalls += 1;
    throw new Error("a broken subscriber");
  });
  ledger.reserve("cache", 7);
  ledger.release("cache", 7);
  check("subscribers hear every reserve and release", seen, [7, 0]);
  check("a broken subscriber never breaks the books", [brokenCalls, ledger.total()], [2, 0]);
  unsubscribe();
  ledger.reserve("cache", 3);
  check("an unsubscribed listener hears nothing more", seen.length, 2);
  ledger.releaseAll();
}

/* ================================================================== */
/* 4 — admission: sources                                              */
/* ================================================================== */

{
  resetMemoryServices();
  const ledger = new MemoryLedger();
  const limits = limitsWith({});
  check("a 12 MP source is admitted with its byte cost", admitSource(4000, 3000, ledger, limits), 48_000_000);
  check("a 48 MP source is admitted", admitSource(8000, 6000, ledger, limits), 192_000_000);

  const tooBig = await budgetError(() => admitSource(12000, 9000, ledger, limits));
  check("a 108 MP source is refused with code source", tooBig?.code, "source");
  check(
    "the refusal explains the photo and the tab's limit",
    tooBig?.message,
    "This photo is 12000 × 9000 (108 MP) — about 412 MB of memory once decoded, more than this browser tab can safely hold (384 MB). Try a smaller image.",
  );

  /* the session rule: the live bytes plus the new source must fit */
  ledger.reserve("source", 800 * MIB);
  const sessionFull = await budgetError(() => admitSource(4000, 3000, ledger, limits));
  check("a source that overflows the SESSION budget is refused with code session", sessionFull?.code, "session");
  check(
    "the session refusal names the session limit",
    sessionFull?.message,
    "This photo is 4000 × 3000 (12 MP) — about 46 MB of memory once decoded, more than this browser tab can safely hold (832 MB). Try a smaller image.",
  );
  ledger.releaseAll();

  const noPixels = await budgetError(() => admitSource(0, 100, ledger, limits));
  check("a source with no pixels is refused", [noPixels?.code, noPixels?.message], ["source", "The image has no pixels."]);
  /* nothing above was registered by a refusal */
  check("a refused source reserves nothing", ledger.total(), 0);

  check("the source estimate itself rejects a NaN height", throwsKind(() => admitSource(10, NaN, ledger, limits)), "RangeError");
}

/* ================================================================== */
/* 5 — admission: render allocations                                   */
/* ================================================================== */

{
  const ledger = new MemoryLedger();
  const limits = limitsWith({ workingBytes: 100, sessionBytes: 1000 });
  const scope = { reserved: 0 };
  check("a render allocation is admitted", admitRenderBytes("working", 60, ledger, limits, scope, { width: 3, height: 5 }), 60);
  check("the allocation is booked under its class", ledger.used("working"), 60);
  check("the scope counts it", scope.reserved, 60);

  const over = await budgetError(() => admitRenderBytes("working", 50, ledger, limits, scope, { width: 3, height: 5 }));
  /* the plan's defined copy, exactly */
  check("the working-set refusal carries the plan's message", over?.message, "This image is too large for the current editing mode. Try a smaller image or use reduced-resolution preview.");
  check("the working-set refusal has code working", over?.code, "working");
  check("the refusal records the request and the limit", (() => { try { admitRenderBytes("working", 50, ledger, limits, scope, { width: 3, height: 5 }); return null; } catch (err) { return err instanceof MemoryBudgetError ? [err.bytes, err.limit, err.dimensions] : null; } })(), [50, 100, { width: 3, height: 5 }]);
  check("a refused allocation reserves nothing", [ledger.used("working"), scope.reserved], [60, 60]);

  const tight = new MemoryLedger();
  const sessionFull = new MemoryLedger();
  sessionFull.reserve("source", 950);
  const sessionOver = await budgetError(() => admitRenderBytes("working", 60, sessionFull, limits, { reserved: 0 }, { width: 3, height: 5 }));
  check("an allocation that overflows the SESSION budget is refused with code session", sessionOver?.code, "session");
  check("the session refusal carries the same message", sessionOver?.message, TOO_LARGE_EDITING_MESSAGE);
  check("the session refusal reserved nothing", sessionFull.used("working"), 0);

  const empty = await budgetError(() => admitRenderBytes("working", 20, tight, limits, { reserved: 0 }, { width: 0, height: 5 }));
  check("a canvas with no pixels is refused", empty?.message, "The render needs a canvas with no pixels.");

  check(
    "admitRenderAllocation books an intermediate under its own class",
    (() => {
      const l = new MemoryLedger();
      const s = { reserved: 0 };
      const bytes = admitRenderAllocation("intermediate", 10, 20, l, limitsWith({ workingBytes: 10_000 }), s);
      return [bytes, l.used("intermediate"), s.reserved];
    })(),
    [800, 800, 800],
  );
}

/* ================================================================== */
/* 6 — the adaptive preview edge                                      */
/* ================================================================== */

{
  const ladder = [1400, 1000, 700, 480];
  const cost = (edge: number) => edge;
  check("a full allowance gets the largest rung", choosePreviewEdge(ladder, cost, 5000), 1400);
  check("the largest AFFORDABLE rung is chosen", choosePreviewEdge(ladder, cost, 900), 700);
  check("an allowance exactly at a rung gets that rung", choosePreviewEdge(ladder, cost, 1000), 1000);
  check("an allowance between rungs gets the smaller one below", choosePreviewEdge(ladder, cost, 1399), 1000);
  check("when nothing fits the SMALLEST rung is returned", choosePreviewEdge(ladder, cost, 10), 480);
  check("a zero allowance still returns the smallest rung", choosePreviewEdge(ladder, cost, 0), 480);
  check("the ladder's order is largest first", [...PREVIEW_EDGE_LADDER], ladder);
  check("the default preview edge is the ladder's top", PREVIEW_EDGE, 1400);
}

/* ================================================================== */
/* 7 — the REAL renderer's memory-aware edge                         */
/* ================================================================== */

{
  /* an independent statement of one preview stage's cost: four RGBA
     buffers of edge × (edge × aspect) */
  const stageCost = (edge: number, aspect: number) => 4 * 4 * edge * Math.round(edge * aspect);
  const photo = (w: number, h: number) =>
    planRender(createDocument({ id: "a", fileName: "a.png", mimeType: "image/png", fileSize: 10, width: w, height: h }));
  const landscape = photo(4000, 3000);
  check("the plan's output is the document's own size", [landscape.outputW, landscape.outputH], [4000, 3000]);
  check("stage cost at 1400 for a 4:3 frame", stageCost(1400, 0.75), 23_520_000);

  const fresh = () => new MemoryLedger();
  const generous = limitsWith({ sessionBytes: 832 * MIB });
  const healthy = new StudioRenderer({ ledger: fresh(), limits: () => generous });
  check("a healthy tab previews at the top rung", healthy.affordablePreviewEdge(landscape), 1400);
  check("a zoomed view asking for 2100 gets it on a healthy tab", healthy.affordablePreviewEdge(landscape, healthy["ledger"], generous, 2100), 2100);
  check("a close-up asking for 2800 gets it on a healthy tab", healthy.affordablePreviewEdge(landscape, healthy["ledger"], generous, 2800), 2800);

  /* the session budget left is exactly one 700-px stage */
  const oneStage = stageCost(700, 0.75);
  const tight = limitsWith({ sessionBytes: oneStage });
  const low = new StudioRenderer({ ledger: fresh(), limits: () => tight });
  check("a low tab walks the ladder down to what fits (700)", low.affordablePreviewEdge(landscape), 700);
  check("a zoomed request on a low tab still falls to what fits", low.affordablePreviewEdge(landscape, low["ledger"], tight, 2100), 700);

  const oneSmallStage = stageCost(480, 0.75);
  const veryLow = new StudioRenderer({ ledger: fresh(), limits: () => limitsWith({ sessionBytes: oneSmallStage }) });
  check("a very low tab previews at the smallest rung", veryLow.affordablePreviewEdge(landscape), 480);

  const nothing = new StudioRenderer({ ledger: fresh(), limits: () => limitsWith({ sessionBytes: 1000 }) });
  check("when even the smallest rung does not fit it is attempted small, not refused", nothing.affordablePreviewEdge(landscape), 480);

  /* bytes already live reduce what the preview may take: the ledger
     holds a source of (832 MiB − one 700-px stage) and the same tight
     answer comes back */
  const busy = new MemoryLedger();
  busy.reserve("source", 832 * MIB - oneStage);
  const busyRenderer = new StudioRenderer({ ledger: busy, limits: () => generous });
  check("live bytes in the ledger shrink the preview", busyRenderer.affordablePreviewEdge(landscape), 700);

  const portrait = photo(3000, 4000);
  check("a portrait photo gets the same edge (aspect-aware cost)", low.affordablePreviewEdge(portrait), 700);
  const square = photo(1000, 1000);
  const squareStage = stageCost(1000, 1);
  const squareRenderer = new StudioRenderer({ ledger: fresh(), limits: () => limitsWith({ sessionBytes: squareStage }) });
  check("a square frame: the 1000 rung when exactly that stage fits (1400 needs more)", squareRenderer.affordablePreviewEdge(square), 1000);

  /* the export pass scales down only when the device cannot hold a
     full-size stage */
  const fullLimits = limitsWith({});
  const exporter = new StudioRenderer({ ledger: fresh(), limits: () => fullLimits });
  check("the export cap is the 16.7 MP browser-safe area on a 384 MiB budget", exporter.exportPixelCap(fullLimits), EXPORT_MAX_PIXELS);
  check("a 12 MP export needs no scaling", exporter.exportScaleFor(landscape, fullLimits), 1);
  check("a small export needs no scaling", exporter.exportScaleFor(photo(800, 600), fullLimits), 1);
  const huge = photo(6000, 4000);
  check("a 24 MP export is scaled to the browser-safe area", exporter.exportScaleFor(huge, fullLimits), Math.sqrt(EXPORT_MAX_PIXELS / 24_000_000));
  const weakLimits = limitsWith({ workingBytes: 12 * MIB });
  check("a 12 MiB working budget caps the export at 1,048,576 pixels", exporter.exportPixelCap(weakLimits), 1_048_576);
  check("a 1 MP export still fits the weaker budget", exporter.exportScaleFor(photo(1000, 1000), weakLimits), 1);
  check("the export scale follows the weaker budget", exporter.exportScaleFor(photo(2000, 2000), weakLimits), Math.sqrt(1_048_576 / 4_000_000));
  check("the export pixel cap never reaches zero", exporter.exportPixelCap(limitsWith({ workingBytes: 1 })), 1);

  /* task 6 — the cap follows the LARGEST stage the plan must hold. A
     stage that a later crop narrows needs more than the final output: a
     flipped 4:3 photo cropped square holds a 12 MP stage for a 9 MP
     file. Throttled to the final edge alone it exported at three
     quarters of the chosen size, silently. */
  const assetDoc = (w: number, h: number) =>
    createDocument({ id: "a", fileName: "a.png", mimeType: "image/png", fileSize: 10, width: w, height: h });
  const edited = (base: ImageDocument, ...steps: Array<[LayerType, Record<string, unknown>]>): ImageDocument => {
    let doc = base;
    for (const [type, patch] of steps) {
      const fresh = addLayer(doc, type);
      const added = fresh.ok ? fresh : addLayer(doc, type, patch as Partial<ImageLayer>);
      const layer = added.ok ? added.document.layers[added.document.layers.length - 1]! : doc.layers.find((l) => l.type === type)!;
      const merged =
        "settings" in patch && "settings" in layer ? { ...patch, settings: { ...layer.settings, ...(patch.settings as object) } } : patch;
      const next = updateLayerSettings(added.ok ? added.document : doc, layer.id, merged as Partial<ImageLayer>);
      if (!next.ok) throw new Error(next.reason);
      doc = next.document;
    }
    return doc;
  };
  const flipCrop = planRender(
    edited(assetDoc(4000, 3000), ["transform", { flipH: true }], ["crop", { rect: { x: 500, y: 0, w: 3000, h: 3000 } }]),
  );
  check("a flipped 4:3 photo cropped square is a 3000 × 3000 document", [flipCrop.outputW, flipCrop.outputH], [3000, 3000]);
  check("…but its plan holds a 12 MP stage for that 9 MP file", largestExportStage(flipCrop), 12_000_000);
  const nineMP = limitsWith({ workingBytes: 108_000_000 });
  check("a 108 MB working budget caps the export at 9 MP", exporter.exportPixelCap(nineMP), 9_000_000);
  check("so that export is scaled to fit its largest stage, not its output", exporter.exportScaleFor(flipCrop, nineMP), Math.sqrt(9_000_000 / 12_000_000));
  check("the browser-safe cap still delivers it whole", exporter.exportScaleFor(flipCrop, fullLimits), 1);
  check("an untouched document's largest stage is its own size", largestExportStage(planRender(assetDoc(4000, 3000))), 12_000_000);
  const rotCropResize = planRender(
    edited(
      assetDoc(320, 200),
      ["transform", { rotation: 90 }],
      ["crop", { rect: { x: 20, y: 40, w: 160, h: 240 } }],
      ["resize", { settings: { mode: "percentage", percent: 50 } }],
    ),
  );
  check("rotate + crop + 50 % is an 80 × 120 document", [rotCropResize.outputW, rotCropResize.outputH], [80, 120]);
  check("its rotate stage needs 16,000 pixels (100 × 160 at half scale) — more than the file", largestExportStage(rotCropResize), 16_000);
  check("a 96,000-byte working budget caps the export at 8,000 pixels", exporter.exportPixelCap(limitsWith({ workingBytes: 96_000 })), 8_000);
  check("so that export is scaled to fit its rotate stage, not its output", exporter.exportScaleFor(rotCropResize, limitsWith({ workingBytes: 96_000 })), Math.sqrt(8_000 / 16_000));
}

/* ================================================================== */
/* 8 — messages                                                       */
/* ================================================================== */

check(
  "the editing-mode message is the plan's exact copy",
  TOO_LARGE_EDITING_MESSAGE,
  "This image is too large for the current editing mode. Try a smaller image or use reduced-resolution preview.",
);
check("formatMb(0)", formatMb(0), "0 MB");
check("formatMb(negative)", formatMb(-5), "0 MB");
check("formatMb(NaN)", formatMb(NaN), "0 MB");
check("formatMb under a mebibyte keeps two decimals (never a false '1 MB')", formatMb(480_000), "0.46 MB");
check("formatMb under 10 MB keeps one decimal", formatMb(1_500_000), "1.4 MB");
check("formatMb(2 MiB)", formatMb(2 * MIB), "2.0 MB");
check("formatMb(10 MiB)", formatMb(10 * MIB), "10 MB");
check("formatMb(384 MiB)", formatMb(384 * MIB), "384 MB");
check(
  "the too-large message names size, megapixels, memory and limit",
  sourceTooLargeMessage(12000, 9000, 432_000_000, 384 * MIB),
  "This photo is 12000 × 9000 (108 MP) — about 412 MB of memory once decoded, more than this browser tab can safely hold (384 MB). Try a smaller image.",
);
check("megapixels keep one decimal under 10 MP", sourceTooLargeMessage(3000, 2000, 24_000_000, 384 * MIB).includes("(6.0 MP)"), true);
check("megapixels drop the decimal from 10 MP up", sourceTooLargeMessage(12000, 9000, 432_000_000, 384 * MIB).includes("(108 MP)"), true);
check(
  "a small photo never reads as the same size as its limit",
  sourceTooLargeMessage(400, 300, 480_000, 300_000).includes("more than this browser tab can safely hold (0.29 MB)"),
  true,
);

check("a RangeError is an allocation failure", isAllocationError(new RangeError("x")), true);
check("an InvalidStateError is an allocation failure", isAllocationError(Object.assign(new Error("x"), { name: "InvalidStateError" })), true);
check("an IndexSizeError is an allocation failure", isAllocationError(Object.assign(new Error("x"), { name: "IndexSizeError" })), true);
check("a plain Error is not an allocation failure", isAllocationError(new Error("x")), false);
check("a string is not an allocation failure", isAllocationError("nope"), false);
check("a TypeError is not an allocation failure", isAllocationError(new TypeError("x")), false);

check("a budget error's own message is used", memoryFailureMessage(new MemoryBudgetError("source", "the message", 1, 2)), "the message");
check("an allocation failure gets the editing-mode message", memoryFailureMessage(new RangeError("out of memory")), TOO_LARGE_EDITING_MESSAGE);
check("an AbortError has nothing to tell", memoryFailureMessage(createAbortError()), null);
check("an unknown error has no memory story", memoryFailureMessage(new Error("worker died")), null);
check("a non-error has no memory story", memoryFailureMessage("nope"), null);

{
  const empty = createDocument({ id: "a", fileName: "a.png", mimeType: "image/png", fileSize: 10, width: 800, height: 600 });
  const base = estimateDocumentBytes(empty);
  const one = addLayer(empty, "enhance");
  const two = one.ok ? addLayer(one.document, "transform") : one;
  check("the empty document's estimate is the base", base, 256);
  check("an Enhance layer (192 + 256) and a plain Transform layer (192) add their costs", two.ok ? estimateDocumentBytes(two.document) - base : -1, 640);
  check("parameters only: a hundred such snapshots stay far under the 8 MiB history budget", 100 * estimateDocumentBytes(empty) < studioMemoryLimits().historyBytes, true);
}

/* ================================================================== */
/* 9 — the job service and its POLICY table                          */
/* ================================================================== */

const POLICIES: JobPolicy[] = ["live-preview", "thumbnail", "full-export", "batch", "decode", "untagged"];
const CAUSES: CancelCause[] = [
  "settings-changed",
  "preview-superseded",
  "thumbnail-unneeded",
  "document-replaced",
  "document-closed",
  "queue-stop",
  "user-request",
  "teardown",
];

/** which policies each cause may stop — the whole rule in one table */
const EXPECTED: Record<CancelCause, JobPolicy[]> = {
  "settings-changed": ["live-preview"],
  "preview-superseded": ["live-preview"],
  "thumbnail-unneeded": ["live-preview", "thumbnail"],
  "document-replaced": ["live-preview", "thumbnail", "decode"],
  "document-closed": ["live-preview", "thumbnail", "decode"],
  "queue-stop": ["batch"],
  "user-request": POLICIES,
  teardown: POLICIES,
};
for (const cause of CAUSES) {
  const stopped = POLICIES.filter((policy) => isCancelledBy(policy, cause));
  check(`${cause} stops exactly the policies it may`, stopped, EXPECTED[cause]);
}

{
  const jobs = new JobService();
  const exportJob = jobs.create("Export", 1, { type: "export", policy: "full-export", documentId: "doc-1", documentRevision: 7 });
  const preview = jobs.create("Preview", 1, { type: "preview", policy: "live-preview", documentId: "doc-1", documentRevision: 7 });

  /* job metadata rides on the record (id, label, status, progress) */
  const meta = jobs.get(exportJob.id);
  check(
    "a job carries its type, policy, document and revision",
    meta && { type: meta.type, policy: meta.policy, documentId: meta.documentId, documentRevision: meta.documentRevision },
    { type: "export", policy: "full-export", documentId: "doc-1", documentRevision: 7 },
  );
  check("a new job is running with nothing done yet", meta && [meta.id, meta.label, meta.status, meta.done, meta.total, meta.finishedAt, meta.note, meta.error], [exportJob.id, "Export", "running", 0, 1, null, null, null]);
  const bare = jobs.create("Unlabelled", 2);
  const bareRecord = jobs.get(bare.id);
  check("an unlabelled job is type other, policy untagged", bareRecord && [bareRecord.type, bareRecord.policy, bareRecord.documentId, bareRecord.documentRevision], ["other", "untagged", null, null]);
  bare.complete();

  /* the plan's sentence: "a user changing a slider should not accidentally cancel an export" */
  check("a slider change stops only the preview", jobs.cancelWhere("settings-changed"), 1);
  check("the export survived the slider", jobs.get(exportJob.id)?.status, "running");
  check("the export's signal was never raised", exportJob.signal.aborted, false);
  check("the preview's signal was raised", preview.signal.aborted, true);

  check("document-replaced spares a running export", jobs.cancelWhere("document-replaced"), 0);
  check("document-closed spares a running export", jobs.cancelWhere("document-closed"), 0);
  check("queue-stop spares a running export", jobs.cancelWhere("queue-stop"), 0);
  check("the export is still running after every implicit cause", jobs.get(exportJob.id)?.status, "running");
  check("the person's own request stops the export", jobs.cancelWhere("user-request", { type: "export" }), 1);
  check("the stopped export is cancelled with the reason", [jobs.get(exportJob.id)?.status, jobs.get(exportJob.id)?.error], ["cancelled", "Cancelled — user-request"]);

  /* teardown reaches everything, including a batch and an export */
  const batch = jobs.create("Batch", 3, { type: "batch", policy: "batch" });
  const sheet = jobs.create("Sheet", 1, { type: "sheet", policy: "full-export" });
  const teardownSeen: string[] = [];
  const stopWatching = jobs.subscribe((list) => {
    for (const j of list) if ((j.label === "Batch" || j.label === "Sheet") && j.status === "cancelled") teardownSeen.push(`${j.label} ${j.status} ${j.error}`);
  });
  jobs.reset();
  stopWatching();
  check("reset stops every running job with the teardown reason", [...new Set(teardownSeen)].sort(), ["Batch cancelled Cancelled — teardown", "Sheet cancelled Cancelled — teardown"]);
  check("reset forgets the whole list", [jobs.get(batch.id), jobs.get(sheet.id), jobs.list().length], [null, null, 0]);
  check("a reset job's signal is raised", [batch.signal.aborted, sheet.signal.aborted], [true, true]);
  check("a reset job accepts no further progress", [batch.step(), batch.complete(), sheet.fail("late")], [undefined, false, false]);

  /* the document filter */
  const docA = jobs.create("A preview", 1, { type: "preview", policy: "live-preview", documentId: "doc-a" });
  const docB = jobs.create("B preview", 1, { type: "preview", policy: "live-preview", documentId: "doc-b" });
  check("closing one document stops only its own jobs", jobs.cancelWhere("document-closed", { documentId: "doc-a" }), 1);
  check("the other document's job is untouched", [docA.signal.aborted, docB.signal.aborted], [true, false]);
  check("the type filter narrows as well", jobs.cancelWhere("document-closed", { documentId: "doc-b", type: "export" }), 0);
  jobs.cancelWhere("document-closed", { documentId: "doc-b", type: "preview" });
  check("type and document together hit their job", docB.signal.aborted, true);
  jobs.reset();

  /* the commit guard: status first, signal second */
  const seenAtAbort: string[] = [];
  const guarded = jobs.create("Export", 1, { type: "export", policy: "full-export" });
  guarded.signal.addEventListener("abort", () => {
    const record = jobs.get(guarded.id);
    seenAtAbort.push(record?.status ?? "gone");
  });
  guarded.cancel("user-request");
  check("a runner woken by the abort already sees the job as cancelled", seenAtAbort, ["cancelled"]);
  check("a cancelled job accepts no progress", guarded.step(), undefined);
  check("a cancelled job's done count is frozen", jobs.get(guarded.id)?.done, 0);
  check("complete() after a cancel does nothing", guarded.complete(), false);
  check("fail() after a cancel does nothing", guarded.fail("late"), false);
  check("the job is still cancelled, not overwritten", jobs.get(guarded.id)?.status, "cancelled");
  check("the abort reason reaches the signal", guarded.signal.reason instanceof Error ? guarded.signal.reason.message : String(guarded.signal.reason), "Cancelled — user-request");
  const plain = jobs.create("Preview", 1, { type: "preview", policy: "live-preview" });
  jobs.cancelJob(plain.id);
  check("a cancel without a reason uses the standard note", jobs.get(plain.id)?.error, CANCELLED_NOTE);
  check(CANCELLED_NOTE, CANCELLED_NOTE, "Cancelled — nothing was kept.");

  /* clearFinished never drops a running job */
  const keeper = jobs.create("Long render", 5, { type: "export", policy: "full-export" });
  const done = jobs.create("Quick", 1, { type: "preview", policy: "live-preview" });
  done.complete();
  jobs.clearFinished();
  check("clearFinished drops the finished job and keeps the running one", jobs.list().length, 1);
  keeper.step(3);
  check("the kept job is still steppable (never silently dropped from the books)", jobs.get(keeper.id)?.done, 3);
  keeper.setTotal(10);
  check("the kept job's total can still change", jobs.get(keeper.id)?.total, 10);
  const finishedExport = jobs.create("Quick export", 1, { type: "export", policy: "full-export" });
  finishedExport.complete("done.png");
  jobs.clearFinished({ type: "preview" });
  check("a narrowed clearFinished leaves other types alone", jobs.list().length, 2);
  jobs.clearFinished({ type: "export" });
  check("clearing the export type keeps the running export and drops the finished one", jobs.list().map((j) => j.label), ["Long render"]);

  /* subscribers */
  const counts: number[] = [];
  const unsubscribe = jobs.subscribe((list) => counts.push(list.length));
  check("subscribe reports the current list immediately", counts, [1]);
  const watched = jobs.create("Watched", 2, { type: "thumbnail", policy: "thumbnail" });
  watched.complete();
  check("each transition notifies (create, complete)", counts, [1, 2, 2]);
  unsubscribe();
  jobs.create("Unwatched", 1);
  check("an unsubscribed listener hears nothing", counts.length, 3);
  jobs.reset();
}

/* an unlabelled job is never stopped by anything but the person or teardown */
{
  const jobs = new JobService();
  const loose = jobs.create("Loose", 1);
  check(
    "an untagged job is never stopped implicitly",
    ["settings-changed", "preview-superseded", "thumbnail-unneeded", "document-replaced", "document-closed", "queue-stop"].map((cause) => jobs.cancelWhere(cause as CancelCause)),
    [0, 0, 0, 0, 0, 0],
  );
  check("the person's own request reaches it", [jobs.cancelWhere("user-request"), loose.signal.aborted], [1, true]);
}

/* a broken subscriber never breaks a job */
{
  const jobs = new JobService();
  jobs.subscribe(() => {
    throw new Error("broken");
  });
  let survived = false;
  try {
    const h = jobs.create("Survives", 1);
    h.step();
    h.complete();
    survived = jobs.get(h.id)?.status === "done";
  } catch {
    survived = false;
  }
  check("a throwing subscriber never breaks the job service", survived, true);
  jobs.reset();
}

/* ================================================================== */
/* 10 — document and layer validation (task 5)                       */
/* ================================================================== */

const asset = { id: "src", fileName: "photo.jpg", mimeType: "image/jpeg", fileSize: 10_000, width: 800, height: 600 };
const baseDoc = (): ImageDocument => createDocument(asset);
const ok = (result: { ok: boolean; document?: ImageDocument }): ImageDocument => result.document!;

check("a freshly created document is whole", validateDocument(baseDoc()), []);
check("a document with layers is whole", validateDocument(ok(addLayer(baseDoc(), "enhance"))), []);

check("not an object", validateDocument(null), [{ path: "document", message: "The document is not an object." }]);
check("an array is not a document", validateDocument([])[0]?.message, "The document is not an object.");
check("a missing id", validateDocument({ ...baseDoc(), id: " " })[0]?.message, "The document has no id.");
check("a blank name", validateDocument({ ...baseDoc(), name: "  " })[0]?.message, "The document needs a name.");
check("a name with a line break", validateDocument({ ...baseDoc(), name: "my\nphoto" })[0]?.message, "The document name can't contain line breaks or control characters.");
check("a name with a tab", validateDocument({ ...baseDoc(), name: "my\tphoto" })[0]?.message, "The document name can't contain line breaks or control characters.");
check("a name with a zero-width trick is allowed (not a control character)", validateDocument({ ...baseDoc(), name: "my\u200bphoto" }), []);
check("a 120-character name is allowed", validateDocument({ ...baseDoc(), name: "x".repeat(MAX_NAME_LENGTH) }), []);
check("a 121-character name is refused", validateDocument({ ...baseDoc(), name: "x".repeat(MAX_NAME_LENGTH + 1) })[0]?.message, "The document name can be at most 120 characters.");
check("a missing creation time", validateDocument({ ...baseDoc(), createdAt: "yesterday" })[0]?.message, "The document's creation time is invalid.");
check("a negative creation time", validateDocument({ ...baseDoc(), createdAt: -1 })[0]?.message, "The document's creation time is invalid.");
check("a newer schema says so", validateDocument({ ...baseDoc(), schemaVersion: 2 })[0]?.message, "The document was written by a newer FreeSeak (schema 2 > 1).");
check("an older, unrecognised schema says to migrate", validateDocument({ ...baseDoc(), schemaVersion: 0 })[0]?.message, "The document's schema version (0) is not the one this FreeSeak reads (1) — migrate it first.");
check("a missing asset", validateDocument({ ...baseDoc(), asset: null })[0]?.message, "The document has no source image.");
check("a zero-width asset", validateDocument({ ...baseDoc(), asset: { ...asset, width: 0 } })[0]?.message, "The source image's width must be a whole number of pixels (1 or more).");
check("a fractional asset height", validateDocument({ ...baseDoc(), asset: { ...asset, height: 599.5 } })[0]?.message, "The source image's height must be a whole number of pixels (1 or more).");
check("a negative file size", validateDocument({ ...baseDoc(), asset: { ...asset, fileSize: -1 } })[0]?.message, "The source image's file size is invalid.");
check("a missing file name", validateDocument({ ...baseDoc(), asset: { ...asset, fileName: "" } })[0]?.message, "The source image's file name is missing.");
check("a missing mime type", validateDocument({ ...baseDoc(), asset: { ...asset, mimeType: " " } })[0]?.message, "The source image's format is missing.");

check("missing export settings", validateDocument({ ...baseDoc(), exportSettings: null })[0]?.message, "The export settings are missing.");
check("a format the studio can't write", validateExportSettings({ format: "tiff", qualityPct: null, targetKB: null }), "That export format is not one the studio can write.");
check("quality below 40", validateExportSettings({ format: "jpeg", qualityPct: 39, targetKB: null }), "Export quality must be between 40 and 100.");
check("quality above 100", validateExportSettings({ format: "jpeg", qualityPct: 101, targetKB: null }), "Export quality must be between 40 and 100.");
check("a NaN quality is refused (it fails every range check)", validateExportSettings({ format: "jpeg", qualityPct: NaN, targetKB: null }), "Export quality must be between 40 and 100.");
check("quality 40 and 100 are the inclusive bounds", [validateExportSettings({ format: "jpeg", qualityPct: 40, targetKB: null }), validateExportSettings({ format: "jpeg", qualityPct: 100, targetKB: null })], [null, null]);
check("a fractional size target", validateExportSettings({ format: "jpeg", qualityPct: null, targetKB: 199.5 }), "The size target must be a whole number of KB between 1 and 1,000,000.");
check("a zero size target", validateExportSettings({ format: "jpeg", qualityPct: null, targetKB: 0 }), "The size target must be a whole number of KB between 1 and 1,000,000.");
check("a size target over a million KB", validateExportSettings({ format: "jpeg", qualityPct: null, targetKB: 1_000_001 }), "The size target must be a whole number of KB between 1 and 1,000,000.");
check("PNG is lossless: a size target can't apply", validateExportSettings({ format: "png", qualityPct: null, targetKB: 200 }), "PNG is lossless — a size target can't apply to it.");
check("the bounds of the size target are valid", [validateExportSettings({ format: "webp", qualityPct: null, targetKB: 1 }), validateExportSettings({ format: "avif", qualityPct: null, targetKB: 1_000_000 })], [null, null]);
check("not a record", validateExportSettings("jpeg"), "The export settings are missing.");
check("every output format the studio writes is accepted", ["keep", "jpeg", "png", "webp", "avif"].map((format) => validateExportSettings({ format, qualityPct: null, targetKB: null })), [null, null, null, null, null]);

/* layers */
{
  const doc = baseDoc();
  check("a non-object layer", validateLayer(null, doc, "layers[0]"), [{ path: "layers[0]", message: "A layer in the document is not an object." }]);
  check("an unknown layer type", validateLayer({ type: "ai-mask", id: "l", name: "Mask", enabled: true, visible: true, locked: false }, doc)[0]?.message, "This document holds a layer type this FreeSeak doesn't know — it was probably saved by a newer version.");
  check("a layer without a type", validateLayer({ id: "l" }, doc)[0]?.path, "layer.type");
  check("a layer with no id", validateLayer({ type: "enhance", id: "", name: "E", enabled: true, visible: true, locked: false }, doc)[0]?.message, "A layer has no id — the studio can't address it.");
  check("a layer with no name", validateLayer({ type: "enhance", id: "l", enabled: true, visible: true, locked: false }, doc)[0]?.message, "A layer needs a name.");
  check("a layer whose visible flag is a string", validateLayer({ type: "enhance", id: "l", name: "E", enabled: true, visible: "yes", locked: false }, doc)[0]?.message, "The visible setting of a layer must be on or off.");
  check("a layer whose locked flag is missing", validateLayer({ type: "enhance", id: "l", name: "E", enabled: true, visible: true }, doc)[0]?.message, "The locked setting of a layer must be on or off.");

  const enhanced = ok(addLayer(doc, "enhance"));
  const layer = enhanced.layers[0]!;
  check("a layer built by the command is whole", validateLayer(layer, enhanced), []);
  const outOfRange = { ...layer, settings: { ...(layer as unknown as { settings: Record<string, unknown> }).settings, sharpen: 101 } } as typeof layer;
  check("an out-of-range slider", validateLayer(outOfRange, enhanced)[0]?.message, "Sharpen must be between 0 and 100.");
  const notANumber = { ...layer, settings: { ...(layer as unknown as { settings: Record<string, unknown> }).settings, sharpen: NaN } } as typeof layer;
  check("a NaN slider is caught by the finite walk before the range check", validateLayer(notANumber, enhanced)[0]?.message, "A number at layer.settings.sharpen is not finite (NaN or Infinity).");
  const infinity = { ...layer, settings: { ...(layer as unknown as { settings: Record<string, unknown> }).settings, brightness: Infinity } } as typeof layer;
  check("an Infinity slider is caught", validateLayer(infinity, enhanced)[0]?.message, "A number at layer.settings.brightness is not finite (NaN or Infinity).");
  check("the finite walk names the path it was given", validateLayer(notANumber, enhanced, "layers[3]")[0]?.path, "layers[3].settings.sharpen");

  const resize = ok(addLayer(doc, "resize"));
  const badResize = { ...resize.layers[0]!, settings: { ...(resize.layers[0] as unknown as { settings: Record<string, unknown> }).settings, percent: 0 } } as typeof resize.layers[0];
  check("a zero percentage", validateLayer(badResize, resize)[0]?.message, "Percentage must be between 1 and 1000.");
}

/* a new Enhance layer is neutral — it changes nothing until a slider moves */
{
  const neutral = ok(addLayer(baseDoc(), "enhance"));
  check("a new Enhance layer starts with every slider at zero", (neutral.layers[0] as unknown as { settings: Record<string, number | boolean> }).settings, {
    scale: 1, denoise: 0, sharpen: 0, clarity: 0, brightness: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, autoLevels: false,
  });
}

/* the whole document: ids, order, instance limits, crop area */
{
  const doc = baseDoc();
  const enhanced = ok(addLayer(doc, "enhance"));
  check("a duplicate layer id is refused", validateDocument({ ...enhanced, layers: [...enhanced.layers, { ...enhanced.layers[0]!, id: enhanced.layers[0]!.id }] })[0]?.message, "Two layers share one id.");
  /* ids are compared, not positions: a different id is fine */
  check("a second Enhance layer with its own id is whole", validateDocument(ok(addLayer(enhanced, "enhance"))), []);

  const cropped = ok(addLayer(enhanced, "crop", { rect: { x: 0, y: 0, w: 500, h: 400 }, straightenDeg: 0 }));
  check("the command keeps the evaluation order (crop before enhance)", cropped.layers.map((l) => l.type), ["crop", "enhance"]);
  check("layers out of their evaluation order are refused", validateDocument({ ...cropped, layers: [...cropped.layers].reverse() })[0]?.message, "The layers are out of their evaluation order.");

  const oneResize = ok(addLayer(doc, "resize"));
  check("two Resize layers are refused", validateDocument({ ...oneResize, layers: [...oneResize.layers, { ...oneResize.layers[0]!, id: "second" }] })[0]?.message, "A document can hold at most 1 Resize layer.");

  /* crop geometry: the rect must fit the area it really cuts */
  check(
    "a crop reaching outside the image is refused",
    validateDocument({ ...cropped, layers: [{ ...cropped.layers[0]!, rect: { x: 400, y: 300, w: 500, h: 400 } }] })[0]?.message,
    "The crop selection reaches outside the image area it crops (800 × 600 after straightening).",
  );
  check(
    "a crop reaching outside only on one edge is refused",
    validateDocument({ ...cropped, layers: [{ ...cropped.layers[0]!, rect: { x: 0, y: 0, w: 801, h: 400 } }] })[0]?.message,
    "The crop selection reaches outside the image area it crops (800 × 600 after straightening).",
  );
  check(
    "a crop starting before the image is refused",
    validateDocument({ ...cropped, layers: [{ ...cropped.layers[0]!, rect: { x: -10, y: 0, w: 500, h: 400 } }] }),
    [{ path: "layers[0]", message: "The crop selection starts outside the image." }],
  );
  check(
    "a crop without a rect is refused (never a crash in the gate)",
    validateDocument({ ...cropped, layers: [{ ...cropped.layers[0]!, rect: null }] }),
    [{ path: "layers[0]", message: "The crop selection is missing." }],
  );
  check(
    "a crop whose rect is a string is refused",
    validateDocument({ ...cropped, layers: [{ ...cropped.layers[0]!, rect: "all of it" }] })[0]?.message,
    "The crop selection is missing.",
  );

  /* a layer whose settings object is missing is refused — the registry
     validators answer, they never throw */
  const tone = ok(addLayer(doc, "tone"));
  const withLayers = ok(addLayer(tone, "enhance"));
  const resize = ok(addLayer(withLayers, "resize"));
  const without = (index: number): ImageDocument => ({ ...resize, layers: resize.layers.map((l, i) => (i === index ? ({ ...l, settings: null } as unknown as typeof l) : l)) });
  const types = resize.layers.map((l) => l.type);
  const missingSettings = types.map((type, index) => validateDocument(without(index))[0]?.message ?? "no issue");
  check(
    "a missing settings object is refused for each adjustable layer",
    types.map((type, i) => `${type}: ${missingSettings[i]}`),
    ["tone: The tone settings are missing.", "enhance: The enhance settings are missing.", "resize: The resize settings are missing."],
  );
  /* a deeper hole (a half-built settings object) is still caught, never thrown */
  const toneIndex = types.indexOf("tone");
  const holed = { ...resize, layers: resize.layers.map((l, i) => (i === toneIndex ? ({ ...l, settings: { ...(l as unknown as { settings: object }).settings, levels: null } }) : l)) };
  let holedIssue = "no issue";
  try {
    holedIssue = validateDocument(holed)[0]?.message ?? "no issue";
  } catch (err) {
    holedIssue = `THREW ${String(err)}`;
  }
  check("a validator that trips over a half-built setting is caught by the gate", holedIssue, "This layer is malformed — a setting it needs is missing.");
  const tilted = { ...cropped, layers: [{ ...cropped.layers[0]!, rect: { x: 0, y: 0, w: 800, h: 600 }, straightenDeg: 10 }] };
  const tiltedIssue = validateDocument(tilted)[0]?.message ?? "no issue";
  check("a full-area crop with a straighten tilt reaches outside the TIGHTENED area", tiltedIssue.startsWith("The crop selection reaches outside the image area it crops (") && !tiltedIssue.includes("(800 × 600"), true);
  check("a full-area crop with no tilt is whole", validateDocument({ ...cropped, layers: [{ ...cropped.layers[0]!, rect: { x: 0, y: 0, w: 800, h: 600 }, straightenDeg: 0 }] }), []);
  check(
    "a crop whose rect edges are not numbers is refused",
    validateDocument({ ...cropped, layers: [{ ...cropped.layers[0]!, rect: { x: "0", y: 0, w: 500, h: 400 } }] })[0]?.message,
    "The crop selection's edges must be numbers.",
  );

  /* a NaN anywhere is named, never passed */
  const toneLayer = tone.layers[0] as unknown as { settings: { levels: Record<string, unknown> } };
  const nanTone = { ...tone, layers: [{ ...tone.layers[0], settings: { ...toneLayer.settings, levels: { ...toneLayer.settings.levels, inBlack: NaN } } }] };
  check("a NaN inside a nested setting is named", validateDocument(nanTone)[0]?.message, "A number at layers[0].settings.levels.inBlack is not finite (NaN or Infinity).");
  check("a NaN in the revision is named first", validateDocument({ ...doc, revision: NaN })[0]?.message, "The document's revision must be a positive whole number.");
  check("a zero revision is refused", validateDocument({ ...doc, revision: 0 })[0]?.message, "The document's revision must be a positive whole number.");
  check("a missing layers array", validateDocument({ ...doc, layers: "none" })[0]?.message, "The document's layers are missing.");

  /* the issue list is bounded and each issue carries a path */
  const messy = { ...doc, id: "", name: "", revision: 0, createdAt: -1, schemaVersion: 7 };
  check("every issue names its path", validateDocument(messy).every((issue) => typeof issue.path === "string" && issue.path.length > 0 && issue.message.length > 0), true);
}

/* registered types */
check("the seven layer types are registered", ["transform", "crop", "tone", "enhance", "retouch", "privacy", "resize"].map((t) => isRegisteredLayerType(t)), [true, true, true, true, true, true, true]);
check("an unknown type is not registered", isRegisteredLayerType("ai-mask"), false);
check("a non-string type is not registered", isRegisteredLayerType(5), false);
check("an inherited property name is not a layer type", isRegisteredLayerType("constructor"), false);
check("hasOwnProperty is not a layer type", isRegisteredLayerType("hasOwnProperty"), false);

/* names */
check("a good name", nameProblem("  My photo  ", "The document"), null);
check("a number is not a name", nameProblem(5, "The document"), "The document needs a name.");
check("a blank name", nameProblem("   ", "The document"), "The document needs a name.");
check("a long name", nameProblem("x".repeat(MAX_NAME_LENGTH + 1), "A layer"), "A layer name can be at most 120 characters.");
check("a DEL control character", nameProblem("a\u007fb", "A layer"), "A layer name can't contain line breaks or control characters.");
check("an emoji name is a name", nameProblem("📷 holiday", "A layer"), null);

/* ================================================================== */
/* 11 — the transactional gate                                       */
/* ================================================================== */

{
  const doc = baseDoc();
  const next = ok(addLayer(doc, "enhance"));
  check("the command advanced the revision by one", next.revision, doc.revision + 1);
  check("a whole result that advances the same document is accepted", refusalFor(next, doc), null);
  check("an honest no-change (the same object) is accepted", refusalFor(doc, doc), null);
  check("a result with the SAME revision is refused", refusalFor({ ...next, revision: doc.revision }, doc), "Refused: the change didn't advance the document's revision. Nothing was modified.");
  check("a result that rewinds the revision is refused", refusalFor(doc, next), "Refused: the change didn't advance the document's revision. Nothing was modified.");
  check("another document is refused", refusalFor({ ...next, id: "other-doc" }, doc), "Refused: a change can't swap the document for another one. Nothing was modified.");
  check("a swapped source is refused", refusalFor({ ...next, asset: { ...next.asset, id: "other-src" } }, doc), "Refused: a change can't replace the source image. Nothing was modified.");
  check("no document at all is refused", refusalFor(null, doc), "That change produced no document — nothing was modified.");
  check("a NaN that slipped through a command is refused", refusalFor({ ...next, revision: NaN }, doc), "Refused: The document's revision must be a positive whole number. Nothing was modified.");
  const bad = { ...next, layers: [{ ...next.layers[0]!, name: "" }] };
  check("a malformed layer is refused and the document is untouched", [refusalFor(bad, doc), doc.layers.length], ["Refused: A layer needs a name. Nothing was modified.", 0]);
  /* the plan's crop outside its area: the command lets it through (it
     cannot see the working space), the gate stops it */
  const stray = addLayer(doc, "crop", { rect: { x: 400, y: 300, w: 500, h: 400 }, straightenDeg: 0 });
  check("the command alone accepts a crop rect that reaches outside", stray.ok, true);
  check("the gate refuses it", refusalFor(stray.ok ? stray.document : null, doc), "Refused: The crop selection reaches outside the image area it crops (800 × 600 after straightening). Nothing was modified.");
}

/* commands validate the output configuration before the gate sees it */
{
  const doc = baseDoc();
  const refused = (result: { ok: boolean; reason?: string }) => (result.ok ? "accepted" : result.reason);
  check("an unwritable format", refused(setExportSettings(doc, { format: "tiff" as never })), "That export format is not one the studio can write.");
  check("a quality of 101", refused(setExportSettings(doc, { qualityPct: 101 })), "Export quality must be between 40 and 100.");
  check("a size target on PNG", refused(setExportSettings(doc, { format: "png", targetKB: 200 })), "PNG is lossless — a size target can't apply to it.");
  check("an Apply that changed nothing returns the SAME document", setExportSettings(doc, { format: doc.exportSettings.format }), { ok: true, document: doc });
  const one = addLayer(doc, "resize");
  check("the second Resize layer is refused by the command", refused(one.ok ? addLayer(one.document, "resize") : one), "There is already a Resize layer — adjust it instead of adding another.");
  check("a blank document name", refused(renameDocument(doc, "  ")), "The document needs a name.");
  const withLayer = ok(addLayer(doc, "enhance"));
  check("a layer name with a line break", refused(renameLayer(withLayer, withLayer.layers[0]!.id, "a\nb")), "A layer name can't contain line breaks or control characters.");
}

/* the migration gate now refuses what it used to wave through */
{
  const doc = ok(addLayer(baseDoc(), "enhance"));
  const migrated = migrateDocument(doc);
  check("a whole document migrates to itself, layers and revision intact", [migrated.ok, migrated.document?.layers.length, migrated.document?.revision, migrated.document?.id === doc.id], [true, 1, 2, true]);
  const unknownLayer = { ...doc, layers: [{ ...doc.layers[0], type: "ai-mask" }] };
  check("an unknown layer type is refused at the gate", migrateDocument(unknownLayer).reason, "The document is malformed — This document holds a layer type this FreeSeak doesn't know — it was probably saved by a newer version.");
  const dup = { ...doc, layers: [...doc.layers, { ...doc.layers[0] }] };
  check("a duplicate id is refused at the gate", migrateDocument(dup).reason, "The document is malformed — Two layers share one id.");
  check("no revision survives the gate", migrateDocument({ ...doc, revision: NaN }).ok, false);
  check("an older schema with no upgrade step is refused honestly", migrateDocument({ ...doc, schemaVersion: 0 }).ok, false);
}

resetMemoryServices();
console.log(failures === 0 ? "\nALL RELIABILITY ENGINE TESTS PASSED" : `\n${failures} RELIABILITY ENGINE TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
