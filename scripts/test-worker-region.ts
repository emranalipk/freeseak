/* Homepage region decision tests — run with: bun scripts/test-worker-region.mjs.ts
   (bun scripts/test-worker-region.ts). Exercises the pure decision function
   that src/worker.ts uses for the "/" address: URL override, saved cookie,
   crawler guard, CF country, and every missing/unusable fallback. */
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

/* ---- pickHomeVariant: precedence ------------------------------------------- */
/* 1 — URL override beats everything (the no-JavaScript path) */
check(
  "override ?home=pk beats a global cookie and a US country",
  pickHomeVariant({ cookie: "fs_home=global", country: "US", userAgent: "Mozilla/5.0", search: "?home=pk" }),
  "pk",
);
check(
  "override ?home=global beats a pk cookie and PK country",
  pickHomeVariant({ cookie: "fs_home=pk", country: "PK", userAgent: "Mozilla/5.0", search: "?home=global" }),
  "global",
);
check(
  "unknown override value is ignored → country decides",
  pickHomeVariant({ cookie: null, country: "PK", userAgent: "Mozilla/5.0", search: "?home=de" }),
  "pk",
);
check(
  "override with no leading ? also works",
  pickHomeVariant({ cookie: null, country: "US", userAgent: "Mozilla/5.0", search: "home=pk&x=1" }),
  "pk",
);

/* 2 — the saved cookie beats the connection's country */
check(
  "cookie pk beats US country",
  pickHomeVariant({ cookie: "fs_home=pk", country: "US", userAgent: "Mozilla/5.0", search: "" }),
  "pk",
);
check(
  "cookie global beats PK country",
  pickHomeVariant({ cookie: "fs_home=global", country: "PK", userAgent: "Mozilla/5.0", search: "" }),
  "global",
);
check(
  "junk cookie value falls through to the country rule",
  pickHomeVariant({ cookie: "fs_home=karachi", country: "PK", userAgent: "Mozilla/5.0", search: "" }),
  "pk",
);
check(
  "cookie among other cookies still read",
  pickHomeVariant({ cookie: "theme=dark; fs_home=pk", country: "US", userAgent: "Mozilla/5.0", search: "" }),
  "pk",
);

/* 3 — crawlers always see the global homepage (even from PK ranges) */
const bots = [
  "Googlebot/2.1 (+http://www.google.com/bot.html)",
  "bingbot (+https://www.bing.com/bingbot.htm)",
  "Mozilla/5.0 (compatible; DuckDuckBot/1.0)",
  "facebookexternalhit/1.1",
  "WhatsApp/2.23.20.0",
  "TelegramBot (like TwitterBot)",
];
for (const [i, ua] of bots.entries()) {
  check(
    `bot ${i + 1} (${ua.slice(0, 24)}…) from PK gets global`,
    pickHomeVariant({ cookie: null, country: "PK", userAgent: ua, search: "" }),
    "global",
  );
}
check(
  "a pk cookie still beats the bot rule (the human chose)",
  pickHomeVariant({ cookie: "fs_home=pk", country: "PK", userAgent: "Googlebot", search: "" }),
  "pk",
);

/* 4 — the connection country decides for normal visitors */
check(
  "PK visitor → pk homepage",
  pickHomeVariant({ cookie: null, country: "PK", userAgent: "Mozilla/5.0 (iPhone)", search: "" }),
  "pk",
);
check(
  "US visitor → global homepage",
  pickHomeVariant({ cookie: null, country: "US", userAgent: "Mozilla/5.0", search: "" }),
  "global",
);
check(
  "AE visitor → global homepage",
  pickHomeVariant({ cookie: null, country: "AE", userAgent: "Mozilla/5.0", search: "" }),
  "global",
);

/* 5 — missing / unusable country info always falls back to global */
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
    pickHomeVariant({ cookie: null, country: c, userAgent: "Mozilla/5.0", search: "" }),
    "global",
  );
}

/* 6 — VPN realism: the IP country can be wrong, the visitor corrects it */
check(
  "VPN: PK resident on a US VPN sees global, then picks pk via override",
  pickHomeVariant({ cookie: null, country: "US", userAgent: "Mozilla/5.0", search: "?home=pk" }),
  "pk",
);
check(
  "VPN: US resident on a PK VPN chooses global via the cookie",
  pickHomeVariant({ cookie: "fs_home=global", country: "PK", userAgent: "Mozilla/5.0", search: "" }),
  "global",
);

/* 7 — empty input everywhere (worker started before headers read) */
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
