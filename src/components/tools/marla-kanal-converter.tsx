"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";

/**
 * FreeSeak — the marla / kanal / square-feet converter (v1.16.04, the
 * Master Plan's researched door catalogue, section E).
 *
 * THE HONEST SPLIT this tool exists for: a marla is NOT one number.
 * The Punjab Revenue marla is 272.25 sq ft (25 square gaz — the
 * "big marla"), while the standard/imperial marla used in most other
 * areas and older colonies is 225 sq ft (9 square karm). Both are in
 * live use in Pakistan, and property listings routinely mislabel one
 * as the other — so the converter carries BOTH, side by side, and the
 * number it shows always says which one it is. 1 kanal = 20 marla in
 * both systems (5,445 sq ft in Punjab, 4,500 sq ft standard).
 *
 * Sources: the split is long-standing Punjab Revenue practice; the
 * figures as researched in the FreeSeak Master Plan v1.0 (checked
 * 2026-12-14). No official single source defines "marla" nationally —
 * which is precisely why both values ship together.
 */

function parse(v: string): number {
  return v.trim() === "" ? NaN : Number(v);
}

function fmt(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString(undefined, { maximumFractionDigits: 4 });
}

type Units = "marlaPunjab" | "marlaStandard" | "kanalPunjab" | "kanalStandard" | "sqft" | "sqyd" | "sqm" | "acre";

const SQFT_PER: Record<Exclude<Units, "sqft">, number> = {
  marlaPunjab: 272.25,
  marlaStandard: 225,
  kanalPunjab: 272.25 * 20,
  kanalStandard: 225 * 20,
  sqyd: 9,
  sqm: 10.763_910_4,
  acre: 43_560,
};

const LABELS: Record<Units, string> = {
  marlaPunjab: "Marla (Punjab Revenue, 272.25 sq ft)",
  marlaStandard: "Marla (standard, 225 sq ft)",
  kanalPunjab: "Kanal (Punjab, 20 × 272.25 sq ft)",
  kanalStandard: "Kanal (standard, 20 × 225 sq ft)",
  sqft: "Square feet",
  sqyd: "Square yards ( gaz )",
  sqm: "Square metres",
  acre: "Acres",
};

const ORDER: Units[] = ["marlaPunjab", "marlaStandard", "kanalPunjab", "kanalStandard", "sqft", "sqyd", "sqm", "acre"];

export function MarlaKanalConverter() {
  const [value, setValue] = useState("5");
  const [unit, setUnit] = useState<Units>("marlaPunjab");

  const n = parse(value);
  const sqft = Number.isFinite(n) && n >= 0 ? n * (unit === "sqft" ? 1 : SQFT_PER[unit as Exclude<Units, "sqft">]) : NaN;

  return (
    <div className="flex flex-col gap-4" aria-live="polite" data-testid="marla-converter">
      <div className="rounded-2xl border border-border bg-card p-4">
        <label htmlFor="marla-value" className="block text-[13px] font-semibold text-foreground">
          Value
        </label>
        <Input
          id="marla-value"
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="mt-1.5"
          aria-describedby="marla-value-note"
        />
        <label htmlFor="marla-unit" className="mt-3 block text-[13px] font-semibold text-foreground">
          Unit
        </label>
        <select
          id="marla-unit"
          value={unit}
          onChange={(e) => setUnit(e.target.value as Units)}
          className="mt-1.5 h-10 w-full rounded-[10px] border border-border bg-card px-3 text-[13.5px] text-foreground focus:border-primary focus:outline-none"
        >
          {ORDER.map((u) => (
            <option key={u} value={u}>
              {LABELS[u]}
            </option>
          ))}
        </select>
        <p id="marla-value-note" className="mt-2 text-[12px] leading-relaxed text-muted-foreground">
          A marla is not one number: the Punjab Revenue marla is 272.25 sq ft, the standard marla is 225 — both are in
          live use, so both convert side by side below.
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="text-[13px] font-semibold text-foreground">Converted</p>
        <table className="mt-2 w-full text-[13px]">
          <tbody>
            {ORDER.map((u) => (
              <tr key={u} className="border-b border-border/60 last:border-0">
                <th scope="row" className="py-1.5 pr-3 text-left font-normal text-muted-foreground">
                  {LABELS[u]}
                </th>
                <td className="py-1.5 text-right font-mono tabular-nums text-foreground" data-testid={`marla-out-${u}`}>
                  {Number.isFinite(sqft) ? fmt(u === "sqft" ? sqft : sqft / SQFT_PER[u]) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-[12px] leading-relaxed text-muted-foreground">
        Everything computes in your browser. The registry-estimator door uses the same Punjab figures when it
        estimates your stamp duty and registration costs.
      </p>
    </div>
  );
}
