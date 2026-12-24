# Linear pending

Issues that Linear can't take yet (the workspace is at its free plan limit), kept here so work isn't blocked.
Same format in every FRACTEDGE repo. When Linear has room, each entry is filed there retroactively and gets its
FE id on the `linear:` line; from then on Linear is the record and the entry stays here as history.

This file is the one tracker for AutomationWorker (automationworker.io) work (Gaurav, 18 Dec 2026: "for every
delivery work, automation worker gets its own"). Factory work stays in FRACTEDGE-platform's LINEAR-PENDING.md;
AutomationWorker-only items filed there move here and keep their old id on the `related:` line.

How to use it:

- **Add an issue:** a new `## P-<KEY>-<n>: <title>` heading (KEY is the repo's short name, n counts up and is
  never reused), the fields below, a blank line, then the description as you'd write it in Linear.
- **Fields:** `state` (Backlog, Todo, Ready, In Progress, In Review, Blocked, Done, Canceled), `linear` (`none`
  until filed), `team`, `project`, `labels`, `requester`, `kind`, `related`, `spec`, `filed` (date).
- **Ready is Gaurav's.** The pickup only reads this file on `origin/main`, so an entry is Ready once Gaurav has
  merged it as Ready. Sessions never set Ready or Done. Done and Canceled are set here on main too.
- **While a session runs** on a Ready entry, In Progress, In Review and Blocked live on the VPS
  (`~/pickup/pending-state.json`) and notes in `~/pickup/notes/<id>.md`; `factory-linear show|note|move <id>`
  works for P- ids as for FE ids. The session also writes its hand-over state on its own branch's copy of the
  entry, so the PR carries it to main.
- **Filing in Linear later:** create the issue with the same text, put its FE id on the `linear:` line and
  commit. The pickup then leaves the entry to Linear.

## P-AW-1: Agentic Software Directory: header menu, a page per watched project, experiment post template
- state: In Review
- linear: none
- team: FE
- project: automationworker.io blog
- labels: Feature
- requester: Gaurav (owner)
- kind: client feature request
- related: FRACTEDGE-platform P-FE-15 (PR 183: the tech radar becomes the watchlist, with a public directory export)
- spec: capabilities/content/agentic-directory/features/AW-DIR-001-agentic-software-directory.yaml
- filed: 2026-12-18

A public directory of the open-source agentic projects Gaurav is watching, so nobody has to remember the list: a
header menu item, "Agentic Software Directory", a directory page, and one page per project with what it is, why it
is watched, its status or verdict, its alternatives (comparison material for search) and the experiment posts that
tested it. Generated at build time from a committed snapshot of the factory's watchlist; only entries marked public,
and only their public fields, are copied, and the sync refuses client or employer names. Experiment posts follow a
template: what was tried, which tests passed or failed, the conclusion, the alternatives.

Waits on Gaurav: review and merge the PR; live deploy only on his yes (the site has no staging). The page and chat
gates need a run on the VPS browser.

Note 2026-12-18: the factory chose the tech radar as the watchlist (platform PR 183, P-FE-15), and its
`check_radar.py --export` writes a YAML list in its own shape (`why`, `licence`, derived `status` of watching,
testing, works, failed, adopted or dropped, experiment objects). The PR's sync reads the shape it proposed
(`WATCHLIST.shape.yaml`). Next step, once Gaurav agrees: read the radar export instead, keeping the public-only and
private-term checks. Nothing reaches the site until a separate PR after the submission baseline tag.

## P-AW-2: Partner sites as configuration: target live (default) or staging
- state: In Review
- linear: none
- team: FE
- project: automationworker.io blog
- labels: Feature
- requester: Gaurav (owner)
- kind: client feature request (configuration)
- related: PR 7 (merged 18 Dec, commit 47aa1e9); P-AW-3
- spec: capabilities/experience/site-assistant/features/AW-CFG-001-partner-target.yaml
- filed: 2026-12-18

The assistant's two partner sites, WPCG and WPSC, are one value in `partner-targets.yaml`: `live` (the default,
since their chatbots and agentic features are now on the live sites) or `staging`. The build writes the chosen URLs
into the assistant, the partner list, the agent manifest and the agent network.

Merged by Gaurav in PR 7 and live on automationworker.io since 18 Dec (backup taken first; live files match main,
1,719 files; the challenge file check passes all 22 rules). Done is Gaurav's to set on main. The partner sites need
to stay up and unchanged through judging (11 to 18 Jan 2027).

## P-AW-3: Tag the challenge submission baseline on main and keep a rollback runbook
- state: Blocked
- linear: none
- team: FE
- project: automationworker.io blog
- labels: Improvement
- requester: Gaurav (owner), 18 Dec 2026, fractedge-factory channel
- kind: canonical structure (release safety)
- related: P-AW-2; P-AW-1
- spec: docs/runbooks/ROLLBACK-SUBMISSION.md
- filed: 2026-12-18

