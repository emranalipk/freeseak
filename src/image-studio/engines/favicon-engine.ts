/**
 * FreeSeak Image Studio — the favicon engine (v1.14.0, foundation phase).
 *
 * The byte-level ICO builder, the maskable-icon flattening and the HTML
 * snippet extracted VERBATIM out of the classic Favicon Generator
 * component (the M4-B inventory's "Mixed" classification — the
 * directive's section 13 and the cancelled R5 plan both called for
 * this extraction). One source of truth now serves the classic tool
 * page and the Studio's Favicon generator panel.
 *
 * buildIco is pure over Blob bytes and is byte-tested in
 * scripts/test-studio-engines.ts; the canvas-backed helpers need a DOM.
 */

/** every raster the pack ships, and what each is for (the classic generator's exact table) */
export const PNG_SIZES = [
  { size: 16, file: "favicon-16x16.png", kind: "plain" },
  { size: 32, file: "favicon-32x32.png", kind: "plain" },
  { size: 48, file: "favicon-48x48.png", kind: "plain" },
  { size: 96, file: "favicon-96x96.png", kind: "plain" },
  { size: 150, file: "mstile-150x150.png", kind: "plain" },
  { size: 180, file: "apple-touch-icon.png", kind: "apple" },
  { size: 192, file: "android-chrome-192x192.png", kind: "plain" },
  { size: 512, file: "android-chrome-512x512.png", kind: "plain" },
  { size: 192, file: "android-chrome-maskable-192x192.png", kind: "maskable" },
  { size: 512, file: "android-chrome-maskable-512x512.png", kind: "maskable" },
] as const;

/** the .ico bundles these three (PNG-in-ICO, valid since Vista) */
export const ICO_SIZES = [16, 32, 48] as const;

export function buildSnippet(themeColor: string): string {
  return `<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="${themeColor}">
<meta name="msapplication-config" content="/browserconfig.xml">`;
}

/** maskable icon: the logo shrunk into the safe zone (central ~80% circle),
 * flattened onto the tile background so any launcher can crop it freely */
export function drawMaskable(
  img: HTMLImageElement | HTMLCanvasElement,
  size: number,
  bg: string,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas-unsupported");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);
  const inner = size * 0.7; /* logo fits inside the safe zone with margin */
  const scale = Math.min(inner / img.width, inner / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("encode-failed"))),
      "image/png",
    ),
  );
}

/** concatenate PNGs into a multi-size .ico (PNG-in-ICO binary format) */
export async function buildIco(
  pngs: { size: number; blob: Blob }[],
): Promise<Blob> {
  const buffers = await Promise.all(
    pngs.map(async (p) => new Uint8Array(await p.blob.arrayBuffer())),
  );
  const headerBytes = 6;
  const entryBytes = 16;
  let offset = headerBytes + entryBytes * pngs.length;
  const total = offset + buffers.reduce((sum, b) => sum + b.length, 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint16(0, 0, true); /* reserved */
  view.setUint16(2, 1, true); /* 1 = icon */
  view.setUint16(4, pngs.length, true);
  pngs.forEach((p, i) => {
    const e = headerBytes + entryBytes * i;
    out[e] = p.size >= 256 ? 0 : p.size;
    out[e + 1] = p.size >= 256 ? 0 : p.size;
    out[e + 2] = 0; /* colour count */
    out[e + 3] = 0; /* reserved */
    view.setUint16(e + 4, 1, true); /* colour planes */
    view.setUint16(e + 6, 32, true); /* bits per pixel */
    view.setUint32(e + 8, buffers[i].length, true);
    view.setUint32(e + 12, offset, true);
    out.set(buffers[i], offset);
    offset += buffers[i].length;
  });
  return new Blob([out], { type: "image/x-icon" });
}
