"use client";

import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";

/* v1.7.0 (M0 decision 7-A): the header theme control becomes three-state —
   system, light, dark — so a visitor can return to following the system
   after overriding it, which the old two-state toggle could not do. One
   button cycles the states; the icon and its accessible label say which
   state is active. Before hydration `theme` is undefined on the server and
   on the client's first render alike, so the icon falls back to "system"
   and updates after the provider mounts — no hydration mismatch. */
const STATES = [
  { value: "system", label: "Theme: follow the system — change to light", icon: Monitor },
  { value: "light", label: "Theme: light — change to dark", icon: Sun },
  { value: "dark", label: "Theme: dark — change to follow the system", icon: Moon },
] as const;

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const index = Math.max(0, STATES.findIndex((s) => s.value === (theme ?? "system")));
  const current = STATES[index];
  const next = STATES[(index + 1) % STATES.length];
  const Icon = current.icon;

  return (
    <button
      type="button"
      aria-label={current.label}
      title={current.label}
      onClick={() => setTheme(next.value)}
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <Icon className="size-[18px]" aria-hidden="true" />
    </button>
  );
}
