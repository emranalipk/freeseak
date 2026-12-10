#!/usr/bin/env python3
"""
M4-B tool reuse inventory generator.

Regenerates docs/architecture/inventory.json from the real source tree —
the JSON the reuse inventory (docs/architecture/tool-reuse-inventory.md)
is based on. Run from the repo root:

    python3 scripts/m4b_inventory.py

What it scans (same method as the M4-B document, §1):
  - every module under src/components/tools/ (recursive, .ts/.tsx)
  - every src/lib/*.ts module
  - the registry map in src/components/tools/tool-registry.tsx
  - the engine test scripts under scripts/test-*.ts

Per module it records: repo path, line count, "use client" marker, the
import list (last path segment of every specifier — "next/link" → "link",
"@/lib/site" → "site", "./pdf-shared" → "pdf-shared"), a react_or_next
flag (the M4-A boundary rule: no engine module may import React or Next),
and which browser-only interfaces it touches (document, window, canvas2d,
Blob/File, ImageData, FileReader, Worker, URL.createObjectURL,
localStorage, requestAnimationFrame, navigator, fetch).

Stdlib only; output is written with sorted keys and a trailing newline so
re-runs on an unchanged tree are diff-clean.
"""
import json
import re
import sys
from datetime import date
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
OUT = REPO / "docs" / "architecture" / "inventory.json"

BROWSER_INTERFACES = [
    # (JSON label, detection regex over the source text)
    ("document", re.compile(r"\bdocument\b")),
    ("window", re.compile(r"\bwindow\b")),
    ("canvas2d", re.compile(r"getContext\(\s*['\"]2d['\"]")),
    ("Blob/File", re.compile(r"\b(Blob|File)\b")),
    ("ImageData", re.compile(r"\bImageData\b")),
    ("FileReader", re.compile(r"\bFileReader\b")),
    ("Worker", re.compile(r"\bnew\s+Worker\b|\bWorker\b")),
    ("URL.createObjectURL", re.compile(r"URL\.createObjectURL")),
    ("localStorage", re.compile(r"\blocalStorage\b")),
    ("requestAnimationFrame", re.compile(r"\brequestAnimationFrame\b")),
    ("navigator", re.compile(r"\bnavigator\b")),
    ("fetch", re.compile(r"\bfetch\s*\(")),
]

REACT_OR_NEXT = re.compile(r"^(react|react-dom|next|next/.*)$")

# shadcn/ui primitives ("@/components/ui/*") are interface chrome — recorded
# by class elsewhere, they carry no reuse signal for the engine/interface
# analysis, so they are excluded from the import list (same scope as the
# original M4-B scan; see docs/architecture/tool-reuse-inventory.md §1).
UI_IMPORT_RE = re.compile(r"^@/components/ui/")

IMPORT_RE = re.compile(r"""(?:import|export)\s+(?:type\s+)?[^;]*?from\s+["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)|import\s+["']([^"']+)["']""")
USE_CLIENT_RE = re.compile(r'^\s*(?://[^\n]*\n|\s|/\*[\s\S]*?\*/)*["\']use client["\']\s*;', re.MULTILINE)
REGISTRY_RE = re.compile(r"""["']([a-z0-9-]+)["']\s*:\s*tool\(\(\)\s*=>\s*import\(["']\.\/([\w/-]+)["']\)""")


def import_key(specifier: str) -> str:
    """last path segment of an import specifier — matches the original scan"""
    return specifier.rstrip("/").split("/")[-1]


def scan_module(path: Path) -> dict:
    text = path.read_text(encoding="utf-8")
    imports = set()
    for m in IMPORT_RE.finditer(text):
        spec = next(s for s in m.groups() if s)
        if UI_IMPORT_RE.match(spec):
            continue
        imports.add(import_key(spec))
    return {
        "file": str(path.relative_to(REPO)),
        "lines": len(text.splitlines()),
        "client_component": bool(USE_CLIENT_RE.match(text)) or '"use client"' in text[:200],
        "imports": sorted(imports),
        "react_or_next": any(REACT_OR_NEXT.match(i) for i in imports),
        "browser_interfaces": [label for label, rx in BROWSER_INTERFACES if rx.search(text)],
    }


def main() -> int:
    components = sorted((REPO / "src/components/tools").rglob("*.ts*"))
    lib_modules = sorted((REPO / "src/lib").glob("*.ts"))
    registry_src = (REPO / "src/components/tools/tool-registry.tsx").read_text(encoding="utf-8")
    registry = {
        tool_id: f"./{module}"
        for tool_id, module in REGISTRY_RE.findall(registry_src)
    }
    tests = sorted(
        str(p.relative_to(REPO))
        for p in (REPO / "scripts").glob("test-*.ts")
    )

    version = json.loads((REPO / "package.json").read_text(encoding="utf-8"))["version"]

    inventory = {
        "scanned_at": date.today().isoformat(),
        "version": f"{version} tree",
        "registry": dict(sorted(registry.items())),
        "tool_components": {p.name if p.parent.name == "tools" else f"{p.parent.name}/{p.name}": scan_module(p) for p in components},
        "lib_modules": {p.name: scan_module(p) for p in lib_modules},
        "tests": tests,
    }

    # registry completeness + the M4-A boundary note. The React/Next rule
    # applies to ENGINE modules; the lib scan records react_or_next for every
    # module and this reports which carry it (intake modules like
    # file-handoff.ts legitimately import react + zustand — they are
    # Interface-class, see docs/architecture/tool-reuse-inventory.md §2).
    problems = []
    for tool_id, module in inventory["registry"].items():
        if not (REPO / "src/components/tools" / f"{module.removeprefix('./')}.tsx").exists():
            problems.append(f"registry id {tool_id} → missing component {module}")
    react_libs = [name for name, m in inventory["lib_modules"].items() if m["react_or_next"]]

    OUT.write_text(json.dumps(inventory, indent=2, sort_keys=True) + "\n", encoding="utf-8")

    n_tools = len(inventory["registry"])
    print(f"m4b_inventory: {n_tools} registry entries, {len(inventory['tool_components'])} tool components, "
          f"{len(inventory['lib_modules'])} lib modules, {len(tests)} engine tests")
    print(f"m4b_inventory: wrote {OUT.relative_to(REPO)}")
    if problems:
        for p in problems:
            print(f"  PROBLEM: {p}", file=sys.stderr)
        return 1
    print(f"m4b_inventory: registry complete; {len(react_libs)} lib modules import react/next "
          f"(intake/interface modules — engine modules are the ones the rule binds): {', '.join(sorted(react_libs))}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
