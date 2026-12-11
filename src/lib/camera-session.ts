/**
 * v1.9.1 (Correction B) — the QR Scanner's camera startup sequence, as a
 * standalone, deterministic, testable module (scripts/test-camera-session.ts
 * drives it with mocked media devices and a mocked video element — no new
 * dependency).
 *
 * Why this exists: the v1.9.0 startup retried video.play() after
 * `loadedmetadata` but silently ignored a second failure
 * (`await video.play().catch(() => undefined)`) and then went straight
 * into the decoding loop — the UI could show "Looking for a code" while
 * the video never actually started. It also waited for `loadedmetadata`
 * without a timeout, so a missing event could stall startup forever.
 *
 * The corrected sequence (runCameraStartup):
 *   1. request the camera — rear-first EXACT facingMode, relaxed only on
 *      a reported constraint failure (the fallback is announced, never
 *      silent — v1.9.0 behaviour preserved);
 *   2. attach the stream to the video element;
 *   3. set `muted` and `playsInline` as DOM properties AND attributes
 *      (React's muted prop does not always reach what iOS Safari checks);
 *   4. wait for real frame readiness — readyState ≥ 2 AND
 *      videoWidth/videoHeight > 0 — event-driven (loadedmetadata /
 *      loadeddata / canplay / playing) with a BOUNDED timeout as the
 *      safety net; listeners and timers are always detached;
 *   5. attempt video.play(); if it fails, wait for metadata only when
 *      still missing (bounded), then retry play() EXACTLY once;
 *   6. if the retry also fails — or frames never arrive — this is a real
 *      camera error: every track of the attempted stream is stopped,
 *      video.srcObject is cleared ONLY if it still holds this attempt's
 *      stream (identity-checked, so a newer attempt's stream is never
 *      touched), and a `failure` event is emitted. The component maps
 *      that to its error state with a useful message; Retry and the
 *      photo upload remain available. A playback failure is never
 *      silently ignored again;
 *   7. re-confirm frame readiness AFTER playback starts, and only then
 *      emit `ready` — the component may show the active scanning state
 *      and start the decode loop only after this point. The scanner can
 *      no longer claim to be active while the video is not producing
 *      frames;
 *   8. camera-identity notices (front-camera fallback) and the
 *      front/rear switch availability (enumerateDevices > 1 videoinput)
 *      are emitted alongside `ready`.
 *
 * Cancellation: the caller supplies isCancelled() (the component bumps a
 * generation counter on Stop/unmount/Retry). Every await is followed by
 * a check; a cancelled attempt stops its OWN tracks, clears its own
 * srcObject and emits nothing — so a stale startup attempt can never
 * overwrite a newer attempt's state, and stopping mid-startup cannot
 * leave a running stream behind.
 */

/* The video-element surface the startup sequence needs. Structural, so
   tests can drive it with a plain fake object. */
export interface CameraVideoElement {
  readyState: number;
  videoWidth: number;
  videoHeight: number;
  muted: boolean;
  playsInline: boolean;
  /* MediaProvider is the DOM's type for srcObject (a video could hold a
     MediaStream OR a MediaSource); the startup sequence only ever assigns
     MediaStream or null, and identity-checks before clearing */
  srcObject: MediaProvider | null;
  setAttribute(_name: string, _value: string): void;
  addEventListener(_type: string, _listener: () => void): void;
  removeEventListener(_type: string, _listener: () => void): void;
  play(): Promise<void>;
}

export type CameraFailureState = "denied" | "inuse" | "error";

export interface CameraStartupIO {
  /** "environment" (rear, preferred) or "user" (front) */
  mode: "environment" | "user";
  getUserMedia: (_constraints: MediaStreamConstraints) => Promise<MediaStream>;
  /** the live <video> element (already mounted — the component keeps it
      in the DOM from mount on, so there is no render/attach cycle) */
  video: CameraVideoElement | null;
  /** true once this attempt is stale (Stop pressed, Retry re-issued,
      component unmounted). Checked after EVERY await. */
  isCancelled: () => boolean;
  /** where the attempt reports notices, failures and readiness */
  onEvent: (_event: CameraStartupEvent) => void;
  /** optional — availability of a front/rear switch */
  enumerateDevices?: () => Promise<{ kind: string }[]>;
  /** bounds, in ms — defaults: frames 6000, metadata 2000 */
  timeouts?: { framesMs?: number; metadataMs?: number };
}

