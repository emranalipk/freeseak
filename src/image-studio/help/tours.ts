/**
 * FreeSeak Image Studio — the help CONTENT: tours and guided tutorials
 * (v1.16.02, the HELP.docx specification §4 and §8).
 *
 * The workspace tour (§4.2's eight steps) and the tutorial collection
 * (§8.2's eight, adapted to the tools this release actually ships — the
 * specification's own honesty rule). Every step may TARGET a real
 * interface element (a stable data-testid the runner spotlights) and
 * may FOCUS the interface first (switch tab, select tool, open a
 * panel), which is what makes the guidance interactive instead of a
 * wall of text. Tutorials marked `demo` can run on a generated
 * demonstration photo, so the user's picture is never touched without
 * their action (§8.5).
 */

import type { TourRecord } from "@/lib/help/help-types";

export const IMAGE_STUDIO_TOURS: TourRecord[] = [
  {
    id: "tour-workspace",
    kind: "workspace",
    title: "The workspace tour",
    short: "The five areas of the studio in eight steps — header, tabs, panels, canvas.",
    minutes: 3,
    availability: "available",
    keywords: ["tour", "interface", "workspace", "introduction", "start", "beginner"],
    steps: [
      {
        id: "welcome",
        title: "Welcome to FreeSeak Image Studio",
        body: "Your image editing workspace: one photo at a time, every edit a reversible layer, and nothing ever uploaded — the photo is decoded, edited and re-encoded in this tab. This tour walks the workspace; eight short steps, skippable at any time.",
      },
      {
        id: "header",
        title: "The top header",
        body: "File operations on the left (Open, New, Save project, Save As), your document's facts in the middle (name, dimensions, zoom, and the dots that say what is unsaved), and the global commands on the right — Undo, Redo, Before/After, Compare, Reset View, Help and Export. The same header in every tab.",
        target: "studio-header",
      },
      {
        id: "tabs",
        title: "The top tabs",
        body: "Each tab is a kind of work: Home for overview, Edit for tone, Transform for crop and resize, Retouch for brushes, Layers for structure, Enhance for automatic improvement, Deliver for output. Switching a tab NEVER touches your photo or your edits — it only changes what the left panel offers. Background, Filters, Effects and Text & Graphics are planned areas, marked as such.",
        target: "studio-top-tabs",
      },
      {
        id: "left",
        title: "The left panel — what to do",
        body: "The tools of the active tab, grouped under collapsible headings. The search field above them searches every tool in every tab, and picking a result takes you straight to its tab. The star pins a tool to Favourites; your recently used tools appear below.",
        target: "studio-left-panel",
        focus: { tab: "home", openLeft: true },
      },
      {
        id: "canvas",
        title: "The central canvas",
        body: "The dark stage where your photo lives. Zoom with the pill below (or Ctrl/⌘ + wheel), hold Space to pan with the Hand, double-click to toggle fit and 100%. The pill's other buttons add the grid, rulers, guides, the checkerboard, the split comparison and full screen — all views, never edits.",
        target: "studio-viewport",
      },
      {
        id: "right",
        title: "The right panel — how to do it",
        body: "The selected tool's settings live here, behind a header with its name and a Reset that drops only that tool's uncommitted changes. Sliders update the preview live; pressing Apply makes the change part of the document as a layer. Below the controls sits the tool's own help section.",
        target: "studio-right-panel",
        focus: { openRight: true },
      },
      {
        id: "edit-tools",
        title: "An area's tools — Edit as the example",
        body: "Select the Edit tab and the left panel lists its tools: the real one, Curves & Levels, under Light and Tone, and the specification's planned groups (Basic Adjustments, Colour, Detail, Creative, Automatic) clearly marked. A tool's row selects it; its settings appear on the right.",
        target: "studio-left-panel",
        focus: { tab: "edit", openLeft: true },
      },
      {
        id: "finish",
        title: "Start editing",
        body: "Drop a photo on the stage, pick a tab, pick a tool, adjust and Apply. Ctrl/⌘ + Z is always behind you, Before/After shows the original, and Export downloads the result. The Help Center (the ? in the header, or F1) holds the full documentation, tutorials and troubleshooting.",
      },
    ],
  },
  {
    id: "tut-understanding",
    kind: "tutorial",
    title: "Understanding Image Studio",
    short: "A five-minute orientation: what each area of the workspace does and where your edits live.",
    minutes: 5,
    availability: "available",
    keywords: ["understand", "orientation", "learn", "basics", "introduction"],
    steps: [
      { id: "tabs", title: "Tabs are kinds of work", body: "The strip above the stage switches functional areas — Home, Edit, Transform, Retouch, Layers, Enhance, Deliver. Try each: notice the photo never reloads and nothing you did disappears. That is the studio's core promise.", target: "studio-top-tabs" },
      { id: "left", title: "The left panel chooses the tool", body: "Search here finds any tool in any tab. Type “curve” — the result carries its tab's name; clicking it takes you there.", target: "studio-left-panel", focus: { openLeft: true } },
      { id: "right", title: "The right panel controls it", body: "Select a tool and its sliders arrive here. Move one: the preview updates, nothing commits. Apply is the moment an edit becomes part of the document.", target: "studio-right-panel", focus: { openRight: true } },
      { id: "status", title: "The status bar keeps you oriented", body: "Dimensions, zoom, the current tool, what the studio is processing, session memory — and the receipt that is always true: “Uploaded to servers: 0 files”.", target: "studio-status-bar" },
      { id: "undo", title: "Undo covers everything", body: "Every committed change is one labelled step in one shared history — and an unapplied slider counts too. The History list (Layers tab) shows every step and can jump back to any of them.", target: "studio-undo" },
    ],
  },
  {
    id: "tut-dark-photo",
    kind: "tutorial",
    title: "Improve a dark photograph",
    short: "Auto-tune, brightness, then levels and gamma — the honest order for an underexposed picture.",
    minutes: 6,
    availability: "available",
    keywords: ["dark", "brighten", "brightness", "exposure", "underexposed", "brighter", "lighten", "levels", "gamma"],
    demo: true,
    steps: [
      { id: "open", title: "Open a dark photo", body: "Open your picture (or run this tutorial on the demo photo — the dark one is built for it). Photos taken indoors or at dusk land pressed against the histogram's left side." },
      { id: "enhance", title: "Start with Enhance", body: "Select the Enhance tab and the Enhance tool. Press Auto-tune: it sets the tone from the picture's own histogram — a starting point, never a commitment.", target: "studio-left-panel", focus: { tab: "enhance", tool: "enhance-image" } },
      { id: "brightness", title: "Lift the light", body: "Move Brightness up gently — watch the preview, not the number. If highlights start washing out, you have gone too far: contrast below can rebuild the punch.", target: "studio-settings-panel-root" },
      { id: "tone", title: "Claim the ends with levels", body: "Now the Edit tab, Curves & Levels. Press Auto levels: the black and white points snap to where the picture's tones really end — the single fastest fix for a flat dark photo.", target: "studio-left-panel", focus: { tab: "edit", tool: "tone-image" } },
      { id: "gamma", title: "Balance the middle with gamma", body: "Raise Gamma a little to lift mid-tones without touching the ends you just claimed. This is where a dark photo starts looking like a photo.", target: "studio-settings-panel-root" },
      { id: "compare", title: "Check yourself", body: "Press Before/After in the header, or Compare for the split — original left, result right. If the result looks flat overall, one more point of contrast.", target: "studio-before-after" },
      { id: "apply", title: "Commit and export", body: "Apply in each panel you touched (each becomes one reversible layer), then Export. JPG at quality 85 for sharing, PNG if you will edit again.", target: "studio-export" },
    ],
  },
  {
    id: "tut-colours",
    kind: "tutorial",
    title: "Correct image colours",
    short: "Temperature and tint for the cast, saturation for life — and a per-channel curve when it needs surgery.",
    minutes: 6,
    availability: "available",
    keywords: ["colour", "color", "cast", "white balance", "temperature", "tint", "saturation", "warm", "cool", "orange", "blue"],
    demo: true,
    steps: [
      { id: "open", title: "Open the photo", body: "A photo with a colour cast — everything slightly orange (tungsten light) or blue (shade) — is the perfect subject. Or use the demo photo." },
      { id: "enhance", title: "The two cast dials", body: "Enhance tab, Enhance tool. Temperature is the warm/cool axis, Tint the green/magenta one. Pull Temperature toward the opposite of the cast until neutrals (walls, clouds, grey hair) look neutral.", target: "studio-settings-panel-root", focus: { tab: "enhance", tool: "enhance-image" } },
      { id: "saturation", title: "Bring the life back", body: "A corrected cast can look dull: Saturation up a few points. Skin stops looking skin at about +30 — stop before that.", target: "studio-settings-panel-root" },
      { id: "channels", title: "Surgery: the per-channel curve", body: "For a stubborn cast, Edit → Curves & Levels, Curves mode, and pick the channel matching the cast's opposite (a blue cast wants the Blue curve's mid-tones lowered slightly). Master stays untouched.", target: "studio-left-panel", focus: { tab: "edit", tool: "tone-image" } },
      { id: "apply", title: "Apply and compare", body: "Apply, then Compare (split view) — colour corrections are easiest to judge with the original beside the result.", target: "studio-compare-split" },
    ],
  },
  {
    id: "tut-sharpness",
    kind: "tutorial",
    title: "Improve image sharpness",
    short: "Denoise before sharpen — the order that keeps detail instead of sharpening the noise.",
    minutes: 5,
    availability: "available",
    keywords: ["sharp", "sharpen", "detail", "noise", "grainy", "denoise", "clarity", "crisp", "blurry"],
    demo: true,
    steps: [
      { id: "open", title: "Open the photo", body: "A slightly soft or grainy picture (phone photos at night are the classic case). Zoom to 100% first — sharpness is a pixel-level judgement (Ctrl/⌘ + 1).", target: "studio-zoom-label" },
      { id: "denoise", title: "Denoise first", body: "Enhance tool, Denoise up until the grain smooths — but watch real texture (hair, fabric). Past that point you are erasing detail to hide noise; stop earlier.", target: "studio-settings-panel-root", focus: { tab: "enhance", tool: "enhance-image" } },
      { id: "sharpen", title: "Then sharpen", body: "Sharpen after Denoise, in small steps. Halos around strong edges mean too much — back it off until the halo just disappears.", target: "studio-settings-panel-root" },
      { id: "clarity", title: "Mid-tone punch with clarity", body: "Clarity adds local contrast — the difference between “sharp” and “alive”. A little goes far; on faces, very little.", target: "studio-settings-panel-root" },
      { id: "apply", title: "Apply and inspect", body: "Apply, then Compare at 100% zoom. Export as PNG or quality-90 JPG — heavy compression eats exactly the crispness you just added.", target: "studio-export" },
    ],
  },
  {
    id: "tut-monochrome",
    kind: "tutorial",
    title: "A quieter, near-monochrome look",
    short: "Muted colours with print-like tone — the honest version of black-and-white this release can do.",
    minutes: 5,
    availability: "available",
    keywords: ["black and white", "monochrome", "bw", "grayscale", "greyscale", "muted", "desaturate", "fade", "film"],
    demo: true,
    steps: [
      { id: "honest", title: "What is possible today", body: "Full monochrome conversion is a planned Edit tool; today's honest path mutes colour to near-grey and shapes the tone — a faded-film look rather than pure black-and-white. The result can be striking, and every step below is real." },
      { id: "desaturate", title: "Mute the colour", body: "Enhance tool, Saturation to −50 — the furthest this release goes. With the cast gone, the picture reads as tonal, not colourful.", target: "studio-settings-panel-root", focus: { tab: "enhance", tool: "enhance-image" } },
      { id: "levels", title: "Shape the tone", body: "Curves & Levels: Auto levels for honest ends, then pull the OUTPUT black up to ~15 and the output white down to ~240 — the faded print. Deeper: a slight S in the master curve.", target: "studio-left-panel", focus: { tab: "edit", tool: "tone-image" } },
      { id: "finish", title: "Finish", body: "Apply both, Compare against the original, and export. PNG keeps the subtle greys; JPG at 90+ if size matters." },
    ],
  },
  {
    id: "tut-colour-grade",
    kind: "tutorial",
    title: "Apply a professional colour adjustment",
    short: "The per-channel curves and tint dials that give a picture a deliberate grade.",
    minutes: 7,
    availability: "available",
    keywords: ["grade", "grading", "cinematic", "look", "style", "channels", "curve", "professional", "teal", "orange"],
    demo: true,
    steps: [
      { id: "concept", title: "A grade is a decision, not a fix", body: "Correcting removes a cast; grading ADDS one on purpose. The classic warm-cool split: cool the shadows, warm the highlights — two channel moves and one tint nudge." },
      { id: "curve", title: "Cool the shadows: the blue curve", body: "Edit → Curves & Levels, Curves mode, Blue channel. Lift the curve's LEFT third (shadows go blue), leave the right third alone (highlights stay neutral). One point is enough.", target: "studio-left-panel", focus: { tab: "edit", tool: "tone-image" } },
      { id: "warm", title: "Warm the highlights", body: "Back in Enhance, Temperature a few points warm. The picture now holds both ends of the classic split.", target: "studio-settings-panel-root", focus: { tab: "enhance", tool: "enhance-image" } },
      { id: "contrast", title: "Settle it with contrast", body: "A touch of Contrast (or an S in the master curve) binds the grade together. Compare against the original — a grade should feel intentional, not accidental.", target: "studio-compare-split" },
      { id: "finish", title: "Apply and export", body: "Every layer you made stays separate and reversible — reopen the curve next week and push it further.", target: "studio-export" },
    ],
  },
  {
    id: "tut-before-after",
    kind: "tutorial",
    title: "Understand Before/After comparison",
    short: "The flip and the split — the two honest ways to see what you actually changed.",
    minutes: 3,
    availability: "available",
    keywords: ["before", "after", "compare", "split", "original", "difference", "see changes"],
    demo: true,
    steps: [
      { id: "why", title: "Why compare at all", body: "Eyes adapt in seconds — without a reference you cannot judge your own edit. The studio gives you two references, both in the header." },
      { id: "make", title: "Make an edit first", body: "The controls wake up when a layer exists. Run this on the demo photo with Auto-tune applied, or on your own picture.", target: "studio-before-after" },
      { id: "flip", title: "The flip: Before/After", body: "Before/After bypasses every layer and shows the ORIGINAL — a toggle, not a hold, so it works the same with a mouse, a keyboard or a finger.", target: "studio-before-after" },
      { id: "split", title: "The split: Compare", body: "Compare divides the picture with a draggable divider — original left, current right. Drag it slowly across a face you retouched or a horizon you straightened: the change is exactly where the two sides stop matching.", target: "studio-compare-split" },
      { id: "note", title: "The one honest footnote", body: "The split draws the original cover-fitted, so after a crop the sides are centred rather than pixel-aligned — the flip is the strict reference, the split is the intuitive one.", target: "studio-viewport" },
    ],
  },
  {
    id: "tut-save-export",
    kind: "tutorial",
    title: "Save and export your image",
    short: "The picture you share vs the project you keep — two files, two purposes.",
    minutes: 5,
    availability: "available",
    keywords: ["save", "export", "download", "project", "fsproj", "format", "quality", "file", "keep"],
    demo: true,
    steps: [
      { id: "two", title: "Two different files", body: "Export downloads the finished PICTURE (pixels, your format, metadata stripped). Save Project downloads a .fsproj FILE: the photo plus every layer — the working document, reopenable here. Share the first, keep the second." },
      { id: "export", title: "Export the picture", body: "Press Export in the header. The format and quality come from the Compress/Convert settings you applied (defaults otherwise). It runs as a job you can stop; nothing downloads after a cancel.", target: "studio-export" },
      { id: "compress", title: "Set the size deliberately", body: "For a specific file size: the Deliver tab, Compress, and an exact KB target. For a specific format: Convert. Both write the document's export configuration.", target: "studio-left-panel", focus: { tab: "deliver", tool: "compress-image" } },
      { id: "save", title: "Keep the project", body: "Save (header) downloads the .fsproj. It includes what the preview shows — drafted adjustments fold in — so the file matches your screen. Save As renames first; the rename is one undoable step.", target: "studio-save-project" },
      { id: "reopen", title: "Reopen it later", body: "Home tab → Open project (.fsproj). The photo decodes, every layer returns still editable, and the validation gate refuses a damaged file with a sentence instead of half-loading.", target: "studio-home-open-project" },
      { id: "warn", title: "The honest warning", body: "Closing the tab without exporting or saving drops everything — nothing is stored anywhere, by design. The amber dot in the header is the reminder.", target: "studio-unsaved-dot" },
    ],
  },
];
