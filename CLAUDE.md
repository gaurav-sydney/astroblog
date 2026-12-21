# Delivery repo: lane rules (Gaurav, 4 Dec 2026)

**Before any work:** read `workstreams/automationworker.md` in the FRACTEDGE-Brain repo first, then the issue it links. Rules stay in this file; current state lives in that workstream file.

This repo is **delivery work for Automationworker only** (the automation-worker business bundle, live on automationworker.io). It is PUBLIC: never commit internal hosts, emails or account labels. It is worked by parallel Claude
Code sessions (claude-squad `cs`), each on its own branch and worktree.

- **Stay in this repo.** Never edit, commit to or push `~/fractedge` (FRACTEDGE-platform). The main Claude Code session
  on the VPS is the sole worker on the factory platform.
- **Use the factory, don't change it.** Run the `factory` CLI and the pinned libs under `vendor/` (see `VENDOR.lock`).
  Never hand-edit `vendor/`; a re-seed replaces it.
- **Need a factory change?** Open a Linear issue for the main session and stop that part of the work:
  `linear issue create --team FE --title "factory request (<business>): <what>" --description "<why, from which branch>"`
- **Never touch another business's repo.** Cross-business work (for example WPSC publishing to WPCG) goes through the
  target's published capability contract, not its files.
- **One story per session, one branch per story.** Keep sessions on separate files so merges don't conflict.
- **Secrets:** names only in files; values come from CI secrets or hidden prompts. Never commit a value.
- **Live sites:** staging first. Never change live WPCG or live automationworker.io without Gaurav's go-ahead.
- **The agentic hero is frozen (Gaurav, 7 Dec 2026).** The Open Agentic Web feature (FE-182: the generative hero,
  the site-assistant and the hero API) is complete and is one feature among many. Regular blog work — publishing,
  SEO, the reading experience, cross-linking — must never change it: no edits to `src/components/hero/`,
  `src/lib/hero/`, `src/styles/hero.css`, `public/api/hero.php` or the `site-assistant` capability, and the
  `hero_acceptance` and chat gates stay green. If a blog change would touch the hero, stop and raise it.
