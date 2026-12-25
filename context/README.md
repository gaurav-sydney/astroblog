# The aw lane's context pack

Everything a fresh Claude Code session needs to deliver, test and deploy Automation Worker (automationworker.io)
from this repo alone. Read the lane rules in [../CLAUDE.md](../CLAUDE.md) first, then this.

| File | Holds |
| --- | --- |
| [runbooks/DEPLOY.md](runbooks/DEPLOY.md) | The exact deploy, verify, rollback and drill steps for staging and prod, and what to do when a step fails |
| [environments.yaml](environments.yaml) | Targets (staging, prod), hosts, paths, what lives outside the web root, CI tiers, partner and newsletter bindings, known gaps |
| [secrets.md](secrets.md) | Every secret: its name, what uses it, where it lives and who sets it. Names only, never values. |
| [skills/aw-lane/SKILL.md](skills/aw-lane/SKILL.md) | The lane's rules and lessons, each with its source. It belongs at `.claude/skills/aw-lane/` so it loads as the `aw-lane` skill: see open item 6. |
| [requests/](requests/) | Factory requests this lane is waiting on, written out in full when Linear couldn't take them |

## Where things are

| Need | Look at |
| --- | --- |
| What CI runs, and why | `.github/workflows/ci.yml` (or `deploy/ci/ci.yml` while staged), `tests/README.md`, `deploy/delivery.json` `tiers` |
| What a deploy does | `.github/workflows/deploy.yml`, `deploy/deploy.mjs`, `deploy/verify_live.mjs`, `deploy/tags.mjs` |
| Change type → gates | `deploy/delivery.json` `change_types`, `tests/lib/plan.mjs` |
| The rules the pipeline must keep | `tests/gates/pipeline.test.mjs` (the pipeline gate): change it with the pipeline, test first |
| Read-only checks against live | `capabilities/experience/site-assistant/tests/live/README.md`, `deploy/verify_live.mjs --target prod` |

## Everything as code

- **In git:** the schema and config (`deploy/delivery.json`, `business.yaml`, `capabilities/**/capability.yaml`), the
  content (`src/content/posts/`), the test fixtures and seed data (`kits/wordpress-agentify/tests/fixtures/`, the n8n
  `*.fixture.json`, `capabilities/experience/site-assistant/tests/` stubs and scripted models), and the release (`dist/`).
- **Out of git:** real data (Brevo contacts, n8n executions), host-only config and keys (`~/fx-config/` on the host),
  hero counters (`~/fx-state/`), the deploy target file (`.hostinger/`), reports (`reports/`), the staging root
  (`.staging/`), and backups. This site has no database. Its release history is the deploy tags, and the host keeps none.

## Open items (22 Dec 2026)

1. **Newsletter gate:** it needs the factory's Brevo twin vendored, so the CI job `newsletter` is red until then. See
   [requests/factory-vendor-newsletter-twin.md](requests/factory-vendor-newsletter-twin.md).
2. **Workflows permission (FE-130):** if the push token lacks it, `ci.yml` and `deploy.yml` wait in `deploy/ci/`.
   Then `git mv deploy/ci/{ci,deploy}.yml .github/workflows/`, unchanged.
3. **Gaurav's settings:** the `production` environment's required reviewer and secrets, and the `main` ruleset
   (DEPLOY.md §2).
4. **No staging host:** staging is a stand-in root on the runner.
5. **`.claude/settings.json`** still hard-codes `/home/gauravsingh/fractedge` in its deny rules. Use `~/fractedge/**`
   and `git -C *fractedge …` forms; a session needs permission to edit that file.
6. **The skill's home:** `git mv context/skills/aw-lane .claude/skills/aw-lane` (this session couldn't write under `.claude/`).
