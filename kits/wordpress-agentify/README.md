# Agentify for WordPress

Make a WordPress site an [Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web) site: it publishes an
agent network that any other agent site can run in its visitor's browser, on that visitor's own AI key, after the
visitor agrees. Through its action bridge the site shares:

- **public reads** (search the site, list a collection such as events, upcoming first) with any agent site, and
- **consented writes** (an enquiry, a newsletter sign-up) with the calling sites it lists. A write opens a window on
  this site, where the visitor types their own details; the caller gets only a reference.

Optionally it also adds the runtime's chat assistant to the site's pages.

Apache License 2.0. The browser runtime it bundles is the agentic-web reference runtime (Apache 2.0), copied at the
pinned commit with a few declared fixes (`runtime-patches/patches.json`: provider errors and empty answers are shown,
not swallowed), each offered upstream.

## Build a plugin for a site

```bash
node build.mjs --config mysite.agentify.json --skill <agentic-web>/skills/agentify-website --out dist
# -> dist/agentify-<slug>-<version>.zip, then: wp plugin install dist/agentify-*.zip --activate
wp option update agentify_recipient you@example.org   # where shared writes are emailed (default: admin email)
wp agentify reindex
```

The build copies the plugin and the runtime, writes the site's network, manifest and public config, and runs the
reference skill's own network build and `--check`, so a bridge the runtime would refuse never ships.
`tests/fixtures/harbour.agentify.json` is a complete example config.

## The config

| Key | What it says |
|---|---|
| `site` | `name`, `org`, `slug`, `origin` |
| `network` | `name` (the last part of the network URL), `description`, `sections`, `sample_queries`, `cannot` |
| `index.pages` | page post types and path prefixes to leave out (cart, checkout, account) |
| `index.collections[]` | `name`, `label`, `post_type`, `fields` as templates, optional `where` and `suppress_query_filters` |
| `reads[]` | `name`, `kind` (`search` or `list`), `collections`, `upcoming`, `date_field`, `callers` (`["*"]` for public facts) |
| `writes[]` | `name`, `title`, `purpose`, `ask`, `fields` (what the window asks for), `callers` (exact origins, never `*`) |
| `test_tag` | calling origins whose writes are marked as tests in the email |
| `widget` | `true` to add the chat assistant to every page |

Field templates: `{title}`, `{url}`, `{date}`, `{excerpt}`, `{content}`, `{meta:key}`, `{meta_title:key}` (the title
of the post a meta value points to), `{tax:taxonomy}`. A `where` rule keeps a record only when a template `equals` or
`not_equals` a value.

## What it publishes

Under `wp-content/plugins/agentify/agent/`: `agent-manifest.json`, `<network>.network.json`, `links.json`, `runtime/`,
and `bridge/` (the action bridge page, `bridge-actions.js` and the write window). The network URL partners use is
`<site>/wp-content/plugins/agentify/agent/<network name>`. Check it from another origin with the reference skill:

```bash
node <agentic-web>/skills/agentify-website/scripts/check_partner.mjs <network URL> --origin https://caller.example
```

REST: `GET /?rest_route=/agentify/v1/index` (the public index the reads use) and
`POST /?rest_route=/agentify/v1/write/<name>` (only from the site's own write window: same origin, a listed caller,
consent, a honeypot, 5 per hour per IP and 50 per day; one email; nothing stored).

## Tests

`node --test tests/*.test.mjs` covers the shared reads and the build's network, manifest and public config.
