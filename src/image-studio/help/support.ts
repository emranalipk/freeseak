/**
 * FreeSeak Image Studio — the help CONTENT: the support half
 * (v1.16.02, the HELP.docx specification §5.3, §7.7, §7.8, §9.2, §10).
 *
 * Tooltip terms for the real controls (§5.3's list, adapted to what the
 * studio actually ships), the REAL keyboard shortcuts (§7.7 — never a
 * shortcut the app does not support), tips of the day, the FAQ, What's
 * New entries, and the ten initial troubleshooting articles (§10.2)
 * written against this studio's actual behaviours — practical
 * instructions, not generic advice, and honest about the causes the
 * studio actually knows.
 */

import type { ShortcutEntry, TipEntry, TooltipTerm, TroubleshootingArticle, FaqEntry, WhatsNewEntry } from "@/lib/help/help-types";

export const IMAGE_STUDIO_TOOLTIPS: TooltipTerm[] = [
  { id: "undo", term: "Undo", definition: "Reverses your last editing action — a committed change, or an unapplied adjustment first.", articleId: "ws-undo-redo" },
  { id: "redo", term: "Redo", definition: "Restores an action that was previously undone — including a draft you reverted.", articleId: "ws-undo-redo" },
  { id: "open", term: "Open image", definition: "Pick a photo from your device; it opens in this tab and never leaves it." },
  { id: "import", term: "Import", definition: "Adding more images into the current document arrives with the compositing tools — not built yet, so it stays switched off." },
  { id: "new-document", term: "New document", definition: "A blank canvas as a new working document — warns first when the current one holds unsaved work." },
  { id: "save-project", term: "Save project", definition: "Downloads a .fsproj file: your photo plus every layer, reopenable here to continue editing.", articleId: "gs-save-export" },
  { id: "save-as", term: "Save As", definition: "The same project file under a new name; the rename is one undoable step.", articleId: "gs-save-export" },
  { id: "before-after", term: "Before/After", definition: "Shows the original picture — bypasses every layer. A toggle, not a hold.", articleId: "ws-before-after" },
  { id: "compare-split", term: "Compare", definition: "Splits the picture: original on the left of the divider, your current document on the right. Drag the divider.", articleId: "ws-before-after" },
  { id: "reset-view", term: "Reset view", definition: "Restores the fitted, centred view — the picture's edits are untouched.", articleId: "ws-canvas" },
  { id: "export", term: "Export", definition: "Re-renders your document and downloads the finished picture, in the format and quality you set.", articleId: "ws-export" },
  { id: "hand", term: "Hand tool", definition: "Drag to pan the picture when it is zoomed in — or hold Space instead.", articleId: "ws-canvas" },
  { id: "fit", term: "Fit", definition: "Fits the whole picture inside the stage. Ctrl/⌘ + 0.", articleId: "ws-canvas" },
  { id: "zoom", term: "Zoom", definition: "The minus/plus buttons step 10%…400%; Ctrl/⌘ + wheel zooms around the cursor." },
  { id: "grid", term: "Composition grid", definition: "A grid over the picture for lining things up — a view, never an edit." },
  { id: "rulers", term: "Rulers", definition: "Document-pixel scales along the stage's edges; they track zoom and panel resizes." },
  { id: "guides", term: "Guides", definition: "The rule-of-thirds lines and centre mark over the picture." },
  { id: "checkerboard", term: "Checkerboard", definition: "The transparency background behind PNGs and transparent canvases." },
  { id: "fullscreen", term: "Full screen", definition: "The stage takes the whole screen; Esc leaves." },
  { id: "search-tools", term: "Search all tools", definition: "Searches every tool of every tab — picking a result takes you to its tab." },
  { id: "favourite", term: "Favourite a tool", definition: "Pins the tool to the Favourites group at the top of the left panel." },
  { id: "brightness", term: "Brightness", definition: "Adjusts the overall lightness or darkness of your image — everything moves together." },
  { id: "contrast", term: "Contrast", definition: "The separation between lights and darks; positive is punchier, negative flatter." },
  { id: "saturation", term: "Saturation", definition: "Colour intensity — negative mutes toward grey, positive makes colours vivid." },
  { id: "temperature", term: "Temperature", definition: "The warm/cool colour cast: negative cools toward blue, positive warms toward orange." },
  { id: "tint", term: "Tint", definition: "The green/magenta cast — the other axis of white balance." },
  { id: "denoise", term: "Denoise", definition: "Smooths sensor noise; too much erases fine texture like hair and fabric." },
  { id: "sharpen", term: "Sharpen", definition: "Accentuates edges; too much adds halos around strong contrast." },
  { id: "clarity", term: "Clarity", definition: "Mid-tone contrast — local punch without changing the overall exposure." },
  { id: "auto-levels", term: "Auto levels", definition: "Sets the black and white points from the picture's own histogram." },
  { id: "gamma", term: "Gamma", definition: "The weight of the middle tones: above 1 lifts mid-tones, below 1 deepens them." },
  { id: "black-point", term: "Black point", definition: "Tones below this become black; too high crushes real shadow detail." },
  { id: "white-point", term: "White point", definition: "Tones above this become white; too low blows real highlight detail." },
  { id: "curve", term: "Curve", definition: "Bends the tonal response: the x axis is the input tone, the y axis what it becomes. Per channel for colour casts." },
  { id: "straighten", term: "Straighten", definition: "Levels a tilted horizon; the engine crops to the inscribed rectangle so no empty corners appear." },
  { id: "aspect", term: "Aspect ratio", definition: "The crop box's locked proportions — 1:1, 4:3, 16:9 and friends." },
  { id: "brush-size", term: "Brush size", definition: "The retouch brush's diameter relative to the picture — small for detail, large for backgrounds." },
  { id: "brush-strength", term: "Brush strength", definition: "How hard each pass pushes; several light strokes blend better than one heavy one." },
  { id: "clone-offset", term: "Clone offset", definition: "Where the clone brush samples from, relative to where you draw — set it over a clean patch." },
  { id: "redact-kind", term: "Redaction kind", definition: "Blur (natural), pixelate (unmistakable) or blackout (solid, for text)." },
  { id: "redact-strength", term: "Redaction strength", definition: "How heavy the cover is — heavier is safer, lighter looks better." },
  { id: "target-kb", term: "Target size (KB)", definition: "An exact file-size ceiling — the export finds the quality that fits under it." },
  { id: "output-format", term: "Output format", definition: "What the export encodes: JPG (small, no transparency), PNG (lossless, alpha), WebP/AVIF (modern, efficient)." },
  { id: "quality", term: "Quality", definition: "The lossy formats' fidelity/size dial; below ~70 artefacts show on sharp edges." },
];

