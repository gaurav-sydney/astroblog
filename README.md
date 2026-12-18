# AutomationWorker (automationworker.io)

*From Manual Work to Autonomous Work.*

Gaurav's own publication, and everything that runs it: the journal, its generative hero, its chat assistant, its
newsletter binding, and the reusable **WordPress agentification kit** (`kits/wordpress-agentify/`) built for the
Agentic Web challenge.
This repo uses the FRACTEDGE-platform delivery layout. Its root is `delivery/automation-worker/`: `business.yaml`
names the domains, each domain lists its capabilities, and each capability is a bundle
(`capabilities/<domain>/<capability>/`) with its manifest, features, integrations, tests and evidence. The Astro app
stays at the root, because Astro needs `src/` and `public/` there; bundles point to its files.

## For Open Agentic Web challenge judges

**Live site:** https://automationworker.io. The home-page hero answers without a key. For the agent network, press
**Chat** in the header and connect a provider under ⚙ (Connect with Otari or OpenRouter, or paste your own key).

AutomationWorker is a static Astro journal that publishes an agent network any browser can run. Its assistant
answers from the journal's own posts, and, after the reader agrees on a consent card, asks the agents of two
community WordPress sites (Wentworth Point Community Group and Wentworth Point Sports Club) for their public facts.
Those two sites were agentified with the reusable kit in this repo, `kits/wordpress-agentify/`. No server runs
the network: it runs in the reader's browser on the reader's own key, with hosted Otari as the default router.

