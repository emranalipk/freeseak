/* Image Studio v1.16.02 — the Help & Guidance system suite
 * run with: bun scripts/test-studio-help.ts
 * Covers: the HELP.docx specification — the eight components (welcome,
 * tour, tooltips, contextual tool help, Help Center, tutorials,
 * discovery, troubleshooting), the All-Studios framework rules (pure,
 * registry-driven, availability-labelled), the search behaviours (§13),
 * the content contracts (every tool documented, every tour target a
 * REAL interface element), and the specification's acceptance
 * criteria (§19). */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { STUDIO_TABS } from "../src/image-studio/registry/studio-tabs";
import { IMAGE_TOOL_DEFINITIONS } from "../src/image-studio/registry/tool-registry";
import { IMAGE_STUDIO_HELP, imageToolIsAvailable, imageToolTitle } from "../src/image-studio/help";
import { searchHelp } from "../src/lib/help/help-search";
import { HELP_CATEGORY_ORDER, helpArticleById, toolHelpFor, tourById, tooltipById } from "../src/lib/help/help-registry";
import { useStudioDoc } from "../src/image-studio/document/document-store";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}
const src = (rel: string) => readFileSync(join(root, rel), "utf8");

/* 1 — the framework is studio-agnostic (the All-Studios rule, §2.1/§16) */
const frameworkFiles = readdirSync(join(root, "src/lib/help")).map((f) => join("src/lib/help", f));
check("the framework lives in src/lib/help (no studio coupling in the path)", frameworkFiles.length >= 3, true);
check("the framework imports neither React nor any studio module", (() => {
  return frameworkFiles.every((f) => {
    const text = src(f);
    return !/from "react"/.test(text) && !/from "@\/components/.test(text) && !/from "@\/image-studio/.test(text);
  });
})(), true);
check("the framework's types carry the specification's §14.1 field list", (() => {
  const types = src("src/lib/help/help-types.ts");
  return ["HelpArticle", "ToolHelpRecord", "TourRecord", "TooltipTerm", "ShortcutEntry", "TroubleshootingArticle", "WhatsNewEntry", "StudioHelpBundle"].every((t) => types.includes(`interface ${t}`) || types.includes(`type ${t}`));
})(), true);
check("content blocks are structured (headings, steps, lists, warnings, tips, keys, images) — localizable, never HTML strings", (() => {
  const types = src("src/lib/help/help-types.ts");
  return ['"h"', '"steps"', '"list"', '"warning"', '"tip"', '"keys"', '"image"'].every((k) => types.includes(k));
})(), true);

