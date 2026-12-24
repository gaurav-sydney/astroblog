# AutomationWorker acceptance tests

The lean set that shows the running site works, plus the Agentic Web Challenge's own conformance checks. The
build-time gates stay in `tests/run.mjs`; these tests run against the site as served (live, or `dist/` served
locally). The factory's acceptance kit (FRACTEDGE-platform `capabilities/engineering/acceptance-kit`) runs them and
adds the shared layers this site is built from: base, the Astro stack, the publication domain and the agentic-web
and newsletter packs. This folder holds only the composition (`suite.yaml`) and AutomationWorker's own features.

- `features/challenge.feature` runs the challenge's `conformance/check_site.mjs` as the challenge ships it, from
  `AGENTIC_WEB_DIR` (default `~/src/agentic-web`): the file check, and the page check with the site assistant. Both
  run on live only. The checker only reads and blocks the subscribe action.
- `features/partners.feature` checks that both partner sites' agent manifests can be read (AW-CFG-001).
- `features/feed-and-sitemap.feature` checks the sitemap and the feed (AC-M2).

Run on the VPS, from the platform checkout (installs nothing in this repo):

```bash
source ~/.config/fractedge/browser.env
node ~/fractedge/capabilities/engineering/acceptance-kit/run.mjs \
  --suite ~/src/astroblog/tests/acceptance/suite.yaml --target live --tier lean
```

Use `--target local` with `dist/` served on port 4321, and `--dry-run` to check the suite without opening the
site. Each run writes `reports/<target>/<tier>.json` and `.md`; commit the live report as the baseline.
