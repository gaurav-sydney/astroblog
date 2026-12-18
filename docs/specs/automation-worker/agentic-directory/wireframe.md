# J-DIR-01 wireframe (AW-DIR-001)

Both pages reuse the reading layout (breadcrumb, one reading column, card list) from `src/styles/reading.css`, so the
directory looks like the archive and tag pages. No new colours, fonts or components.

```
/agentic-software-directory/
┌──────────────────────────────────────────────────────────────┐
│ [logo]  Journal Archive Tags Agentic web  Agentic Software   │  header: one new link (hidden on phones,
│                                           Directory About Chat│  like the others; the footer carries it)
├──────────────────────────────────────────────────────────────┤
│ Home » Agentic Software Directory                             │
│ Agentic Software Directory                                    │  h1
│ Open-source projects I'm watching for agentic work, why, and  │  page-desc
│ what my experiments found.                                    │
│                                                               │
│ <Category>                                                    │  h2 per category (when entries have one)
│   Project name                       ← card link (teal)       │
│   Trialling · MIT · reviewed 18 Dec 2026  ← datetime line     │
│   What it is, one or two sentences.                           │
└──────────────────────────────────────────────────────────────┘

/agentic-software-directory/<id>/
│ Home » Agentic Software Directory » Project name              │
│ Project name                                                  │  post-title
│ Trialling · MIT · project site ↗                              │
│ What it is.                                                   │  post-dek
│ ## Why I'm watching it          (prose)                       │
│ ## Where it stands  status + verdict                          │
│ ## Alternatives    tag-chip style links (internal or ↗)       │
│ ## Experiments     card list of the posts that tested it      │
```

Mock data: `capabilities/content/agentic-directory/tests/fixtures/watchlist.fixture.yaml` (fixture projects only,
never built into the real site).