/* 2 — the bundle: content coverage and unique ids */
const articleIds = IMAGE_STUDIO_HELP.articles.map((a) => a.id);
check("article ids are unique", new Set(articleIds).size, articleIds.length);
check("every registered tool has a tool-help record (the acceptance list's 'every available tool has accessible help')", IMAGE_TOOL_DEFINITIONS.every((t) => toolHelpFor(IMAGE_STUDIO_HELP, t.id) !== null), true);
check("no tool-help record for a tool the registry does not know", IMAGE_STUDIO_HELP.toolHelp.filter((t) => !imageToolIsAvailable(t.toolId)).length, 0);
check("every tab has its area article", STUDIO_TABS.every((t) => helpArticleById(IMAGE_STUDIO_HELP, `area-${t.id}`) !== null), true);
check("the interface-only tabs' area articles are honestly planned", ["background", "filters", "effects", "text-graphics"].every((id) => helpArticleById(IMAGE_STUDIO_HELP, `area-${id}`)?.availability === "planned"), true);
check("planned articles carry a warning that says it straight", IMAGE_STUDIO_HELP.articles.filter((a) => a.availability === "planned").every((a) => a.blocks.some((b) => b.kind === "warning")), true);
check("available area articles match the tabs that actually work (the rest are planned)", IMAGE_STUDIO_HELP.articles.filter((a) => a.category === "areas" && a.availability === "available").map((a) => a.areaId).sort(), STUDIO_TABS.filter((t) => !["background", "filters", "effects", "text-graphics"].includes(t.id)).map((t) => t.id).sort());
check("the Help Center's category rail is the specification's §7.2 list", HELP_CATEGORY_ORDER.map((c) => c.label), ["Getting Started", "Workspace Guide", "Functional Areas", "Tool Documentation", "Tutorials", "Tips and Best Practices", "Keyboard Shortcuts", "Troubleshooting", "Frequently Asked Questions", "What's New"]);
check("cross-links resolve: every related id is an article, a tool record or a troubleshooting article", IMAGE_STUDIO_HELP.articles.every((a) => a.related.every((r) => helpArticleById(IMAGE_STUDIO_HELP, r) !== null || (r.startsWith("tool:") && toolHelpFor(IMAGE_STUDIO_HELP, r.slice(5)) !== null) || (r.startsWith("ts:") && IMAGE_STUDIO_HELP.troubleshooting.some((t) => t.id === r.slice(3))))), true);
check("tool records cross-link tools and tours that exist", IMAGE_STUDIO_HELP.toolHelp.every((t) => t.relatedTools.every(imageToolIsAvailable) && t.relatedTutorials.every((id) => tourById(IMAGE_STUDIO_HELP, id) !== null)), true);
check("every record carries the metadata the spec demands (version + updated)", IMAGE_STUDIO_HELP.articles.every((a) => a.contentVersion >= 1 && /^\d{4}-\d{2}-\d{2}$/.test(a.lastUpdated)), true);

/* 3 — the workspace guide covers the specification's §7.4 list */
check("the workspace guide has the §7.4 articles", ["ws-top-header", "ws-top-tabs", "ws-left-panel", "ws-right-panel", "ws-canvas", "ws-status-bar", "ws-undo-redo", "ws-before-after", "ws-export"].every((id) => helpArticleById(IMAGE_STUDIO_HELP, id)?.category === "workspace"), true);
check("getting started covers intro, first edit, save vs export", ["gs-intro", "gs-first-edit", "gs-save-export"].every((id) => helpArticleById(IMAGE_STUDIO_HELP, id)?.category === "getting-started"), true);

/* 4 — the workspace tour: the specification's §4.2 sequence, real targets */
const tour = tourById(IMAGE_STUDIO_HELP, "tour-workspace");
check("the workspace tour exists with the eight-step sequence", [tour?.steps.length, tour?.steps.map((s) => s.id)], [8, ["welcome", "header", "tabs", "left", "canvas", "right", "edit-tools", "finish"]]);
check("the tour's step 3 explains the tabs' honest availability", /never/i.test(tour?.steps.find((s) => s.id === "tabs")?.body ?? ""), true);
check("every tour step that targets something targets a REAL interface testid", (() => {
  /* collect every data-testid the studio's workspace actually renders */
  const dirs = ["src/components/image-studio", "src/components/tools"];
  const haystack: string[] = [];
  const scan = (dir: string) => {
    for (const name of readdirSync(join(root, dir))) {
      const p = join(dir, name);
      const full = join(root, p);
      if (statSync(full).isDirectory()) scan(p);
      else if (/\.(tsx|ts)$/.test(name)) haystack.push(src(p));
    }
  };
  dirs.forEach(scan);
  const all = haystack.join("\n");
  const targets = IMAGE_STUDIO_HELP.tours.flatMap((t) => t.steps.map((s) => s.target).filter((t2): t2 is string => Boolean(t2)));
  return targets.filter((t) => !all.includes(`"${t}"`));
})(), []);
check("tour steps that explain a panel open it first (focus rules)", IMAGE_STUDIO_HELP.tours.some((t) => t.steps.some((s) => s.focus?.openLeft || s.focus?.openRight)), true);
check("tutorials: the specification's eight, adapted to the real tools", IMAGE_STUDIO_HELP.tours.filter((t) => t.kind === "tutorial").map((t) => t.id), ["tut-understanding", "tut-dark-photo", "tut-colours", "tut-sharpness", "tut-monochrome", "tut-colour-grade", "tut-before-after", "tut-save-export"]);
check("the tutorials that touch a picture offer the demo mode (§8.5)", ["tut-dark-photo", "tut-colours", "tut-sharpness", "tut-monochrome", "tut-colour-grade"].every((id) => tourById(IMAGE_STUDIO_HELP, id)?.demo === true), true);
check("every tour record has honest minutes and more than two steps", IMAGE_STUDIO_HELP.tours.every((t) => t.minutes >= 1 && t.steps.length >= 3), true);