/** only shortcuts the app REALLY supports (the §7.7 rule) */
export const IMAGE_STUDIO_SHORTCUTS: ShortcutEntry[] = [
  { action: "Undo", keys: "Ctrl/⌘ + Z", description: "Reverts an unapplied adjustment first, then the applied history." },
  { action: "Redo", keys: "Ctrl/⌘ + Shift + Z (or Ctrl/⌘ + Y)", description: "Restores an undone action, including a reverted draft." },
  { action: "Fit the picture", keys: "Ctrl/⌘ + 0", description: "Fits the whole picture inside the stage." },
  { action: "Zoom to 100%", keys: "Ctrl/⌘ + 1", description: "Shows the picture at its native size, one pixel per pixel." },
  { action: "Zoom around the cursor", keys: "Ctrl/⌘ + wheel", description: "Zooms in and out centred on wherever the pointer is." },
  { action: "Hand tool (hold)", keys: "Space", description: "While held, dragging pans the picture instead of using the active tool." },
  { action: "Toggle fit / 100%", keys: "Double-click the picture", description: "Double-click the canvas to switch between fitted and 100%." },
  { action: "Open the Help Center", keys: "F1", description: "Opens this Help Center from anywhere in the studio." },
  { action: "Close a dialog or the Help Center", keys: "Esc", description: "The same key every dialog honours." },
];

