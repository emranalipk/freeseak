"use client";

/**
 * FreeSeak Image Studio — shared panel controls (v1.14.0).
 *
 * The consistent control primitives every tool panel uses (section
 * 6.4): labelled sliders with numeric values and reset, number fields,
 * selects, and the Apply/commit row. One visual language for all tools.
 */

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function SliderRow({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  defaultValue,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  defaultValue: number;
  onChange: (_v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-[12px] font-semibold text-foreground">
          {label}
        </label>
        <span className="font-mono text-[11.5px] font-bold text-mint-deep dark:text-mint">
          {value > 0 && min < 0 ? `+${value}` : value}
          {unit}
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="mt-1 w-full flex-1 accent-primary"
          aria-valuetext={`${value}${unit}`}
        />
        <button
          type="button"
          onClick={() => onChange(defaultValue)}
          className="mt-1 shrink-0 text-[10.5px] font-semibold text-muted-foreground underline-offset-2 hover:underline"
          aria-label={`Reset ${label} to ${defaultValue}`}
        >
          reset
        </button>
      </div>
    </div>
  );
}

export function NumberField({
  id,
  label,
  value,
  onChange,
  min = 0,
  suffix,
}: {
  id: string;
  label: string;
  value: number | "";
  onChange: (_v: number) => void;
  min?: number;
  suffix?: string;
}) {
  return (
    <label htmlFor={id} className="block">
      <span className="text-[12px] font-semibold text-foreground">{label}</span>
      <span className="relative mt-1 block">
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="h-8 text-[12.5px]"
        />
        {suffix && (
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
            {suffix}
          </span>
        )}
      </span>
    </label>
  );
}

export function SelectField({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (_v: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-[12px] font-semibold text-foreground">
        {label}
      </label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="mt-1 h-8 w-full text-[12.5px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function ApplyRow({
  onApply,
  onReset,
  applyLabel = "Apply",
  note,
}: {
  onApply: () => void;
  onReset?: () => void;
  applyLabel?: string;
  note?: string;
}) {
  return (
    <div className="mt-1">
      <div className="flex gap-1.5">
        <Button type="button" size="sm" className="flex-1" onClick={onApply}>
          {applyLabel}
        </Button>
        {onReset && (
          <Button type="button" variant="outline" size="sm" onClick={onReset}>
            Reset
          </Button>
        )}
      </div>
      {note && <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">{note}</p>}
    </div>
  );
}

export function GroupHeading({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-2 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
      {children}
    </p>
  );
}
