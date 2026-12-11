/* Homepage region decision tests — run with: bun scripts/test-worker-region.ts
   Exercises the pure decision function that src/worker.ts uses for homepage
   requests on the canonical production host.

   v1.9.1 (Correction C) — the decision order is now:
     1. crawler/social-bot UA → global ALWAYS (before any override/cookie —
        the documented SEO guarantee; the v1.9.0 order let a crawler with
        ?home=pk or an fs_home=pk cookie receive the Pakistan variant, and
        this suite encoded that wrong behaviour in the test
        "a pk cookie still beats the bot rule" — removed with the fix);
     2. human ?home=pk|global URL override;
     3. human fs_home=pk|global saved cookie;
     4. CF country PK;
     5. everything else (missing/XX/T1/malformed) → global.

   Coverage below: the value gates (usableCountry), cookie parsing, the
   full precedence ladder for bots and humans, every missing/unusable
   country fallback, and VPN correction scenarios. */
import {
  parseCookies,
  pickHomeVariant,
  usableCountry,
} from "../src/lib/home-variant";

let failures = 0;
let passed = 0;
function check(label: string, actual: unknown, expected: unknown) {
  if (actual === expected) {
    passed++;
    console.log(`  ok  ${label}`);
  } else {
    failures++;
    console.error(`  FAIL  ${label} — got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
  }
}

const HUMAN = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)";

/* ---- usableCountry: the CF value gate ------------------------------------- */
check("usableCountry: PK is usable", usableCountry("PK"), true);
check("usableCountry: US is usable", usableCountry("US"), true);
check("usableCountry: XX (unknown) is not", usableCountry("XX"), false);
check("usableCountry: T1 (Tor) is not", usableCountry("T1"), false);
check("usableCountry: lowercase pk is not (CF is uppercase)", usableCountry("pk"), false);
check("usableCountry: null is not", usableCountry(null), false);
check("usableCountry: undefined is not", usableCountry(undefined), false);
check("usableCountry: empty string is not", usableCountry(""), false);
check("usableCountry: 'PK ' with padding is not", usableCountry("PK "), false);

/* ---- parseCookies ----------------------------------------------------------- */
check("parseCookies: null → {}", JSON.stringify(parseCookies(null)), "{}");
check("parseCookies: empty → {}", JSON.stringify(parseCookies("")), "{}");
check(
  "parseCookies: single pair",
  parseCookies("fs_home=pk")["fs_home"],
  "pk",
);
check(
  "parseCookies: among other cookies",
  parseCookies("theme=dark; fs_home=global; consent=1")["fs_home"],
  "global",
);
check(
  "parseCookies: value with = sign survives",
  parseCookies("a=b=c")["a"],
  "b=c",
);

/* ---- pickHomeVariant: precedence 1 — crawlers ALWAYS get global -------------- */
/* (v1.9.1 Correction C: the crawler rule runs FIRST — before the URL
   override and the saved cookie — so no request attribute can make a
   search engine or link-preview bot see the Pakistan homepage) */
const BOTS: Array<[string, string]> = [
  ["Googlebot", "Googlebot/2.1 (+http://www.google.com/bot.html)"],
  ["Bingbot", "bingbot (+https://www.bing.com/bingbot.htm)"],
  ["DuckDuckBot", "Mozilla/5.0 (compatible; DuckDuckBot/1.0)"],
  ["Facebook preview", "facebookexternalhit/1.1"],
  ["WhatsApp", "WhatsApp/2.23.20.0"],
  ["TelegramBot", "TelegramBot (like TwitterBot)"],
];
check(
  "crawler: Googlebot from a PK range gets global",
  pickHomeVariant({ cookie: null, country: "PK", userAgent: BOTS[0][1], search: "" }),
  "global",
);
check(
  "crawler: Googlebot with ?home=pk gets global (override cannot fool a bot)",
  pickHomeVariant({ cookie: null, country: "PK", userAgent: BOTS[0][1], search: "?home=pk" }),
  "global",
);
check(
  "crawler: Googlebot with ?home=global gets global",
  pickHomeVariant({ cookie: null, country: "US", userAgent: BOTS[0][1], search: "?home=global" }),
  "global",
);
check(
  "crawler: Googlebot with fs_home=pk gets global (cookie cannot fool a bot)",
  pickHomeVariant({ cookie: "fs_home=pk", country: "PK", userAgent: BOTS[0][1], search: "" }),
  "global",
);
check(
  "crawler: Bingbot with ?home=pk gets global",
  pickHomeVariant({ cookie: null, country: "PK", userAgent: BOTS[1][1], search: "?home=pk" }),
  "global",
);
check(
  "crawler: Facebook preview with a Pakistan cookie gets global",
  pickHomeVariant({ cookie: "fs_home=pk", country: "PK", userAgent: BOTS[3][1], search: "" }),
  "global",
);
check(
  "crawler: WhatsApp with a Pakistan cookie gets global",
  pickHomeVariant({ cookie: "fs_home=pk", country: "PK", userAgent: BOTS[4][1], search: "?home=pk" }),
  "global",
);
check(
  "crawler: TelegramBot with a Pakistan cookie gets global",
  pickHomeVariant({ cookie: "fs_home=pk", country: "PK", userAgent: BOTS[5][1], search: "" }),
  "global",
);
for (const [name, ua] of BOTS) {
  check(
    `crawler: ${name} with override AND pk cookie AND PK country gets global`,
    pickHomeVariant({ cookie: "fs_home=pk", country: "PK", userAgent: ua, search: "?home=pk" }),
    "global",
  );
}

/* ---- precedence 2 — the human URL override (the no-JavaScript path) ---------- */
check(
  "override ?home=pk beats a global cookie and a US country",
  pickHomeVariant({ cookie: "fs_home=global", country: "US", userAgent: HUMAN, search: "?home=pk" }),
  "pk",
);
check(
  "override ?home=global beats a pk cookie and PK country",
  pickHomeVariant({ cookie: "fs_home=pk", country: "PK", userAgent: HUMAN, search: "?home=global" }),
  "global",
);
check(
  "unknown override value is ignored → country decides",
  pickHomeVariant({ cookie: null, country: "PK", userAgent: HUMAN, search: "?home=de" }),
  "pk",
);
check(
  "override with no leading ? also works",
  pickHomeVariant({ cookie: null, country: "US", userAgent: HUMAN, search: "home=pk&x=1" }),
  "pk",
);

/* ---- precedence 3 — the human's saved cookie --------------------------------- */
check(
  "cookie pk beats US country",
  pickHomeVariant({ cookie: "fs_home=pk", country: "US", userAgent: HUMAN, search: "" }),
  "pk",
);
check(
  "cookie global beats PK country",
  pickHomeVariant({ cookie: "fs_home=global", country: "PK", userAgent: HUMAN, search: "" }),
  "global",
);
check(
  "junk cookie value falls through to the country rule",
  pickHomeVariant({ cookie: "fs_home=karachi", country: "PK", userAgent: HUMAN, search: "" }),
  "pk",
);
check(
  "cookie among other cookies still read",
  pickHomeVariant({ cookie: "theme=dark; fs_home=pk", country: "US", userAgent: HUMAN, search: "" }),
  "pk",
);

/* ---- precedence 4 — the connection country decides for normal visitors ------- */
check(
  "PK visitor → pk homepage",
  pickHomeVariant({ cookie: null, country: "PK", userAgent: HUMAN, search: "" }),
  "pk",
);
check(
  "US visitor → global homepage",
  pickHomeVariant({ cookie: null, country: "US", userAgent: HUMAN, search: "" }),
  "global",
);
check(
  "AE visitor → global homepage",
  pickHomeVariant({ cookie: null, country: "AE", userAgent: HUMAN, search: "" }),
  "global",
);

/* ---- precedence 5 — missing / unusable country info falls back to global ----- */
const fallbacks: [string, string | null | undefined][] = [
  ["null country", null],
  ["undefined country", undefined],
  ["empty country", ""],
  ["XX (unknown)", "XX"],
  ["T1 (Tor exit)", "T1"],
  ["lowercase pk (malformed)", "pk"],
  ["three-letter junk", "PAK"],
];
for (const [label, c] of fallbacks) {
  check(
    `fallback: ${label} → global`,
    pickHomeVariant({ cookie: null, country: c, userAgent: HUMAN, search: "" }),
    "global",
  );
}

/* ---- VPN realism: the IP country can be wrong, the human corrects it --------- */
check(
  "VPN: PK resident on a US VPN sees global, then picks pk via override",
  pickHomeVariant({ cookie: null, country: "US", userAgent: HUMAN, search: "?home=pk" }),
  "pk",
);
check(
  "VPN: US resident on a PK VPN chooses global via the cookie",
  pickHomeVariant({ cookie: "fs_home=global", country: "PK", userAgent: HUMAN, search: "" }),
  "global",
);

/* ---- everything empty (headers absent entirely) -------------------------------- */
check(
  "everything empty → global",
  pickHomeVariant({ cookie: null, country: null, userAgent: null, search: null }),
  "global",
);

console.log(
  failures === 0
    ? `\ntest-worker-region: PASS (${passed} checks)`
    : `\ntest-worker-region: FAIL (${failures} failure${failures > 1 ? "s" : ""} of ${passed + failures})`,
);
process.exit(failures === 0 ? 0 : 1);
