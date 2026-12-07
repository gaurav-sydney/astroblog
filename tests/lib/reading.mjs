// FE-129 M4: the reading experience and cross-linking, checked on a build output against the posts it was built from.
// The rules are recomputed here from the frontmatter, independently of src/lib/related.ts, so the gate catches drift.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { frontmatter } from "./config.mjs";

/** The non-draft posts of a content folder, newest first (ties: higher issue first), with their frontmatter. */
export function publishedPosts(dir) {
  return readdirSync(dir).filter((f) => f.endsWith(".md"))
    .map((f) => ({ id: f.replace(/\.md$/, ""), ...frontmatter(readFileSync(join(dir, f), "utf8")).data }))
    .filter((p) => p.draft !== true)
    .map((p) => ({ ...p, tags: Array.isArray(p.tags) ? p.tags : [], date: String(p.date) }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.issue - a.issue);
}

/** The related rule (C2): explicit slugs (existing, published, not self) else the shared-tag top 3, ties newer first. */
export function expectedRelated(post, posts) {
  const others = posts.filter((p) => p.id !== post.id);
  if (Array.isArray(post.related) && post.related.length) {
    return [...new Set(post.related)].filter((id) => others.some((p) => p.id === id));
  }
  return others.map((p, order) => ({ id: p.id, order, shared: p.tags.filter((t) => post.tags.includes(t)).length }))
    .filter((x) => x.shared > 0).sort((a, b) => b.shared - a.shared || a.order - b.order).slice(0, 3).map((x) => x.id);
}

const section = (html, attr) => { const m = html.match(new RegExp(`<[a-z]+[^>]*\\s${attr}[\\s>=][\\s\\S]*?</(?:section|div|ul)>`)); return m ? m[0] : ""; };
const hrefs = (html) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
const postIds = (html) => [...html.matchAll(/href="\/posts\/([^"/]+)\/"/g)].map((m) => m[1]);
const decode = (s) => s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

/** Every M4 check on one build output. Asserts; returns nothing. */
export function checkReading(out, posts) {
  const read = (f) => readFileSync(join(out, f), "utf8");

  for (const [i, p] of posts.entries()) {
    const html = read(`posts/${p.id}/index.html`);
    // C1 breadcrumb: Home → Journal → title
    const crumbs = html.match(/<nav class="crumbs[^"]*"[^>]*aria-label="Breadcrumb"[^>]*>([\s\S]*?)<\/nav>/);
    assert.ok(crumbs, `${p.id}: no breadcrumb`);
    assert.deepEqual(hrefs(crumbs[1]), ["/", "/archive/"], `${p.id}: breadcrumb links Home and Journal`);
    assert.ok(decode(crumbs[1].replace(/<[^>]+>/g, "")).includes(p.title), `${p.id}: the breadcrumb ends with the title`);
    // C1 previous/next by date; the missing side omitted at the ends
    const newer = posts[i - 1], older = posts[i + 1];
    const prev = html.match(/<a[^>]*rel="prev"[^>]*href="([^"]+)"|<a[^>]*href="([^"]+)"[^>]*rel="prev"/);
    const next = html.match(/<a[^>]*rel="next"[^>]*href="([^"]+)"|<a[^>]*href="([^"]+)"[^>]*rel="next"/);
    assert.equal(prev ? prev[1] || prev[2] : null, older ? `/posts/${older.id}/` : null, `${p.id}: previous (older) link`);
    assert.equal(next ? next[1] || next[2] : null, newer ? `/posts/${newer.id}/` : null, `${p.id}: next (newer) link`);
    // C2 related: at most 3, never itself, equal to the rule
    const rel = postIds(section(html, "data-related"));
    assert.ok(rel.length <= 3 && !rel.includes(p.id), `${p.id}: related has ${rel.length} or includes itself`);
    assert.deepEqual(rel, expectedRelated(p, posts), `${p.id}: related list`);
    // C3 reading time in the byline
    assert.match(html, /<span class="read-time"[^>]*>\d+ min read<\/span>/, `${p.id}: reading time`);
    // C8 references: exactly the frontmatter entries, each rel="noopener"; none when absent
    const refs = Array.isArray(p.references) ? p.references : [];
    const block = section(html, "data-references");
    if (!refs.length) assert.equal(block, "", `${p.id}: a References block without references`);
    else {
      const links = [...block.matchAll(/<a ([^>]*)>([^<]*)<\/a>/g)].map((m) => ({ attrs: m[1], label: decode(m[2]), url: (m[1].match(/href="([^"]+)"/) || [])[1] }));
      assert.deepEqual(links.map(({ label, url }) => ({ label, url: decode(url) })), refs.map(({ label, url }) => ({ label, url })), `${p.id}: References = frontmatter`);
      for (const l of links) assert.match(l.attrs, /rel="noopener"/, `${p.id}: ${l.url} lacks rel="noopener"`);
    }
  }

  // C4 tags: the index lists every tag with its count; each tag page lists exactly its posts, newest first
  const tags = new Map();
  for (const p of posts) for (const t of p.tags) tags.set(t, [...(tags.get(t) || []), p.id]);
  const index = read("tags/index.html");
  const listed = [...index.matchAll(/<a href="\/tags\/([^"/]+)\/"[^>]*>[^<]*<\/a>\s*<span class="count" data-count="(\d+)"/g)].map((m) => [m[1], Number(m[2])]);
  assert.deepEqual(new Map(listed), new Map([...tags].map(([t, ids]) => [t, ids.length])), "the tag index = every tag with its count");
  for (const [t, ids] of tags) {
    assert.deepEqual(postIds(section(read(`tags/${t}/index.html`), `data-tag-posts="${t}"`)), ids, `tag ${t}: its posts, newest first`);
  }
  // C5 archive: every post, grouped by year, newest first
  const archive = read("archive/index.html");
  const years = [...archive.matchAll(/data-year="(\d{4})"/g)].map((m) => m[1]);
  const expectedYears = [...new Set(posts.map((p) => p.date.slice(0, 4)))];
  assert.deepEqual(years, expectedYears, "archive years, newest first");
  assert.deepEqual(postIds(archive.slice(archive.indexOf('data-year="'))), posts.map((p) => p.id), "archive lists every post, newest first");
  for (const y of expectedYears) {
    const part = archive.slice(archive.indexOf(`data-year="${y}"`)).split(/data-year="\d{4}"/)[1];
    assert.deepEqual(postIds(part), posts.filter((p) => p.date.startsWith(y)).map((p) => p.id), `archive ${y}`);
  }
}

/** WCAG 2.x contrast ratio of two #rrggbb colours. */
export function contrast(a, b) {
  const lum = (h) => {
    const c = h.replace("#", "").slice(0, 6).match(/../g).map((x) => parseInt(x, 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** C9: the text colours highlighted code actually uses in a page, as [colour, context]. */
export function codeColours(html) {
  const out = [];
  for (const [pre] of html.matchAll(/<pre class="astro-code[\s\S]*?<\/pre>/g)) {
    for (const m of pre.matchAll(/(?:^|[;"\s])color:\s*(#[0-9a-fA-F]{6})/g)) out.push(m[1]);
  }
  return out;
}

export const exists = existsSync;
