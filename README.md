# FreeSeak — Seek & Done

Free online tools that run entirely in your browser. No sign-up, no uploads —
your files never leave your device.

**23 tools live:** PDF suite (Edit PDF · Merge · Split · Images to PDF ·
PDF to Images · Organize Pages · Page Numbers · Watermark · Extract Text ·
Metadata · Compress) · Image tools (Compress · Resize · Enhance · Convert ·
Crop & Rotate · Favicon) · Calculators (Percentage · Age · Punjab Registry
Estimator, English & اردو) · Productivity (QR Code Generator · QR Scanner ·
Word Counter)

Built with Next.js (static export), Tailwind CSS and shadcn/ui, deployed on
Cloudflare Workers. See [CHANGELOG.md](CHANGELOG.md) for what shipped and
[PROJECT_RULES.md](PROJECT_RULES.md) for the rules every update follows.

## Site configuration

No environment variables are required in the repo. All site config lives in
two files:

- `src/lib/site.ts` — domain (`SITE_URL`), site name, operator (Bluefrog),
  contact email, analytics token, ad-slot flag.
- `src/lib/version.ts` — the deployed version shown in the footer badge
  (keep in sync with `version` in `package.json`, per Rule 6).

`SITE_MODE` and `REDIRECT_STAGING` are Cloudflare **build variables** (set in
the dashboard, never in the repo) — see `docs/LAUNCH_CHECKLIST.md`.

## Updating the live repository

The delivery zip is a complete project copy (Rule 2). Two ways to get it
into GitHub — pick ONE:

### Option A — Git from the command line (recommended)

This is the only method that also handles **deletions** correctly (a web
upload can add and overwrite, but never delete). Roughly two minutes:

```bash
# 1. clone your existing repository
git clone https://github.com/<your-name>/freeseak.git fs-repo
cd fs-repo

# 2. replace the working tree with the delivery's contents
#    (everything EXCEPT the delivery's .git — keep the repo's own history)
#    macOS/Linux:
rsync -a --exclude '.git' --delete /path/to/FreeSeak-V1.9.0/ .
#    Windows (PowerShell), run inside fs-repo after copying the files over by hand:
#    git add -A

# 3. review, commit, push
git add -A
git status        # ← read it: modified + added + DELETED files, all listed
git commit -m "v1.9.0 — QR camera fix, Pakistan homepage, counts + inventory"
git push origin main
```

If `git status` lists a deletion you did not expect, stop and check before
pushing — the delivery reports every removed file in its handoff.

### Option B — GitHub web upload (no git installed)

GitHub's upload dialog accepts **100 files per drag**, and this project is
389 files — so upload in four batches, dragging whole FOLDERS so the paths
are preserved (drag `src/`, not its contents, etc.):

1. **Batch 1 — root files:** all dotfiles (`.gitignore`, `.node-version`) and
   every top-level file (`package.json`, `package-lock.json`, `bun.lock`,
   `next.config.ts`, `tsconfig.json`, `postcss.config.mjs`,
   `eslint.config.mjs`, `components.json`, `wrangler.json`,
   `github-workflow-ci.yml.txt`, `README.md`, `CHANGELOG.md`,
   `PROJECT_RULES.md`, …).
2. **Batch 2 — `src/`** (drag the folder itself).
3. **Batch 3 — `scripts/` + `docs/`** (drag both folders).
4. **Batch 4 — `public/`** (drag the folder; it is the biggest — if a single
   drag is refused, do its subfolders one at a time, then any loose files).

Never upload `node_modules/` — it does not exist in the delivery and the
build installs dependencies from `package.json` / `package-lock.json`.

**Deletions are impossible via upload.** If this delivery lists removed
files (a `DELETE-LIST-*.md` or the handoff report), delete each one in the
web UI first (open the file → trash icon → commit) — Rule 1 keeps the
repository free of dead files.

### Enabling CI (one-time — it is NOT active until you do this)

The repository ships the workflow inside the helper file
`github-workflow-ci.yml.txt`, because GitHub's upload dialog cannot create
the hidden `.github/workflows/` folder. **Until you complete the five steps
below, no CI is running** — do not assume the green check exists:

1. In the GitHub repository: **Add file → Create new file**.
2. Type the path exactly `.github/workflows/ci.yml` (typing the slashes
   creates the folders automatically).
3. Open `github-workflow-ci.yml.txt`, copy everything BELOW the
   "Paste everything below this line" marker, and paste it into the new
   file (the helper's first line, "HOW TO ENABLE CI", must NOT go in).
4. **Commit changes** — the workflow now exists in the correct location and
   runs on the next push (check the **Actions** tab for the run).
5. Delete the helper file `github-workflow-ci.yml.txt` (open it → trash
   icon → commit), so no dead file remains (Rule 1).

If the **Actions** tab is empty after a push, the workflow file is not at
`.github/workflows/ci.yml` — that is the only path GitHub runs.

## Deploying

Cloudflare Workers picks up the push and builds automatically:
`npm run build` → static export to `out/` → served via the assets binding in
`wrangler.json` (the edge worker `src/worker.ts` runs in front of the
assets: canonical-host redirect, non-production noindex, and the
country-aware homepage — see `docs/architecture/country-homepage.md`).
Node 22 is pinned via `.node-version`. New npm dependencies are installed by
the build from `package.json` / `package-lock.json`.

Verify after deploy: the footer version badge matches `src/lib/version.ts`,
and `https://freeseak.com/sitemap.xml` loads (43 URLs). For the PDF tools
also spot-check that `https://freeseak.com/pdf.worker.min.mjs` returns the
worker file (it lives in `public/` and ships as a static asset).