/* 5 — the search: the specification's §13 behaviours */
check("search: \"how to make image brighter?\" finds the dark-photo tutorial and the tone tool", (() => {
  const r = searchHelp(IMAGE_STUDIO_HELP, "how to make image brighter?", { toolTitle: imageToolTitle });
  return [r.some((x) => x.id === "tut-dark-photo"), r.some((x) => x.id === "tone-image"), r.some((x) => x.id === "enhance-image")];
})(), [true, true, true]);
check("search: \"how to save transparent image?\" finds the export documentation", (() => {
  const r = searchHelp(IMAGE_STUDIO_HELP, "how to save transparent image?", { toolTitle: imageToolTitle });
  return [r.some((x) => x.id === "gs-save-export" || x.id === "ws-export"), r.some((x) => x.id === "convert-image")];
})(), [true, true]);
check("search: a setting's name finds its tool's record (gamma → tone)", searchHelp(IMAGE_STUDIO_HELP, "gamma", { toolTitle: imageToolTitle }).some((r) => r.id === "tone-image"), true);
check("search: a plain problem finds its troubleshooting article (slow)", searchHelp(IMAGE_STUDIO_HELP, "editing is slow", { toolTitle: imageToolTitle }).some((r) => r.id === "ts-slow"), true);
check("search: common words reach through the synonym layer (smaller file → compress)", searchHelp(IMAGE_STUDIO_HELP, "make the file smaller", { toolTitle: imageToolTitle }).some((r) => r.id === "compress-image"), true);
check("search defaults to available content; planned entries need the opt-in", (() => {
  const withPlanned = searchHelp(IMAGE_STUDIO_HELP, "remove background", { toolTitle: imageToolTitle, includePlanned: true });
  const without = searchHelp(IMAGE_STUDIO_HELP, "remove background", { toolTitle: imageToolTitle });
  return [without.every((r) => r.availability === "available"), withPlanned.some((r) => r.availability === "planned")];
})(), [true, true]);
check("an empty query returns nothing (no accidental results)", searchHelp(IMAGE_STUDIO_HELP, "   ", { toolTitle: imageToolTitle }).length, 0);

/* 6 — tooltips: the spec's §5.3 list, adapted to the real controls */
check("tooltip terms exist for the header commands", ["undo", "redo", "before-after", "compare-split", "reset-view", "open", "import", "new-document", "save-project", "save-as", "export"].every((id) => tooltipById(IMAGE_STUDIO_HELP, id) !== null), true);
check("tooltip terms exist for the canvas view controls", ["hand", "fit", "zoom", "grid", "rulers", "guides", "checkerboard", "fullscreen"].every((id) => tooltipById(IMAGE_STUDIO_HELP, id) !== null), true);
check("tooltip terms explain the real settings (brightness, gamma, black point, clone offset, target KB)", ["brightness", "contrast", "saturation", "temperature", "tint", "denoise", "sharpen", "clarity", "auto-levels", "gamma", "black-point", "white-point", "curve", "straighten", "aspect", "brush-size", "brush-strength", "clone-offset", "redact-kind", "redact-strength", "target-kb", "output-format", "quality"].every((id) => tooltipById(IMAGE_STUDIO_HELP, id) !== null), true);
check("the Import tooltip says the honest reason it is off", /compositing/i.test(tooltipById(IMAGE_STUDIO_HELP, "import")?.definition ?? ""), true);

