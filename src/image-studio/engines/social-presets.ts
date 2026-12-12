/**
 * FreeSeak Image Studio — the social preset catalogue (v1.15.01, wave V1.19).
 *
 * The curated list of platform-native sizes the Resize tool's Preset
 * gallery offers, resolved through the shared resize engine's "preset"
 * mode (exact size, centred cover-crop). Pure data + pure functions —
 * no React, no DOM.
 *
 * Sizes are the platforms' CURRENT published recommended dimensions.
 * When a platform changes its spec, update the row here — every surface
 * (workspace panel, standalone Resizer, tests) reads this table.
 */

export interface SocialPreset {
  id: string;
  platform: string;
  name: string;
  w: number;
  h: number;
  /** the honest one-line hint shown under the preset */
  note: string;
}

export interface SocialPresetGroup {
  platform: string;
  presets: SocialPreset[];
}

export const SOCIAL_PRESET_GROUPS: SocialPresetGroup[] = [
  {
    platform: "Instagram",
    presets: [
      { id: "ig-square", platform: "Instagram", name: "Square post", w: 1080, h: 1080, note: "The 1:1 feed post — safe zone for every feed layout." },
      { id: "ig-portrait", platform: "Instagram", name: "Portrait post", w: 1080, h: 1350, note: "4:5 — the tallest the feed shows before cropping." },
      { id: "ig-story", platform: "Instagram", name: "Story / Reels", w: 1080, h: 1920, note: "9:16 full-screen; keep text clear of the top and bottom UI." },
      { id: "ig-profile", platform: "Instagram", name: "Profile picture", w: 320, h: 320, note: "Displayed small and round — keep the subject centred." },
    ],
  },
  {
    platform: "X (Twitter)",
    presets: [
      { id: "x-post", platform: "X (Twitter)", name: "Timeline post", w: 1600, h: 900, note: "16:9 — the timeline's preferred in-feed shape." },
      { id: "x-header", platform: "X (Twitter)", name: "Profile header", w: 1500, h: 500, note: "3:1 banner; the avatar overlaps the lower-left." },
      { id: "x-profile", platform: "X (Twitter)", name: "Profile picture", w: 400, h: 400, note: "Square avatar, displayed round." },
    ],
  },
  {
    platform: "YouTube",
    presets: [
      { id: "yt-thumb", platform: "YouTube", name: "Video thumbnail", w: 1280, h: 720, note: "16:9 under the 2 MB limit — bold text reads at any size." },
      { id: "yt-banner", platform: "YouTube", name: "Channel banner", w: 2560, h: 1440, note: "Channel art; the safe area sits dead centre." },
    ],
  },
  {
    platform: "Facebook",
    presets: [
      { id: "fb-cover", platform: "Facebook", name: "Page cover", w: 851, h: 315, note: "Page header; phones crop the sides — keep the middle." },
      { id: "fb-post", platform: "Facebook", name: "Feed post", w: 1200, h: 630, note: "1.91:1 link-image shape for shares." },
    ],
  },
  {
    platform: "LinkedIn",
    presets: [
      { id: "li-post", platform: "LinkedIn", name: "Feed post", w: 1200, h: 627, note: "The standard share image ratio." },
      { id: "li-cover", platform: "LinkedIn", name: "Profile cover", w: 1584, h: 396, note: "4:1 personal-profile banner." },
    ],
  },
  {
    platform: "Pinterest",
    presets: [
      { id: "pin-pin", platform: "Pinterest", name: "Standard pin", w: 1000, h: 1500, note: "2:3 — the ratio Pinterest promotes." },
    ],
  },
  {
    platform: "WhatsApp",
    presets: [
      { id: "wa-status", platform: "WhatsApp", name: "Status", w: 1080, h: 1920, note: "9:16 full-screen status." },
      { id: "wa-profile", platform: "WhatsApp", name: "Profile picture", w: 640, h: 640, note: "Square, displayed round and small." },
    ],
  },
];

export const SOCIAL_PRESETS: SocialPreset[] = SOCIAL_PRESET_GROUPS.flatMap((g) => g.presets);

export function socialPresetById(id: string): SocialPreset | undefined {
  return SOCIAL_PRESETS.find((p) => p.id === id);
}

/** true when a preset's dims already match the working frame */
export function presetMatches(w: number, h: number, preset: SocialPreset): boolean {
  return Math.round(w) === preset.w && Math.round(h) === preset.h;
}
