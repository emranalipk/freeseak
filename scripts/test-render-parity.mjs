#!/usr/bin/env node
/**
 * FreeSeak Image Studio — preview ↔ export parity suite (v1.16.0, task 6
 * of the reliability plan).
 *
 * The preview and the export must follow the SAME document operations; the
 * only allowed differences are documented quality steps. This suite opens
 * real images in headless Chromium through the real asset decoder, builds
 * documents with the real layer commands, renders each one with the real
 * render engine (preview AND full-resolution export, enhance worker
 * included), exports real files and compares the pixels.
 *
 * Comparison rules (plan section 6.3):
 *   - dimensions and crop geometry: exact
 *   - deterministic pixel operations (transform, crop, tone, retouch,
 *     privacy, resize): pixel-identical. An export's edge budget is never
 *     below the preview's rung, so a document whose whole chain fits that
 *     rung is exported through exactly the preview's chain — the same
 *     resampling, in the same order
 *   - JPEG re-encoding: a defined, printed tolerance — never byte-for-byte
 *   - a preview at working scale below 1 (a source larger than the preview
 *     rung, or the interactive 1.6 MP budget of the enhance step): compared
 *     by block means against the full-resolution export
 *   - an export above the preview rung works at its full output
 *     resolution: compared by block means against the preview
 *
 * The engine rule this suite guards (v1.16.0): every stage of an export
 * carries at least the share of the pass scale the later stages need.
 * Throttled to the final edge alone, a flipped photo cropped square
 * exported at three quarters of the chosen size with no warning, and a
 * resize after a rotate upscaled a throttled intermediate. Case N pins
 * the export size, case A the sharpness.
 *
 * The browser side is scripts/parity/entry.ts, bundled here with `bun build`
 * and served next to the real enhance worker (the engine loads
 * /enhance-worker.js from the site root).
 *
 * Usage: node scripts/test-render-parity.mjs
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const buildDir = path.join(root, ".next", "parity");

let passed = 0;
const failures = [];
const skipped = [];
const pageErrors = [];
const consoleErrors = [];
const downloads = [];

function check(label, got, want) {
  const g = JSON.stringify(got);
  const w = JSON.stringify(want);
  if (g === w) {
    passed += 1;
    console.log(`PASS  ${label}`);
  } else {
    failures.push(label);
    console.log(`FAIL  ${label}\n      want ${w}\n      got  ${g}`);
  }
}

const maxDiff = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

function near(label, got, want, tol) {
  const d = maxDiff(got, want);
  if (d <= tol) {
    passed += 1;
    console.log(`PASS  ${label}`);
  } else {
    failures.push(label);
    console.log(`FAIL  ${label} (tolerance ${tol})\n      want ${JSON.stringify(want)}\n      got  ${JSON.stringify(got)}`);
  }
}

function nearEach(label, gotList, wantList, tol) {
  const d = Math.max(...gotList.map((g, i) => maxDiff(g, wantList[i])));
  if (d <= tol) {
    passed += 1;
    console.log(`PASS  ${label}`);
  } else {
    failures.push(label);
    console.log(`FAIL  ${label} (tolerance ${tol})\n      want ${JSON.stringify(wantList)}\n      got  ${JSON.stringify(gotList)}`);
  }
}

const info = (label, value) => console.log(`INFO  ${label}: ${JSON.stringify(value)}`);
const skip = (label, why) => {
  skipped.push(label);
  console.log(`SKIP  ${label} — ${why}`);
};

/* ---- the levels formula, written out independently of the engine ------- */

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const levels = (v, l) => {
  const lo = Math.min(l.inBlack, l.inWhite);
  const span = Math.max(1, Math.max(l.inBlack, l.inWhite) - lo);
  const outLo = Math.min(l.outBlack, l.outWhite);
  return Math.round(outLo + clamp01((v - lo) / span) * Math.abs(l.outWhite - l.outBlack));
};

const L_TONE = { inBlack: 20, inGamma: 1, inWhite: 240, outBlack: 5, outWhite: 250 };
const L_WIDE = { inBlack: 30, inGamma: 1, inWhite: 220, outBlack: 12, outWhite: 246 };

/* ---- file construction (EXIF orientation, ICC profiles) ----------------- */

const ascii = (s) => Array.from(s, (ch) => ch.charCodeAt(0));
const be16 = (n) => [(n >> 8) & 255, n & 255];
const be32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const fixed = (v) => be32(Math.round(v * 65536));
const sig = (s) => ascii(s);
/** FNV-1a over a byte array — the same hash the harness reports for a file's ICC block */
const fnv1a = (bytes) => {
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h;
};

function withMarker(jpeg, marker, payload) {
  const len = payload.length + 2;
  return [0xff, 0xd8, 0xff, marker, (len >> 8) & 255, len & 255, ...payload, ...jpeg.slice(2)];
}

/** a JPEG whose EXIF IFD0 carries only the orientation tag */
const withExifOrientation = (jpeg, orientation) =>
  withMarker(jpeg, 0xe1, [
    ...ascii("Exif\u0000\u0000"),
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // TIFF header, big-endian
    0x00, 0x01, // one entry
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation, 0x00, 0x00, // tag 0x0112, SHORT, 1 value
    0x00, 0x00, 0x00, 0x00, // no further IFD
  ]);

/** a JPEG carrying an ICC profile in its APP2 segment */
const withIcc = (jpeg, profile) =>
  withMarker(jpeg, 0xe2, [...ascii("ICC_PROFILE\u0000"), 1, 1, ...profile]);

const xyzTag = (x, y, z) => [...sig("XYZ "), 0, 0, 0, 0, ...fixed(x), ...fixed(y), ...fixed(z)];
const gammaTag = (g) => [...sig("curv"), 0, 0, 0, 0, 0, 0, 0, 1, ...be16(Math.round(g * 256))];
const textTag = (s) => {
  const b = [...ascii(s), 0];
  while (b.length % 4) b.push(0);
  return [...sig("text"), 0, 0, 0, 0, ...b];
};

/** an ICC v2 display profile with sRGB primaries and a single gamma */
function iccProfile(gamma, label) {
  const tags = {
    desc: textTag(label),
    cprt: textTag("FreeSeak parity suite"),
    wtpt: xyzTag(0.3127, 0.329, 0.3583),
    rXYZ: xyzTag(0.43607, 0.22249, 0.01392),
    gXYZ: xyzTag(0.38515, 0.71687, 0.09708),
    bXYZ: xyzTag(0.14307, 0.06061, 0.7141),
    rTRC: gammaTag(gamma),
    gTRC: gammaTag(gamma),
    bTRC: gammaTag(gamma),
  };
  const order = Object.keys(tags);
  const table = [];
  const body = [];
  for (const name of order) {
    const data = tags[name];
    table.push(...sig(name), ...be32(128 + 4 + 12 * order.length + body.length), ...be32(data.length));
    body.push(...data);
    while (body.length % 4) body.push(0);
  }
  const header = [
    0, 0, 0, 0, // profile size — written below
    0, 0, 0, 0, // preferred CMM — none
    0x02, 0x10, 0x00, 0x00, // version 2.1
    ...sig("mntr"), ...sig("RGB "), ...sig("XYZ "), // device class, data colour space, connection space
    0x07, 0xe8, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, // 2024-01-01 00:00:00
    ...sig("acsp"), ...sig("APPL"),
    0, 0, 0, 0, // flags
    0, 0, 0, 0, // manufacturer
    0, 0, 0, 0, // model
    0, 0, 0, 0, 0, 0, 0, 0, // device attributes
    0, 0, 0, 0, // rendering intent
    0x00, 0x00, 0xf6, 0xd6, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0xd3, 0x2d, // D50
    0, 0, 0, 0, // creator
    ...Array(16).fill(0), // profile id
    ...Array(28).fill(0), // reserved
  ];
  if (header.length !== 128) throw new Error(`ICC header is ${header.length} bytes, not 128`);
  const size = 128 + 4 + 12 * order.length + body.length;
  return [...be32(size), ...header.slice(4), ...be32(order.length), ...table, ...body];
}

