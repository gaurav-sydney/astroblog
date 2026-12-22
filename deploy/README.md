# Deploy

The site is deployed by script through the Hostinger API. No MCP connector, no zip binary and no build step are on the deploy path. The release artifact is the committed `dist/`: what a PR shows is what goes live, and a rollback redeploys an earlier commit's `dist/`.

| File | What it does |
| --- | --- |
| `delivery.json` | The single config: site, hosting, public build values, viewports, change types and gates |
| `deploy.mjs` | Zips `dist/` (at `--ref` or the working tree), gets an upload URL, uploads with TUS, deploys the archive and purges the cache. `--dry-run` builds the archive only. |
| `verify_live.mjs` | The live gate: headers, live files equal the release, and the rendered check against the live site. It retries while the CDN catches up. |
| `lib/zip.mjs` | A deterministic zip writer (the same `dist/` always gives the same archive) |
| `tags.mjs` | Deploy tags `deploy/<staging\|prod>/<YYYY-MM-DD>.<n>`: the target, the commit, and the previous tag (the rollback). A prod tag must be on `main`. |
| `../.github/workflows/ci.yml` | CI on every PR and push to `main`: every unit/CLI gate, then the browser gates the change needs, then newsletter. All `--strict`. |
| `../.github/workflows/deploy.yml` | The deploy: a pushed deploy tag (or a manual run naming one) → plan → verify → deploy → verify → on failure redeploy the previous tag and verify it. Prod runs in the protected `production` environment. |

## Pipeline

```
PR ──► ci: unit (every gate, strict) ──► browser (rendered/chat if the change needs them) · newsletter ──► review ──► merge
push tag deploy/staging/<date>.<n> ──► plan ──► verify ──► release to the staging stand-in ──► verify ──┬─► done
push tag deploy/prod/<date>.<n> (on main) ──► plan (reviewer?) ──► verify ──► [Gaurav approves] ──► release ──► verify ──┤
                                                                                     fail: redeploy the previous tag, verify ─┘
```

The exact steps, settings, rollback and drill are in [context/runbooks/DEPLOY.md](../context/runbooks/DEPLOY.md). It
replaces the go-live runbook and the old "by hand" section.

**Proof state, 22 Dec 2026:** the staging path is proven end to end (archive, extract, serve, verify, and a missing
page fails it), and so are the tag logic and the drill. The Hostinger API path (`--target prod`) has not run yet,
because no token exists. The first prod tag proves it.
