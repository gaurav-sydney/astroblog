---
title: "How I agentified two community websites"
excerpt: "A community group and a sports club, both on WordPress. One reusable kit made their public facts askable by any agent site, with consent before contact. This journal is the hub: ask it, and the page composes itself."
date: 2026-12-06
issue: 10
tags: [agentic-web, wordpress, experiments]
related: [the-agentic-web, agentifying-this-blog]
references:
  - label: "Open Agentic Web Challenge (Cognizant)"
    url: "https://cognizant-agenticweb.devpost.com"
  - label: "Open Agentic Web specification and runtime"
    url: "https://github.com/cognizant-ai-labs/agentic-web"
  - label: "WordPress"
    url: "https://wordpress.org"
  - label: "OpenUI"
    url: "https://github.com/thesysdev/openui"
---

Most "agentic web" demos are a chatbot on one site. The Open Agentic Web asks for something different: sites that
publish an agent network any other site can run, in the visitor's browser, on the visitor's key, after the visitor
agrees. I wanted to see how far that goes with real, small organisations: a community group and a sports club in the
same suburb, both volunteer-run, both on WordPress.

This post is the write-up of that experiment, and the page you came from is the working result. Ask the box on the
home page what's on at the community group, or for the sports club's latest results, and watch the workbench.

## The shape: one hub, two partners

```
              reader's browser (reader's own AI key)
 ┌──────────────────────────────────────────────────────────┐
 │  automationworker.io  ── hub: journal + generative UI     │
 │        │  consent card               │  consent card       │
 │        ▼                             ▼                     │
 │  community group agent         sports club agent           │
 │  (runs here, reads its site    (runs here, reads its site  │
 │   through its own bridge)       through its own bridge)    │
 └──────────────────────────────────────────────────────────┘
```

Nothing runs on a server I pay for. Each partner publishes static files: an `agent-manifest.json`, its network
definition, and an **action bridge** page. When you ask the hub something only a partner knows, the hub's agent asks
you first, on a card that names the partner's address. Only then does your browser fetch the partner's network and
run it, still on your key, and the partner's agent reads its own site through its bridge.

| | Community group | Sports club |
|---|---|---|
| Shares reads (any agent site) | search the site, list events | search the site, what's on (news, results), programs and training |
| Shares one write (this hub only) | subscribe to the newsletter | send the club an enquiry |
| Where your details go | its own window, on its own site | its own window, on its own site |

## Reads run on the partner's site, writes in the partner's window

The detail that made this feel safe enough for a volunteer committee is where things run.

- **A read** runs in a hidden frame on the partner's own origin, with the partner's own code, against the partner's
  public index. The hub gets back facts with links: event titles, dates, venues, results.
- **A write** never happens in the hub at all. The partner's bridge opens a window on the partner's site, which says
  which site asked, shows what will happen, and asks for your details there. The hub's chat gets back only a
  reference number. Your name and email never pass through an agent.

> **What worked.** Every write from the hub is tagged as a test ("via the hub's agent") in the email the
> organisation receives, so a live site can ignore experiments safely. The write endpoint refuses a request from any
> other origin, from an unlisted calling site, without consent, or from a bot that fills the hidden field.

## The kit: one definition per site

I did this twice by hand first, and the second time it was obvious which parts were the same. So the reusable part is
now a WordPress plugin, the **agentify kit**, built per site from one definition file:

- which post types to index, with small field templates (`{meta:_EventStartDate}`, the title of a linked venue,
  a match score built from two fields);
- which reads to share, and with whom (public facts: every agent site);
- which writes to share, with which fields the window asks for, and the exact sites allowed to ask (never "every
  site");
- the wording the agent uses, and what the site cannot do.

The build runs the reference skill's own network build and checks, so a site can't ship a bridge the runtime would
refuse. The kit's source is public, under `kits/wordpress-agentify` in
[this blog's repository](https://github.com/gaurav-sydney/astroblog/tree/claude/blog-launch/kits/wordpress-agentify),
under the Apache 2.0 licence, like the runtime it wraps.

## Generative UI, without letting the model write markup

The hub's home page is the other half of the experiment. You ask in the hero, and the page composes itself: post
cards from this journal, partner cards with links to the partner's own pages, a sign-up form when you want one.

The model never writes HTML. It picks from a closed set of typed components and fills them with references: post
ids from this journal, and items copied from a partner's answer. The page validates each one against its own records
and the declared partners (a partner card may only link to that partner's own `https` address), and renders it with
plain text. Anything malformed is dropped, not shown.

Without a key, the same page still works. Rules answer journal questions from the posts, and partner questions go
through the partner's real bridge, after the same kind of consent card. With your own key, the full agent runs: it
asks the partners in plain language, and can open their write windows for you.

## Receipts

> **Tested.** Both partner networks pass the reference partner check from this site's origin, and both bridges share
> their reads and their one write with it. The write endpoint's refusals (wrong origin, unlisted caller, no consent,
> missing field, unknown action) each return the site's reason and send nothing.

> **Not yet verified.** The partners are the organisations' staging sites. Their live sites move over when the
> organisations go live, and the same build is promoted there. A server-side mode with a monthly spending cap, for
> visitors without a key, is designed but not built: today, the full agent needs your own key.

## What I'd tell a small organisation

You don't need a new website to be agent-ready. You need to say, in a form a machine can rely on, what's public,
what someone may ask you to do, and where they confirm it. For a community group that's three things: what's on,
how to reach us, and how to join the newsletter. The rest is plumbing, and the plumbing is now a kit.

Try it from the [home page](/): ask *"What's on at the community group?"*, then *"Send the sports club an enquiry
about junior programs"*, and watch the workbench as it asks you first.