Gaurav: "keep rollback handy - as I don't want to jeopardise my agentic submission ... this version need to be
tagged in main before we add anything". The annotated tag `submission-baseline-2026-12-18` on 47aa1e9 (the PR 7
merge, the version that passed every submission check) records the check results. The runbook names two ways back:
redeploy the tag's `dist/`, or restore the live backup taken before that release.

Blocked: the tag exists in the cloud workspace, which may not push tags to GitHub. The push needs one command on the
VPS. The runbook rides on the directory branch, so it reaches main with P-AW-1; nothing else merges to main before
the tag is pushed.

## P-AW-4: Keyless fallback: answers from the site for a visitor with no model key
- state: Backlog
- linear: none
- team: FE
- project: automationworker.io blog
- labels: Feature
- requester: Gaurav (owner)
- kind: owner feature request
- related: FRACTEDGE-platform P-FE-6 (moving here); P-FE-4 (shared acceptance kit); P-AW-7; challenge conformance run of 18 Dec
- spec: none yet (journey, wireframe and mock data come first)
- filed: 2026-12-18

The challenge file check of 18 Dec passed every rule, but the agent manifest offers no way to answer without the
visitor's own key (no publisher-funded or site-answering mode). The plan Gaurav approved on 18 Dec builds it the
WPCG and WPSC way: an indexed answer from the site's own posts serves a visitor with no key, and the manifest
advertises it. First feature built journey-first: journey, wireframe and mock data, then failing tagged tests, then
the server piece. Not started. It touches the site assistant, which is frozen, so it starts only when Gaurav sets it
Ready.

## P-AW-5: Journal librarian: bolded post links in the chat can't be clicked
- state: Backlog
- linear: none
- team: FE
- project: automationworker.io blog
- labels: Bug
- requester: Claude, review of PR 5 (11 Dec 2026); offered to Gaurav, no answer yet
- kind: refactor/refinement
- related: PR 5 (journal librarian, merged 11 Dec); P-AW-6
- spec: none yet
- filed: 2026-12-18

When the journal librarian answers with post links in bold, the chat shows them as bold text that can't be clicked.
A small fix, but it is in the site assistant, which is frozen (CLAUDE.md, 7 Dec), so it starts only on Gaurav's go,
with the hero acceptance and chat gates kept green.

## P-AW-6: Journal librarian can reach the newsletter sign-up
- state: Backlog
- linear: none
- team: FE
- project: automationworker.io blog
- labels: Bug
- requester: Claude, review of PR 5 (11 Dec 2026); offered to Gaurav, no answer yet
- kind: refactor/refinement
- related: PR 5; P-AW-5
- spec: capabilities/experience/site-assistant/features/FE-122-site-assistant.yaml
- filed: 2026-12-18

The librarian is told never to subscribe anyone, but only in its instructions: nothing in the network stops it, and
the visitor's confirmation dialog still shows if it tries. The fix takes the sign-up out of what the librarian can
reach. Frozen area, so it starts only on Gaurav's go.

## P-AW-7: Criterion ids, provenance and journeys on the feature files, plus an acceptance gate
- state: Backlog
- linear: none
- team: FE
- project: automationworker.io blog
- labels: Improvement
- requester: Gaurav (owner)
- kind: refactor/refinement
- related: FRACTEDGE-platform P-FE-5 (moving here); P-FE-4
- spec: feature files BLOG-001, FE-128, FE-129-M2, FE-122, AW-CFG-001
- filed: 2026-12-18

Step 4 of the journey-first, test-first plan. Give every acceptance item in the repo's feature files an id, a test
tag and targets, and add requested_by, kind and journey. Write the missing feature files for the hero hub, the
journal librarian and the editorial redesign, which shipped without one. Add an `acceptance` gate to tests/run.mjs
that runs the tagged tests through the shared kit (P-FE-4). AW-DIR-001 already follows this shape.

## P-AW-8: Move the staged delivery workflow into .github/workflows
- state: Backlog
- linear: none
- team: FE
- project: automationworker.io blog
- labels: Improvement
- requester: Gaurav (owner)
- kind: canonical structure
- related: FRACTEDGE-platform P-FE-7 (moving here); FE-130; P-FE-4
- spec: deploy/ci/deliver.yml
- filed: 2026-12-18

Step 6 of the plan. Turn on the staged deliver.yml so the browser checks also run in GitHub Actions, the second
place after the VPS, and PRs get checks. No automatic live deploy: the live sync stays Gaurav's.