| Spec requirement | Evidence |
| --- | --- |
| Public conforming network file | [`/automation_worker_assistant.network.json`](https://automationworker.io/automation_worker_assistant.network.json), built from `public/automation_worker_assistant.hocon` |
| Manifest and discovery | [`/agent-manifest.json`](https://automationworker.io/agent-manifest.json), [`/agent-mcp.json`](https://automationworker.io/agent-mcp.json), [`/links.json`](https://automationworker.io/links.json), [`/.well-known/nsdeploy.json`](https://automationworker.io/.well-known/nsdeploy.json) |
| Browser runtime | [`/runtime/`](https://automationworker.io/runtime/index.js): the agentic-web reference runtime with the kit's declared patches (`kits/wordpress-agentify/runtime-patches/patches.json`) |
| Interaction interface and key settings | The **Chat** drawer, with ⚙ settings for provider, model and key; the key stays in the browser |
| Two-agent network, internal call | `automation_worker_guide` (front agent) hands journal questions to `journal_librarian` |
| Grounded capabilities | `website_list_posts`, `website_search_posts`, `website_read_post` over the published posts (`public/site-actions.js`, `public/page.js`) |
| Calling other agentic websites | The WPCG and WPSC networks, called only after a consent card; `peer_policy` is `closed` with exactly those two origins in `allowed_peers` |
| Being called by other agentic websites | `public/bridge/` shares the three journal reads with any caller; the newsletter sign-up is never shared |
| Consented writes | `website_subscribe` asks the reader in a browser dialog first; partner sign-ups and enquiries open the partner's own window, where the reader types their details |

The generative hero on the home page is an extension beyond the spec, in the spirit of its CRUSE generative-interface
extension: it composes the answer page with OpenUI and can fall back to the site's capped engine. The spec path is
the Chat.

**How to verify**

1. In the Chat, ask "What has the journal written about what an agent needs from a website?": the guide asks
   `journal_librarian`, which searches and reads the posts and links them.
2. Ask "What's on at the community group?": a consent card names the partner site before anything is sent.
3. Check another site can call this one:
   `node <agentic-web>/skills/agentify-website/scripts/check_partner.mjs https://automationworker.io/automation_worker_assistant`
4. Run the repo's own checks: `npm ci && npm run build && node tests/run.mjs`. The contract tests run the network
   through the real runtime with a scripted model
   (`capabilities/experience/site-assistant/tests/agentified.test.mjs`).

## Map

| Path | What it holds | State |
| --- | --- | --- |
| `business.yaml` | The business manifest (domains: communications, content, experience) | |
| `capabilities/content/blog/` | The blog product: launch and posts features, Hostinger integration, live evidence | Live |
| `capabilities/experience/site-assistant/` | The two assistant surfaces (FE-122, FE-182): the generative hero and the chat, `assistant.yaml` (engines, caps), contract tests, live acceptance (`tests/live/hero_acceptance.cjs`), evidence | Live |
| `kits/wordpress-agentify/` | The reusable kit: a WordPress plugin that publishes a site's agent network with public reads and consented writes, the runtime build and its declared patches ([kits/wordpress-agentify/README.md](kits/wordpress-agentify/README.md)) | Running on the two partner staging sites |
| `capabilities/content/agentic-directory/` | The Agentic Software Directory (AW-DIR-001): the watched open-source projects from the factory's experiments watchlist, synced into `src/data/agentic-directory.json` by `scripts/watchlist-sync.mjs`; the experiment post template (`scripts/new-experiment-post.mjs <id>`); the `directory` gate | Built, unmerged; empty until the watchlist exists |
| `capabilities/experience/seo/` | Search and share metadata (FE-129 M2): sitemap, RSS, robots.txt, JSON-LD, Open Graph and Twitter cards, the share card, the `seo` gate | Built; live with the first deploy after go-live |
| `capabilities/communications/newsletter/` | The newsletter binding (DP-033): the live Brevo form, and the n8n subscribe and broadcast workflows with contracts, fixtures and tests | Form live; n8n deployed inactive |
| `docs/` | The runbook, the launch handoff, DP-033 and the end-to-end review ([docs/README.md](docs/README.md)) | |
| `src/`, `public/` | The Astro site and the assistant files it serves | |
| `dist/` | **The release artifact**, committed. It's what is live, and what a rollback redeploys. The `dist` gate keeps it equal to the source. | Equals live |
| `tests/` | Verification: `node tests/run.mjs` picks gates by change type (content, brand, feature, newsletter, pipeline) ([tests/README.md](tests/README.md)) | |
| `deploy/` | Delivery config, the Hostinger API deploy, live verification, rollback ([deploy/README.md](deploy/README.md)) | API deploy awaits a token |
| `.github/workflows/deliver.yml` (staged at `deploy/ci/deliver.yml` until FE-130's Workflows permission) | CD: verify PRs; on `main` verify, deploy, verify live, auto-rollback ([go-live runbook](docs/runbooks/CI-CD-GO-LIVE.md)) | Deploys only after go-live (`AUTO_DEPLOY`) and with the secrets set |

Factory code (the newsletter capability, the Brevo adapter and twin, the Windmill flows) stays in FRACTEDGE-platform.
`capabilities/communications/newsletter/tests/` runs against a checkout of it:
`FRACTEDGE_PLATFORM=~/fractedge pytest capabilities/communications/newsletter/tests`.

## Delivering a change

1. Branch, change the source, then `npm run build` and commit `dist/` with it.
2. `node tests/run.mjs --changed origin/main` locally. CI runs the same on the PR into `main`.
3. Review the PR's screenshots artifact, then merge. The pipeline deploys, verifies live and rolls back on failure.

## Site

Astro static site, with one React island (the generative hero). Brand: the approved Concept 4 kit
(`public/branding/`: logos, favicons, share card). Teal `#0D9488`, navy `#1E293B`, amber `#F59E0B`, charcoal
`#111827`; Inter (Source Sans 3 as the alternate) and IBM Plex Mono. Tokens live in `src/styles/global.css` and
`capabilities/content/blog/design/brand.json`; the `brand` gate keeps them equal.

The reading pages (posts, `/archive/`, `/tags/`, each tag) are laid out after
[AstroPaper](https://github.com/satnaing/astro-paper) (MIT, Sat Naing), ported to plain CSS on the brand tokens in
`src/styles/reading.css`: one reading column, breadcrumb, previous/next, related posts, archives by year and month,
`#tag` chips, a reading progress bar, heading links and code copy. The home page and its generative hero are not
restyled.

    npm ci
    npm run build      # → dist/ (public build values come from deploy/delivery.json)

- Posts: `src/content/posts/*.md` (frontmatter: title, excerpt, date, issue, tags, draft; an experiment post adds
  `tools: [<watchlist id>]`, and `node scripts/new-experiment-post.mjs <id>` starts one as a draft).
- Subscribe: Brevo's native form (double opt-in, list 2, redirect `/subscribed`), posted as plain HTML so it works
  with no script. Without `PUBLIC_BREVO_FORM_ACTION` (set in `deploy/delivery.json`) the form falls back to a mailto link.
- Deploy: [`docs/runbooks/AGENTIFY-STATIC-SITE.md`](docs/runbooks/AGENTIFY-STATIC-SITE.md) (zip `dist/`, including `.htaccess`, upload, deploy, purge, check live).
- Broadcast-on-publish (DP-033) is not wired yet and stays off until enabled.

## Two surfaces: the generative hero and the chat (FE-182)

They are separate, and neither opens the other.

**The generative hero** (`src/components/hero/GenerativeHero.tsx`, `src/lib/hero/`) is the home page's first screen.
A question composes the answer page itself, streamed as [OpenUI](https://github.com/thesysdev/openui) Lang and rendered
with `@openuidev/react-lang` and the intelligent-ui component library (versions pinned exactly; the `factory` gate
checks them). The model gathers facts with tools before it writes:

- `journal_search`, `journal_read`: the journal's own posts;
- `community_group`, `sports_club`: the two partner sites (Wentworth Point Community Group and Wentworth Point Sports
  Club, on staging), read through their agentic-web bridges after the reader allows contact with each site;
- `partner_action`: a write the reader asked for (a newsletter sign-up, an enquiry). It opens the partner's own window,
  where the reader types their details; the hero gets back only a reference. Every challenge write is tagged
  `TEST via AW agent`;
- `journal_signup`: the journal's own newsletter form.

Follow-up buttons and forms on a composed page ask the next question. **Stop** ends a turn at any point.

Engines, in order, each falling back to the next:

1. **The reader's own key**, from the assistant's ⚙ settings, sent straight to their provider from the browser.
2. **The site's capped engine**, `public/api/hero.php`. Its config and key live on the host, outside the web root and
   never in this repo: `~/fx-config/aw-hero.json` (switch, end date, model, token and request caps, allowed origins)
   and `~/fx-config/aw-anthropic.key`. Counters only, no reader data, in `~/fx-state/aw-hero/`. It is on for the
   challenge testing window; set `"enabled": false` to switch it off.
3. **Rules**: OpenUI pages composed from the same tools, with no model.

The model's instructions are generated: `node scripts/hero-prompt.mjs` writes `public/aw/openui-prompt.txt` from the
component library and the site's rules (the build runs it; `--check` reports drift).

**The chat** is the agentic-web runtime's drawer, opened only by the header's **Chat** button. It is built from the
FRACTEDGE agent assistant factory (`capabilities/experience/site-assistant/assistant.yaml`) and runs on the reader's
own key, with the journal tools (`website_list_posts`, `website_read_post`, `website_search_posts`,
`website_subscribe`) and the same two partner networks. Its front agent, `automation_worker_guide`, hands journal
questions to an internal specialist, `journal_librarian`.

- Network: `https://automationworker.io/automation_worker_assistant` (source `public/automation_worker_assistant.hocon`,
  manifest `public/agent-manifest.json`; regenerate, never hand-edit, the `.network.json`).
- Partners: `public/aw/partners.json`, kept in sync by `scripts/agent-sync.mjs`.
- Callers: other agent sites that run this network get the journal reads through `public/bridge/bridge-actions.js`,
  which `public/bridge/agent-manifest.json` names. The skill's `build_network.mjs` rewrites that manifest without the
  module, so after regenerating, copy back only the `.network.json` (the contract gate checks the bridge).
- `public/runtime/` is the agentic-web reference runtime with the kit's declared patches applied
  (`kits/wordpress-agentify/runtime-patches/patches.json`): provider errors inside a stream are shown, empty answers say
  so, and each surface shows its own partner window prompt. They are offered upstream; drop each once upstream has it.

Test the hero in a real browser (no key, the reader's key, writes; the key file is read, never printed):

    AW_KEY_FILE=<key file> FX_TEST_EMAIL=<test inbox> CHROME_LIBS=<dir> \
      node capabilities/experience/site-assistant/tests/live/hero_acceptance.cjs <site url> <out dir> [--writes]

A reply from the model that is not a drawable page (prose, or nothing) gets one corrective round, then falls back to
the next engine, so the hero never shows a blank page. `hero_recovery.cjs` proves that with a scripted provider (no key,
no network):

    CHROME_LIBS=<dir> node capabilities/experience/site-assistant/tests/live/hero_recovery.cjs <site url>

## Deploying over SSH (until the API deploy is set up)

- Sync with `rsync -a --checksum --delete --filter='P /_astro/**'`. Release files all carry the same 1980 date, so a
  size-and-date check skips changed files of the same size. Keep old `_astro/` assets: the CDN may still serve cached
  HTML that references them.
- Treat any difference `deploy/verify_live.mjs` reports as a failed deploy.
- The partner staging sites rate-limit writes per visitor per hour; space out live write tests.
