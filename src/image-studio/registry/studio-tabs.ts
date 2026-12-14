/**
 * FreeSeak Image Studio — the top tab registry (v1.16.01, the interface
 * specification "Interface.docx": Top Tabs, Left Panel and Right Panel).
 *
 * The interface model: ONE workspace, one active image document, five
 * areas (top header, top tabs, left tool panel, central canvas, right
 * settings panel) plus a bottom status bar. The top tabs are the primary
 * navigation between FUNCTIONAL AREAS — they are not separate studios,
 * and switching a tab never creates a document, reloads the image or
 * discards a single edit.
 *
 * This file is the tab half of the tool registry: the ten recommended
 * tabs from the specification plus "Deliver" (the honest home of the
 * output/generator tools FreeSeak already ships — Compress, Convert,
 * Favicon, Passport and Batch must stay reachable, and the
 * specification's ten tabs have no group for them). METADATA ONLY: no
 * React, no DOM — importable from engines and plain bun tests alike.
 *
 * Availability honesty (the specification's own rule, §3.11): a feature
 * that needs a processing capability FreeSeak does not ship yet is
 * listed in the interface but is never presented as available. The
 * PLANNED_TAB_CATEGORIES below carry the specification's suggested tool
 * groups for the areas whose engines are not built yet (and the
 * not-yet-built members of the areas that exist); the left panel renders
 * them clearly disabled and the right panel explains, tool by tool.
 */

export type StudioTabId =
  | "home"
  | "edit"
  | "transform"
  | "background"
  | "retouch"
  | "filters"
  | "effects"
  | "layers"
  | "text-graphics"
  | "enhance"
  | "deliver";

export interface StudioTabDefinition {
  id: StudioTabId;
  /** short label shown in the tab strip */
  label: string;
  /** the catalogue-style icon key the icon map binds to a real component */
  icon: string;
  /** one line: what type of work this area answers for (the spec's §12) */
  description: string;
}

export const STUDIO_TABS: StudioTabDefinition[] = [
  { id: "home", label: "Home", icon: "home", description: "Document overview and quick access to common operations." },
  { id: "edit", label: "Edit", icon: "sliders", description: "Adjust the appearance, colour, tone, contrast and sharpness of the image." },
  { id: "transform", label: "Transform", icon: "frame", description: "Change the image's dimensions, orientation, proportions and geometry." },
  { id: "background", label: "Background", icon: "scissors", description: "Remove, replace, blur or modify the image's background." },
  { id: "retouch", label: "Retouch", icon: "brush", description: "Remove unwanted visual elements and improve image details." },
  { id: "filters", label: "Filters", icon: "wand", description: "Apply predefined image-processing filters with previews." },
  { id: "effects", label: "Effects", icon: "sun", description: "Add creative visual effects — lighting, texture, artistic and lens." },
  { id: "layers", label: "Layers", icon: "layers", description: "Manage the individual layers that make up the document." },
  { id: "text-graphics", label: "Text & Graphics", icon: "type", description: "Add text, shapes and design components as separate objects." },
  { id: "enhance", label: "Enhance", icon: "sparkles", description: "Improve overall image quality with automatic and manual tools." },
  { id: "deliver", label: "Deliver", icon: "package", description: "Output and deliverables — compress, convert, favicon, passport, batch." },
];

export function studioTabById(id: StudioTabId): StudioTabDefinition {
  const tab = STUDIO_TABS.find((t) => t.id === id);
  if (!tab) throw new Error(`unknown studio tab: ${id}`);
  return tab;
}

/* ------------------------------------------------------------------ */
/* the specification's tool groups whose engines FreeSeak does not    */
/* ship yet. Rendered, searched and navigable — but never presented   */
/* as available (the interface's own honesty rule).                   */
/* ------------------------------------------------------------------ */

export interface PlannedTool {
  /** stable pseudo id — "plan:<tab>:<slug>"; never collides with a registry tool id */
  id: string;
  name: string;
}