export type CameraStartupEvent =
  | { type: "notice"; text: string }
  | { type: "failure"; state: CameraFailureState; message: string }
  | { type: "ready"; stream: MediaStream; canSwitch: boolean };

export const CAMERA_PLAYBACK_ERROR_MESSAGE =
  "The camera connected, but the browser could not start video playback — closing other tabs or apps that may be using the camera usually fixes it. Press Retry, or scan from a photo below instead.";

export const CAMERA_FRAMES_ERROR_MESSAGE =
  "The camera connected but no picture arrived within a few seconds — another app may be holding it, or the device was slow to start. Press Retry, or scan from a photo below instead.";

/**
 * One place that turns a getUserMedia failure into (state, message).
 * The instructions name the actual browser settings path — "permission
 * denied" with no next step is how a scanner gets abandoned on mobile.
 * (Moved here from the component in v1.9.1 so the mapping is testable;
 * the component imports this instead of keeping its own copy.)
 */
export function cameraFailure(err: unknown): { state: CameraFailureState; message: string } {
  const name =
    typeof err === "object" && err !== null && "name" in err
      ? String((err as { name: unknown }).name)
      : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return {
      state: "denied",
      message:
        "Camera permission was denied. To allow it: Android Chrome — tap the lock (or ⓘ) icon beside the address bar, open Permissions → Camera → Allow, then press Retry below. iPhone Safari — open Settings → Apps → Safari → Camera → Allow (then reload this page). You can always scan from a photo instead.",
    };
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return {
      state: "inuse",
      message:
        "The camera is busy — another app or browser tab is using it right now. Close the other app or tab, then press Retry.",
    };
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return {
      state: "error",
      message:
        "No camera was found on this device. Scan from a photo or screenshot below — it reads the same codes.",
    };
  }
  return {
    state: "error",
    message:
      "The camera could not be started — this happens after an interrupted permission prompt or a browser hiccup. Press Retry, or scan from a photo instead.",
  };
}

/**
 * Wait for a video condition, event-driven, bounded. Attaches listeners
 * for the media readiness events, checks once up front, and resolves
 * false on timeout or a video `error` event. Listeners and the timer are
 * ALWAYS detached on settle — no leaked listeners, no unbounded wait.
 */
export function waitForVideoCondition(
  video: CameraVideoElement,
  condition: () => boolean,
  timeoutMs: number,
): Promise<boolean> {
  if (condition()) return Promise.resolve(true);
  return new Promise((resolve) => {
    let settled = false;
    const events = ["loadedmetadata", "loadeddata", "canplay", "playing"];
    const settle = (ok: boolean) => {
      if (settled) return;
      settled = true;
      for (const e of events) video.removeEventListener(e, check);
      video.removeEventListener("error", onFail);
      clearTimeout(timer);
      resolve(ok);
    };
    const check = () => {
      if (!settled && condition()) settle(true);
    };
    const onFail = () => settle(false);
    const timer = setTimeout(() => settle(false), timeoutMs);
    for (const e of events) video.addEventListener(e, check);
    video.addEventListener("error", onFail);
    check();
  });
}

/**
 * Run one camera startup attempt to completion. Emits at most one
 * terminal event (`ready` or `failure`), plus optional notices — and
 * NOTHING at all when the attempt is cancelled. Owns and fully cleans
 * up its own stream until ownership passes to the caller via `ready`.
 */