/* 7 — the shortcuts: only what the app really supports (§7.7) */
const ws = src("src/components/image-studio/workspace/image-studio-workspace.tsx");
const canvas = src("src/components/image-studio/workspace/canvas-area.tsx");
check("every shortcut the help lists is really wired", IMAGE_STUDIO_HELP.shortcuts.every((s) => {
  if (s.action === "Undo") return /st\.undo\(\)/.test(ws) && /aria-label="Undo"/.test(src("src/components/image-studio/workspace/studio-header.tsx"));
  if (s.action === "Redo") return /st\.redo\(\)/.test(ws);
  if (s.action === "Fit the picture") return /key === "0"/.test(ws);
  if (s.action === "Zoom to 100%") return /key === "1"/.test(ws);
  if (s.action === "Zoom around the cursor") return /e\.ctrlKey \|\| e\.metaKey/.test(canvas);
  if (s.action === "Hand tool (hold)") return /e\.code !== "Space"/.test(canvas);
  if (s.action === "Toggle fit / 100%") return /onDoubleClick/.test(canvas);
  if (s.action === "Open the Help Center") return /e\.key === "F1"/.test(ws);
  if (s.action === "Close a dialog or the Help Center") return /Escape/.test(src("src/components/image-studio/workspace/help/help-center.tsx"));
  return false;
}), true);
check("F1 is documented as the help shortcut", IMAGE_STUDIO_HELP.shortcuts.some((s) => s.keys.includes("F1")), true);

/* 8 — the store's help state and the onboarding lifecycle */
const S = () => useStudioDoc.getState();
check("initial help state: closed, standard guidance, clean onboarding", [S().helpOpen, S().helpArticleId, S().guidanceLevel, S().onboarding], [false, null, "standard", { welcomeDone: false, tourDone: false, tourSkipped: false, lastTourStep: null }]);
check("openHelpCenter lands on an article; closeHelpCenter clears it", (() => {
  S().openHelpCenter("ws-export");
  const opened = [S().helpOpen, S().helpArticleId];
  S().closeHelpCenter();
  return [opened, [S().helpOpen, S().helpArticleId]];
})(), [[true, "ws-export"], [false, null]]);
check("startTour records the tour and the demo mode", (() => {
  S().startTour("tut-dark-photo", true);
  const st = S().tour;
  S().endTour("skipped");
  return [st, S().tour];
})(), [{ activeTourId: "tut-dark-photo", stepIndex: 0, demo: true }, { activeTourId: null, stepIndex: 0, demo: false }]);
check("ending the workspace tour records completion or skipping; other tours do not touch it", (() => {
  S().startTour("tour-workspace");
  S().setTourState("tour-workspace", 3);
  S().endTour("finished");
  const afterWorkspace = { ...S().onboarding };
  S().startTour("tut-colours");
  S().endTour("skipped");
  return [afterWorkspace.tourDone, afterWorkspace.lastTourStep, S().onboarding.tourDone];
})(), [true, null, true]);
check("the guidance level changes wording depth, never tool access (a plain setter)", (() => {
  S().setGuidanceLevel("beginner");
  const level = S().guidanceLevel;
  S().setGuidanceLevel("standard");
  return [level, S().guidanceLevel];
})(), ["beginner", "standard"]);
check("help preferences flip individually", (() => {
  S().setHelpPreference("showTips", false);
  const tips = S().helpPreferences.showTips;
  S().setHelpPreference("showTips", true);
  return [tips, S().helpPreferences.showTips];
})(), [false, true]);