/* ---- reading a matrix/TRC profile and converting to sRGB ------------------ */

const SRGB_FROM_D50 = [
  [3.1338561, -1.6168667, -0.4906146],
  [-0.9787684, 1.9161415, 0.033454],
  [0.0719453, -0.2289914, 1.4052427],
];
const srgbEncode = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

function parseMatrixProfile(p) {
  if (p.length < 132 || String.fromCharCode(...p.slice(36, 40)) !== "acsp") return null;
  const u32 = (o) => ((p[o] * 256 + p[o + 1]) * 256 + p[o + 2]) * 256 + p[o + 3];
  const s15 = (o) => ((p[o] << 24) | (p[o + 1] << 16) | (p[o + 2] << 8) | p[o + 3]) / 65536;
  const text = (o, n) => String.fromCharCode(...p.slice(o, o + n));
  const tags = new Map();
  const count = u32(128);
  for (let i = 0; i < count; i += 1) {
    const e = 132 + 12 * i;
    tags.set(text(e, 4), { off: u32(e + 4) });
  }
  const xyz = (name) => {
    const t = tags.get(name);
    return t ? [s15(t.off + 8), s15(t.off + 12), s15(t.off + 16)] : null;
  };
  const curve = (t) => {
    if (!t) return null;
    const type = text(t.off, 4);
    const n = u32(t.off + 8);
    const s = (k) => s15(t.off + 12 + 4 * k);
    if (type === "curv" && n === 1) {
      const g = (p[t.off + 12] * 256 + p[t.off + 13]) / 256;
      return (v) => Math.pow(v, g);
    }
    if (type === "curv") {
      const at = (i) => (p[t.off + 12 + 2 * i] * 256 + p[t.off + 13 + 2 * i]) / 65535;
      return (v) => {
        const f = v * (n - 1);
        const lo = Math.floor(f);
        const hi = Math.min(n - 1, lo + 1);
        return at(lo) + (at(hi) - at(lo)) * (f - lo);
      };
    }
    if (type === "para") {
      const fn = p[t.off + 8];
      const g = s(0);
      const a = s(1);
      const b = s(2);
      const c = s(3);
      const d = fn >= 2 ? s(4) : 0;
      const e = fn >= 3 ? s(5) : 0;
      const f = fn === 4 ? s(6) : 0;
      const cut = fn >= 3 ? d : -b / a;
      return (v) => (v >= cut ? Math.pow(a * v + b, g) + e : c * v + f);
    }
    return null;
  };
  const r = xyz("rXYZ");
  const g = xyz("gXYZ");
  const b = xyz("bXYZ");
  const f = [curve(tags.get("rTRC")), curve(tags.get("gTRC")), curve(tags.get("bTRC"))];
  if (!r || !g || !b || f.some((x) => x === null)) return null;
  return {
    m: [
      [r[0], g[0], b[0]],
      [r[1], g[1], b[1]],
      [r[2], g[2], b[2]],
    ],
    f,
  };
}

function profileToSrgb(c, parsed) {
  const lin = c.map((v, i) => clamp01(parsed.f[i](v / 255)));
  const xyz = parsed.m.map((row) => row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2]);
  return SRGB_FROM_D50.map((row) => 255 * srgbEncode(clamp01(row[0] * xyz[0] + row[1] * xyz[1] + row[2] * xyz[2])));
}

function findWideProfile() {
  const wanted = ["rommrgb.icc", "ProPhotoRgb.icc", "ProPhoto.icc", "a98.icc", "AdobeRGB1998.icc", "AdobeRGB.icc"];
  const walk = (dir, depth) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return null;
    }
    for (const name of wanted) {
      const file = path.join(dir, name);
      if (fs.existsSync(file)) return file;
    }
    if (depth === 0) return null;
    for (const entry of entries) {
      if (entry.isDirectory() && !wanted.includes(entry.name)) {
        const found = walk(path.join(dir, entry.name), depth - 1);
        if (found) return found;
      }
    }
    return null;
  };
  return ["/usr/share/color/icc", "/usr/local/share/color/icc"].map((d) => walk(d, 2)).find(Boolean) ?? null;
}

/* ---- harness build + static server --------------------------------------- */

function buildHarness() {
  fs.rmSync(buildDir, { recursive: true, force: true });
  fs.mkdirSync(buildDir, { recursive: true });
  const built = spawnSync(
    "bun",
    ["build", path.join(root, "scripts", "parity", "entry.ts"), "--outdir", buildDir, "--target", "browser"],
    { encoding: "utf8" },
  );
  if (built.status !== 0) {
    console.log(built.stdout);
    console.error(built.stderr);
    throw new Error("bun build failed for scripts/parity/entry.ts");
  }
  for (const file of ["enhance-worker.js", "enhance-auto.js"]) {
    fs.copyFileSync(path.join(root, "public", file), path.join(buildDir, file));
  }
  fs.writeFileSync(
    path.join(buildDir, "index.html"),
    '<!doctype html><html><head><meta charset="utf-8"><link rel="icon" href="data:,"><title>parity</title></head><body><script src="./entry.js"></script></body></html>',
  );
}

