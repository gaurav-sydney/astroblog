# Linear pending

Issues that Linear can't take yet (the workspace is at its free plan limit), kept here so work isn't blocked.
Same format in every FRACTEDGE repo (see FRACTEDGE-platform LINEAR-PENDING.md for how to use it). When Linear has
room, each entry is filed there retroactively and gets its FE id on the `linear:` line; from then on Linear is the
record and the entry stays here as history. Ready, Done and Canceled are Gaurav's, set on main.

## P-AW-1: Agentic Software Directory: header menu, a page per watched project, experiment post template
- state: In Review
- linear: none
- team: FE
- project: AutomationWorker blog
- labels: Feature
- requester: Gaurav (owner)
- kind: client feature request
- related: FRACTEDGE-platform experiments/WATCHLIST.yaml (being added by the factory; not on any branch on 18 Dec 2026)
- spec: capabilities/content/agentic-directory/features/AW-DIR-001-agentic-software-directory.yaml
- filed: 2026-12-18

A public directory of the open-source agentic projects Gaurav is watching, so nobody has to remember the list: a
header menu item, "Agentic Software Directory", a directory page, and one page per project with what it is, why it
is watched, its status or verdict, its alternatives (comparison material for search) and the experiment posts that
tested it. Generated at build time from a committed snapshot of the factory's watchlist; only entries marked public,
and only their public fields, are copied, and the sync refuses client or employer names. Experiment posts follow a
template: what was tried, which tests passed or failed, the conclusion, the alternatives.

Waits on Gaurav: review and merge the PR; agree the watchlist shape with the factory; run the sync once the
watchlist exists; live deploy only on his yes (the site has no staging).