/* 9 — the UI sources: the eight components, wired */
const helpCenter = src("src/components/image-studio/workspace/help/help-center.tsx");
check("the Help Center is a drawer over the workspace — the document stays", /help-center/.test(helpCenter) && /lg:hidden/.test(helpCenter) && /max-w-\[480px\]/.test(helpCenter), true);
check("the Help Center searches everything and labels availability", [/help-center-search/.test(helpCenter), /Include planned features/.test(helpCenter), /planned/.test(helpCenter)], [true, true, true]);
check("the Help Center renders articles from structured blocks (the shared renderer)", /HelpBlocks/.test(helpCenter) && /related/.test(helpCenter), true);
check("tool documentation derives from the tool-help records (no duplicate articles)", /tool:/.test(helpCenter) && IMAGE_STUDIO_HELP.articles.filter((a) => a.category === "tools").length, 0);
check("the guidance settings live in the Help Center footer (§15)", [/Guidance settings/.test(helpCenter), /beginner/.test(helpCenter), /Replay the workspace tour/.test(helpCenter), /Show the welcome again/.test(helpCenter)], [true, true, true, true]);

const toolHelp = src("src/components/image-studio/workspace/help/tool-help.tsx");
check("the contextual tool help sits below the settings, collapsible, never resetting", [/studio-tool-help/.test(toolHelp), /aria-expanded/.test(toolHelp), /resetToolDraft|selectTool\(/.test(toolHelp) === false || /onClick=\{\(\) => selectTool/.test(toolHelp)], [true, true, true]);
check("the right panel mounts it under the settings host", /ToolHelpSection/.test(src("src/components/image-studio/workspace/right-panel.tsx")) && /<ToolSettingsHost toolId=\{toolId\} \/>/.test(src("src/components/image-studio/workspace/right-panel.tsx")), true);
check("the two explanation depths are there (simple + technical behind a toggle)", [/simple\.what/.test(toolHelp), /technical\.settings/.test(toolHelp), /Show technical|What every setting means/.test(toolHelp)], [true, true, true]);

const welcome = src("src/components/image-studio/workspace/help/welcome-dialog.tsx");
check("the welcome offers the three actions and a skip", [/Take a (Quick Tour|workspace tour)/.test(welcome), /Explore Available Features/.test(welcome), /Start Editing/.test(welcome), /Not now/.test(welcome)], [true, true, true, true]);
check("the welcome states what is available NOW vs coming (§3.3)", [/Available now/.test(welcome), /Coming in future updates/.test(welcome), /planned/.test(welcome)], [true, true, true]);
check("the welcome shows ONCE and is replayable from Help (persisted onboarding)", [/welcomeDone/.test(src("src/components/image-studio/workspace/workspace-prefs.ts")), /!prefs\.onboarding\.welcomeDone/.test(ws), /Show the welcome again/.test(helpCenter)], [true, true, true]);

const controller = src("src/components/image-studio/workspace/help/tour-controller.tsx");
check("the tour controller applies each step's focus through the store", /applyFocus/.test(controller) && /setActiveTab|selectTool|toggleLeft|toggleRight/.test(controller), true);
check("demo mode creates a real photo through the ordinary open path", /createDemoPhoto/.test(controller) && /openFile\(file\)/.test(controller), true);
check("demo mode asks before replacing unsaved work (§8.5)", /unsaved/.test(controller) && /studio-demo-confirm/.test(controller), true);
check("the workspace tour's position is recorded for resumability (§4.3)", /lastTourStep/.test(controller), true);

const runner = src("src/components/help/tour-runner.tsx");
check("the runner: spotlight + card, Next/Back/Skip/Finish, step indicator, pause/resume", [/tour-spotlight/.test(runner), /tour-step-indicator/.test(runner), /tour-resume/.test(runner), /Back/.test(runner), /Finish/.test(runner), /Skip/.test(runner)], [true, true, true, true, true, true]);
check("the runner is framework code — no studio imports", /image-studio/.test(runner), false);

const tooltip = src("src/components/help/help-tooltip.tsx");
check("the tooltip: hover delay, focus, touch toggle, Escape, Learn more, side", [/delayMs/.test(tooltip), /onFocus/.test(tooltip), /Escape/.test(tooltip), /Learn more/.test(tooltip), /side/.test(tooltip)], [true, true, true, true, true]);
check("tooltips are live on the tab strip and the canvas pill (registry-driven)", [/HelpTooltip/.test(src("src/components/image-studio/workspace/top-tabs.tsx")), /tooltipFor\(/.test(canvas)], [true, true]);

const tips = src("src/components/image-studio/workspace/help/tips.tsx");
check("tips of the day: one per session, dismissible, switchable off", [/toast\.message/.test(tips), /Turn tips off/.test(tips), /helpPreferences\.showTips/.test(tips)], [true, true, true]);

const errorHelp = src("src/components/image-studio/workspace/help/error-help.ts");
check("error-specific help: known notices route to their article; unknown ones get nothing", [/ts-memory/.test(errorHelp), /return null/.test(errorHelp)], [true, true]);
check("the workspace offers 'Get help' on matching error notices (§10.4)", /Get help/.test(ws) && /articleForNotice/.test(ws), true);
check("the header's Help button opens the Help Center (§12.1)", /openHelpCenter\(\)/.test(src("src/components/image-studio/workspace/studio-header.tsx")), true);
check("the Home tab carries the Learn section + recommended tutorials (§12.4)", [/studio-home-learn/.test(src("src/components/image-studio/workspace/home-overview.tsx")), /studio-home-tutorials/.test(src("src/components/image-studio/workspace/home-overview.tsx")), /studio-home-tour/.test(src("src/components/image-studio/workspace/home-overview.tsx"))], [true, true, true]);

/* 10 — troubleshooting (§10.2) and What's New (§7.8) */
check("the ten initial troubleshooting topics exist", IMAGE_STUDIO_HELP.troubleshooting.map((t) => t.id), ["ts-open-failed", "ts-too-large", "ts-slow", "ts-preview-stuck", "ts-export-failed", "ts-unsupported-format", "ts-changes-not-saved", "ts-undo", "ts-memory", "ts-quality-changed"]);
check("troubleshooting articles give practical steps, not generic advice", IMAGE_STUDIO_HELP.troubleshooting.every((t) => t.blocks.some((b) => b.kind === "steps" || b.kind === "list")), true);
check("What's New covers the recent releases, newest first", IMAGE_STUDIO_HELP.whatsNew.map((w) => w.version), ["1.16.11", "1.16.10", "1.16.09", "1.16.08", "1.16.07", "1.16.06", "1.16.05", "1.16.04", "1.16.03", "1.16.02", "1.16.01", "1.16.0"]);
check("the FAQ includes the spec's core questions and the project-file one", ["faq-upload", "faq-capability", "faq-metadata", "faq-phone", "faq-fsproj", "faq-quality"].every((id) => IMAGE_STUDIO_HELP.faqs.some((f) => f.id === id)), true);

/* 11 — honesty rules, repo-wide */
check("the not-yet-built areas keep their honest planned status in the help centre (hidden from the workspace, explained here)", ["background", "filters", "effects", "text-graphics"].every((id) => helpArticleById(IMAGE_STUDIO_HELP, `area-${id}`)?.availability === "planned"), true);
check("no help content claims a planned engine works today", (() => {
  const plannedText = IMAGE_STUDIO_HELP.articles
    .filter((a) => a.availability === "planned")
    .map((a) => a.blocks.map((b) => ("text" in b ? b.text : "")).join(" "))
    .join(" ")
    .toLowerCase();
  return !/you can (use|apply|run|press)/.test(plannedText);
})(), true);
check("offline by construction: the help is local data, no network, no AI (§16)", (() => {
  const files = ["src/lib/help/help-types.ts", "src/lib/help/help-registry.ts", "src/lib/help/help-search.ts", "src/image-studio/help/index.ts"];
  return files.every((f) => !/fetch\(|XMLHttpRequest|\bai\b|cloud/i.test(src(f).replace(/\/\*[\s\S]*?\*\//g, "")));
})(), true);

console.log(failures === 0 ? "\nALL HELP SYSTEM TESTS PASSED" : `\n${failures} HELP SYSTEM TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