function serve(dir) {
  const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8" };
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent((req.url ?? "/").split("?")[0]);
    const file = path.join(dir, rel);
    if (!file.startsWith(dir) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` })),
  );
}

/* ---- driver helpers ------------------------------------------------------ */

let page = null;

const call = (name, arg) => page.evaluate(([n, a]) => window.__parity[n](a), [name, arg]);
const callArgs = (name, args) => page.evaluate(([n, a]) => window.__parity[n](...a), [name, args]);
const px = (handle, x, y) => callArgs("sample", [handle, x, y]);
const preview = (docId) => call("preview", docId);
const exportCanvas = (docId) => call("exportCanvas", docId);
const dims = (r) => [r.width, r.height];

async function same(label, a, b) {
  const c = await callArgs("compare", [a, b]);
  check(label, [c.sameDims, c.max, c.over], [true, 0, 0]);
  return c;
}

async function openBytes(bytes, blobId, mime, name) {
  const blob = blobId ?? (await call("makeBlob", { bytes, mime })).id;
  const asset = await call("openImage", { blobId: blob, name, mime });
  const doc = (await call("newDoc", { asset: asset.id, name })).id;
  const source = await call("sourcePixels", asset.id);
  return { asset, doc, source };
}

async function openPainted(spec, mime, name) {
  const blob = await call("paint", { spec, mime });
  const asset = await call("openImage", { blobId: blob.id, name, mime });
  const doc = (await call("newDoc", { asset: asset.id, name })).id;
  const source = await call("sourcePixels", asset.id);
  return { asset, doc, source };
}

async function edit(doc, op) {
  const r = await call("apply", { docId: doc, op });
  const how = op.settings && op.settings.mode ? ` (${op.settings.mode})` : op.settings && op.settings.percent ? ` (${op.settings.percent} %)` : "";
  check(`layer accepted — ${op.type}${how}`, r.ok ? "accepted" : r.reason, "accepted");
  return r;
}

async function exportAs(doc, patch) {
  const r = await callArgs("exportSettings", [doc, patch]);
  check(`export settings accepted — ${JSON.stringify(patch)}`, r.ok ? "accepted" : r.reason, "accepted");
}

/**
 * the encoded file against the canvas it was made from. A PNG/WebP is
 * lossless; a JPEG is a documented lossy step — on a tiny picture with
 * hard, saturated colour edges the format's chroma subsampling moves
 * single pixels near those edges by a lot while the picture as a whole
 * stays close (the mean) and no 8×8 block is wrong on average.
 */
async function jpegCheck(prefix, file, canvas, maxMean = 3) {
  const c = await callArgs("compare", [file.handle, canvas.handle, { tolerance: 16 }]);
  const overPct = (100 * c.over) / c.pixels;
  const blocks = await callArgs("blockCompare", [file.handle, canvas.handle, 8]);
  info(`${prefix} the encoded file against the canvas it came from`, {
    meanAbsDiff: Number(c.mean.toFixed(3)),
    max: c.max,
    pixelsOver16Pct: Number(overPct.toFixed(3)),
    worstBlockMeanDiff8x8: Number(blocks.max.toFixed(2)),
  });
  check(`${prefix} the file decodes to the export dimensions`, [file.width, file.height], dims(canvas));
  check(`${prefix} the file stays inside the encoding tolerance (mean, 8×8 block means)`, [c.mean <= maxMean, blocks.max <= 12], [true, true]);
}

const cornerPixels = async (handle, spots) => Promise.all(spots.map(([x, y]) => px(handle, x, y)));

/* ---- the cases ---------------------------------------------------------- */

async function normalJpeg() {
  console.log("\n== A. Normal JPEG — turn, crop, levels, half size ==");
  const c = await openPainted({ kind: "photo", w: 320, h: 200 }, "image/jpeg", "holiday.jpg");
  await edit(c.doc, { type: "transform", rotation: 90 });
  const turned = await preview(c.doc);
  check("A1 a 90° turn swaps width and height", dims(turned), [200, 320]);
  // clockwise: turned (x, y) is the old (y, 199 − x)
  const spots = [
    [10, 10],
    [100, 160],
    [190, 310],
  ];
  await nearEach(
    "A2 the turned picture is the old one turned clockwise",
    await cornerPixels(turned.handle, spots),
    await Promise.all(spots.map(([x, y]) => px(c.source, y, 199 - x))),
    2,
  );
  await edit(c.doc, { type: "crop", rect: { x: 20, y: 40, w: 160, h: 240 } });
  const cropped = await preview(c.doc);
  const croppedExport = await exportCanvas(c.doc);
  check("A3 the crop is exactly the selection, in preview and export", [dims(cropped), dims(croppedExport)], [
    [160, 240],
    [160, 240],
  ]);
  // crop (x, y) is turned (x + 20, y + 40), which is the old (y + 40, 179 − x)
  const cropSpots = [
    [0, 0],
    [159, 0],
    [0, 239],
    [60, 200],
  ];
  await nearEach(
    "A4 every tested crop pixel is the matching old pixel (geometry is exact)",
    await cornerPixels(cropped.handle, cropSpots),
    await Promise.all(cropSpots.map(([x, y]) => px(c.source, y + 40, 179 - x))),
    2,
  );
  await same("A5 a crop at scale 1 is identical in preview and export", cropped.handle, croppedExport.handle);

  await edit(c.doc, { type: "tone", settings: { levels: L_TONE } });
  const toned = await preview(c.doc);
  const residual = await callArgs("mapResidual", [toned.handle, cropped.handle, "identity", L_TONE]);
  info("A6 levels residual against the hand formula", { max: residual.max, mean: Number(residual.mean.toFixed(4)) });
  check("A6 levels: every channel follows the documented levels formula", residual.max <= 1, true);

  await edit(c.doc, { type: "resize", settings: { mode: "percentage", percent: 50 } });
  const small = await preview(c.doc);
  const full = await exportCanvas(c.doc);
  check("A7 half size: preview and export are both exactly 80×120", [dims(small), dims(full)], [
    [80, 120],
    [80, 120],
  ]);
  await same("A8 all deterministic stages together: preview and export are pixel-identical", small.handle, full.handle);
  // final (30, 100) is the old roof (240, 119), toned
  await near(
    "A9 the resized export carries the toned colour",
    await px(full.handle, 30, 100),
    [levels(200, L_TONE), levels(30, L_TONE), levels(30, L_TONE), 255],
    2,
  );
  const file = await call("exportFile", c.doc);
  await jpegCheck("A10", file, full);
  check("A11 the file name says the picture was edited and carries the brand", [
    file.fileName.startsWith("holiday-edited"),
    file.fileName.includes("freeseak"),
    file.fileName.endsWith(".jpg"),
    file.mime,
  ], [true, true, true, "image/jpeg"]);
}

async function transparentPng() {
  console.log("\n== B. Transparent PNG — alpha, white matte, half size ==");
  const c = await openPainted({ kind: "alpha", w: 240, h: 160 }, "image/png", "sticker.png");
  const stats = await call("alphaStats", c.source);
  check("B1 the source carries transparent, opaque and partial pixels", [stats.zero > 0, stats.full > 0, stats.partial > 12], [
    true,
    true,
    true,
  ]);
  const pv = await preview(c.doc);
  const full = await exportCanvas(c.doc);
  await same("B2 an unedited preview is the decoded source, channel for channel", pv.handle, c.source);
  await same("B3 an unedited export render is the decoded source, channel for channel", full.handle, c.source);
  const png = await call("exportFile", c.doc);
  check("B4 a PNG source exports as PNG under its own name and the brand", [
    png.mime,
    png.fileName.startsWith("sticker"),
    png.fileName.includes("freeseak"),
    png.fileName.endsWith(".png"),
  ], ["image/png", true, true, true]);
  await same("B5 a PNG export is lossless — the file is the export canvas", png.handle, full.handle);
  check("B6 alpha is preserved through preview and PNG export (counts and distinct values)", [
    await call("alphaStats", pv.handle),
    await call("alphaStats", png.handle),
  ], [stats, stats]);

  const semi = await px(c.source, 175, 130);
  await near("B7 a 50 % pixel keeps its colour and alpha (canvas premultiplied rounding included)", semi, [200, 40, 120, 128], 2);
  await nearEach(
    "B8 the 50 % pixel is identical in preview, export render and PNG file",
    await Promise.all([px(pv.handle, 175, 130), px(full.handle, 175, 130), px(png.handle, 175, 130)]),
    [semi, semi, semi],
    0,
  );
  check(
    "B9 a hard transparent edge is exactly preserved",
    await Promise.all([px(pv.handle, 19, 30), px(pv.handle, 20, 30), px(png.handle, 19, 30), px(png.handle, 20, 30)]),
    [
      [0, 0, 0, 0],
      [255, 0, 0, 255],
      [0, 0, 0, 0],
      [255, 0, 0, 255],
    ],
  );

  // JPEG export: the defined white background
  await exportAs(c.doc, { format: "jpeg" });
  const jpg = await call("exportFile", c.doc);
  const clear = await px(jpg.handle, 5, 5);
  const semiJpg = await px(jpg.handle, 175, 130);
  const redJpg = await px(jpg.handle, 60, 60);
  const range = await call("lumaStats", jpg.handle);
  const expectedSemi = semi.slice(0, 3).map((v) => Math.round((v * semi[3]) / 255 + 255 - semi[3]));
  check("B10 a JPEG export of a transparent picture is composed on the white matte and says so", [
    jpg.needsMatte,
    jpg.notes.includes("Transparent areas were flattened onto white — JPG has no transparency."),
    jpg.fileName,
  ], [true, true, "sticker-freeseak.jpg"]);
  await nearEach("B11 transparent areas become white, opaque areas keep their colour", [clear, redJpg], [
    [255, 255, 255, 255],
    [255, 0, 0, 255],
  ], 3);
  await near("B12 a 50 % pixel is composited over white exactly as defined", semiJpg, [...expectedSemi, 255], 3);
  info("B13 lightest and darkest pixel of the JPEG", { min: range.min, max: range.max });
  check("B13 nothing is flattened to black", range.min >= 60, true);

  await exportAs(c.doc, { format: "keep" });
  await edit(c.doc, { type: "tone", settings: { levels: L_TONE } });
  const toned = await preview(c.doc);
  const rgbOnly = await callArgs("compare", [toned.handle, c.source, { alpha: false }]);
  check("B14 levels change the colour and never touch alpha", [rgbOnly.over > 0, await call("alphaStats", toned.handle)], [true, stats]);
  await edit(c.doc, { type: "resize", settings: { mode: "percentage", percent: 50 } });
  const small = await preview(c.doc);
  const half = await exportCanvas(c.doc);
  check("B15 half size: 120×80 in preview and export", [dims(small), dims(half)], [
    [120, 80],
    [120, 80],
  ]);
  await same("B16 resampled alpha is identical in preview and export", small.handle, half.handle);
  const smallStats = await call("alphaStats", small.handle);
  check("B17 a half-size transparent picture still has transparent and opaque areas", [smallStats.zero > 0, smallStats.full > 0], [
    true,
    true,
  ]);
}

async function matteColours() {
  console.log("\n== C. The defined background — white and black mattes ==");
  const pairs = [
    [100, 128],
    [255, 128],
    [40, 128],
    [255, 255],
    [0, 255],
  ];
  const made = await call(
    "pixels",
    pairs.map(([c, a]) => [c, c, c, a]),
  );
  const black = await callArgs("matte", [made, "#000000"]);
  const white = await callArgs("matte", [made, "#ffffff"]);
  const wantBlack = pairs.map(([c, a]) => {
    const v = Math.round((c * a) / 255);
    return [v, v, v, 255];
  });
  const wantWhite = wantBlack.map((p, i) => p.map((v, k) => (k === 3 ? 255 : Math.min(255, v + 255 - pairs[i][1]))));
  await nearEach("C1 a black matte composites every semi-transparent pixel exactly", await cornerPixels(black, pairs.map((_p, i) => [i, 0])), wantBlack, 1);
  await nearEach("C2 a white matte composites every semi-transparent pixel exactly", await cornerPixels(white, pairs.map((_p, i) => [i, 0])), wantWhite, 1);

  const mimePairs = [
    ["image/jpeg", "jpeg", false],
    ["image/png", "png", false],
    ["image/png", "jpeg", true],
    ["image/webp", "jpeg", true],
    ["image/png", "webp", false],
    ["image/jpeg", "png", false],
  ];
  check(
    "C3 the matte is applied for JPEG output of a transparent-capable source — and only then",
    await Promise.all(mimePairs.map(([m, f]) => callArgs("needsMatte", [m, f]))),
    mimePairs.map(([, , want]) => want),
  );
}

async function veryLarge() {
  console.log("\n== D. Very large image — 4200×2600, crop, levels in strips, 25 % ==");
  const W = 4200;
  const H = 2600;
  const c = await openPainted({ kind: "gradient", w: W, h: H }, "image/jpeg", "panorama.jpg");
  check("D1 the source is admitted at its full size", [c.asset.width, c.asset.height], [W, H]);
  await edit(c.doc, { type: "crop", rect: { x: 600, y: 400, w: 3000, h: 2000 } });
  await edit(c.doc, { type: "tone", settings: { levels: L_WIDE } });
  await edit(c.doc, { type: "resize", settings: { mode: "percentage", percent: 25 } });
  const pv = await preview(c.doc);
  const full = await exportCanvas(c.doc);
  check("D2 the export is the full-size document: a 3000×2000 selection at 25 %", dims(full), [750, 500]);
  check("D3 the export pass runs at scale 1", full.passScale, 1);
  info("D4 the working resolution of a 10.9 MP photo", { passScale: Number(pv.passScale.toFixed(5)), dims: dims(pv) });
  check("D4 the preview delivers the document size: its working canvas is bounded by the preview rung, not by the output", [
    dims(pv),
    pv.passScale,
  ], [[750, 500], 1]);
  const v = (x) => Math.round((x * 255) / (W - 1));
  const points = [0, 100, 374, 600, 749];
  const want = points.map((x) => {
    const s = 600 + 4 * x;
    const mean = Math.round((v(s) + v(s + 1) + v(s + 2) + v(s + 3)) / 4);
    const o = levels(mean, L_WIDE);
    return [o, o, o, 255];
  });
  await nearEach(
    "D5 the export carries the cropped, toned gradient at full resolution",
    await cornerPixels(full.handle, points.map((x) => [x, 250])),
    want,
    2,
  );
  await nearEach(
    "D6 the preview shows the same toned gradient",
    await cornerPixels(pv.handle, points.map((x) => [Math.round(x * pv.passScale), Math.round(250 * pv.passScale)])),
    want,
    2,
  );
  await same("D7 the 10.9 MP photo's preview and export are pixel-identical — both chains run inside the preview rung", pv.handle, full.handle);
  const file = await call("exportFile", c.doc);
  await jpegCheck("D8", file, full, 1.5);
}

async function portrait() {
  console.log("\n== E. Portrait image — mirrors, one side, enhance ==");
  const c = await openPainted({ kind: "portrait", w: 240, h: 400 }, "image/png", "portrait.png");
  await edit(c.doc, { type: "transform", flipH: true });
  const mirrored = await preview(c.doc);
  const spots = [
    [0, 200],
    [239, 200],
    [120, 190],
    [30, 20],
  ];
  await nearEach(
    "E1 a horizontal mirror swaps left and right, pixel for pixel",
    await cornerPixels(mirrored.handle, spots),
    await Promise.all(spots.map(([x, y]) => px(c.source, 239 - x, y))),
    0,
  );
  await edit(c.doc, { type: "resize", settings: { mode: "oneSide", side: "h", sidePx: 200 } });
  const half = await preview(c.doc);
  check("E2 one side at 200 px gives exactly 120×200", dims(half), [120, 200]);
  await nearEach(
    "E3 the half-size picture keeps the mirrored geometry",
    await Promise.all([px(half.handle, 10, 100), px(half.handle, 109, 100)]),
    [await px(c.source, 219, 200), await px(c.source, 20, 200)],
    1,
  );

  await edit(c.doc, { type: "enhance", settings: { denoise: 20, sharpen: 35, saturation: 6, brightness: 4 } });
  const pv = await preview(c.doc);
  const full = await exportCanvas(c.doc);
  const changed = await callArgs("compare", [pv.handle, half.handle, { tolerance: 3 }]);
  const share = (100 * changed.over) / changed.pixels;
  info("E4 share of pixels the enhance stage changes by more than 3 levels", Number(share.toFixed(2)) + " %");
  check("E4 the enhance stage visibly changes the picture", share > 5, true);
  await same("E5 the worker-fed enhance result is identical in preview and export", pv.handle, full.handle);
  await same("E6 a second export pass is identical (deterministic enhance)", full.handle, (await exportCanvas(c.doc)).handle);
  const file = await call("exportFile", c.doc);
  await same("E7 a PNG export of an enhanced picture is lossless", file.handle, full.handle);

  const d = await openPainted({ kind: "photo", w: 320, h: 200 }, "image/png", "lake.png");
  await edit(d.doc, { type: "transform", flipV: true });
  const flipped = await preview(d.doc);
  const up = [
    [5, 5],
    [5, 194],
    [250, 30],
  ];
  await nearEach(
    "E8 a vertical mirror swaps top and bottom, pixel for pixel",
    await cornerPixels(flipped.handle, up),
    await Promise.all(up.map(([x, y]) => px(d.source, x, 199 - y))),
    0,
  );
}

async function exifOrientation() {
  console.log("\n== F. Image with EXIF orientation ==");
  const painted = await call("paint", { spec: { kind: "corners", w: 320, h: 200 }, mime: "image/jpeg" });
  const bytes = await call("bytesOf", painted.id);
  const c = await openBytes(withExifOrientation(bytes, 6), null, "image/jpeg", "phone.jpg");
  const spots = [
    [20, 20],
    [179, 20],
    [20, 299],
    [179, 299],
  ];
  const upright = [
    [0, 0, 255, 255],
    [255, 0, 0, 255],
    [255, 255, 0, 255],
    [0, 255, 0, 255],
  ];
  check("F1 the asset is decoded upright (stored orientation 6: turned 90°)", [c.asset.width, c.asset.height], [200, 320]);
  await nearEach(
    "F2 the decoded source is the stored picture turned upright: blue top-left, red top-right, yellow bottom-left, green bottom-right",
    await cornerPixels(c.source, spots),
    upright,
    2,
  );
  const pv = await preview(c.doc);
  const full = await exportCanvas(c.doc);
  check("F3 preview and export are both 200×320", [dims(pv), dims(full)], [
    [200, 320],
    [200, 320],
  ]);
  await nearEach("F4 the preview is the upright picture", await cornerPixels(pv.handle, spots), upright, 2);
  await same("F5 preview and export are pixel-identical", pv.handle, full.handle);
  const file = await call("exportFile", c.doc);
  await nearEach("F6 the exported file is upright too", await cornerPixels(file.handle, spots), upright, 3);
  check("F7 the re-encoded JPEG carries no EXIF block, and the export says so", [
    file.markers.exif,
    file.notes.includes("Re-encoding on your device bakes orientation into the pixels and strips EXIF — the export is exactly what the canvas shows."),
  ], [false, true]);
  await edit(c.doc, { type: "transform", rotation: 90 });
  const turned = await exportCanvas(c.doc);
  check("F8 a further turn on the upright picture gives 320×200", dims(turned), [320, 200]);
}

async function highContrast() {
  console.log("\n== G. High-contrast image — crop and 200 % ==");
  const c = await openPainted({ kind: "checker", w: 256, h: 256, cell: 16 }, "image/png", "board.png");
  await edit(c.doc, { type: "crop", rect: { x: 16, y: 16, w: 224, h: 224 } });
  const cropped = await preview(c.doc);
  const spots = [
    [0, 0],
    [1, 1],
    [100, 50],
    [223, 223],
  ];
  await nearEach(
    "G1 the crop is the exact selection, pixel for pixel",
    await cornerPixels(cropped.handle, spots),
    await Promise.all(spots.map(([x, y]) => px(c.source, x + 16, y + 16))),
    0,
  );
  await edit(c.doc, { type: "resize", settings: { mode: "percentage", percent: 200, allowEnlarging: true } });
  const pv = await preview(c.doc);
  const full = await exportCanvas(c.doc);
  check("G2 200 % gives exactly 448×448 in preview and export", [dims(pv), dims(full)], [
    [448, 448],
    [448, 448],
  ]);
  await same("G3 the upscaled checker is pixel-identical in preview and export", pv.handle, full.handle);
  const edge = (await cornerPixels(full.handle, [28, 29, 30, 31, 32, 33, 34].map((x) => [x, 20]))).map((p) => p[0]);
  info("G4 luma across one block edge (x = 28…34)", edge);
  const rising = edge.every((v, i) => i === 0 || v >= edge[i - 1]);
  const falling = edge.every((v, i) => i === 0 || v <= edge[i - 1]);
  check("G4 the block edge stays sharp and never overshoots", [
    Math.abs(edge[0] - edge[6]) >= 250,
    Math.abs(edge[4] - edge[3]) >= 64,
    rising || falling,
  ], [true, true, true]);
  const file = await call("exportFile", c.doc);
  const fileEdge = (await cornerPixels(file.handle, [
    [31, 20],
    [32, 20],
  ])).map((p) => p[0]);
  check("G5 the exported JPEG keeps the contrast at the edge", Math.abs(fileEdge[0] - fileEdge[1]) >= 60, true);
  await jpegCheck("G6", file, full, 0);
}

async function fineDetail() {
  console.log("\n== H. Fine-detail image — 1600×1000 single-pixel grating ==");
  const c = await openPainted({ kind: "checker", w: 1600, h: 1000, cell: 1 }, "image/png", "mesh.png");
  const pv = await preview(c.doc);
  const full = await exportCanvas(c.doc);
  const roughPreview = await call("lumaStats", pv.handle);
  const roughExport = await call("lumaStats", full.handle);
  info("H1 neighbour roughness (mean |Δluma| between horizontal neighbours)", {
    preview: Number(roughPreview.roughH.toFixed(2)),
    export: Number(roughExport.roughH.toFixed(2)),
    previewPassScale: Number(pv.passScale.toFixed(5)),
    previewDims: dims(pv),
  });
  check("H1 the export keeps single-pixel detail at full contrast", roughExport.roughH >= 200, true);
  check("H2 the preview softens detail finer than its working resolution (documented difference)", [
    pv.passScale < 1,
    roughPreview.roughH <= roughExport.roughH * 0.75,
  ], [true, true]);
  const ref = await callArgs("downscale", [full.handle, 200, 125]);
  const test = await callArgs("downscale", [pv.handle, 200, 125]);
  const blocks = await callArgs("blockCompare", [ref, test, 5]);
  info("H3 block means at a common size", { max: Number(blocks.max.toFixed(3)), mean: Number(blocks.mean.toFixed(4)) });
  check("H3 the softened preview still shows the same picture block by block", [blocks.sameDims, blocks.max <= 10], [true, true]);
  await same("H4 a PNG export of the detail image is lossless", (await call("exportFile", c.doc)).handle, full.handle);
}

async function gradient() {
  console.log("\n== I. Gradient image — turned 180°, levels ==");
  const c = await openPainted({ kind: "gradient", w: 600, h: 400 }, "image/png", "gradient.png");
  await edit(c.doc, { type: "transform", rotation: 180 });
  await edit(c.doc, { type: "tone", settings: { levels: L_WIDE } });
  const pv = await preview(c.doc);
  const full = await exportCanvas(c.doc);
  check("I1 turned 180°: 600×400 in preview and export", [dims(pv), dims(full)], [
    [600, 400],
    [600, 400],
  ]);
  await same("I2 the toned, turned gradient is pixel-identical in preview and export", pv.handle, full.handle);
  const residual = await callArgs("mapResidual", [full.handle, c.source, "rot180", L_WIDE]);
  info("I3 levels residual against the hand formula on the turned source", { max: residual.max, mean: Number(residual.mean.toFixed(4)) });
  check("I3 every channel follows the documented levels formula on the turned source", residual.max <= 1, true);
  const mono = await callArgs("monotone", [full.handle, false, 0]);
  check("I4 the turned gradient is monotone from left to right", mono.worst <= 0, true);
  const range = await call("lumaStats", full.handle);
  info("I5 distinct luma values after levels", range.distinct);
  check("I5 levels compress the range without banding the gradient", [range.min, range.max, range.distinct >= 185], [12, 246, true]);
  const pngFile = await call("exportFile", c.doc);
  await same("I6 a PNG export of the gradient is lossless", pngFile.handle, full.handle);
}

async function severalLayers() {
  console.log("\n== J. Image with several editing layers (all seven kinds) ==");
  const c = await openPainted({ kind: "photo", w: 320, h: 200 }, "image/jpeg", "family.jpg");
  await edit(c.doc, { type: "transform", rotation: 90 });
  await edit(c.doc, { type: "crop", rect: { x: 20, y: 40, w: 160, h: 240 } });
  await edit(c.doc, { type: "tone", settings: { levels: L_TONE } });
  await edit(c.doc, {
    type: "enhance",
    settings: { denoise: 15, sharpen: 40, clarity: 20, contrast: 8, saturation: -10, temperature: -5 },
  });
  await edit(c.doc, { type: "retouch", strokes: [{ mode: "blur", size: 0.25, strength: 100, points: [{ x: 0.3, y: 0.3 }] }] });
  await edit(c.doc, { type: "privacy", regions: [{ kind: "blackout", x: 0.6, y: 0.6, w: 0.25, h: 0.2, strength: 100 }] });
  await edit(c.doc, { type: "resize", settings: { mode: "percentage", percent: 50 } });
  check("J1 the document holds all seven kinds of layer", await call("layers", c.doc), [
    "transform",
    "crop",
    "tone",
    "enhance",
    "retouch",
    "privacy",
    "resize",
  ]);
  const pv = await preview(c.doc);
  const full = await exportCanvas(c.doc);
  check("J2 the stacked document is 80×120 in preview and export", [dims(pv), dims(full)], [
    [80, 120],
    [80, 120],
  ]);
  await same("J3 seven stacked layers: preview and export are pixel-identical", pv.handle, full.handle);
  // the blackout rect (0.6…0.85 × 0.6…0.8 of the 160×240 frame) at half size
  check("J4 the redaction is baked: the blackout region is 16,16,16 in both", [await px(pv.handle, 58, 84), await px(full.handle, 58, 84)], [
    [16, 16, 16, 255],
    [16, 16, 16, 255],
  ]);
  const file = await call("exportFile", c.doc);
  await jpegCheck("J5", file, full);
}

async function privacyRegions() {
  console.log("\n== K. Privacy redaction — blur, pixelate, blackout ==");
  const c = await openPainted({ kind: "noise", w: 200, h: 120, seed: 7 }, "image/png", "grain.png");
  const regions = [
    ["blur", 0.05],
    ["pixelate", 0.4],
    ["blackout", 0.7],
  ].map(([kind, x]) => ({ kind, x, y: 0.25, w: 0.25, h: 0.5, strength: 60 }));
  await edit(c.doc, { type: "privacy", regions });
  const pv = await preview(c.doc);
  const full = await exportCanvas(c.doc);
  await same("K1 redaction is a deterministic stage: preview and export are pixel-identical", pv.handle, full.handle);
  const inside = (x) => ({ x: x + 4, y: 34, w: 42, h: 52 });
  const roughSource = await callArgs("lumaStats", [c.source, inside(10)]);
  const roughBlur = await callArgs("lumaStats", [full.handle, inside(10)]);
  info("K2 roughness inside the blur region", { source: Number(roughSource.roughH.toFixed(2)), blurred: Number(roughBlur.roughH.toFixed(2)) });
  check("K2 the blur region is smooth", roughBlur.roughH <= roughSource.roughH * 0.6, true);
  const flat = await callArgs("equalNeighbours", [full.handle, inside(80)]);
  const noisy = await callArgs("equalNeighbours", [c.source, inside(80)]);
  info("K3 share of identical horizontal neighbours inside the pixelate region", { source: Number(noisy.toFixed(3)), pixelated: Number(flat.toFixed(3)) });
  check("K3 the pixelate region is made of flat blocks", [noisy < 0.05, flat >= 0.45], [true, true]);
  const dark = await callArgs("lumaStats", [full.handle, inside(140)]);
  check("K4 the blackout region is solid 16,16,16", [dark.min, dark.max], [16, 16]);
  const top = { x: 0, y: 0, w: 200, h: 24 };
  await same(
    "K5 pixels outside every region are untouched",
    await callArgs("crop", [full.handle, top]),
    await callArgs("crop", [c.source, top]),
  );
}

async function resizeModes() {
  console.log("\n== L. Resize modes — exact, fit, one side, enlarging ==");
  const c = await openPainted({ kind: "photo", w: 320, h: 200 }, "image/png", "lake.png");
  const cases = [
    ["exact size 123×77 (stretched)", { mode: "exact", exactW: 123, exactH: 77, keepAspect: false }, [123, 77]],
    ["fit inside 160×160 (aspect kept)", { mode: "fit", fitW: 160, fitH: 160, allowEnlarging: false }, [160, 100]],
    ["one side: width 80 px", { mode: "oneSide", side: "w", sidePx: 80 }, [80, 50]],
    ["300 % enlarging", { mode: "percentage", percent: 300, allowEnlarging: true }, [960, 600]],
  ];
  let n = 1;
  for (const [label, settings, want] of cases) {
    const r = await call("apply", { docId: c.doc, op: { type: "resize", settings } });
    if (!r.ok) {
      check(`L${n} ${label}: accepted`, r.reason, "accepted");
      n += 1;
      continue;
    }
    const pv = await preview(c.doc);
    const full = await exportCanvas(c.doc);
    check(`L${n}a ${label}: exact dimensions in preview and export`, [dims(pv), dims(full)], [want, want]);
    await same(`L${n}b ${label}: pixel-identical in preview and export`, pv.handle, full.handle);
    n += 1;
  }
}

async function colourProfiles() {
  console.log("\n== M. Embedded ICC profiles and wide-gamut sources (where supported) ==");
  const quads = [
    [200, 100, 50],
    [60, 180, 80],
    [40, 80, 200],
    [128, 128, 128],
  ];
  const spots = [
    [32, 32],
    [96, 32],
    [32, 96],
    [96, 96],
  ];
  const painted = await call("paint", { spec: { kind: "quads", w: 128, h: 128, colours: quads }, mime: "image/jpeg" });
  const jpeg = await call("bytesOf", painted.id);
  const plain = await openBytes(null, painted.id, "image/jpeg", "plain.jpg");
  const raw = await cornerPixels(plain.source, spots);

  const linearProfile = iccProfile(1, "linear gamma");
  const linear = await openBytes(withIcc(jpeg, linearProfile), null, "image/jpeg", "linear.jpg");
  const grey = await px(linear.source, 96, 96);
  const wantGrey = Math.round(255 * srgbEncode(128 / 255));
  const managed = Math.abs(grey[0] - wantGrey) <= 3;
  if (!managed) {
    const system = findWideProfile();
    if (system) {
      const checkDoc = await openBytes(withIcc(jpeg, Array.from(fs.readFileSync(system))), null, "image/jpeg", "check.jpg");
      const probe = await px(checkDoc.source, 96, 96);
      check(
        "M0 the browser applies colour management (a system ICC profile changed a pixel) — the suite's own profile was ignored",
        Math.abs(probe[0] - raw[3][0]) <= 2,
        true,
      );
    }
    for (const label of ["M1", "M2", "M3", "M4", "M5", "M6", "M7"]) skip(label, "colour management is not active in this browser — an embedded profile changed no pixel");
    return;
  }
  await near("M1 an embedded linear-gamma profile is converted to sRGB at decode", grey, [wantGrey, wantGrey, wantGrey, 255], 3);
  const pv = await preview(linear.doc);
  const full = await exportCanvas(linear.doc);
  await same("M2 the colour-managed preview and export are pixel-identical", pv.handle, full.handle);
  await exportAs(linear.doc, { format: "png" });
  const pngFile = await call("exportFile", linear.doc);
  check("M3 the exported PNG is untagged (no profile is copied along)", pngFile.markers.icc, false);
  await same("M4 a PNG export of a colour-managed source is lossless", pngFile.handle, full.handle);
  await exportAs(linear.doc, { format: "jpeg" });
  const jpgFile = await call("exportFile", linear.doc);
  /* browsers write their own sRGB profile into every JPEG they encode —
     the browser's, never the source's: the same block for a profiled and
     an untagged source, and a different one from the embedded profile */
  await exportAs(plain.doc, { format: "jpeg" });
  const plainJpg = await call("exportFile", plain.doc);
  info("M5 the ICC block in the exported JPEGs", {
    fromProfiledSource: jpgFile.icc,
    fromUntaggedSource: plainJpg.icc,
    embeddedProfile: { bytes: linearProfile.length, hash: fnv1a(linearProfile) },
  });
  check("M5 an exported JPEG carries the browser's own sRGB profile — the same for a profiled and an untagged source, never the source's — and no EXIF", [
    jpgFile.icc !== null,
    plainJpg.icc !== null,
    jpgFile.icc?.hash === plainJpg.icc?.hash,
    jpgFile.icc?.hash !== fnv1a(linearProfile),
    jpgFile.markers.exif,
  ], [true, true, true, true, false]);

  const widePath = findWideProfile();
  if (!widePath) {
    skip("M6/M7", "no wide-gamut profile (ProPhoto / Adobe RGB) is installed on this machine");
    return;
  }
  const profile = Array.from(fs.readFileSync(widePath));
  const parsed = parseMatrixProfile(profile);
  if (!parsed) {
    skip("M6/M7", `${widePath} is not a matrix/TRC profile`);
    return;
  }
  const wide = await openBytes(withIcc(jpeg, profile), null, "image/jpeg", "wide.jpg");
  const got = await cornerPixels(wide.source, spots);
  info(`M6 ${path.basename(widePath)}`, { decoded: got, expectedSrgb: quads.map((c) => profileToSrgb(c, parsed).map((v) => Math.round(v))), unmanaged: raw });
  await nearEach("M6 a wide-gamut profile is converted to sRGB", got.map((g) => g.slice(0, 3)), quads.map((c) => profileToSrgb(c, parsed)), 5);
  const shift = Math.max(...got.map((g, i) => Math.max(...g.slice(0, 3).map((v, k) => Math.abs(v - raw[i][k])))));
  check("M7 the conversion is visible (the wide-gamut colours move towards sRGB)", shift >= 5, true);
  const widePreview = await preview(wide.doc);
  await same("M8 the wide-gamut preview and export are pixel-identical", widePreview.handle, (await exportCanvas(wide.doc)).handle);
}

async function exportSizeKept() {
  console.log("\n== N. A flip or a turn followed by a crop keeps the chosen export size ==");
  const c = await openPainted({ kind: "photo", w: 400, h: 600 }, "image/png", "poster.png");
  await edit(c.doc, { type: "transform", flipH: true });
  await edit(c.doc, { type: "crop", rect: { x: 50, y: 100, w: 200, h: 300 } });
  const pv = await preview(c.doc);
  const full = await exportCanvas(c.doc);
  check("N1 a flipped 400×600 picture cropped to 200×300 exports as 200×300 at scale 1, with no warning (it came out as 100×150)", [
    dims(pv),
    dims(full),
    full.passScale,
    full.warnings,
  ], [[200, 300], [200, 300], 1, []]);
  await same("N2 preview and export are pixel-identical", pv.handle, full.handle);
  await exportAs(c.doc, { format: "jpeg" });
  const file = await call("exportFile", c.doc);
  check("N3 the saved JPEG has the chosen size too", [file.width, file.height], [200, 300]);

  const d = await openPainted({ kind: "corners", w: 600, h: 400 }, "image/png", "sign.png");
  await edit(d.doc, { type: "transform", rotation: 90 });
  await edit(d.doc, { type: "crop", rect: { x: 50, y: 100, w: 200, h: 300 } });
  const turned = await exportCanvas(d.doc);
  check("N4 a turned 600×400 picture cropped to 200×300 exports as 200×300 at scale 1", [dims(turned), turned.passScale, turned.warnings], [
    [200, 300],
    1,
    [],
  ]);

  const e = await openPainted({ kind: "photo", w: 1600, h: 1200 }, "image/png", "tile.png");
  await edit(e.doc, { type: "transform", flipH: true });
  await edit(e.doc, { type: "crop", rect: { x: 200, y: 0, w: 1200, h: 1200 } });
  const pvBig = await preview(e.doc);
  const exBig = await exportCanvas(e.doc);
  check("N5 a 1600×1200 picture flipped and cropped square exports as the full 1200×1200 (it came out as 900×900)", [
    dims(exBig),
    exBig.passScale,
    exBig.warnings,
  ], [[1200, 1200], 1, []]);
  info("N6 the square preview works inside the preview rung (its turn stage is 1600 px wide)", { passScale: Number(pvBig.passScale.toFixed(4)), dims: dims(pvBig) });
  check("N6 the preview is scaled down and says so", [pvBig.passScale > 0.8 && pvBig.passScale < 0.95, dims(pvBig)[0] === dims(pvBig)[1]], [true, true]);
  const refBig = await callArgs("downscale", [exBig.handle, 300, 300]);
  const testBig = await callArgs("downscale", [pvBig.handle, 300, 300]);
  const spreadBig = await callArgs("compare", [refBig, testBig, { tolerance: 8 }]);
  info("N7 the square preview against the export at a common size (300×300)", {
    mean: Number(spreadBig.mean.toFixed(4)),
    pixelsOver8Pct: Number(((100 * spreadBig.over) / spreadBig.pixels).toFixed(3)),
    max: spreadBig.max,
  });
  /* measured: mean 0.22, 1.3 % of the pixels stray (all on hard edges) —
     the thresholds keep a threefold margin */
  check("N7 the two working resolutions show the same picture (mean difference, stray edge pixels)", [
    spreadBig.sameDims,
    spreadBig.mean <= 1,
    (100 * spreadBig.over) / spreadBig.pixels <= 3,
  ], [true, true, true]);
}

async function enhanceBudget() {
  console.log("\n== O. The interactive 1.6 MP budget of the enhance step on a big preview (documented difference) ==");
  const c = await openPainted({ kind: "photo", w: 1300, h: 1300 }, "image/png", "square.png");
  await edit(c.doc, { type: "enhance", settings: { denoise: 15, sharpen: 30 } });
  const pv = await preview(c.doc);
  const full = await exportCanvas(c.doc);
  info("O1 working resolution", {
    preview: dims(pv),
    previewPassScale: Number(pv.passScale.toFixed(4)),
    export: dims(full),
    exportPassScale: full.passScale,
  });
  check("O1 the export runs the enhance step at the full 1300×1300", [dims(full), full.passScale, full.warnings], [[1300, 1300], 1, []]);
  check("O2 the preview is held to the interactive budget (about 1265 px, scale below 1)", [
    pv.width <= 1266 && pv.height <= 1266,
    pv.passScale < 1,
    pv.passScale > 0.95,
  ], [true, true, true]);
  const ref = await callArgs("downscale", [full.handle, 260, 260]);
  const test = await callArgs("downscale", [pv.handle, 260, 260]);
  const spread = await callArgs("compare", [ref, test, { tolerance: 10 }]);
  info("O3 the budgeted preview against the export at a common size (260×260)", {
    mean: Number(spread.mean.toFixed(4)),
    pixelsOver10Pct: Number(((100 * spread.over) / spread.pixels).toFixed(3)),
    max: spread.max,
  });
  /* measured: mean 0.17, 0.85 % of the pixels stray — the thresholds keep a threefold margin */
  check("O3 the budgeted preview still shows the enhanced picture (mean difference, stray pixels)", [
    spread.sameDims,
    spread.mean <= 1,
    (100 * spread.over) / spread.pixels <= 3,
  ], [true, true, true]);
  await same("O4 the enhanced export is deterministic", full.handle, (await exportCanvas(c.doc)).handle);
}

async function aboveTheRung() {
  console.log("\n== P. An output larger than the preview rung (documented difference) ==");
  const c = await openPainted({ kind: "gradient", w: 3000, h: 2000 }, "image/png", "wide.png");
  await edit(c.doc, { type: "tone", settings: { levels: L_WIDE } });
  await edit(c.doc, { type: "resize", settings: { mode: "percentage", percent: 50 } });
  const pv = await preview(c.doc);
  const full = await exportCanvas(c.doc);
  check("P1 the export is the full 1500×1000 at scale 1", [dims(full), full.passScale], [[1500, 1000], 1]);
  info("P2 the preview works inside the rung (1400 px wide)", { dims: dims(pv), passScale: Number(pv.passScale.toFixed(4)) });
  check("P2 the preview is bounded by the 1400 px rung", [dims(pv), pv.passScale > 0.92 && pv.passScale < 0.94], [[1400, 933], true]);
  const v = (x) => Math.round((x * 255) / 2999);
  const points = [0, 300, 749, 1100, 1499];
  const want = points.map((x) => {
    const mean = Math.round((v(2 * x) + v(2 * x + 1)) / 2);
    const o = levels(mean, L_WIDE);
    return [o, o, o, 255];
  });
  await nearEach("P3 the export carries the toned gradient at full resolution", await cornerPixels(full.handle, points.map((x) => [x, 500])), want, 2);
  const ref = await callArgs("downscale", [full.handle, 280, 186]);
  const test = await callArgs("downscale", [pv.handle, 280, 186]);
  const blocks = await callArgs("blockCompare", [ref, test, 5]);
  info("P4 block means at a common size", { max: Number(blocks.max.toFixed(3)), mean: Number(blocks.mean.toFixed(4)), blocks: blocks.blocks });
  check("P4 the full-resolution export and the rung-sized preview agree block by block", [blocks.sameDims, blocks.max <= 3], [true, true]);
}

const cases = [
  ["A normal JPEG", normalJpeg],
  ["B transparent PNG", transparentPng],
  ["C matte colours", matteColours],
  ["D very large image", veryLarge],
  ["E portrait", portrait],
  ["F EXIF orientation", exifOrientation],
  ["G high contrast", highContrast],
  ["H fine detail", fineDetail],
  ["I gradient", gradient],
  ["J several layers", severalLayers],
  ["K privacy", privacyRegions],
  ["L resize modes", resizeModes],
  ["M colour profiles", colourProfiles],
  ["N export size kept", exportSizeKept],
  ["O enhance budget", enhanceBudget],
  ["P above the rung", aboveTheRung],
];

/* ---- main --------------------------------------------------------------- */

async function main() {
  buildHarness();
  const { server, base } = await serve(buildDir);
  let browser = null;
  try {
    browser = await chromium.launch();
    const context = await browser.newContext({ acceptDownloads: true, deviceScaleFactor: 1 });
    await context.addInitScript(() => {
      const Native = window.Worker;
      window.__workerStarts = 0;
      window.Worker = new Proxy(Native, {
        construct(target, args) {
          window.__workerStarts += 1;
          return Reflect.construct(target, args);
        },
      });
    });
    page = await context.newPage();
    page.on("pageerror", (err) => pageErrors.push(String(err)));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("download", (d) => downloads.push(d.suggestedFilename()));
    await page.goto(`${base}/index.html`);
    await page.waitForFunction(() => Boolean(window.__parity && window.__parity.ready), null, { timeout: 30000 });

    for (const [name, run] of cases) {
      try {
        await run();
      } catch (err) {
        failures.push(name);
        console.log(`FAIL  ${name} threw: ${String(err)}`);
      }
      await call("reset", null);
    }

    const workerStarts = await page.evaluate(() => window.__workerStarts);
    check("Z1 the real enhance worker ran (no silent main-thread fallback)", workerStarts >= 1, true);
    info("Z2 files the browser was told to save", downloads);
    check(
      "Z2 every saved file name carries the brand",
      [downloads.length >= 10, downloads.every((d) => d.includes("freeseak"))],
      [true, true],
    );
    check("Z3 no uncaught error in the page", pageErrors, []);
    check("Z4 no console error in the page", consoleErrors, []);
  } finally {
    if (browser) await browser.close();
    server.close();
  }
}

let code = 1;
try {
  await main();
  code = failures.length === 0 ? 0 : 1;
  if (code === 0) fs.rmSync(buildDir, { recursive: true, force: true });
} catch (err) {
  console.error(`RENDER PARITY SUITE COULD NOT RUN: ${String(err)}`);
  failures.push("suite");
}

console.log(
  `\n${code === 0 ? "ALL RENDER PARITY TESTS PASSED" : "RENDER PARITY TESTS FAILED"} — ${passed} passed, ${failures.length} failed, ${skipped.length} skipped`,
);
for (const f of failures) console.log(`  FAILED: ${f}`);
for (const s of skipped) console.log(`  SKIPPED: ${s}`);
if (code) console.log(`  harness build kept for inspection: ${buildDir}`);
/* exit explicitly: a failed launch or a lingering connection must never keep the gate alive */
process.exit(code);