export const IMAGE_STUDIO_TIPS: TipEntry[] = [
  { id: "tip-layers", text: "Every edit is a layer — hide it in the Layers tab instead of undoing when you want to compare." },
  { id: "tip-space", text: "Hold Space and the cursor becomes the Hand tool — pan without leaving your tool." },
  { id: "tip-split", text: "Drag the split divider slowly across the part you retouched: the change is exactly where the sides stop matching." },
  { id: "tip-autotune", text: "Auto-tune is a starting point, not a verdict — apply it, then correct the one thing that still bothers you." },
  { id: "tip-denoise-order", text: "Denoise before Sharpen. The other order sharpens the noise you meant to remove." },
  { id: "tip-save-project", text: "Saving the .fsproj keeps the whole layer stack — next week you can push the curve further." },
  { id: "tip-ctrl0", text: "Ctrl/⌘ + 0 fits the picture; Ctrl/⌘ + 1 is pixel-true 100%. Judge sharpening at 100%." },
  { id: "tip-presets", text: "Social presets in Resize know each platform's exact numbers — no calculator needed." },
  { id: "tip-pixelate", text: "For faces, pixelate rather than blur: at low strength a blurred face is still recoverable." },
  { id: "tip-receipt", text: "The status bar's “Uploaded to servers: 0 files” is the architecture's receipt — it is always true." },
];

export const IMAGE_STUDIO_FAQS: FaqEntry[] = [
  {
    id: "faq-upload",
    question: "Is my photo really never uploaded?",
    answer: "Never. The Studio is a program that runs inside your browser tab: the photo is decoded in this tab, edited in this tab and re-encoded back to a file on your own device. You can load the page, disconnect from the internet and keep working — nothing is sent anywhere, which is also why there is no sign-up and no queue.",
  },
  {
    id: "faq-capability",
    question: "What can the Studio do with one photo?",
    answer: "Eleven tools work on one document: enhance with Auto-tune, curves and levels on a live histogram, brush retouching with a clone stamp, metadata inspection and irreversible privacy redaction, crop and straighten, resize with social-platform presets, exact-target compression, format conversion, favicon packs, passport photo sheets and batch runs — every edit a reversible layer you can hide, reorder, undo or delete.",
  },
  {
    id: "faq-metadata",
    question: "What happens to the photo's metadata (GPS, camera, dates)?",
    answer: "The Studio's Privacy Guard reads what your file reveals — GPS coordinates, camera make and model, timestamps — directly from its bytes, in this tab. Every export is rebuilt from pixels on your device, so EXIF, GPS and thumbnails do not survive into the download. That is architecture, not an option. The ORIGINAL file on your disk keeps its metadata: share the export, not the source.",
  },
  {
    id: "faq-phone",
    question: "Does it work on a phone?",
    answer: "Yes — the studio is built mobile-first: the tool panel becomes a drawer, the settings a bottom sheet, and the stage stays the focus. Bigger jobs simply take longer, because your phone's processor is doing the work a server would normally do.",
  },
  {
    id: "faq-fsproj",
    question: "How do I reopen a saved project (.fsproj)?",
    answer: "Open the Home tab and use “Open project (.fsproj)” beside the quick actions. The embedded photo decodes, every layer returns still editable, and a damaged file is refused with a plain sentence instead of half-loading.",
  },
  {
    id: "faq-quality",
    question: "Why is my exported file smaller (or different) than the original?",
    answer: "Exports are re-encoded in the format and quality you set — JPG and WebP are lossy, so quality below ~90 trades fidelity for size, and the encode always rebuilds from pixels (which is what strips the metadata). Choose PNG or WebP when exact pixels or transparency matter.",
  },
];

