# Linear pending

Issues that Linear can't take yet (the workspace is at its free plan limit), kept here so work isn't blocked.
Same format as FRACTEDGE-platform's LINEAR-PENDING.md: a `## P-AW-<n>: <title>` heading (n counts up and is never
reused), the fields, a blank line, then the description. When Linear has room each entry is filed there and gets
its id on the `linear:` line. Ready and Done are Gaurav's to set, on main.

## P-AW-1: Lean acceptance tests and the challenge's conformance checks, run on the shared VPS browser
- state: In Review
- linear: none
- team: FE
- project: WPSC agentic web assistant
- labels: Feature
- requester: Gaurav (owner)
- kind: canonical structure
- related: P-FE-16 and P-FE-4 (FRACTEDGE-platform, the acceptance kit); FE-153 (the shared VPS browser); AW-CFG-001; FE-122
- spec: docs/specs/automation-worker/blog-hardening/L1.md (AC-M2); tests/acceptance/README.md
- filed: 2026-12-18

Gaurav asked on 18 Dec for a lean set of end-to-end tests in each delivery that shows the site is working, run on
the shared Playwright server, with the challenge repository's own checks as AutomationWorker's verification.
`tests/acceptance/` composes the kit's base, Astro, publication, agentic-web and newsletter layers with four
AutomationWorker scenarios: the challenge's file check and page check (run from the challenge's own checker),
both partner manifests (AW-CFG-001), and the sitemap and feed (AC-M2). 12 scenarios in the lean tier, all
read-only. The build-time gates in tests/run.mjs are unchanged. The submission baseline on main is not touched.

Done when a lean run on live from the VPS browser server is green, or each red result is either fixed or filed,
and that report is committed under tests/acceptance/reports/live/.

First live run (Gaurav, VPS, 20 Dec): 9 of 12 passed. AW-CFG-001 failed because the test read each partner's
manifest under its network name; agentify publishes one manifest per site at
`/wp-content/plugins/agentify/agent/agent-manifest.json`, which is where the assistant's runtime looks. The test now
checks each network URL from partner-targets.yaml the way the runtime resolves it (kit 0.1.1). AWC-S1-FILES and
AWC-S1-PAGE did not run because the challenge checkout was not at `~/src/agentic-web` on the VPS yet.
