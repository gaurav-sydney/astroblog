# Rollback to the challenge submission baseline

**Baseline:** tag `submission-baseline-2026-12-18` on commit `47aa1e9` (the merge of PR 7), live on
automationworker.io since 18 Dec 2026 03:15 UTC. At that point `deploy/verify_live.mjs` passed (1,719 live files
match) and the challenge conformance file check passed all 22 rules. Its page check did not run (no sandboxed Chrome
on the VPS), so it isn't part of the baseline.

Use this when a later release breaks anything the Agentic Web submission relies on and you want the exact submitted
version back. Live changes are Gaurav's call: run it on his go.

## Before you start

- On the VPS, in the blog checkout (`~/src/astroblog`), with the SSH access used for every deploy so far.
- `git fetch origin --tags` and check the tag is there: `git rev-parse submission-baseline-2026-12-18^{commit}`
  prints `47aa1e9...`. If the tag isn't on GitHub yet, use the commit `47aa1e99bba6c8ed51ea3fc0216865e64c1a9baf`
  everywhere this page says the tag.

## Option A: redeploy the tag's release (normal rollback)

The release artifact is the committed `dist/`, so a rollback deploys the tag's `dist/` as it is. No rebuild is needed.

1. Back up the current live site first, the same way as every deploy: a tarball of `public_html` into `~/backups/`
   on the hosting account (`aw-public_html-<UTC time>.tar.gz`).
2. Deploy the tag's `dist/`, either way:
   - **Over SSH (how releases go out today):** `git worktree add /tmp/aw-baseline submission-baseline-2026-12-18`,
     then sync `/tmp/aw-baseline/dist/` to `public_html` with
     `rsync -a --checksum --delete --filter='P /_astro/**'` (see the README's "Deploying over SSH").
   - **By the API script (once the Hostinger token is set):** `node deploy/deploy.mjs --ref submission-baseline-2026-12-18`.
3. Verify: `node deploy/verify_live.mjs --ref submission-baseline-2026-12-18`. Expect it to pass with 1,719 files.
   Treat any difference as a failed rollback.
4. Re-run the challenge file check against `https://automationworker.io` and expect 22 of 22 rules.
5. Remove the worktree: `git worktree remove /tmp/aw-baseline`.

## Option B: restore the backup taken before the baseline went live

The backup `~/backups/aw-public_html-20261218T031223Z.tar.gz` on the AutomationWorker hosting account holds
`public_html` as it was **just before** the baseline deploy, so it is the release before `47aa1e9`, not the baseline
itself. Use it only if the tag's `dist/` can't be deployed and you need the last known good site fast. Then redeploy
the tag with option A as soon as you can, and run `verify_live` against the release the backup holds.

## Rebuilding from source instead

Only to prove the tag still builds the same: `git worktree add /tmp/aw-rebuild submission-baseline-2026-12-18 && cd
/tmp/aw-rebuild && npm ci && npm run build && git status --short dist/`. An empty status means the build equals the
committed release. Deploy the committed `dist/`, not a fresh build.

## After a rollback

Main still holds the newer commits. Revert or fix them in a PR before the next deploy, or the next release brings the
problem back.