export const IMAGE_STUDIO_TROUBLESHOOTING: TroubleshootingArticle[] = [
  {
    id: "ts-open-failed",
    title: "Image failed to open",
    question: "My photo won't open — the studio says it couldn't be opened.",
    keywords: ["open", "failed", "won't open", "error", "decode", "load"],
    availability: "available",
    blocks: [
      { kind: "p", text: "An open fails for one of three honest reasons, and the message says which: the file is not an image the browser can decode; the picture's dimensions are more than this tab's memory budget will admit; or the browser blocked the decode itself." },
      { kind: "steps", items: [
        "Check the format: JPG, PNG, WebP, GIF, BMP and AVIF open directly; iPhone HEIC photos open on iPhone Safari. Other RAW formats are not supported.",
        "Check the size: a photo larger than the memory budget (usually very large panoramas) is refused before it is decoded — resize it in another tool first.",
        "Retry the open: press Open and pick the file again. A cancelled open (the Cancel button) is not a failure — your previous document stayed.",
      ] },
      { kind: "p", text: "A failed open never changes anything: the photo you already had stays open and editable, and nothing was uploaded anywhere." },
    ],
  },
  {
    id: "ts-too-large",
    title: "Image appears too large",
    question: "My picture fills the whole screen or shows only a corner.",
    keywords: ["too large", "huge", "zoom", "fit", "fills screen", "giant"],
    availability: "available",
    blocks: [
      { kind: "p", text: "That is the zoom state, not the picture. The studio opens fitted; a double-click or a zoom button can leave you at 100–400%, where a big photo naturally overflows the stage." },
      { kind: "steps", items: [
        "Press Ctrl/⌘ + 0 (or the Fit button in the bottom pill) — the picture fits the stage again.",
        "Use the header's Reset View for the full reset: fit AND centred, with the pan cleared.",
        "Zoom on purpose: Ctrl/⌘ + wheel zooms around the cursor; hold Space to pan with the Hand.",
      ] },
    ],
  },
  {
    id: "ts-slow",
    title: "Editing is slow",
    question: "Sliders and brushes respond slowly on my photo.",
    keywords: ["slow", "lag", "performance", "delay", "stutter"],
    availability: "available",
    blocks: [
      { kind: "p", text: "Every preview re-renders from the original pixels on YOUR device — a 48-megapixel photo is real work for a phone. The studio mitigates it: newer previews cancel older ones, and the memory ladder drops to a coarser frame before it gives up." },
      { kind: "list", items: [
        "Close other tabs: the memory budget is shared with whatever else is running.",
        "Prefer one adjustment at a time; each slider move asks for a fresh render of the whole plan.",
        "Denoise and upscaling are the heavy ones — expect seconds, not milliseconds, on large photos.",
        "Crop first, then adjust: a smaller working area renders faster.",
      ] },
      { kind: "p", text: "Nothing is queuing invisibly: the status bar says what is processing, and a cancelled render stops immediately." },
    ],
  },
  {
    id: "ts-preview-stuck",
    title: "Preview is not updating",
    question: "I moved a slider but the picture did not change.",
    keywords: ["preview", "not updating", "stuck", "frozen", "no change", "stale"],
    availability: "available",
    blocks: [
      { kind: "p", text: "Three honest possibilities:" },
      { kind: "list", items: [
        "A newer render is still in flight — the status bar's “Rendering preview…” is the truth; a second of patience on large photos is normal.",
        "Before/After is on: the flip BYPASSES every layer and always shows the original. Toggle it off and your edits return exactly as they were.",
        "A render failed with a message — the red strip on the canvas names the reason (usually memory); the memory article below is the fix.",
      ] },
      { kind: "p", text: "Uncommitted adjustments are never lost to a stuck preview: the sliders hold them, Undo reaches them, and Apply commits them whatever the preview was doing." },
    ],
  },
  {
    id: "ts-export-failed",
    title: "Export failed",
    question: "The export stops with an error instead of downloading.",
    keywords: ["export", "failed", "error", "download", "cap", "megapixels"],
    availability: "available",
    blocks: [
      { kind: "p", text: "The usual cause is the export cap: documents above 16.7 megapixels (scaled to the device's memory budget) are refused with exactly that reason — the studio does not silently shrink a picture you asked to export whole." },
      { kind: "steps", items: [
        "Check the dimensions in the status bar: width × height above ~16.7 MP is over the cap.",
        "Fix it honestly: resize the document (a smaller output layer) or drop the Enhance working-resolution scale, then export again.",
        "A memory refusal during encode means the tab is near its budget — close other tabs or restart the browser, reopen the .fsproj, and export.",
      ] },
      { kind: "p", text: "A cancelled export is not a failure: nothing downloads after you press Cancel, and the document is untouched either way." },
    ],
  },
  {
    id: "ts-unsupported-format",
    title: "Unsupported image format",
    question: "The studio will not take my file format.",
    keywords: ["format", "unsupported", "heic", "raw", "svg", "file type", "extension"],
    availability: "available",
    blocks: [
      { kind: "p", text: "The studio opens JPG, PNG, WebP, GIF, BMP and AVIF, and iPhone HEIC photos open directly on iPhone Safari. Those are the formats this browser can decode locally — which is the whole mechanism (nothing is sent to a server that could convert more)." },
      { kind: "list", items: [
        "RAW camera files (CR2, NEF, ARW…) are not supported — export a JPG from your camera app or a converter first.",
        "SVGs are drawings, not photos: rasterize one to PNG first if you need it.",
        "If a file has the right extension but still refuses, it is probably mislabelled — the studio reads the actual bytes, not the name.",
      ] },
    ],
  },
  {
    id: "ts-changes-not-saved",
    question: "My changes are not being saved.",
    title: "Changes are not being saved",
    keywords: ["saved", "lost", "persist", "close", "reopened", "gone"],
    availability: "available",
    blocks: [
      { kind: "p", text: "By design the studio stores NOTHING: closing the tab drops the session. Work survives in exactly two files — the export you downloaded and the .fsproj you saved. The header's dots are the reminder: blue = edits no export has seen, amber = changes no project file holds." },
      { kind: "steps", items: [
        "To keep the finished picture: Export (header, top right).",
        "To keep the working document: Save (header) — the .fsproj reopens from the Home tab with every layer intact.",
        "Reopened a photo and your edits are gone? You reopened the ORIGINAL file — open the .fsproj instead; the edits live in it, never in the photo.",
      ] },
    ],
  },
  {
    id: "ts-undo",
    title: "Undo is not working as expected",
    question: "Undo skipped my change / Undo removed something I applied.",
    keywords: ["undo", "redo", "history", "revert", "unexpected"],
    availability: "available",
    blocks: [
      { kind: "p", text: "Undo walks BACK in one line: an unapplied adjustment (a slider you moved but never applied) is reverted FIRST, then each committed change, newest first. It looks “wrong” when you expected the slider to be the second thing undone — it was actually the first." },
      { kind: "list", items: [
        "The History list (Layers tab, left panel) shows the exact chain — jump to any state directly.",
        "Redo (Ctrl/⌘ + Shift + Z) brings back what Undo removed, including that reverted draft.",
        "Rotate/flip buttons commit immediately (they are discrete operations); the crop box does not — Apply is its moment.",
      ] },
    ],
  },
  {
    id: "ts-memory",
    title: "Browser memory is running low",
    question: "I see a memory warning or the preview degrades.",
    keywords: ["memory", "budget", "ram", "low", "degrade", "ladder", "crash"],
    availability: "available",
    blocks: [
      { kind: "p", text: "The studio books every pixel buffer against a memory budget before it allocates — a session ledger you can watch in the status bar. When the tab runs low, previews walk down a resolution ladder (1400 → 1000 → 700 → 480 px long edge) instead of failing, and anything larger is refused with the reason." },
      { kind: "steps", items: [
        "Close other tabs — their memory shares the same budget.",
        "Drop the Enhance working-resolution scale back to 1× while adjusting; raise it only for the final export.",
        "Prefer .fsproj over “keep the tab open for days”: save the project, close the tab, reopen when needed.",
        "Still low? A browser restart resets the tab's budget; the .fsproj brings the work back.",
      ] },
      { kind: "warning", text: "A degraded PREVIEW never degrades the EXPORT: exports render from the original pixels at full resolution, budget permitting." },
    ],
  },
  {
    id: "ts-quality-changed",
    title: "Image quality changed after export",
    question: "My export looks worse than the preview.",
    keywords: ["quality", "worse", "artefacts", "artifacts", "compression", "smaller", "different"],
    availability: "available",
    blocks: [
      { kind: "p", text: "The export encodes what you set, in the format you set: JPG and WebP are LOSSY, and quality below ~90 visibly trades fidelity for size on sharp edges and flat skies. A smaller file than the original almost always means lossy compression happened — that is the setting, not a fault." },
      { kind: "steps", items: [
        "For exact pixels: export PNG (lossless) — the file will be bigger than the original if the original was lossy.",
        "For a size ceiling without guesswork: Compress with an exact-KB target and watch the honest estimate.",
        "Compare at 100% zoom (Ctrl/⌘ + 1): artefacts live at the pixel level; the fitted view hides them.",
      ] },
      { kind: "p", text: "One change is always true by design: metadata (GPS, camera, dates) never survives an export — the file is rebuilt from pixels." },
    ],
  },
];