export interface PlannedCategory {
  /** left-panel group heading, exactly as the specification words it */
  category: string;
  /** optional honest note rendered under the heading */
  note?: string;
  tools: PlannedTool[];
}

const plan = (tab: StudioTabId, slug: string, name: string): PlannedTool => ({
  id: `plan:${tab}:${slug}`,
  name,
});

export const PLANNED_TAB_CATEGORIES: Partial<Record<StudioTabId, PlannedCategory[]>> = {
  edit: [
    {
      category: "Basic Adjustments",
      tools: [
        plan("edit", "brightness", "Brightness"),
        plan("edit", "contrast", "Contrast"),
        plan("edit", "exposure", "Exposure"),
        plan("edit", "saturation", "Saturation"),
        plan("edit", "vibrance", "Vibrance"),
        plan("edit", "hue", "Hue"),
        plan("edit", "temperature", "Temperature"),
        plan("edit", "tint", "Tint"),
      ],
    },
    {
      category: "Colour Adjustments",
      tools: [
        plan("edit", "white-balance", "White Balance"),
        plan("edit", "colour-balance", "Colour Balance"),
        plan("edit", "hsl", "HSL"),
        plan("edit", "selective-colour", "Selective Colour"),
        plan("edit", "colour-replacement", "Colour Replacement"),
        plan("edit", "channel-mixer", "Channel Mixer"),
      ],
    },
    {
      category: "Detail and Clarity",
      tools: [
        plan("edit", "clarity", "Clarity"),
        plan("edit", "texture", "Texture"),
        plan("edit", "dehaze", "Dehaze"),
        plan("edit", "unsharp-mask", "Unsharp Mask"),
      ],
    },
    {
      category: "Creative Adjustments",
      tools: [
        plan("edit", "monochrome", "Monochrome"),
        plan("edit", "sepia", "Sepia"),
        plan("edit", "fade", "Fade"),
        plan("edit", "vignette", "Vignette"),
        plan("edit", "film-grain", "Film Grain"),
      ],
    },
    {
      category: "Automatic Adjustments",
      note: "The one-click auto fixes already exist — they live in the Enhance tab as the seven Auto effects.",
      tools: [],
    },
  ],
  transform: [
    {
      category: "Crop",
      note: "Free crop, aspect-ratio crop (square, original, custom) and straighten are live in the Crop tool.",
      tools: [plan("transform", "circular-crop", "Circular Crop")],
    },
    {
      category: "Geometry",
      tools: [
        plan("transform", "skew", "Skew"),
        plan("transform", "perspective-correction", "Perspective Correction"),
        plan("transform", "distortion-correction", "Distortion Correction"),
        plan("transform", "horizontal-perspective", "Horizontal Perspective"),
        plan("transform", "vertical-perspective", "Vertical Perspective"),
      ],
    },
    {
      category: "Position and Alignment",
      tools: [
        plan("transform", "move", "Move"),
        plan("transform", "align-centre", "Align Centre"),
        plan("transform", "align-horizontal", "Align Horizontal"),
        plan("transform", "align-vertical", "Align Vertical"),
        plan("transform", "position-by-coordinates", "Position by Coordinates"),
      ],
    },
  ],
  background: [
    {
      category: "Background Removal",
      tools: [
        plan("background", "auto-removal", "Automatic Background Removal"),
        plan("background", "manual-selection", "Manual Selection"),
        plan("background", "foreground-selection", "Foreground Selection"),
        plan("background", "background-selection", "Background Selection"),
        plan("background", "refine-edges", "Refine Edges"),
        plan("background", "hair-refinement", "Hair and Fine Detail Refinement"),
      ],
    },
    {
      category: "Background Replacement",
      tools: [
        plan("background", "solid-colour", "Solid Colour"),
        plan("background", "gradient", "Gradient"),
        plan("background", "custom-image", "Custom Image"),
        plan("background", "transparent", "Transparent Background"),
        plan("background", "presets", "Background Presets"),
      ],
    },
    {
      category: "Background Effects",
      tools: [
        plan("background", "blur", "Background Blur"),
        plan("background", "softening", "Background Softening"),
        plan("background", "brightness", "Background Brightness"),
        plan("background", "saturation", "Background Saturation"),
        plan("background", "colour-adjustment", "Background Colour Adjustment"),
      ],
    },
    {
      category: "Selection Refinement",
      tools: [
        plan("background", "brush-selection", "Brush Selection"),
        plan("background", "erase-selection", "Erase Selection"),
        plan("background", "restore-selection", "Restore Selection"),
        plan("background", "feather", "Feather"),
        plan("background", "smooth-edges", "Smooth Edges"),
        plan("background", "expand-selection", "Expand Selection"),
        plan("background", "contract-selection", "Contract Selection"),
      ],
    },
  ],
  retouch: [
    {
      category: "Portrait Retouching",
      tools: [
        plan("retouch", "blemish-removal", "Blemish Removal"),
        plan("retouch", "skin-smoothing", "Skin Smoothing"),
        plan("retouch", "red-eye", "Red-Eye Removal"),
        plan("retouch", "teeth-whitening", "Teeth Whitening"),
        plan("retouch", "eye-enhancement", "Eye Enhancement"),
      ],
    },
    {
      category: "Image Repair",
      tools: [
        plan("retouch", "scratch-removal", "Scratch Removal"),
        plan("retouch", "dust-removal", "Dust Removal"),
        plan("retouch", "small-defect-repair", "Small Defect Repair"),
      ],
    },
  ],
  filters: [
    {
      category: "Basic",
      tools: [plan("filters", "sharp", "Sharp"), plan("filters", "soft", "Soft"), plan("filters", "vivid", "Vivid")],
    },
    { category: "Colour", tools: [plan("filters", "warm-colour", "Warm Colour"), plan("filters", "cool-colour", "Cool Colour")] },
    { category: "Black & White", tools: [plan("filters", "bw-classic", "Classic"), plan("filters", "bw-high-contrast", "High Contrast")] },
    { category: "Vintage", tools: [plan("filters", "vintage-faded", "Faded"), plan("filters", "vintage-film", "Film")] },
    { category: "Portrait", tools: [plan("filters", "portrait-soft-skin", "Soft Skin")] },
    { category: "Landscape", tools: [plan("filters", "landscape-punch", "Punch")] },
    { category: "Artistic", tools: [plan("filters", "artistic-painterly", "Painterly")] },
    { category: "Cinematic", tools: [plan("filters", "cinematic-teal-orange", "Teal & Orange")] },
    { category: "Warm", tools: [plan("filters", "warm-golden-hour", "Golden Hour")] },
    { category: "Cool", tools: [plan("filters", "cool-arctic", "Arctic")] },
    { category: "Dramatic", tools: [plan("filters", "dramatic-clarity", "Clarity")] },
    { category: "Professional", tools: [plan("filters", "professional-neutral", "Neutral")] },
  ],
  effects: [
    {
      category: "Lighting Effects",
      tools: [
        plan("effects", "vignette", "Vignette"),
        plan("effects", "glow", "Glow"),
        plan("effects", "bloom", "Bloom"),
        plan("effects", "light-leak", "Light Leak"),
        plan("effects", "lens-flare", "Lens Flare"),
      ],
    },
    {
      category: "Texture Effects",
      tools: [
        plan("effects", "film-grain", "Film Grain"),
        plan("effects", "noise", "Noise"),
        plan("effects", "paper-texture", "Paper Texture"),
        plan("effects", "dust", "Dust"),
        plan("effects", "scratches", "Scratches"),
      ],
    },
    {
      category: "Artistic Effects",
      tools: [
        plan("effects", "motion-blur", "Motion Blur"),
        plan("effects", "gaussian-blur", "Gaussian Blur"),
        plan("effects", "pixelation", "Pixelation"),
        plan("effects", "posterization", "Posterization"),
        plan("effects", "halftone", "Halftone"),
        plan("effects", "duotone", "Duotone"),
        plan("effects", "double-exposure", "Double Exposure"),
      ],
    },
    {
      category: "Lens Effects",
      tools: [
        plan("effects", "chromatic-aberration", "Chromatic Aberration"),
        plan("effects", "lens-distortion", "Lens Distortion"),
        plan("effects", "lens-blur", "Lens Blur"),
        plan("effects", "depth-of-field", "Depth-of-Field Simulation"),
      ],
    },
    {
      category: "Creative Effects",
      tools: [
        plan("effects", "glitch", "Glitch"),
        plan("effects", "colour-split", "Colour Split"),
        plan("effects", "edge-detection", "Edge Detection"),
        plan("effects", "sketch", "Sketch"),
        plan("effects", "cartoon", "Cartoon-Style Effect"),
      ],
    },
  ],
  "text-graphics": [
    {
      category: "Text",
      tools: [
        plan("text-graphics", "add-text", "Add Text"),
        plan("text-graphics", "font-family", "Font Family"),
        plan("text-graphics", "text-shadow", "Text Shadow"),
        plan("text-graphics", "text-outline", "Text Outline"),
        plan("text-graphics", "text-background", "Text Background"),
      ],
    },
    {
      category: "Shapes",
      tools: [
        plan("text-graphics", "rectangle", "Rectangle"),
        plan("text-graphics", "rounded-rectangle", "Rounded Rectangle"),
        plan("text-graphics", "circle", "Circle"),
        plan("text-graphics", "ellipse", "Ellipse"),
        plan("text-graphics", "line", "Line"),
        plan("text-graphics", "arrow", "Arrow"),
        plan("text-graphics", "polygon", "Polygon"),
        plan("text-graphics", "custom-shape", "Custom Shape"),
      ],
    },
    {
      category: "Graphics",
      tools: [
        plan("text-graphics", "icons", "Icons"),
        plan("text-graphics", "stickers", "Stickers"),
        plan("text-graphics", "decorative-elements", "Decorative Elements"),
        plan("text-graphics", "frames", "Frames"),
        plan("text-graphics", "borders", "Borders"),
        plan("text-graphics", "watermarks", "Watermarks"),
      ],
    },
    {
      category: "Positioning",
      tools: [
        plan("text-graphics", "align", "Align"),
        plan("text-graphics", "distribute", "Distribute"),
        plan("text-graphics", "rotate", "Rotate"),
        plan("text-graphics", "arrange-forward", "Arrange Forward"),
        plan("text-graphics", "arrange-backward", "Arrange Backward"),
      ],
    },
  ],
  enhance: [
    {
      category: "Restoration",
      tools: [
        plan("enhance", "old-photo-restoration", "Old Photo Restoration"),
        plan("enhance", "faded-colour-restoration", "Faded Colour Restoration"),
        plan("enhance", "scratch-repair", "Scratch Repair"),
        plan("enhance", "photo-cleanup", "Photo Cleanup"),
      ],
    },
    {
      category: "Resolution",
      note: "Resolution upscaling already exists — the Enhance tool's 1×/2×/4× scale.",
      tools: [],
    },
  ],
};

/** every planned pseudo id, in declaration order */
export const PLANNED_TOOL_IDS: string[] = Object.values(PLANNED_TAB_CATEGORIES)
  .flatMap((cats) => (cats ?? []).flatMap((c) => c.tools.map((t) => t.id)));

export function plannedToolById(id: string): { tool: PlannedTool; category: string; tab: StudioTabId } | null {
  for (const [tab, cats] of Object.entries(PLANNED_TAB_CATEGORIES)) {
    for (const c of cats ?? []) {
      const tool = c.tools.find((t) => t.id === id);
      if (tool) return { tool, category: c.category, tab: tab as StudioTabId };
    }
  }
  return null;
}
