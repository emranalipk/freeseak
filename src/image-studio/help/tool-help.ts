/**
 * FreeSeak Image Studio — the help CONTENT: contextual Tool Help
 * records (v1.16.02, the HELP.docx specification §6).
 *
 * One record per REGISTERED tool — the single source behind both the
 * right panel's “Help & explanation” section and the Help Center's tool
 * documentation. The §6.3 standardized structure: description, how to
 * use, every setting explained, recommended usage, common mistakes,
 * tips, related tools and tutorials, limitations. Two depths (§9.2):
 * `simple` for a first-time editor, `technical` for the person who
 * wants the mechanics. Every setting named here exists in the real
 * panel; nothing describes a control the studio does not ship.
 */

import type { ToolHelpRecord } from "@/lib/help/help-types";

export const IMAGE_STUDIO_TOOL_HELP: ToolHelpRecord[] = [
  {
    toolId: "enhance-image",
    summary: "Auto-tune, tone sliders, denoise, sharpen, clarity and upscaling — one reversible Enhance layer.",
    simple: {
      what: "The Enhance tool improves the whole picture at once. Auto-tune finds a good starting point in one click; the sliders then refine brightness, colour and detail; upscaling re-renders the picture at 2× or 4× for printing or large screens.",
      howToUse: [
        "Pick a preset (Auto-tune, Vivid, Soft, Warm, Cool) — or start from zero and use the sliders.",
        "Move a slider and watch the preview: nothing is committed until Apply.",
        "For a noisy or soft photo, raise Denoise and/or Sharpen; Clarity adds mid-tone punch.",
        "Press Apply. Everything becomes one Enhance layer you can hide, edit or delete later.",
      ],
    },
    technical: {
      detailed: "The panel drives the enhance worker pipeline as a DRAFT: the preview re-renders through the same plan the export will use, and Apply commits the settings as the document's Enhance layer (single-instance). Auto levels is deterministic histogram maths; the preset buttons are named settings bundles, not magic. The working-resolution scale multiplies the render size (the engine's own 1×/2×/4×), and the memory budget may refuse a scale your device cannot hold — with that reason.",
      settings: [
        { name: "Presets (Auto-tune, Vivid, Soft, Warm, Cool)", meaning: "Named bundles of the sliders below — a starting point, not a commitment; Auto-tune also sets Auto levels." },
        { name: "Brightness −50…+50", meaning: "Overall lightness. Positive brightens everything equally, which can wash out highlights." },
        { name: "Contrast −50…+50", meaning: "Separation between lights and darks. Positive makes the picture punchier, negative flatter." },
        { name: "Saturation −50…+50", meaning: "Colour intensity. −50 is muted (near-monochrome), positive is vivid." },
        { name: "Temperature −50…+50", meaning: "Warm/cool colour cast — negative cools (blue), positive warms (orange)." },
        { name: "Tint −50…+50", meaning: "Green/magenta cast — the other axis of white balance." },
        { name: "Denoise 0–100", meaning: "Smooths sensor noise; too much erases fine detail (fur, hair, texture)." },
        { name: "Sharpen 0–100", meaning: "Accentuates edges; too much adds halos around contrast." },
        { name: "Clarity 0–100", meaning: "Mid-tone contrast — local punch without changing overall exposure." },
        { name: "Auto levels", meaning: "Sets the black and white points from the picture's own histogram — the fastest honest fix for a dull photo." },
        { name: "Working resolution 1×/2×/4×", meaning: "Re-renders the document at a larger size for print or big screens; the memory budget guards the top end." },
      ],
    },
    recommended: "Start with Auto-tune, then correct the one thing that still bothers you — one slider, one look at Before/After. For phone photos at night: Denoise first, Sharpen last.",
    mistakes: [
      "Sharpening a noisy photo before denoising — the noise gets sharper. Denoise first.",
      "Pushing Saturation on faces — skin goes plastic at +30 or so.",
      "Assuming Auto-tune is final: it is a starting point, and Apply still waits for you.",
    ],
    tips: [
      "Every preset is just the sliders — apply one and keep refining; nothing is locked.",
      "Upscale once, at the end: the scale applies to the whole render, not a patch.",
      "The right panel's Reset drops this tool's uncommitted adjustments; Undo reaches them too.",
    ],
    relatedTools: ["tone-image", "resize-image", "compress-image"],
    relatedTutorials: ["tut-dark-photo", "tut-colours", "tut-sharpness"],
    limitations: "One Enhance layer per document — applying again edits the existing layer rather than stacking a second.",
    keywords: ["enhance", "image", "photo", "auto", "auto-tune", "improve", "brightness", "contrast", "saturation", "temperature", "tint", "denoise", "noise", "sharpen", "clarity", "auto levels", "upscale", "scale", "2x", "4x", "vivid", "soft", "warm", "cool", "vibrance"],
  },
  {
    toolId: "tone-image",
    summary: "Levels and curves on a live histogram — the tonal map, committed as a reversible Tone layer.",
    simple: {
      what: "Curves & Levels is the precise way to fix light. The histogram shows where your picture's tones actually live; the black and white points claim the true ends, gamma rebalances the middle, and the curve editor bends the whole range per channel.",
      howToUse: [
        "Open the tool and read the histogram: a photo stuck in the middle is flat; one pressed left is dark.",
        "Press Auto levels — the black and white points snap to the picture's real ends. Refine by hand if needed.",
        "Raise Gamma a little to lift a dark photo; lower it to deepen the mood.",
        "Switch to Curves and bend the master line: up mid-tones brighten, down darkens. Per-channel curves fix colour casts.",
        "Press Apply — the map becomes a Tone layer you can revisit any time.",
      ],
    },
    technical: {
      detailed: "The panel drives the tone engine as a DRAFT over the composed image (after transforms and crop, before the enhance polish), on a live histogram computed from the working image. Levels remap the input range (in-black/in-white through gamma to out-black/out-white); curves interpolate your points per channel (master, R, G, B) and both can be combined — mode switches which the engine honours. Apply commits a single-instance Tone layer; the panel reopens with the committed values as the new starting point.",
      settings: [
        { name: "Mode: Levels / Curves", meaning: "Which remap the engine honours — the tab you are on when you Apply." },
        { name: "Black point (input black) 0–254", meaning: "Tones below this become black. Raise it to claim true blacks; too high crushes shadows." },
        { name: "White point (input white) 1–255", meaning: "Tones above this become white. Lower it to claim true whites; too low blows highlights." },
        { name: "Gamma", meaning: "The middle's weight — 1 is neutral, above 1 brightens mid-tones, below 1 darkens them." },
        { name: "Output black / white", meaning: "Where the ends land — pull them inward for a faded, printed look." },
        { name: "The curve editor (per channel)", meaning: "Bend the response line: the x axis is the input tone, the y axis what it becomes. Raising the curve in the red channel adds warmth; cutting blue adds warmth too." },
        { name: "Auto levels", meaning: "Reads the live histogram and sets the black/white points where the picture's tones actually begin and end." },
        { name: "Channel tabs (Master/R/G/B)", meaning: "Which curve the editor edits — master is luminance, the letters are single colour channels." },
      ],
    },
    recommended: "Auto levels first, then one gamma nudge. For casts: the opposite channel's curve — a blue-heavy photo needs the blue curve's mid-tones lowered slightly.",
    mistakes: [
      "Dragging the black point past the histogram's left edge — real shadow detail is deleted, and no later layer can bring it back.",
      "An S-curve on every photo: it punches contrast by clipping both ends. Look at the histogram while you bend.",
      "Editing the red channel when you meant master — check the channel tab before dragging points.",
    ],
    tips: [
      "The histogram updates live as other layers change — re-check it after a crop or an enhance.",
      "A gentle fade: pull the output black up to ~15 and the output white down to ~240.",
      "Before/After (the header) bypasses every layer — the honest reference while you bend.",
    ],
    relatedTools: ["enhance-image", "crop-image"],
    relatedTutorials: ["tut-dark-photo", "tut-colour-grade"],
    limitations: "Dimension-preserving and single-instance: the Tone layer remaps tone, it never changes size or stacking order.",
    keywords: ["curves", "levels", "histogram", "tone", "gamma", "black point", "white point", "contrast", "exposure", "brighten", "darken", "colour cast", "white balance", "channels", "tone curve"],
  },
  {
    toolId: "crop-image",
    summary: "Drag the crop box, straighten, rotate and flip — composition changes as reversible Crop and Transform layers.",
    simple: {
      what: "Crop decides what stays in the frame. Drag the box over the picture, straighten a tilted horizon, rotate in 90° steps or flip — every change is a reversible layer, never a destruction of the original.",
      howToUse: [
        "Drag directly on the canvas: the box's handles set the new frame; the darkened area is what leaves.",
        "Or type the selection's size, or lock an aspect ratio (1:1, 4:3, 16:9, 9:16, original, custom) and the box keeps it while you drag.",
        "Use the Straighten slider to level a horizon — the engine keeps the result honest (an inscribed rectangle, no empty corners).",
        "Rotate/flip buttons commit immediately as a Transform layer; the crop itself commits when you Apply.",
        "Press Apply. The new frame becomes a Crop layer; Undo restores the old one in one step.",
      ],
    },
    technical: {
      detailed: "The overlay's rectangle lives in DOCUMENT space (after earlier transforms and crops), drawn as an overlay draft — the preview darkens outside it but nothing is removed until Apply, which commits the rect and straighten as the document's Crop layer (the straighten degree rides the same layer). Rotation and flips are discrete operations that commit the single-instance Transform layer immediately; later layers' coordinates live in the rotated frame.",
      settings: [
        { name: "The crop box", meaning: "The new frame. Drag edges or corners; the aspect lock keeps the ratio while you drag." },
        { name: "Aspect presets (Free, 1:1, 4:3, 3:4, 16:9, 9:16, original, custom)", meaning: "The locked ratio of the box — platform and print shapes without a calculator." },
        { name: "Selection size (numbers)", meaning: "The box's exact width/height in document pixels for precise frames." },
        { name: "Straighten −X…+X°", meaning: "Rotates the working area to level horizons; the engine crops to the inscribed rectangle so no empty corners appear." },
        { name: "Rotate left/right 90°, flip H/V", meaning: "Discrete orientation changes — committed the moment you press them, as the Transform layer." },
      ],
    },
    recommended: "Straighten first, then tighten the frame — the box re-fits as the picture levels. For platform posts, lock the ratio before dragging.",
    mistakes: [
      "Cropping to “zoom in” on a small subject — the pixels are not there; use Enhance's upscaling instead when the composition genuinely needs it.",
      "Forgetting the darkened area still exports — until you press Apply the old frame is the document.",
      "Straightening on a vertical line near the frame edge: the inscribed rectangle trims the sides more than you expect.",
    ],
    tips: [
      "Guides (the canvas pill) put the rule-of-thirds lines on the picture while you frame.",
      "Every crop is one Undo — experiment freely.",
      "The crop preview is live: layers applied after the crop live in the new frame's coordinates.",
    ],
    relatedTools: ["resize-image", "enhance-image", "tone-image"],
    relatedTutorials: ["tut-before-after", "tut-dark-photo"],
    keywords: ["crop", "cut", "frame", "straighten", "rotate", "flip", "aspect", "ratio", "square", "composition", "horizon"],
  },
  {
    toolId: "retouch-image",
    summary: "Four brushes — blur, sharpen, desaturate, clone — plus healing, drawn straight on the canvas.",
    simple: {
      what: "Retouch fixes picture areas by hand: soften a distraction with the blur brush, sharpen a detail, calm a loud colour, or copy a clean patch over a flaw with the clone brush. You paint directly on the photo; every stroke is recorded and reversible.",
      howToUse: [
        "Pick a brush mode — Blur, Sharpen, Desaturate or Clone.",
        "Set the brush size and strength; for Clone, set the offset (where the clean pixels come from).",
        "Draw on the canvas over the area to fix. Short strokes stay precise; the preview updates as you go.",
        "Optionally draw a marquee selection first — every stroke then stays inside it.",
        "Press Apply: the strokes become a Retouch layer. Brush again later to extend it.",
      ],
    },
    technical: {
      detailed: "The brushes drive the retouch engine's stroke list as a DRAFT: each drag records a stroke (mode, size, strength, points — clone strokes carry their offset) rendered over the composed image in the preview. Apply commits the strokes as the document's Retouch layer (stackable — a second layer can be added later). The marquee selection (normalized to the output frame) scopes strokes; strokes bake in the selection at draw time.",
      settings: [
        { name: "Brush mode (Blur/Sharpen/Desaturate/Clone)", meaning: "What dragging does: soften, crisp, grey, or copy-from-elsewhere." },
        { name: "Brush size", meaning: "The stroke's diameter relative to the picture — small for details, large for backgrounds." },
        { name: "Strength", meaning: "How hard each pass pushes: at low strength several light strokes blend better than one heavy one." },
        { name: "Clone offset", meaning: "Where the clone brush samples from, relative to where you draw — set it so a clean patch sits under the flaw." },
        { name: "Marquee selection", meaning: "A rectangle drawn first that scopes every stroke — protects the rest of the picture while you work." },
      ],
    },
    recommended: "Small brush, low strength, several passes. For a stranger behind a subject: clone or blur, never a hard blackout (Privacy Guard is the right tool when the intent is redaction).",
    mistakes: [
      "Cloning with a near offset — the clone copies the flaw you are hiding. Move the offset further.",
      "One huge stroke at full strength — it looks like a smear. Build up.",
      "Retouching while zoomed out — pixel-level mistakes hide. Zoom in first.",
    ],
    tips: [
      "Zoom to 150%+ (Ctrl/⌘ + wheel) before detail work.",
      "Strokes apply AFTER crop/transform layers — the same stroke lands differently in a different frame.",
      "The Reset in the tool header drops uncommitted strokes; the layer list can delete committed ones.",
    ],
    relatedTools: ["privacy-guard", "enhance-image"],
    relatedTutorials: ["tut-colours"],
    keywords: ["retouch", "brush", "blur", "sharpen", "desaturate", "clone", "stamp", "heal", "remove", "object", "blemish", "paint", "smudge", "fix"],
  },
  {
    toolId: "privacy-guard",
    summary: "The moat: inspect what the photo reveals, redact faces, plates and text — baked into every export.",
    simple: {
      what: "Privacy Guard answers “what does this photo say about me?” in two parts: the inspector reads the file's metadata (GPS, camera, timestamps) locally and lists it; the redaction brushes cover faces, plates, names and anything else with blur, pixelate or blackout.",
      howToUse: [
        "Open the tool: the inspector shows what your file reveals — coordinates, camera model, dates.",
        "Pick a redaction kind: Blur (natural), Pixelate (unmistakable) or Blackout (solid).",
        "Set the strength, then draw regions on the canvas over what must not be seen.",
        "Press Apply — regions become a Privacy layer, and every export rebuilds from pixels so nothing redacted (and no metadata) survives.",
      ],
    },
    technical: {
      detailed: "The inspector parses the opened file's bytes in this tab (no upload; it reads EXIF/metadata payloads and reports what it finds — or honestly says it found nothing). Regions are drawn as a DRAFT (kind, strength, rect) and committed as a Privacy layer; the renderer applies regions late in the plan, and the export's re-encode guarantees the cover and the metadata never travel. Redaction is deliberately the one thing the studio treats as permanent-by-design: deleting the layer is an explicit, undoable act.",
      settings: [
        { name: "The metadata inspector", meaning: "A local read of what the file reveals: GPS coordinates, camera make and model, timestamps — the facts, with nothing sent anywhere." },
        { name: "Redaction kind (Blur/Pixelate/Blackout)", meaning: "The cover's look: blur is natural, pixelate is unmistakable, blackout is solid for text." },
        { name: "Strength", meaning: "How heavy the cover is — heavier is safer, lighter looks better." },
        { name: "The region list", meaning: "Every committed region with its kind and size; remove one to uncover (an explicit, undoable act)." },
      ],
    },
    recommended: "Pixelate for faces (unmistakable but not hostile), blackout for plates and account numbers. Check the inspector BEFORE sharing the original file itself — exports are clean, the source file is not.",
    mistakes: [
      "Blurring at low strength and assuming it hides: at low strength a face is still recoverable. Pixelate or raise strength.",
      "Redacting on a screenshot you then export as the source format — export rebuilds from pixels, the studio's part is honest; share the export, not the original file.",
      "Forgetting GPS lives in the ORIGINAL file: the studio's exports strip it; messaging apps may re-add their own.",
    ],
    tips: [
      "The status bar's “Uploaded to servers: 0 files” is the architecture's receipt — redaction included.",
      "Regions apply over everything else: redact last, after tone and crop are final.",
      "Zoom in before drawing small regions (plates, names).",
    ],
    relatedTools: ["retouch-image", "convert-image"],
    relatedTutorials: ["tut-save-export"],
    keywords: ["privacy", "metadata", "exif", "gps", "location", "camera", "redact", "cnic", "hide cnic", "id card", "form", "blur face", "pixelate", "blackout", "hide", "cover", "remove metadata", "safe share"],
  },
  {
    toolId: "resize-image",
    summary: "Percentage, exact size, fit-within or a social preset — the document's single resize layer.",
    simple: {
      what: "Resize changes the picture's output dimensions: a percentage of the current size, an exact width/height, a fit-within box, or a platform preset (Instagram, X, YouTube thumbnails…) that knows the right numbers already.",
      howToUse: [
        "Choose a mode: Percentage, Exact, Fit within, or Preset.",
        "Enter the numbers — or pick the platform preset tile. The preview's framing updates.",
        "Press Apply: the resize becomes the document's resize layer (one per document — applying again edits it).",
      ],
    },
    technical: {
      detailed: "The panel drives the shared resize engine and commits the document's single-instance Resize layer. The engine resamples with a quality-aware filter; the social preset gallery is the engine's own preset list (each with the platform's exact dimensions), so a preset is an exact-size resize with curated numbers, not a separate path.",
      settings: [
        { name: "Mode: Percentage", meaning: "Scale by a percentage of the current dimensions — 50% halves both sides." },
        { name: "Mode: Exact", meaning: "Set width and height in pixels directly; both numbers are honoured (the aspect may change)." },
        { name: "Mode: Fit within", meaning: "The picture shrinks until it fits inside the box, keeping its proportions." },
        { name: "Mode: Preset", meaning: "The platform gallery — Instagram posts, X headers, YouTube thumbnails and friends, each the platform's real dimensions." },
        { name: "Upscaling limit", meaning: "The memory budget guards very large targets; a refusal names the real reason rather than silently shrinking." },
      ],
    },
    recommended: "Fit within for “make it at most 1080 wide”; presets for posting; percentage for a quick halving. For print enlargement use Enhance's upscaling, which re-renders detail rather than stretching pixels.",
    mistakes: [
      "Doubling dimensions and expecting detail: resampling interpolates, it does not invent. Print size needs the Enhance scale.",
      "Mixing resize with crop expectations: Crop changes what is IN the frame, Resize changes how big the frame is.",
      "Setting both exact numbers to a different aspect — the picture stretches to honour them.",
    ],
    tips: [
      "One resize layer per document: applying again edits it — no accidental stacks.",
      "Presets are the fastest path to “the right size for this platform”.",
      "The output dimensions appear in the document chip and the status bar as you go.",
    ],
    relatedTools: ["crop-image", "compress-image", "enhance-image"],
    relatedTutorials: ["tut-save-export"],
    keywords: ["resize", "scale", "dimensions", "size", "smaller", "larger", "percentage", "pixels", "social", "instagram", "preset", "width", "height", "aspect"],
  },
  {
    toolId: "compress-image",
    summary: "Quality-driven or an exact-KB target, with an honest live estimate — committed as export settings.",
    simple: {
      what: "Compress makes the exported file smaller: choose a quality level, or type the exact KB you need (say, 100 KB for a form upload) and the tool finds the quality that hits it.",
      howToUse: [
        "Choose the output format (Keep, JPG, WebP…) — modern formats compress better.",
        "Drag the quality slider, or type the exact target size in KB.",
        "Watch the honest estimate — it updates from a preview-resolution search, labelled as an estimate.",
        "Press Apply: the settings become the document's export configuration; the header's Export uses them.",
      ],
    },
    technical: {
      detailed: "The panel writes the document's export settings (format, qualityPct or targetKB) through the same command path as every other tool, and estimates the output size with a preview-resolution encode search (a live-preview-policy job, never a full export). The exact-KB target drives the export manager's own search; the estimate is honestly labelled because the final encode runs at full resolution.",
      settings: [
        { name: "Output format (Keep/JPG/WebP/…)", meaning: "What the export encodes; Keep follows the original where the pipeline can encode it. WebP and AVIF usually win on size." },
        { name: "Quality 40–100", meaning: "The lossy formats' fidelity/size dial; below ~70 artefacts start showing on sharp edges." },
        { name: "Target size (KB)", meaning: "An exact file-size ceiling — the export finds the quality that fits under it." },
        { name: "The size estimate", meaning: "A live, honestly-labelled estimate from a preview-resolution search; the final file is encoded at full resolution." },
      ],
    },
    recommended: "WebP at quality 80 for the web; exact-KB when a form demands it; PNG only when transparency or lossless matters (it will be bigger).",
    mistakes: [
      "Expecting the estimate to be the final byte count — it is close, not exact, and says so.",
      "Compressing twice: re-encoding a JPG you already exported loses more each pass. Export from the document, not from the export.",
      "Quality 100 JPG for “best quality”: it is still lossy and now huge — use PNG or WebP lossless-minded settings instead.",
    ],
    tips: [
      "Check Before/After at 100% zoom before committing a heavy compression.",
      "The status bar's memory readout is about editing, not file size — the estimate is the file-size truth.",
      "Compress settings and Convert format live in the same export configuration: the last Applied panel wins.",
    ],
    relatedTools: ["convert-image", "resize-image", "enhance-image"],
    relatedTutorials: ["tut-save-export"],
    keywords: ["compress", "smaller file", "file size", "kb", "quality", "webp", "optimize", "target size", "estimate", "lossy"],
  },
  {
    toolId: "convert-image",
    summary: "Change the picture's file format — JPG, PNG, WebP, AVIF — with the quality that goes with it.",
    simple: {
      what: "Convert changes what KIND of file the export is: JPG for small photos, PNG for lossless or transparency, WebP and AVIF for modern efficiency. The picture itself is untouched — this is the export's shape, not an edit.",
      howToUse: [
        "Pick the format to convert to.",
        "Set the quality for the lossy formats (40–100), or leave the default.",
        "Press Apply — the export configuration now carries this format; the header's Export downloads it.",
      ],
    },
    technical: {
      detailed: "The panel writes the document's export settings (format, quality) through the standard command path; the export manager re-renders from the original pixels and encodes in the chosen container. Because the encode rebuilds from pixels, the conversion also strips metadata (the same architecture that makes Privacy Guard's guarantee hold).",
      settings: [
        { name: "Convert to (Keep/JPG/PNG/WebP/AVIF)", meaning: "The export's container. Keep follows the source's format where the pipeline can encode it." },
        { name: "Quality 40–100", meaning: "Fidelity for the lossy formats (JPG, WebP, AVIF); PNG ignores it." },
        { name: "Transparency", meaning: "PNG, WebP and AVIF keep it; JPG has none — a transparent document exported as JPG gets a flat background." },
      ],
    },
    recommended: "Convert to PNG when transparency or exact pixels matter; to WebP for the web; to JPG when an old system demands it.",
    mistakes: [
      "Converting to JPG and wondering where transparency went: JPG cannot hold it. Export as PNG or WebP.",
      "Converting to “shrink” the file: that works, but the Compress tool with its exact-KB target is the honest path when size is the goal.",
    ],
    tips: [
      "Conversion is an export setting — undo steps show it as such, and the document chip's format note follows it.",
      "The export cap (16.7 MP) applies to the converted output too.",
    ],
    relatedTools: ["compress-image", "privacy-guard", "resize-image"],
    relatedTutorials: ["tut-save-export"],
    keywords: ["convert", "format", "jpg", "jpeg", "png", "webp", "avif", "change format", "transparency", "alpha"],
  },
  {
    toolId: "favicon-generator",
    summary: "A complete favicon pack from your picture — every size, the ICO, the manifest, the HTML snippet.",
    simple: {
      what: "Favicon turns a square-friendly picture into the whole icon set a website needs: PNGs at every size, the classic ICO, the web manifest icons and the copy-paste HTML. Your document is untouched — the pack is a separate deliverable.",
      howToUse: [
        "Crop or square your picture first for best results (a centred subject works best at 16 pixels).",
        "Press Generate — the pack renders at every icon size, nothing larger than the icons need.",
        "Download the pack and paste the HTML snippet into your site's head.",
      ],
    },
    technical: {
      detailed: "The favicon engine is a GENERATOR (class C in the platform's capability model): it renders its own deliverables beside the document from the source bitmap, never re-rendering or replacing it, and never holding more memory than the pack's largest icon needs. The ZIP contains the PNG ladder, the ICO, the manifest entries and the snippet.",
      settings: [
        { name: "The pack contents", meaning: "PNG icons at the standard sizes, the multi-size ICO, the web manifest icon entries, and the HTML to paste." },
        { name: "Source shape", meaning: "Icons are square — a centred subject reads at 16px; edges get lost." },
      ],
    },
    recommended: "Simple, high-contrast art: one letter or a mark. A photograph at 16 pixels is a smudge.",
    mistakes: [
      "Using a detailed photo — it vanishes at 16px. Use a mark.",
      "Forgetting the document stays untouched: the favicon never changes your picture.",
    ],
    tips: [
      "Test the 16px PNG on a real tab strip before shipping the whole pack.",
      "The pack's rendering is bounded by the largest icon — safe on phones.",
    ],
    relatedTools: ["convert-image", "resize-image"],
    relatedTutorials: [],
    keywords: ["favicon", "icon", "website", "ico", "manifest", "browser tab", "pack", "snippet", "app icon"],
  },
  {
    toolId: "passport-photo",
    summary: "A compliant passport or visa photo sheet with cut guides, composed on your device.",
    simple: {
      what: "Passport photo produces the official sheet: your picture sized to the spec's head-height rules, tiled on a print sheet with cut guides — ready to print at home or at a shop.",
      howToUse: [
        "Open a photo framed like a passport picture (face centred, plain background, even light).",
        "Pick the country/spec preset — the layout maths comes from the spec catalogue.",
        "Generate the sheet and download it; print at the preset's size without scaling.",
      ],
    },
    technical: {
      detailed: "The passport engine is a GENERATOR: it composes the sheet from the source bitmap on this device (head-height positioning from the spec catalogue's numbers, the sheet's grid and cut guides drawn in), and downloads it as its own deliverable. The document is never re-rendered or replaced.",
      settings: [
        { name: "Country/spec preset", meaning: "The rules that decide the head height, eye line and print size — the catalogue's own numbers." },
        { name: "The sheet layout", meaning: "How many photos fit the print sheet, with cut guides drawn in." },
      ],
    },
    recommended: "Plain background, no shadow across the face, the head centred — the engine positions to spec, it cannot fix the framing.",
    mistakes: [
      "Printing “fit to page” — the sheet's millimetres are the spec; print at 100%.",
      "A smiling tilt or a busy background: rejection is about the spec, not the pixels.",
    ],
    tips: [
      "Use Crop (1:1 or the preset's ratio) before generating for the cleanest composition.",
      "One good photo, many sheets: the sheet is a deliverable — regenerate freely.",
    ],
    relatedTools: ["crop-image", "resize-image"],
    relatedTutorials: [],
    keywords: ["passport", "visa", "photo sheet", "print", "cut guides", "id photo", "application", "biometric"],
  },
  {
    toolId: "batch-image",
    summary: "Many files, one recipe, one ZIP — a separate queue that never touches your open document.",
    simple: {
      what: "Batch applies one resize recipe to a whole folder of images and downloads everything as a single ZIP. It has its own intake: your open document is untouched.",
      howToUse: [
        "Drop the files (or a folder) into the batch intake.",
        "Set the recipe — the resize mode and numbers, once, for all files.",
        "Run it: every file is decoded, resized and re-encoded in this tab, with progress per file.",
        "Download the ZIP when it finishes.",
      ],
    },
    technical: {
      detailed: "The batch engine is a GENERATOR with its own queue and job budget: files are decoded one at a time under the memory budget (never all at once), resized per the recipe, re-encoded and zipped in this tab. The document store is not involved — cancelling a batch or closing it changes nothing about your open photo.",
      settings: [
        { name: "The file queue", meaning: "The images to process — dropped in, listed, removable before the run." },
        { name: "The recipe", meaning: "One resize configuration applied to every file (the same modes the Resize engine offers)." },
        { name: "Progress", meaning: "Per-file progress under a job you can cancel; nothing continues after a cancel." },
        { name: "The ZIP", meaning: "One archive with every processed file, downloaded once the run completes." },
      ],
    },
    recommended: "For “all my photos at most 1080 wide for the web”: percentage or fit-within recipe, WebP output, one run.",
    mistakes: [
      "Dropping originals straight from a camera: 4000-px files take real seconds each on a phone — the queue is honest about progress.",
      "Expecting the batch to re-run your document's layers: the recipe is a resize, not the whole studio.",
    ],
    tips: [
      "Cancel is real: a stopped batch finishes no files after the cancel.",
      "Batch and your document coexist — switch tabs freely while a run progresses.",
    ],
    relatedTools: ["resize-image", "compress-image"],
    relatedTutorials: [],
    keywords: ["batch", "many files", "bulk", "folder", "zip", "queue", "resize all", "multiple images", "mass"],
  },
];