export const IMAGE_STUDIO_WHATS_NEW: WhatsNewEntry[] = [
  {
    version: "1.16.15",
    date: "2026-12-23",
    highlights: [
      "Fixed: adjustments in every tool were invisible — the preview showed the untouched picture (the default view had switched to a full original bypass). Sliders, presets and Auto Tune now move pixels, verified with pixel diffs.",
      "Fixed: the Selection tool no longer crashes tools, and it truly scopes effects — only the selected area changes (rectangle, ellipse, lasso, marching ants, Esc to deselect).",
      "New: Compress shows the real compressed result and its size live as you move the sliders; Resize shows the result at its true size next to the original.",
    ],
  },
  {
    version: "1.16.14",
    date: "2026-12-22",
    highlights: [
      "Crop now cuts exactly the region you drew — off-centre, corners, any aspect; the old bug mirrored your selection.",
      "Every image tool gained Undo/Redo in the top bar, Download pinned in the panel, and 'Open this image in…' to carry your work to another tool.",
      "New: select rectangle/ellipse/lasso to scope effects, Retouch adds Heal, Brighten, Darken, Saturate, Pixelate and Red-eye, Enhance adds Shadows/Highlights, a white-balance picker, a colour mixer, split toning, vignette+grain and three looks, plus real 1.5-4× enlargement.",
      "Batch shows a filmstrip of your images with live per-image previews; the Converter takes many files with fixed quality and ZIP download.",
    ],
  },
  {
    version: "1.16.13",
    date: "2026-12-22",
    highlights: [
      "Fixed: the ten image tools that crashed on open (compress, resize, convert, crop, favicon, curves, retouch, privacy, passport, batch) now load properly — the cause was panels assuming the old workspace's open-a-photo-first rule.",
      "Every image tool now shares the same fit-to-screen interface: the whole tool fits the first screen on desktop, the settings panel scrolls inside itself, Download stays pinned, and every tool page puts the tool first with the reading content below.",
      "If a tool ever hits an error again it shows a calm retry card instead of a bare crash screen — and your photo still never uploads.",
    ],
  },
  {
    version: "1.16.12",
    date: "2026-12-22",
    highlights: [
      "Every image tool now runs for real on its own page — canvas, controls, before/after and download, no tool switcher. The old /image-tools links keep working and land on the tool itself.",
      "The PDF editor gained Edit existing text: click a line on a page with a text layer and it becomes an editable box pre-filled with the original words — with the honest cover-and-replace limit spelled out, and flatten export recommended for sensitive deletions.",
      "JPG to PDF can now hit a target size — 300 KB, 500 KB, 1 MB chips or any budget — with the same honest quality search Compress PDF runs; Compress Image gained exact-KB chips; the QR tool page states plainly that its static codes never expire; the homepage carries a live calculator tile that pops out.",
    ],
  },
  {
    version: "1.16.11",
    date: "2026-12-20",
    highlights: [
      "A new Calculator tool joins the catalogue — and its headline trick is the pop-out: on Chrome, Edge and Firefox (desktop) it lifts into a small always-on-top window you can stretch to any size and minimise to a floating pill; clicking the pill brings it back at your size. State moves with it, both ways.",
      "The same engine now lives in three surfaces: this full tool (scientific row, memory, tap-to-reuse history, keyboard support), a quick popup on the Punjab Registry Estimator whose Use-result buttons drop the answer straight into Land or Construction Value (English and اردو), and the pop-out window. Percent behaves like desktop calculators: 200 + 10% = 220, and 5,000,000 × 1% = 50,000 — the registry case.",
      "No rates, fees, tools or analytics were touched; the registry tests pass unchanged.",
    ],
  },
  {
    version: "1.16.10",
    date: "2026-12-19",
    highlights: [
      "Six new job guides are built and waiting behind a publish switch: filer vs non-filer registry saving, gift deed / legal heir charges, the registry documents checklist, PPSC & FPSC photo sizes, CNIC front+back in one PDF, and mutation (intiqal) charges — each answers in the first lines, carries a visible updated date, a Roman Urdu summary and a visible FAQ, and links its tool.",
      "The publishing flow is one flag per guide in the new lib/guides registry: an unpublished guide stays noindex, out of the sitemap and out of every link (dormant chips, no dead ends); flipping the flag lights it up site-wide. Registry numbers are computed by the estimator engine at build time — the Rs. 4,200 gift total is asserted on every build.",
      "No rates, tools, analytics or design were touched.",
    ],
  },
  {
    version: "1.16.09",
    date: "2026-12-19",
    highlights: [
      "Search-position fixes from your Search Console data: the site now 301-redirects every plain http:// address to the same page on https://freeseak.com in one hop (the edge worker closes the scheme; www already redirected), so the http copies of the guides, the registry pages and the PDF tools stop splitting ranking signals.",
      "The Punjab registry cluster stops competing with itself: the costs guide now leads with \"Punjab Registry Expenses 2026-27\", carries a complete fee table (every charge + who pays, read live from the rates file), two worked examples (Rs. 10 lakh and Rs. 50 lakh) computed by the estimator's own engine at build time, a filer-vs-non-filer section with Roman Urdu, and the engine-verified Rs. 4,200 gift-to-legal-heir total; the estimator page answers with calculator-focused title/meta, an Urdu intro line and a back-link to the guide.",
      "The PDF cluster cross-links properly: organize, merge, split, watermark and edit PDF pages now carry a visible \"Related PDF tools\" section with descriptive anchors, and organize-pdf-pages gets the search-focused title (\"Organize PDF Pages Free — Reorder, No Upload\"). No rates, tools, analytics or design were touched.",
    ],
  },
  {
    version: "1.16.08",
    date: "2026-12-17",
    highlights: [
      "The feature gates: every tool in the Studio now carries an audited status — live, Beta or Coming soon — and every entrance on the site (catalogue cards, job-door cards, landing pages, search results, the sitemap, the workspace panels and deep links) reads the same truth from one registry, so a tool that is not ready shows an honest Coming soon badge instead of sending you into a dead end.",
      "The owner's private preview: with the release key the gated tools open for the owner's browser (a small Owner preview chip appears in the status bar); the address bar never keeps the key, and ?open=off locks it again.",
      "Nothing is gated today: the strict end-to-end audit passed every shipped tool, so this release changes no tool's availability — it is the switchboard that lets future tools arrive honestly while they are still being built.",
    ],
  },
  {
    version: "1.16.07",
    date: "2026-12-15",
    highlights: [
      "The owner's five points, fixed and verified: the marching ants now trace the REAL selected region for lasso, wand and brush (they used to show the bounding rectangle — a marching-squares boundary walker draws every loop, holes included).",
      "Selection actions ship: Delete (erase to transparent — also the Delete/Backspace key), Fill colour and Fill gradient (vertical / horizontal / diagonal / radial, across the region's own bounds). Each commits as ONE reversible pixelEdit layer the render engine bakes — Undo reaches it, the export bakes exactly the preview.",
      "The Move tool sits in the bottom bar next to Hand and behaves like Photoshop's: make a selection, drag — the region's contents follow the pointer with a live preview; on release the move commits as one reversible layer, clipping honestly at the document edge.",
      "Auto Tune is findable: landing on the Enhance tab now selects the area's first working tool automatically — the panel opens straight onto Auto Tune & Enhance (renamed from just \u201cEnhance\u201d), one click from any tab.",
      "Close file now has a visible header button (the confirm-on-unsaved-changes flow always existed — now it is easy to reach).",
    ],
  },
  {
    version: "1.16.06",
    date: "2026-12-14",
    highlights: [
      "The Auto Tune product: one click analyses the photo and applies a balanced correction; a master Intensity slider (0-100) scales the whole recipe proportionally; each effect detaches with its own slider; and eight named recipes — Fix Dark, Smart Sharpen, Night Denoise, Portrait, Document Enhance, Product Pop, Restore Faded, Vivid — are visible starting points. Deterministic, local, honestly labelled: automatic adjustments, not AI.",
      "Five researched doors ship with the recipes pre-applied: enhance photo, sharpen blurry image, fix dark photo, document/CNIC readability and Daraz product pop — each with the honesty box, FAQs and Roman Urdu lines where PK.",
      "The selection system fixed: every generator now behaves as itself (the v1.16.05 overlay branched on an unsynced field, so everything acted as a rectangle and the wand did nothing). All five verified distinct in the browser.",
      "The quality gates from the enhance plan run in CI against the shipped engine: determinism, the clipping budget, the skin guard, the halo budget, the denoise texture trade, document readability and the already-balanced honesty — plus the help-vs-registry sync check (F3).",
      "The empty tabs are gone (F8): the strip carries only tabs with tools — Background, Filters, Effects and Text & Graphics return the day their engines ship.",
    ],
  },
  {
    version: "1.16.05",
    date: "2026-12-14",
    highlights: [
      "The Selection System (the Improved Plan's Phase 1): one shared engine, five generators — Rectangle, Ellipse, Freehand Lasso, Magic Wand and the Selection Brush — with the four combine modes (Replace/Add/Subtract/Intersect), feather, invert, select-all and a one-step undo, all in document coordinates. A selection never changes pixels: the next tone, retouch or privacy operation blends only inside it (out = original × (1−M) + edited × M), and crop/rotate/resize clears it loudly. The marching-ants overlay respects reduced motion; the status chip lives in every tab.",
      "The growing help system: every tool in the registry now has a help record — hand-written ones stay, the rest grow automatically from the tool's definition, so documentation exists the day a tool ships.",
      "Two fixes from the owner's V1.16.04 report: the right panel no longer collapses to a blank box (the phone peek height had no desktop reset), and the Help button's crash is gone (a selector built a fresh array every render and React tripped into an infinite loop).",
      "The homepage: the 'Start with the job, not the tool' section now sits directly above the catalogue, and the four figures are centre-aligned.",
    ],
  },
  {
    version: "1.16.04",
    date: "2026-12-14",
    highlights: [
      "The master plan's Wave 1: the planned-tool wall is hidden (search shows working tools only), the mobile shell arrives — canvas-first with the Tools · Adjust · Download bar, a peek/expand settings sheet, a sticky job search on Home and 44px touch targets — plus pinch-to-zoom, a skip link, a real tablist, the 12px panel text floor and the beforeunload guard.",
      "The UI system: motion tokens (120/200/320ms), gradient sliders (Brightness, Contrast, Saturation, Temperature) over the native range control, an honest progress ring in the status bar (blue→mint, cancellable), the canvas shimmer, press feedback and the printable export receipt.",
      "Wave 2: the researched doors — PPSC 25 KB, FPSC 30 KB, NADRA, signatures, admission photos, Daraz 1200×1200, WhatsApp/YouTube/OG presets, face-blur — with Roman Urdu on the Pakistan doors; eight proven doors earned landing pages (/doors) with OG images, WhatsApp share and full FAQs; every image tool page became a thin door into the studio (its standalone duplicate deleted, URL kept); the marla/kanal converter; autosave + recovery with a clear-data control; the batch rework (exact-KB, rename, watermark, per-file failures); the slim client search index; the enforced CSP (validated by the audit) and HSTS; the PWA service worker; and the door funnel counters.",
    ],
  },
  {
    version: "1.16.03",
    date: "2026-12-14",
    highlights: [
      "The Doors system: job-named entrances that open the studio with the right tool and preset already applied — the deep-link contract (?tool=…&preset=…), validated against the registries, with the job chip in the header and a gentle notice for unknown links.",
      "The first doors: the Pakistan form pack (DGIP 350×467, the 35×45 form photo and print sheet), compress to 20/50/100 KB, HEIC to JPG, the Daraz 1000×1000 product image, CNIC redaction, EXIF stripping, social resizing, the sellers' batch, the favicon pack and the dark-photo fix — plus the PDF application doors on the site.",
      "The Home tab's quick actions are job doors now (the planned-tool card is gone — doors never point at tools that do not work), and the homepage and the Pakistan homepage carry job-card grids generated from the door registry.",
    ],
  },
  {
    version: "1.16.02",
    date: "2026-12-14",
    highlights: [
      "The Help & Guidance system: the Help Center (F1 or the ? button), the workspace tour, the first-time welcome, contextual tool help in the right panel, guided tutorials, tips, troubleshooting and the searchable shortcuts.",
      "Guidance settings: beginner/standard/advanced explanations, tips of the day, recommended tutorials — all optional.",
      "The help framework is studio-agnostic: the PDF, Audio and Video studios will register their own content into the same system.",
    ],
  },
  {
    version: "1.16.01",
    date: "2026-12-13",
    highlights: [
      "The interface release: top tabs, the tool-navigation left panel, the tool-settings right panel, the five-area workspace with a bottom status bar.",
      "Save Project / Save As / Open Project — the .fsproj project file (photo + layers, validated on reopen).",
      "Canvas view options: grid, rulers, guides, checkerboard, the split comparison and full screen. New Document (blank canvas) and the layout memory.",
    ],
  },
  {
    version: "1.16.0",
    date: "2026-12-13",
    highlights: [
      "The reliability release: cancellable opens and exports, jobs with policies, the memory budget and the preview ladder, honest Undo/Redo, transactional validation, preview/export parity.",
      "The zoom and pan rebuild (one width number; the Hand tool; Ctrl/⌘ + wheel).",
      "The auto-effects, retouch and batch engines landed in the tree; their panel reworks follow in the tools phase.",
    ],
  },
];
