# Factory request (automation-worker): vendor the Brevo twin and the newsletter reference

**Status:** not filed in Linear. On 22 Dec 2026, `linear issue create --team FE` was refused because the workspace
was over its free issue limit. File it when Linear accepts issues, then put the issue id here.
**From:** branch `aw/ci-deploy-pack` (CI to the design, 22 Dec 2026). **For:** the main factory session.

The newsletter gate (`tests/gates/newsletter.test.mjs` → `capabilities/communications/newsletter/tests/test_n8n_workflows.py`)
imports from a FRACTEDGE-platform checkout:

- `factory/twins/brevo.py` and `factory/twins/http.py`
- `capabilities/communications/newsletter/integrations/n8n/` (`n8n_reference.py` and `vendors/brevo.py`). These pull in
  `f.newsletter.capabilities`, `f.newsletter.ports`, `vendors/google` and `vendors/sendfox`.

CI has no checkout. `tests/run.mjs --strict` turns the skip into a failure, so the `newsletter` job in `ci.yml` is red
until this request is done.

**Ask:** seed `vendor/` in this repo with what the test needs, pinned in `VENDOR.lock` (the source commit and a sha256
for each file), and say which path the test should import from. This repo is **public**, so the seed must be cleared
for publication: no internal hosts and no account labels. CLAUDE.md already points to `vendor/` and `VENDOR.lock`, but
neither exists (audit-astroblog-03).

**Done when:** in a clean clone with no `~/fractedge`, `node tests/run.mjs --gates newsletter --strict` passes. The
aw lane then drops the `FRACTEDGE_PLATFORM` lookup and makes the `newsletter` CI job a required check.
