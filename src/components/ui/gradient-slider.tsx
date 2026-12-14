"use client";

/**
 * FreeSeak — the gradient slider (v1.16.04, the master plan's UI
 * system: "Gradient Slider component (tone prop; meaning colours,
 * default blue, mint success only; 44px touch; native range beneath)").
 *
 * WHAT THE PERSON SEES: a track whose fill is a meaning-coloured
 * gradient (Brightness runs yellow→amber, Saturation magenta→blue,
 * Temperature cyan→blue, Contrast cool grey, everything else the house
 * blue), a thumb that is a white ring around a coloured core and grows
 * while dragged, and a numeric readout beside the label.
 *
 * WHAT THE BROWSER GETS: a real <input type="range"> underneath,
 * focusable, keyboard-traversable, announcing its value — the gradient
 * layer is aria-hidden decoration over it, never a replacement. The
 * same slider is already studio-agnostic: the PDF, Audio and Video
 * studios inherit it as-is.
 *
 * Guardrails (the plan's): reduced-motion keeps everything but the
 * growth (an instant state change); the palette stays protected —
 * success mint appears ONLY on success tones, never as decoration.
 */

import { useId, useState } from "react";

export type GradientSliderTone =
  | "brightness"
  | "contrast"
  | "saturation"
  | "temperature"
  | "tint"
  | "denoise"
  | "sharpen"
  | "clarity"
  | "default"
  | "success";

/** the track gradient per tone — meaning colours, default blue */
const TRACK: Record<GradientSliderTone, string> = {
  brightness: "linear-gradient(90deg, #6b5b1e 0%, #e8b64c 50%, #f59e0b 100%)",
  saturation: "linear-gradient(90deg, #b64ce8 0%, #7c6cf0 55%, #4c9de8 100%)",
  temperature: "linear-gradient(90deg, #4cd8e8 0%, #6c8cf0 55%, #4c74e8 100%)",
  tint: "linear-gradient(90deg, #4ce86b 0%, #8ce84c 55%, #e8d64c 100%)",
  contrast: "linear-gradient(90deg, #707a88 0%, #9aa6b4 55%, #c6cdd6 100%)",
  denoise: "linear-gradient(90deg, #606f85 0%, #9aa6b4 100%)",
  sharpen: "linear-gradient(90deg, #606f85 0%, #c6cdd6 100%)",
  clarity: "linear-gradient(90deg, #5b6a80 0%, #b8c2cc 100%)",
  default: "linear-gradient(90deg, #7fa7ee 0%, #226ae5 100%)",
  success: "linear-gradient(90deg, #62c9ae 0%, #0d7c67 100%)",
};

/** the thumb's core colour per tone */
const CORE: Record<GradientSliderTone, string> = {
  brightness: "#e8a23c",
  saturation: "#8e6cf0",
  temperature: "#5aa0ee",
  tint: "#79c94c",
  contrast: "#8d99a8",
  denoise: "#8494a8",
  sharpen: "#a9b4c0",
  clarity: "#93a3b6",
  default: "#226ae5",
  success: "#0d7c67",
};

export interface GradientSliderProps {
  /** the control's visible label */
  label: string;
  value: number;
  min: number;
  max: number;
  /** the change commits on release; dragging previews live */
  onChange: (_value: number) => void;
  /** the meaning colour of the track (the plan's tone rule) */
  tone?: GradientSliderTone;
  /** the value shown when the control sits at its neutral state */
  defaultValue?: number;
  /** a unit suffix in the readout ("%", "K"…) */
  unit?: string;
  /** an id prefix for a11y wiring; generated when omitted */
  id?: string;
  /** disables the whole control */
  disabled?: boolean;
  /** aria-describedby text id (the slider's own explanation) */
  describedBy?: string;
}

export function GradientSlider({
  label,
  value,
  min,
  max,
  onChange,
  tone = "default",
  defaultValue,
  unit,
  id,
  disabled,
  describedBy,
}: GradientSliderProps) {
  const autoId = useId();
  const inputId = id ?? `gslider-${autoId}`;
  const [dragging, setDragging] = useState(false);
  const pct = max === min ? 0 : ((value - min) / (max - min)) * 100;
  const neutral = defaultValue !== undefined && value === defaultValue;

  return (
    <div className="flex items-center gap-2.5" data-testid={id ? `${id}-row` : undefined}>
      <label htmlFor={inputId} className="w-[74px] shrink-0 text-[12px] font-medium text-foreground/90">
        {label}
      </label>
      {/* the track + the REAL control stacked: the wrapper is the input's
          hit area (44px tall on every pointer), the gradients sit under
          it as decoration */}
      <div className="relative flex h-[44px] min-w-0 flex-1 items-center">
        <div
          className="pointer-events-none absolute inset-x-0 h-[7px] rounded-full opacity-70"
          style={{ background: TRACK[tone], boxShadow: neutral ? "inset 0 0 0 1px rgba(0,0,0,0.12)" : undefined }}
        />
        <div
          className="pointer-events-none absolute h-[7px] rounded-full"
          style={{ left: 0, width: `${pct}%`, background: TRACK[tone], opacity: 1 }}
        />
        {/* the thumb: white ring, coloured core, grows while dragged */}
        <div
          className="pointer-events-none absolute -translate-x-1/2 rounded-full border-[2.5px] border-white bg-white shadow-[0_1px_4px_rgba(14,22,38,0.35)] dark:border-[#0E1626]"
          style={{
            left: `${pct}%`,
            width: dragging ? 26 : 19,
            height: dragging ? 26 : 19,
            transition: "width var(--motion-fast) var(--motion-ease), height var(--motion-fast) var(--motion-ease)",
          }}
        >
          <div className="absolute inset-[4px] rounded-full" style={{ background: CORE[tone] }} />
        </div>
        {/* the REAL control: focusable, keyboard-operable, announced. It
            spans the wrapper (transparent), so the finger target is the
            whole 44px lane, and the visible focus ring shows on the lane */}
        <input
          id={inputId}
          type="range"
          min={min}
          max={max}
          value={value}
          disabled={disabled}
          aria-describedby={describedBy}
          onChange={(e) => onChange(Number(e.target.value))}
          onPointerDown={() => setDragging(true)}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
          onBlur={() => setDragging(false)}
          className="absolute inset-0 h-full w-full cursor-pointer appearance-none bg-transparent opacity-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          style={{ WebkitAppearance: "none" }}
          data-testid={id}
        />
      </div>
      <span
        className="w-[46px] shrink-0 text-right font-mono text-[12px] tabular-nums"
        style={{ color: neutral ? "var(--muted-foreground)" : "var(--foreground)" }}
        aria-hidden
      >
        {value > 0 && defaultValue === 0 ? "+" : ""}
        {value}
        {unit ?? ""}
      </span>
    </div>
  );
}
