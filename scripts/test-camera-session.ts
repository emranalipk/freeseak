/* Camera startup session tests — run with: bun scripts/test-camera-session.ts
   Deterministic harness for the v1.9.1 startup sequence in
   src/lib/camera-session.ts: mocked media devices and a mocked video
   element, real timers for the bounded waits. Covers exactly the failure
   scenarios the corrective instructions list — these prove the SEQUENCE
   logic (error mapping, bounded waits, single retry, cleanup,
   cancellation); they do NOT prove real physical camera compatibility
   (that needs the device checklist in the delivery report). */
import {
  CAMERA_FRAMES_ERROR_MESSAGE,
  CAMERA_PLAYBACK_ERROR_MESSAGE,
  cameraFailure,
  runCameraStartup,
  waitForVideoCondition,
  type CameraStartupEvent,
  type CameraStartupIO,
} from "../src/lib/camera-session";

let failures = 0;
let passed = 0;
function check(label: string, actual: unknown, expected: unknown) {
  if (actual === expected) {
    passed++;
    console.log(`  ok  ${label}`);
  } else {
    failures++;
    console.error(`  FAIL  ${label}\n        got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
  }
}
function checkTrue(label: string, actual: unknown) {
  check(label, Boolean(actual), true);
}
const tick = (ms = 15) => new Promise<void>((r) => setTimeout(r, ms));

/* ---- fakes ---------------------------------------------------------------- */

interface FakeVideo {
  readyState: number;
  videoWidth: number;
  videoHeight: number;
  muted: boolean;
  playsInline: boolean;
  srcObject: MediaProvider | null;
  playCalls: number;
  playResults: Array<"resolve" | "reject">;
  setAttribute(_name: string, _value: string): void;
  addEventListener(_type: string, _listener: () => void): void;
  removeEventListener(_type: string, _listener: () => void): void;
  play(): Promise<void>;
  fire(_type: string): void;
  listenerCount(_type: string): number;
  attrs: Record<string, string>;
}

function makeVideo(): FakeVideo {
  const listeners = new Map<string, Array<() => void>>();
  const v: FakeVideo = {
    readyState: 0,
    videoWidth: 0,
    videoHeight: 0,
    muted: false,
    playsInline: false,
    srcObject: null,
    playCalls: 0,
    playResults: ["resolve"],
    attrs: {},
    setAttribute(name, value) {
      v.attrs[name] = value;
    },
    addEventListener(type, listener) {
      const arr = listeners.get(type) ?? [];
      arr.push(listener);
      listeners.set(type, arr);
    },
    removeEventListener(type, listener) {
      listeners.set(type, (listeners.get(type) ?? []).filter((l) => l !== listener));
    },
    play() {
      v.playCalls += 1;
      const r = v.playResults[Math.min(v.playCalls - 1, v.playResults.length - 1)];
      return r === "reject"
        ? Promise.reject(new DOMException("play() failed", "AbortError"))
        : Promise.resolve();
    },
    fire(type) {
      for (const l of [...(listeners.get(type) ?? [])]) l();
    },
    listenerCount(type) {
      return (listeners.get(type) ?? []).length;
    },
  };
  return v;
}

interface FakeStream {
  stream: MediaStream;
  stoppedCount: () => number;
}

function makeStream(facingMode?: string): FakeStream {
  let stopped = 0;
  const track = {
    kind: "video",
    stop: () => {
      stopped += 1;
    },
    getSettings: () => ({ facingMode }),
  };
  const stream = {
    getTracks: () => [track],
    getVideoTracks: () => [track],
  } as unknown as MediaStream;
  return { stream, stoppedCount: () => stopped };
}

type GumCall = { exactFacing: boolean };

function makeGUM(
  behavior: "resolve" | "overconstrained-then-resolve",
  stream: MediaStream,
  calls: GumCall[],
  _facingMode?: string,
): (_constraints: MediaStreamConstraints) => Promise<MediaStream> {
  return (_constraints) => {
    const exact = JSON.stringify(_constraints.video ?? {}).includes('"exact"');
    calls.push({ exactFacing: exact });
    if (behavior === "resolve") return Promise.resolve(stream);
    if (calls.length === 1) {
      return Promise.reject(new DOMException("no such lens", "OverconstrainedError"));
    }
    return Promise.resolve(stream);
  };
}

/** drive the mocked video to "first frame delivered" shortly after attach */
function deliverFirstFrame(v: FakeVideo, delayMs = 5): void {
  setTimeout(() => {
    v.readyState = 2;
    v.videoWidth = 640;
    v.videoHeight = 480;
    v.fire("loadeddata");
  }, delayMs);
}

async function run(io: Omit<CameraStartupIO, "onEvent" | "isCancelled">, isCancelled = () => false) {
  const events: CameraStartupEvent[] = [];
  await runCameraStartup({ ...io, onEvent: (e) => events.push(e), isCancelled });
  return events;
}

/* ---- 1–3: getUserMedia rejection mapping ---------------------------------- */
console.log("getUserMedia rejection mapping");
{
  const v = makeVideo();
  const gum = () => Promise.reject(new DOMException("denied", "NotAllowedError"));
  const events = await run({ mode: "environment", getUserMedia: gum, video: v });
  check("NotAllowedError → exactly one event", events.length, 1);
  const e = events[0] as Extract<CameraStartupEvent, { type: "failure" }>;
  check("NotAllowedError → denied state", e.type === "failure" && e.state, "denied");
  checkTrue("NotAllowedError → names the browser settings path", e.type === "failure" && e.message.includes("Permissions → Camera"));
  check("NotAllowedError → no stream attached", v.srcObject === null, true);
}
{
  const v = makeVideo();
  const gum = () => Promise.reject(new DOMException("busy", "NotReadableError"));
  const events = await run({ mode: "environment", getUserMedia: gum, video: v });
  const e = events[0] as Extract<CameraStartupEvent, { type: "failure" }>;
  check("NotReadableError → inuse state", e.type === "failure" && e.state, "inuse");
  checkTrue("NotReadableError → says the camera is busy", e.type === "failure" && e.message.includes("camera is busy"));
}
{
  const v = makeVideo();
  const calls: GumCall[] = [];
  /* NotFoundError on the EXACT request first triggers the relaxed retry;
     the relaxed request rejecting NotFoundError is a real "no camera" */
  const gum = (constraints: MediaStreamConstraints) => {
    calls.push({ exactFacing: JSON.stringify(constraints.video ?? {}).includes('"exact"') });
    return Promise.reject(new DOMException("none", "NotFoundError"));
  };
  const events = await run({ mode: "environment", getUserMedia: gum, video: v });
  const e = events[0] as Extract<CameraStartupEvent, { type: "failure" }>;
  check("NotFoundError twice → relaxed retry attempted", calls.length, 2);
  checkTrue("relaxed request is non-exact", calls[1]?.exactFacing === false);
  check("NotFoundError → error state", e.type === "failure" && e.state, "error");
  checkTrue("NotFoundError → offers the photo path", e.type === "failure" && e.message.includes("photo"));
}

/* ---- 4: play fails once, retry succeeds ------------------------------------ */
console.log("playback recovery (single retry)");
{
  const v = makeVideo();
  v.playResults = ["reject", "resolve"];
  const { stream, stoppedCount } = makeStream();
  const calls: GumCall[] = [];
  const gum = makeGUM("resolve", stream, calls);
  deliverFirstFrame(v);
  const events = await run({
    mode: "environment",
    getUserMedia: gum,
    video: v,
    enumerateDevices: () => Promise.resolve([{ kind: "videoinput" }, { kind: "videoinput" }, { kind: "audioinput" }]),
  });
  check("retry-after-failure → ready event", events.length === 1 && events[0].type, "ready");
  check("play attempted exactly twice", v.playCalls, 2);
  const r = events[0] as Extract<CameraStartupEvent, { type: "ready" }>;
  check("switch offered with 2 video inputs", r.type === "ready" && r.canSwitch, true);
  check("ownership passed — stream NOT stopped", stoppedCount(), 0);
  check("muted set as a property", v.muted, true);
  check("playsInline set as a property", v.playsInline, true);
  checkTrue("muted set as an attribute", "muted" in v.attrs);
  checkTrue("playsinline set as an attribute", "playsinline" in v.attrs);
}

/* ---- 5: play and retry both fail → real error, full cleanup ----------------- */
console.log("playback failure (both attempts)");
{
  const v = makeVideo();
  v.playResults = ["reject", "reject"];
  const { stream, stoppedCount } = makeStream();
  deliverFirstFrame(v);
  const events = await run({ mode: "environment", getUserMedia: () => Promise.resolve(stream), video: v });
  check("both plays failed → exactly one failure event", events.length, 1);
  const e = events[0] as Extract<CameraStartupEvent, { type: "failure" }>;
  check("playback failure state", e.type === "failure" && e.state, "error");
  checkTrue("playback failure message", e.type === "failure" && e.message === CAMERA_PLAYBACK_ERROR_MESSAGE);
  check("tracks stopped after failure", stoppedCount(), 1);
  check("srcObject cleared after failure", v.srcObject === null, true);
  check("play attempted exactly twice (one retry)", v.playCalls, 2);
}

/* ---- 6: video never becomes ready (timeout) --------------------------------- */
console.log("missing readiness (bounded timeout)");
{
  const v = makeVideo(); /* never fires events, never sets readyState */
  const { stream, stoppedCount } = makeStream();
  const t0 = Date.now();
  const events = await run({
    mode: "environment",
    getUserMedia: () => Promise.resolve(stream),
    video: v,
    timeouts: { framesMs: 40 },
  });
  const took = Date.now() - t0;
  checkTrue("startup did not hang (bounded)", took < 3000);
  const e = events[0] as Extract<CameraStartupEvent, { type: "failure" }>;
  check("no frames → failure event", e.type === "failure" && e.state, "error");
  checkTrue("frames failure message", e.type === "failure" && e.message === CAMERA_FRAMES_ERROR_MESSAGE);
  check("tracks stopped after timeout", stoppedCount(), 1);
  check("srcObject cleared after timeout", v.srcObject === null, true);
  const leaked =
    v.listenerCount("loadedmetadata") +
    v.listenerCount("loadeddata") +
    v.listenerCount("canplay") +
    v.listenerCount("playing") +
    v.listenerCount("error");
  check("all readiness listeners detached", leaked, 0);
}

/* ---- 7: metadata arrives but frames never do -------------------------------- */
console.log("metadata without frames");
{
  const v = makeVideo();
  const { stream, stoppedCount } = makeStream();
  setTimeout(() => {
    v.readyState = 1;
    v.fire("loadedmetadata");
  }, 5);
  const events = await run({
    mode: "environment",
    getUserMedia: () => Promise.resolve(stream),
    video: v,
    timeouts: { framesMs: 40 },
  });
  const e = events[0] as Extract<CameraStartupEvent, { type: "failure" }>;
  check("metadata-only → frames failure", e.type === "failure" && e.message === CAMERA_FRAMES_ERROR_MESSAGE, true);
  check("tracks stopped", stoppedCount(), 1);
}

/* ---- 8: stopped while startup is in progress -------------------------------- */
console.log("stop during startup");
{
  const v = makeVideo();
  const { stream, stoppedCount } = makeStream();
  let cancelled = false;
  let resolveGum: (_s: MediaStream) => void = () => undefined;
  const events: CameraStartupEvent[] = [];
  const pending = runCameraStartup({
    mode: "environment",
    getUserMedia: () => new Promise<MediaStream>((res) => { resolveGum = res; }),
    video: v,
    isCancelled: () => cancelled,
    onEvent: (e) => events.push(e),
  });
  await tick();
  cancelled = true; /* the user pressed Stop while the prompt was up */
  resolveGum(stream);
  await pending;
  await tick();
  check("cancelled attempt emits NOTHING", events.length, 0);
  check("cancelled attempt's tracks stopped", stoppedCount(), 1);
  check("cancelled attempt srcObject cleared", v.srcObject === null, true);
}

/* ---- 9: stale attempt cannot overwrite a newer attempt ----------------------- */
console.log("stale attempt vs newer attempt");
{
  const v = makeVideo();
  const a = makeStream();
  const b = makeStream();
  let attempt = 0;
  let resolveA: (_s: MediaStream) => void = () => undefined;
  const eventsA: CameraStartupEvent[] = [];
  const eventsB: CameraStartupEvent[] = [];
  /* attempt A: slow getUserMedia */
  const pendingA = runCameraStartup({
    mode: "environment",
    getUserMedia: () => new Promise<MediaStream>((res) => { resolveA = res; }),
    video: v,
    isCancelled: () => attempt !== 1,
    onEvent: (e) => eventsA.push(e),
  });
  await tick();
  attempt = 2; /* user pressed Retry → attempt B */
  deliverFirstFrame(v);
  const pendingB = runCameraStartup({
    mode: "environment",
    getUserMedia: () => Promise.resolve(b.stream),
    video: v,
    isCancelled: () => attempt !== 2,
    onEvent: (e) => eventsB.push(e),
  });
  await pendingB;
  await tick();
  check("newer attempt (B) became ready", eventsB.length === 1 && eventsB[0].type, "ready");
  resolveA(a.stream); /* the stale promise finally resolves */
  await pendingA;
  await tick();
  check("stale attempt (A) emits nothing", eventsA.length, 0);
  check("stale attempt's own tracks stopped", a.stoppedCount(), 1);
  check("newer attempt's tracks untouched", b.stoppedCount(), 0);
  check("video still shows the NEWER attempt's stream", v.srcObject === b.stream, true);
}

/* ---- 10: overconstrained fallback is announced, never silent ---------------- */
console.log("relaxed fallback notices");
{
  const v = makeVideo();
  const { stream } = makeStream("user"); /* device reports a front camera */
  const calls: GumCall[] = [];
  deliverFirstFrame(v);
  const events = await run({
    mode: "environment",
    getUserMedia: makeGUM("overconstrained-then-resolve", stream, calls),
    video: v,
  });
  const notice = events[0] as Extract<CameraStartupEvent, { type: "notice" }>;
  const ready = events[1] as Extract<CameraStartupEvent, { type: "ready" }>;
  check("fallback → notice then ready", notice?.type === "notice" && ready?.type === "ready", true);
  checkTrue("front-camera fallback is announced", notice?.text.includes("front (selfie) camera is in use") === true);
  check("relaxed request used after exact failed", calls.length, 2);
}
{
  const v = makeVideo();
  const { stream } = makeStream(undefined); /* no facingMode reported */
  const calls: GumCall[] = [];
  deliverFirstFrame(v);
  const events = await run({
    mode: "environment",
    getUserMedia: makeGUM("overconstrained-then-resolve", stream, calls),
    video: v,
  });
  const notice = events[0] as Extract<CameraStartupEvent, { type: "notice" }>;
  checkTrue("unreported lens is also announced", notice?.text.includes("didn't report a rear-camera lens") === true);
}

/* ---- direct cameraFailure mapping ------------------------------------------- */
console.log("cameraFailure mapping");
{
  const cases: Array<[string, string, string]> = [
    ["NotAllowedError", "denied", "Camera permission was denied"],
    ["SecurityError", "denied", "Camera permission was denied"],
    ["NotReadableError", "inuse", "camera is busy"],
    ["TrackStartError", "inuse", "camera is busy"],
    ["NotFoundError", "error", "No camera was found"],
    ["DevicesNotFoundError", "error", "No camera was found"],
  ];
  for (const [name, state, fragment] of cases) {
    const r = cameraFailure(new DOMException("x", name));
    check(`${name} → ${state}`, r.state, state);
    checkTrue(`${name} message mentions: ${fragment}`, r.message.includes(fragment));
  }
  const unknown = cameraFailure(new Error("mystery"));
  check("unknown error → error state with retry hint", unknown.state === "error" && unknown.message.includes("Retry"), true);
  check("null error does not throw", cameraFailure(null).state, "error");
}

/* ---- waitForVideoCondition direct checks ------------------------------------- */
console.log("waitForVideoCondition");
{
  const v = makeVideo();
  v.readyState = 2;
  v.videoWidth = 100;
  v.videoHeight = 100;
  const immediate = await waitForVideoCondition(v, () => v.videoWidth > 0, 1000);
  check("already-satisfied condition resolves immediately", immediate, true);
  check("no listeners attached for immediate case", v.listenerCount("loadeddata"), 0);
  const v2 = makeVideo();
  const failed = await waitForVideoCondition(v2, () => v2.readyState >= 2, 25);
  check("timeout resolves false", failed, false);
  const leaked =
    v2.listenerCount("loadedmetadata") +
    v2.listenerCount("loadeddata") +
    v2.listenerCount("canplay") +
    v2.listenerCount("playing") +
    v2.listenerCount("error");
  check("timeout detaches every listener", leaked, 0);
  const v3 = makeVideo();
  const errored = new Promise<boolean>((res) => {
    void waitForVideoCondition(v3, () => v3.readyState >= 2, 2000).then(res);
  });
  v3.fire("error");
  check("video error event resolves false", await errored, false);
}

console.log(
  failures === 0
    ? `\ntest-camera-session: PASS (${passed} checks)`
    : `\ntest-camera-session: FAIL (${failures} failure${failures > 1 ? "s" : ""} of ${passed + failures})`,
);
process.exit(failures === 0 ? 0 : 1);
