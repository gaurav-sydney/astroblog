# M4 retrospective linking map

How the existing posts cross-link — external platforms/repos (`references`) and sibling posts (`related`). Apply as
frontmatter (M4 C7). Internal sibling links are post slugs; external links are the canonical URLs below. Don't invent
a URL — the two marked **(confirm)** are Gaurav's to fill/confirm before publishing.

## External reference registry (canonical URLs)

| Entity | Link |
| --- | --- |
| Anthropic | https://www.anthropic.com |
| Claude Code | https://www.anthropic.com/claude-code |
| MCP (Model Context Protocol) | https://modelcontextprotocol.io · repo https://github.com/modelcontextprotocol |
| OpenUI (thesys) | https://github.com/thesysdev/openui · site https://www.openui.com — corrected 7 Dec 2026 at build: the hero's packages (`@openuidev/*`) declare this repository; `wandb/openui` is a different project |
| Astro | https://astro.build |
| Hugo | https://gohugo.io |
| Brevo | https://www.brevo.com |
| n8n | https://n8n.io · repo https://github.com/n8n-io/n8n |
| Windmill | https://www.windmill.dev · repo https://github.com/windmill-labs/windmill |
| WordPress | https://wordpress.org |
| Hostinger | https://www.hostinger.com |
| Open Agentic Web Challenge (Cognizant) | https://cognizant-agenticweb.devpost.com · spec https://github.com/cognizant-ai-labs/agentic-web |
| This blog's source | https://github.com/gaurav-sydney/astroblog |
| WordPress agentification kit | **(confirm)** — the public repo for the WP agentic-web plugin. Not applied in M4 until confirmed (candidate: `kits/wordpress-agentify/` in this repo, on `claude/blog-launch`) |

## Per-post map

Slugs are the post filenames (without `.md`). `references` is a list of `{label, url}`; `related` is a list of slugs.

| Post (issue) | references | related |
| --- | --- | --- |
| `the-agentic-web` (#1) | WordPress; Open Agentic Web Challenge | `what-mcp-is`, `agentifying-this-blog`, `how-i-agentified-two-community-websites` |
| `why-astro-for-this-blog` (#2) | Astro; Hugo | `agentifying-this-blog`, `one-home-per-function` |
| `brevo-newsletter-adopt-before-build` (#3) | Brevo | `digital-twins-for-integrations`, `who-owns-the-process` |
| `who-owns-the-process` (#4) | n8n; Windmill | `digital-twins-for-integrations`, `what-mcp-is`, `one-home-per-function` |
| `what-mcp-is` (#5) | MCP (site + repo) | `the-agentic-web`, `who-owns-the-process` |
| `agentifying-this-blog` (#6) | Open Agentic Web Challenge; OpenUI; Astro | `the-agentic-web`, `how-i-agentified-two-community-websites`, `why-astro-for-this-blog` |
| `one-home-per-function` (#7) | — (internal only) | `claude-code-as-vps-executor`, `who-owns-the-process` |
| `claude-code-as-vps-executor` (#8) | Claude Code; Anthropic; this blog's source | `one-home-per-function`, `digital-twins-for-integrations` |
| `digital-twins-for-integrations` (#9) | Brevo; n8n | `brevo-newsletter-adopt-before-build`, `who-owns-the-process`, `claude-code-as-vps-executor` |
| `how-i-agentified-two-community-websites` (#10) | Open Agentic Web Challenge (+ spec repo); WordPress; OpenUI; WP agentification kit **(confirm)** | `the-agentic-web`, `agentifying-this-blog` |

Notes:
- "Ant" in draft shorthand = **Anthropic**; "OpenUI" = the thesys OpenUI project above (the `@openuidev` packages the FE-182 hero is built on).
- `related` here is the curated set; where it is empty the M4 shared-tag fallback (C2) fills it. Curated entries override the fallback.
- Inline mentions in the body (e.g. the first time a post names Astro, MCP, n8n/Windmill, Brevo, OpenUI) should also become inline links to the same URLs — the References block is the summary, not the only link.

## Article elaboration (separate content pass, Gaurav's voice)

"Elaborate the articles and work on SEO retrospectively" is a content pass, not template work. Keep it out of the
build milestone so a template change never waits on copywriting. For each post: one clear target intent, an inline
link on first mention of each named tool, and any thin section expanded. Do this in Gaurav's voice (byline is his);
he reviews or writes these rather than the executor rewriting his prose. The structural M4 build does not depend on it.
