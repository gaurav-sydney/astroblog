# Secrets: names, users, and where they live

**Values never go in this repo.** It is public, and the hygiene gate fails any tracked file that holds a key, a
token, a hosting account id or a personal email. Secrets come from CI secrets, from files outside the web root, or
from hidden prompts (`read -rsp`). The pipeline gate checks that this file names every secret the workflows use.

| Name | What it is | Used by | Where it lives | Set or rotated by |
| --- | --- | --- | --- | --- |
| `HOSTINGER_API_TOKEN` | Hostinger API token | `deploy/deploy.mjs --target prod` (`deploy.yml` deploy job) | GitHub → astroblog → Settings → Environments → `production` → Environment secrets (or a repository secret). Created in hPanel → Account → API. | Gaurav |
| `HOSTINGER_USERNAME` | The hosting account id of automationworker.io (the `u…` id). Kept secret so it never shows in a log of this public repo. | `deploy/deploy.mjs --target prod` | Same as `HOSTINGER_API_TOKEN` | Gaurav |
| `FACTORY_BOT_TOKEN` | A GitHub token that reads the private factory repo and merges here | `factory-gate.yml` (runs the gate), `public-check.yml` (reads the check's rules) | GitHub repository secret, set once by the factory's `ci-merge-setup.sh`. A pull request from a fork gets no secrets. | Gaurav |
| `GITHUB_TOKEN` | The workflow's own token (contents: read) | `deploy.yml` plan job: reads the `production` environment's reviewers | Provided by GitHub Actions | GitHub |
| `aw-anthropic.key` | The site's Anthropic key for the capped hero engine | `public/api/hero.php` (frozen, FE-182) | On the host, `~/fx-config/aw-anthropic.key`, mode 600, outside `public_html`. Never deployed. | Gaurav |
| `aw-hero.json` | The hero engine's config. Not secret, but host-only: switch, end date, model, caps, allowed origins. | `public/api/hero.php` | On the host, `~/fx-config/aw-hero.json` | Gaurav |
| Brevo account (n8n credential `sendInBlueApi`) | Brevo API key | The two newsletter n8n workflows | n8n's credential store (referenced by name and id in the workflow JSON, never the value) | Gaurav |
| n8n header-auth credential for `Capability call` | Shared header secret for the capability webhook | The n8n workflows' `Capability call` webhook | n8n's credential store. **Not created yet** (see the n8n `DEPLOYED.md`). | Gaurav |
| Push token for Claude Code sessions | A fine-grained GitHub PAT for gaurav-sydney/astroblog | `git push` and `gh` in this lane | The session's environment (`GH_TOKEN`). Needs **Workflows: read and write** to push `.github/workflows/` (FE-130). | Gaurav |
| `PUBLIC_BREVO_FORM_ACTION` | **Not a secret:** the live subscribe form's action URL | `deploy/build.mjs` (build value) | `deploy/delivery.json` `build.env`. The environment can override it. Listed here because `.env.example` names it. | Lane |
| `AW_KEY_FILE` | **A path, not a value:** a file holding an Anthropic key for the hero test | `capabilities/experience/site-assistant/tests/live/hero_acceptance.cjs` (live, read-only) | The operator's machine, mode 600 | Operator |
| `FX_TEST_EMAIL` | A test inbox address for the live hero test | `hero_acceptance.cjs` | A hidden prompt or the operator's shell, never a file here | Operator |
| `CHAT_KEY` | A provider key for the chat check. Any string works with the mock provider; never pass a real key. | `tests/live/chat_check.mjs` | The operator's shell | Operator |

## Rules

- Enter a value at a hidden prompt, for example `read -rsp "Hostinger token: " HOSTINGER_API_TOKEN; export HOSTINGER_API_TOKEN`.
- Never paste a value into a chat, a PR, an issue or a commit message.
- If a value lands in git, rotate it first, then remove it. History is public.
- `.hostinger/` (a local deploy-target file naming the account) is gitignored, and the hygiene gate checks that it stays untracked.
