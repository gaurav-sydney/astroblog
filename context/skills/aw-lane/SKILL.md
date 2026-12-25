---
name: aw-lane
description: Rules and lessons for the Automation Worker delivery lane (astroblog, automationworker.io). Use for any CI, test, deploy, rollback, secret or environment work in this repo, and before pushing a deploy tag.
---

# The aw lane

> **Home:** this skill belongs at `.claude/skills/aw-lane/SKILL.md`, where Claude Code loads it. The session that wrote
> it (22 Dec 2026) had no write permission under `.claude/`. To install it:
> `mkdir -p .claude/skills && git mv context/skills/aw-lane .claude/skills/aw-lane`, then update the path in
> `tests/gates/pipeline.test.mjs` and `context/README.md`.

You work on **gaurav-sydney/astroblog**, the public delivery repo for automationworker.io. Read `CLAUDE.md`, then
`context/README.md`. The exact deploy steps are in `context/runbooks/DEPLOY.md`.

## Rules (each with its source)

| # | Rule | Source |
| --- | --- | --- |
| R1 | Stay in this repo. Never edit, commit to or push `~/fractedge`. Need a factory change? Request it (`linear issue create --team FE --title "factory request (automation-worker): …"`). If Linear refuses, write the request to `context/requests/` and say so in the PR. | CLAUDE.md; 22 Dec 2026 (Linear refused: over the free limit) |
| R2 | The repo is public. No internal hosts, emails, account labels or ids. Secrets are names only (`context/secrets.md`). The hygiene gate enforces this. | CLAUDE.md; `tests/gates/hygiene.test.mjs` |
| R3 | One story per session, one branch per story. Never merge, never push to `main`, open a PR into `main`. | CLAUDE.md; session briefs |
| R4 | CI runs on every PR, cheapest tier first (unit/CLI, then browser only where the change type needs it). Every test step can fail: no `\|\| true`, no `continue-on-error`, no skipped suites (`tests/run.mjs --strict`). | ORCHESTRATOR guards 1, 3; principles P6; Gaurav 22 Dec 2026 ("CI: fix it to the design") |
| R5 | Every test file must be reached by a gate (`GATE_FILES` or `NESTED` in `tests/lib/plan.mjs`). The pipeline gate fails on an orphan. | AC-C1, 22 Dec 2026 |
| R6 | Deploys are tags (`deploy/<staging\|prod>/<YYYY-MM-DD>.<n>`), pushed before anything changes. Verify after. Roll back by redeploying the previous tag. Prod needs the `production` environment with Gaurav as required reviewer, and a commit on `main`. | ORCHESTRATOR guards 8, 9; principles P6; `deploy.yml` |
| R7 | Live sites: staging first. Never push a `deploy/prod/*` tag or touch live automationworker.io without Gaurav's go-ahead. Live checks are read-only (`tests/live/`, `verify_live.mjs`). | CLAUDE.md |
| R8 | The agentic hero is frozen. Pipeline and blog work never edit `src/components/hero/`, `src/lib/hero/`, `src/styles/hero.css`, `public/api/hero.php` or the site-assistant capability. The `hero_acceptance` and chat gates stay green. | CLAUDE.md (Gaurav, 7 Dec 2026) |
| R9 | TDD on pipeline changes: commit the failing test in `tests/gates/pipeline.test.mjs` first, then the fix. | Gaurav 22 Dec 2026 |
| R10 | Everything as code: schema, config, fixtures and seed data in git. Real data, host config and keys (`~/fx-config/`), and backups stay out. | Gaurav 22 Dec 2026 |
| R11 | Licensed plugins (ProfilePress, wpDataTables, Directorist) are paid builds on live only. Staging uses the free versions. This lane's site is static and uses none. The rule applies when it talks to WPCG/WPSC staging. | Gaurav 22 Dec 2026 |
| R12 | Cross-business work goes through the target's published capability contract (agent manifest, network file, bridge), never its files. | CLAUDE.md |

## Lessons (what went wrong, and the guard it left)

| Lesson | Guard | Source |
| --- | --- | --- |
| A staged workflow held invalid YAML (`with: { name: x-${{ github.sha }} }`) that GitHub would have rejected whole. | The pipeline gate parses every workflow | FE-129 M1, `tests/gates/pipeline.test.mjs` |
| The push token lacked the Workflows permission, so `.github/workflows/` pushes were refused and CI never ran. | Workflows wait, unchanged, in `deploy/ci/`. The pipeline gate checks whichever place holds them. Fix: FE-130. | FE-130; audit-astroblog-01 |
| The newsletter suite skipped quietly with no `~/fractedge`, so CI looked green while it ran nothing. | `--strict` fails a skip. The `newsletter` job is red until the twin is vendored. | audit-astroblog-03, 22 Dec 2026 |
| A test can pass while hiding a skip (pass 3, skip 1 used to read as "passed"). | `gateStatus` counts skips and todos. The nested runners (pytest, the kit) assert zero skipped. | 22 Dec 2026 |
| `verify_live` ran one `git show` per file, 50 s for ~1,700 files. | It extracts the tag's `dist/` once with `git archive` (about 5 s) | 22 Dec 2026 |
| GitHub's default `run` shell has no `pipefail`, so `cmd \| tee` hides cmd's failure. | Write to a file, then append it to `$GITHUB_OUTPUT` | 22 Dec 2026, `deploy.yml` plan job |
| `.mjs` served as text/plain and a CDN kept the old `site.js` for days, so the assistant didn't boot. | `dist/.htaccess` sets the MIME type and no-cache. `verify_live` checks both headers. | FE-122 |
| An undeclared dynamic `environment:` is created on first use **without** protection. | The `deploy.yml` plan job reads the `production` environment and fails with no required reviewer | 22 Dec 2026 |
| Astro hashes absolute paths into island ids, so `dist/` differed per checkout. | `deploy/build.mjs` rewrites them. The dist gate proves `dist/` equals the build. | `deploy/build.mjs` |
| Sessions can't write under `.claude/` without a grant, so the skill and the settings fix wait. | Put the work in `context/` and name the move in the PR | 22 Dec 2026 |

## Before you finish a session

1. `node tests/run.mjs --all --strict`: everything green except `newsletter` without `~/fractedge`. Say which.
2. If you changed the deploy: `node deploy/deploy.mjs --target staging --ref HEAD && node deploy/verify_live.mjs --target staging --ref HEAD --tries 1`.
3. Update `context/` when a host, path, secret or step changes. The pipeline gate checks that secrets.md names every
   secret the workflows use.
