"use client";

import { useSyncExternalStore } from "react";

/**
 * v1.9.0 (Priority 8-E) — the homepage region control.
 *
 * Country detection at the edge is approximate: VPNs, corporate egress and
 * mobile CGNAT all make the IP country wrong for real people. This control
 * is the correction mechanism — a visitor in Pakistan can choose the global
 * homepage, a visitor anywhere else can choose the Pakistan homepage.
 *
 * What is stored: ONE anonymous cookie on this device (`fs_home=global|pk`,
 * SameSite=Lax, one year) that the edge reads to pick which homepage HTML
 * to serve, plus a localStorage mirror so the UI knows the current choice
 * on the next visit without any request. No name, no email, no location
 * question, no geolocation API, nothing sent anywhere for this choice.
 *
 * The edge worker (src/worker.ts) honours, in order: this cookie → an
 * explicit `?home=pk|global` URL override (handy without JavaScript) → the
 * CF country of the connection → the global homepage.
 */

export const HOME_PREF_COOKIE = "fs_home";
export type HomePref = "global" | "pk";

/** read the saved preference from the cookie (null = automatic) */
export function readHomePreference(): HomePref | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(/(?:^|;\s*)fs_home=(global|pk)(?:;|$)/);
  return m ? (m[1] as HomePref) : null;
}

/** save the preference: one anonymous cookie + a localStorage mirror */
export function saveHomePreference(pref: HomePref): void {
  const secure = typeof location !== "undefined" && location.protocol === "https:";
  document.cookie = `${HOME_PREF_COOKIE}=${pref}; max-age=31536000; path=/; SameSite=Lax${
    secure ? "; Secure" : ""
  }`;
  try {
    localStorage.setItem("freeseak-home-pref", pref);
  } catch {
    /* private browsing may refuse storage — the cookie still works */
  }
}

/** the cookie has no change event — the storage event (fired in OTHER tabs)
    is the closest external-system signal; same-tab changes reload the page */
function subscribeToStorage(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

export function RegionPreference({ region }: { region: "global" | "pk" }) {
  /* the cookie is an external store — subscribe via useSyncExternalStore so
     the prerendered HTML shows the neutral state and hydration fills in the
     saved choice without an effect-driven cascading render (lint rule) */
  const pref = useSyncExternalStore(subscribeToStorage, readHomePreference, () => null);

  const choose = (next: HomePref) => {
    if (next === pref) return; /* already the saved choice */
    saveHomePreference(next);
    /* reload so the edge serves the chosen homepage for THIS address */
    location.reload();
  };

  return (
    <div
      role="group"
      aria-label="Choose which homepage FreeSeak shows you"
      className="mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 sm:px-6"
    >
      <p className="text-[11.5px] leading-relaxed text-muted-foreground">
        Showing the {region === "pk" ? "Pakistan" : "global"} homepage.
        FreeSeak guesses your region from your connection, and that guess can
        be wrong (VPNs included) — pick what your homepage shows. Saving a
        choice sets one anonymous cookie on this device; nothing else is
        stored or sent.
      </p>
      <div className="flex shrink-0 gap-2">
        <button
          type="button"
          onClick={() => choose("global")}
          aria-pressed={pref === "global"}
          className={`rounded-lg border px-3 py-1.5 text-[12px] font-bold transition ${
            pref === "global"
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-card text-foreground hover:bg-accent"
          }`}
        >
          Global homepage
        </button>
        <button
          type="button"
          onClick={() => choose("pk")}
          aria-pressed={pref === "pk"}
          className={`rounded-lg border px-3 py-1.5 text-[12px] font-bold transition ${
            pref === "pk"
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-card text-foreground hover:bg-accent"
          }`}
        >
          Pakistan homepage
        </button>
      </div>
    </div>
  );
}