export async function runCameraStartup(io: CameraStartupIO): Promise<void> {
  const framesMs = io.timeouts?.framesMs ?? 6000;
  const metadataMs = io.timeouts?.metadataMs ?? 2000;
  const video = io.video;
  let stream: MediaStream | null = null;
  /* identity of the stream WE attached — srcObject is cleared only if
     the video still holds exactly this stream (never a newer attempt's) */
  let attached: MediaStream | null = null;

  const cleanup = () => {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    if (attached && video && video.srcObject === attached) {
      video.srcObject = null;
    }
    attached = null;
  };
  const cancelled = () => io.isCancelled();

  try {
    /* 1 — request the camera: rear-first EXACT, relaxed only on a
       reported constraint failure (announced later — never silent) */
    const exact: MediaTrackConstraints = {
      facingMode: { exact: io.mode },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    };
    const relaxed: MediaTrackConstraints = {
      facingMode: { ideal: io.mode },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    };
    let relaxedFallback = false;
    try {
      stream = await io.getUserMedia({ video: exact, audio: false });
    } catch (firstErr) {
      const name =
        typeof firstErr === "object" && firstErr !== null && "name" in firstErr
          ? String((firstErr as { name: unknown }).name)
          : "";
      if (name === "OverconstrainedError" || name === "NotFoundError") {
        relaxedFallback = true;
        stream = await io.getUserMedia({ video: relaxed, audio: false });
      } else {
        throw firstErr;
      }
    }
    if (cancelled()) {
      cleanup();
      return;
    }
    if (!stream) {
      cleanup();
      return;
    }

    if (!video) {
      /* the component always mounts the video, so this is defensive —
         but if it ever happens the stream must not be left running */
      cleanup();
      io.onEvent({
        type: "failure",
        state: "error",
        message: CAMERA_PLAYBACK_ERROR_MESSAGE,
      });
      return;
    }

    /* 2 + 3 — attach; properties AND attributes for iOS */
    video.srcObject = stream;
    attached = stream;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");

    /* 4 — frame readiness: readyState ≥ 2 AND real dimensions, bounded */
    const framesReady = () =>
      video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0;
    const metaReady = () => video.readyState >= 1;
    if (!(await waitForVideoCondition(video, framesReady, framesMs))) {
      cleanup();
      if (!cancelled()) {
        io.onEvent({ type: "failure", state: "error", message: CAMERA_FRAMES_ERROR_MESSAGE });
      }
      return;
    }
    if (cancelled()) {
      cleanup();
      return;
    }

    /* 5 — playback, with the bounded iOS recovery path: wait for
       metadata only if still missing, then retry EXACTLY once */
    try {
      await video.play();
    } catch {
      if (!metaReady()) {
        const meta = await waitForVideoCondition(video, metaReady, metadataMs);
        if (cancelled()) {
          cleanup();
          return;
        }
        if (!meta) {
          cleanup();
          if (!cancelled()) {
            io.onEvent({ type: "failure", state: "error", message: CAMERA_PLAYBACK_ERROR_MESSAGE });
          }
          return;
        }
      }
      try {
        await video.play();
      } catch {
        /* never silently ignored again — real error, full cleanup */
        cleanup();
        if (!cancelled()) {
          io.onEvent({ type: "failure", state: "error", message: CAMERA_PLAYBACK_ERROR_MESSAGE });
        }
        return;
      }
    }
    if (cancelled()) {
      cleanup();
      return;
    }

    /* 6 + 7 — confirm frames AFTER playback before declaring active */
    if (!framesReady() && !(await waitForVideoCondition(video, framesReady, framesMs))) {
      cleanup();
      if (!cancelled()) {
        io.onEvent({ type: "failure", state: "error", message: CAMERA_FRAMES_ERROR_MESSAGE });
      }
      return;
    }
    if (cancelled()) {
      cleanup();
      return;
    }

    /* camera-identity notices — no silent front-camera swap (v1.9.0) */
    const settings = stream.getVideoTracks()[0]?.getSettings?.() ?? {};
    if (io.mode === "environment" && settings.facingMode && settings.facingMode !== "environment") {
      io.onEvent({
        type: "notice",
        text: "No rear camera was available, so the front (selfie) camera is in use. Switch camera below if the device has a rear lens.",
      });
    } else if (relaxedFallback && !settings.facingMode) {
      io.onEvent({
        type: "notice",
        text: "This device didn't report a rear-camera lens — its default camera is in use.",
      });
    }
    if (cancelled()) {
      cleanup();
      return;
    }

    /* 8 — switch availability: only when the device really has >1 camera */
    let canSwitch = false;
    if (io.enumerateDevices) {
      try {
        canSwitch = (await io.enumerateDevices()).filter((d) => d.kind === "videoinput").length > 1;
      } catch {
        canSwitch = false;
      }
      if (cancelled()) {
        cleanup();
        return;
      }
    }

    /* ownership passes to the component here */
    io.onEvent({ type: "ready", stream, canSwitch });
    attached = null; /* no longer ours to stop or detach */
    stream = null;
  } catch (err) {
    cleanup();
    if (!cancelled()) {
      const failure = cameraFailure(err);
      io.onEvent({ type: "failure", state: failure.state, message: failure.message });
    }
  }
}
