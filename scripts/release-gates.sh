#!/usr/bin/env bash
# FreeSeak — every release gate, in order, each bounded and logged.
#
# usage: bash scripts/release-gates.sh [LOGDIR]
#
# Each gate writes its own log under LOGDIR (default: gate-logs/) and one
# summary line lands in LOGDIR/summary.txt: the exit code, how long it took
# and the number of PASS / FAIL lines in its log. The script exits 0 only
# when every gate exited 0.
#
# The browser steps (the parity suite, the browser audit, the PSI smoke)
# need a Playwright browser of the installed revision. Set
# PLAYWRIGHT_BROWSERS_PATH to a folder that holds it. axe-core for the
# audit comes from AXE_PATH (default: ../axe.min.js, outside the archive).
set -u
cd "$(dirname "$0")/.."
LOG="${1:-gate-logs}"
mkdir -p "$LOG"
export PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}"
AXE="${AXE_PATH:-../axe.min.js}"
SUMMARY="$LOG/summary.txt"
: > "$SUMMARY"
bad=0

# gate <name> <timeout-seconds> <command...>
gate() {
  local name="$1" limit="$2"
  shift 2
  local started code took pass fail last
  started=$(date +%s)
  timeout --kill-after=30 "$limit" "$@" > "$LOG/$name.log" 2>&1
  code=$?
  took=$(( $(date +%s) - started ))
  pass=$(grep -c '^PASS' "$LOG/$name.log")
  fail=$(grep -c -E '^(FAIL|not ok)' "$LOG/$name.log")
  last=$(grep -v '^[[:space:]]*$' "$LOG/$name.log" | tail -1 | cut -c1-150)
  printf '%-28s exit=%-3s %5ss  pass=%-5s fail=%-3s %s\n' "$name" "$code" "$took" "$pass" "$fail" "$last" >> "$SUMMARY"
  [ "$code" -eq 0 ] || bad=$((bad + 1))
}

# 1 — static checks
gate tsc 900 npx --no-install tsc --noEmit
gate eslint 1200 npx --no-install eslint .
gate test-audit-regressions 300 node --test scripts/test-audit-regressions.test.mjs
gate test-standalone-tools 200 bun scripts/test-standalone-tools.ts
gate test-selection 120 bun scripts/test-selection.ts
gate test-autotune 200 bun scripts/test-autotune.ts
gate test-pixel-edit 120 bun scripts/test-pixel-edit.ts
gate test-help-sync 120 bun scripts/test-help-sync.ts

# 2 — every bun suite (the worker-edge suite needs the production out/)
for suite in scripts/test-*.ts; do
  case "$suite" in *test-worker-edge.ts) continue ;; esac
  gate "$(basename "$suite" .ts)" 900 bun "$suite"
done

# 3 — preview/export parity in a real browser
gate test-render-parity 900 node scripts/test-render-parity.mjs

# 4 — the production build and the gates that read out/
gate build 1500 env SITE_MODE=production npm run build
gate test-worker-edge 600 bun scripts/test-worker-edge.ts
gate browser-audit 1500 node scripts/browser-audit.mjs --axe "$AXE" --json "$LOG/browser-audit.json"
gate psi-smoke 900 node scripts/psi-smoke.mjs

# 5 — the delivery sync (version trio, registry, CI files)
gate release-sync 60 node scripts/release-sync.mjs

echo "gates failed: $bad" >> "$SUMMARY"
exit "$bad"
