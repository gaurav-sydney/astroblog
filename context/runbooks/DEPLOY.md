# Deploy, verify and roll back automationworker.io

Every command runs from the repo root of a clean clone. Nothing needs `~/fractedge` or another checkout. Targets,
hosts and paths are in [../environments.yaml](../environments.yaml). Secrets are in [../secrets.md](../secrets.md)
(names only).

**The model:** a deploy is a git tag, `deploy/<staging|prod>/<YYYY-MM-DD>.<n>`, pushed **before** anything changes.
Pushing the tag runs `deploy.yml`: plan → verify → deploy → verify → (on failure) redeploy the previous tag and verify it.
The release is `dist/` as committed at the tag. A rollback redeploys the previous tag. Prod runs only with Gaurav's
approval (`production` environment) and only for commits on `main`.

**Live-site rule (CLAUDE.md):** staging first. Never push a `deploy/prod/*` tag without Gaurav's go-ahead for that
release. Sessions may push staging tags.

## 0. Before any release

```bash
git fetch origin --tags
git switch --detach origin/main              # prod releases come from main; staging may release a branch commit
npm ci
npx -y playwright@1.55.0 install chromium-headless-shell   # add --with-deps where you have root
node tests/run.mjs --all --strict            # every gate; the newsletter gate needs the factory twin (see gaps)
git tag --list 'deploy/*' --sort=-v:refname | head   # what is out there, and the next free <n> for today
```

## 1. Staging

```bash
TAG=deploy/staging/$(date -u +%F).1          # next free n
git tag -a "$TAG" -m "staging: <what>" && git push origin "$TAG"   # the tag first: this starts deploy.yml
gh run list -R gaurav-sydney/astroblog -w deploy -L 3
gh run watch -R gaurav-sydney/astroblog <run id> --exit-status
```

**Pass:** the run is green. Its summary shows `deploy.json` (target staging, commit, archive sha256) and `live.json`
with `problems: []`.

**The same staging release by hand** (no secrets):

```bash
node deploy/tags.mjs "$TAG"                  # target=staging, previous=<rollback tag>
node deploy/deploy.mjs --target staging --ref "$TAG"
node deploy/verify_live.mjs --target staging --ref "$TAG" --tries 1
```

Staging has no host yet (see environments.yaml `gaps`). It extracts the release archive into `.staging/public_html`
and serves it with the host's MIME and no-cache rules. The checks are the prod checks: files equal the tag's `dist/`,
headers, and the rendered check in Chromium.

## 2. Prod (Gaurav's go-ahead)

One-time settings (Gaurav). A session can't do these.
1. Settings → Environments → `production` → Required reviewers: Gaurav. **Without this, `deploy.yml` refuses every prod tag.**
   It's also scriptable:
   `gh api -X PUT repos/gaurav-sydney/astroblog/environments/production -F "reviewers[][type]=User" -F "reviewers[][id]=$(gh api users/gaurav-sydney --jq .id)"`
2. In that environment, add the secrets `HOSTINGER_API_TOKEN` and `HOSTINGER_USERNAME` (secrets.md).
3. Settings → Rules → a ruleset on `main`: require a PR, and require the checks `unit` and `browser` from `ci.yml`.
   Add `newsletter` once the factory twin is vendored.

Each release:

```bash
git fetch origin --tags
node deploy/verify_live.mjs --target prod --ref "$(git tag --list 'deploy/prod/*' --sort=-v:refname | head -1)" --tries 1   # live = the last prod tag?
TAG=deploy/prod/$(date -u +%F).1
git tag -a "$TAG" origin/main -m "prod: <what>" && git push origin "$TAG"
# Gaurav approves the deploy job in Actions → deploy → the run → Review deployments
gh run watch -R gaurav-sydney/astroblog <run id> --exit-status
```

**Pass:** the deploy job is green. `live.json` shows `problems: []` for `https://automationworker.io/`.

**First prod release:** no earlier `deploy/prod/*` tag exists, so nothing can roll back automatically. Before the
first release, tag the commit that is live now as `deploy/prod/<date>.1` without deploying it:
`verify_live --target prod --ref origin/main --tries 1` must pass first. Push that tag (it deploys the same files,
a no-op release), then release the new commit as `.2`.

## 3. Verify only (read-only, any time)

```bash
node deploy/verify_live.mjs --target prod --ref <tag> --tries 1
```

It checks headers (`.mjs` and `.js` as JavaScript, no-cache on stable names), that every compared live file equals the
tag's `dist/`, and runs the rendered check against the live URL. It writes `reports/live.json`.

## 4. Roll back

- **Automatic:** when the verify fails, the deploy job redeploys `previous` (the newest earlier tag of the same target)
  and verifies it. The job still ends red: read why, then fix forward on a branch.
- **By hand, through CI** (preferred): Actions → deploy → Run workflow, `tag` = the tag to restore. Or:
  `gh workflow run deploy.yml -R gaurav-sydney/astroblog -f tag=deploy/prod/<earlier>`.
  Prod still needs Gaurav's approval.
- **By hand, from a machine** (break-glass; enter the secrets at hidden prompts):
  ```bash
  read -rsp "Hostinger token: " HOSTINGER_API_TOKEN; export HOSTINGER_API_TOKEN; echo
  read -rsp "Hosting account id: " HOSTINGER_USERNAME; export HOSTINGER_USERNAME; echo
  node deploy/deploy.mjs --target prod --ref deploy/prod/<earlier>
  node deploy/verify_live.mjs --target prod --ref deploy/prod/<earlier>
  ```

## 5. Rollback drill

Actions → deploy → Run workflow, `tag` = a staging tag with an earlier staging tag before it, and `drill` ticked.
**Expected:** Verify fails with `drill: live check failed on purpose`. "Roll back to the previous tag" deploys the
earlier tag and its verify passes. The job ends red, which is correct for a drill. Drill prod only with Gaurav.

## 6. When a step fails

| Symptom | Meaning | Do |
| --- | --- | --- |
| plan: `is not a deploy tag` | Bad tag name | Delete it (`git push origin :refs/tags/<tag>`), tag again as `deploy/<target>/<YYYY-MM-DD>.<n>` |
| plan: `is not on origin/main` | A prod tag on an unmerged commit | Merge first, then tag main |
| plan: `no required reviewer` | The `production` environment isn't protected | Gaurav: step 2.1 |
| verify (job): a gate fails | The tag's `dist/` doesn't match its source, or a secret is in a file | Fix on a branch, merge, tag again |
| deploy: `set HOSTINGER_API_TOKEN…` | The secrets are missing from the environment | Gaurav: step 2.2 |
| deploy: `HTTP 4xx` on an API call | The token, the account id or an endpoint is wrong | The step names the call (upload URL, TUS, deploy, cache). Fix `deploy.mjs` on a branch. |
| verify: `live content differs` | The CDN or cache is still serving the old release, or the deploy didn't land | The script already retried 10 × 15 s. The rollback ran: check the live site again, then investigate. |

## Proof state, 22 Dec 2026

- **Proven:** the staging path end to end, by hand and in the pipeline gate (archive → extract → serve → files,
  headers, rendered check; a missing page fails it), tag parsing and previous-tag selection, and the drill.
- **Not yet run:** the Hostinger API path (`--target prod`), because no token exists. The first prod tag proves it,
  with Gaurav watching.
