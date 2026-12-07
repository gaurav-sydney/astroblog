// Gate "content": run on every post change. Each post is valid and unique, is built, is listed for the assistant
// and readable by it, and every internal link in the built site resolves.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { CONFIG, DIST, ROOT, frontmatter, walk } from "../lib/config.mjs";
import { checkReading, codeColours, contrast, publishedPosts } from "../lib/reading.mjs";

const DIR = join(ROOT, CONFIG.content.posts);
const posts = readdirSync(DIR).filter((f) => f.endsWith(".md")).map((f) => {
  const fm = frontmatter(readFileSync(join(DIR, f), "utf8"));
  return { file: f, id: f.replace(/\.md$/, ""), ...(fm || { data: null, body: "" }) };
});
const published = posts.filter((p) => p.data && !p.data.draft);
const siteContent = JSON.parse(readFileSync(join(DIST, "site-content.json"), "utf8"));

test("every post has valid frontmatter", () => {
  const problems = [];
  for (const p of posts) {
    if (!p.data) { problems.push(`${p.file}: no frontmatter`); continue; }
    const d = p.data;
    if (!d.title) problems.push(`${p.file}: no title`);
    if (!d.excerpt) problems.push(`${p.file}: no excerpt`);
    else if (d.excerpt.length > CONFIG.content.excerpt_max) problems.push(`${p.file}: excerpt over ${CONFIG.content.excerpt_max} characters`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.date))) problems.push(`${p.file}: date must be YYYY-MM-DD`);
    if (!Number.isInteger(d.issue) || d.issue < 1) problems.push(`${p.file}: issue must be a positive integer`);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.id)) problems.push(`${p.file}: file name must be a lower-case slug`);
    if (p.body.trim().length < 200) problems.push(`${p.file}: body is under 200 characters`);
  }
  assert.deepEqual(problems, []);
});

test("issue numbers and titles are unique", () => {
  const dup = (key) => published.map((p) => p.data[key]).filter((v, i, a) => a.indexOf(v) !== i);
  assert.deepEqual(dup("issue"), [], "two posts share an issue number");
  assert.deepEqual(dup("title"), [], "two posts share a title");
});

test("issue order follows date order (when the delivery config requires it)", (t) => {
  const byIssue = [...published].sort((a, b) => a.data.issue - b.data.issue);
  const out = byIssue.filter((p, i) => i > 0 && String(p.data.date) < String(byIssue[i - 1].data.date)).map((p) => `#${p.data.issue} ${p.id}`);
  if (!CONFIG.content.require_issue_order_matches_date_order) {
    // OQ-1 (23 Nov 2026): the issue number is a stable id, not a sequence; the site sorts by date. Reported, not warned.
    if (out.length) t.diagnostic(`info: issue numbers are stable ids; dated out of issue order: ${out.join(", ")}`);
    return;
  }
  assert.deepEqual(out, []);
});

test("every published post is built, and no draft is", () => {
  for (const p of published) assert.ok(existsSync(join(DIST, "posts", p.id, "index.html")), `${p.id} is not built`);
  for (const p of posts.filter((x) => x.data?.draft)) assert.ok(!existsSync(join(DIST, "posts", p.id)), `draft ${p.id} was built`);
});

test("the assistant lists exactly the published posts, with their text", () => {
  assert.deepEqual(siteContent.posts.map((p) => p.id).sort(), published.map((p) => p.id).sort());
  for (const p of siteContent.posts) {
    assert.ok(p.text.length >= 200, `${p.id}: the assistant gets almost no text`);
    assert.equal(p.url, new URL(`/posts/${p.id}/`, CONFIG.site.url).href);
  }
});

test("the home page lists every published post", () => {
  const home = readFileSync(join(DIST, "index.html"), "utf8");
  for (const p of published) assert.match(home, new RegExp(`href="/posts/${p.id}/?"`), `the home page does not link ${p.id}`);
});

test("every internal link in the built site resolves", () => {
  const files = new Set(walk(DIST));
  const broken = [];
  for (const page of [...files].filter((f) => f.endsWith(".html"))) {
    const html = readFileSync(join(DIST, page), "utf8");
    for (const [, href] of html.matchAll(/\s(?:href|src)="(\/[^"#?]*)/g)) {
      const path = href.replace(/^\//, "");
      const ok = files.has(path) || files.has(join(path, "index.html")) || files.has(path.replace(/\/$/, "") + "/index.html") || path === "";
      if (!ok) broken.push(`${page} -> ${href}`);
    }
  }
  assert.deepEqual([...new Set(broken)], []);
});

// ---- FE-129 M4: the reading experience and cross-linking ----

test("M4 frontmatter: tags are slugs; related names existing published posts, never itself; references are labelled https links", () => {
  const ids = new Set(published.map((p) => p.id));
  const problems = [];
  for (const p of published) {
    const d = p.data;
    for (const t of Array.isArray(d.tags) ? d.tags : []) if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t)) problems.push(`${p.file}: tag "${t}" is not a slug`);
    if (d.related !== undefined) {
      if (!Array.isArray(d.related)) problems.push(`${p.file}: related must be a list of slugs`);
      else for (const r of d.related) if (r === p.id || !ids.has(r)) problems.push(`${p.file}: related "${r}" is ${r === p.id ? "itself" : "not a published post"}`);
    }
    if (d.references !== undefined) {
      if (!Array.isArray(d.references)) problems.push(`${p.file}: references must be a list`);
      else for (const r of d.references) if (!r?.label || !/^https:\/\/[^\s]+$/.test(r?.url || "")) problems.push(`${p.file}: reference ${JSON.stringify(r)} needs a label and an https url`);
    }
  }
  assert.deepEqual(problems, []);
});

test("M4: breadcrumbs, previous/next, related, reading time, references, tag pages and the archive (dist)", () => {
  checkReading(DIST, publishedPosts(DIR));
});

test("M4 C9: highlighted code uses text colours that pass 4.5:1 on the brand's code background", () => {
  const brand = JSON.parse(readFileSync(join(ROOT, "capabilities/content/blog/design/brand.json"), "utf8"));
  const bg = brand.colors.night;
  const css = walk(join(DIST, "_astro")).filter((f) => f.endsWith(".css")).map((f) => readFileSync(join(DIST, "_astro", f), "utf8")).join("\n");
  assert.match(css, /\.prose pre\.astro-code[^{]*\{[^}]*background-color:\s*var\(--night\)\s*!important/, "code blocks use the brand's night background");
  const failing = new Set();
  let blocks = 0;
  for (const page of walk(join(DIST, "posts")).filter((f) => f.endsWith(".html"))) {
    const html = readFileSync(join(DIST, "posts", page), "utf8");
    blocks += (html.match(/<pre class="astro-code/g) || []).length;
    for (const c of codeColours(html)) if (contrast(c, bg) < 4.5) failing.add(`${page}: ${c} on ${bg} = ${contrast(c, bg).toFixed(2)}`);
  }
  assert.ok(blocks > 0, "no highlighted code block in any post (the check would prove nothing)");
  assert.deepEqual([...failing], []);
});

test("AC-M4: a new post that shares a tag and sets references joins its tag page, the archive and its neighbours", { timeout: 300000 }, () => {
  const tmp = mkdtempSync(join(tmpdir(), "m4-fixture-"));
  try {
    for (const f of ["src", "public", "astro.config.mjs", "package.json", "tsconfig.json"]) if (existsSync(join(ROOT, f))) cpSync(join(ROOT, f), join(tmp, f), { recursive: true });
    symlinkSync(join(ROOT, "node_modules"), join(tmp, "node_modules"), "dir");
    const dir = join(tmp, CONFIG.content.posts);
    const before = publishedPosts(dir);
    // Dated between the two newest posts, so it has both a newer and an older neighbour.
    const [newest, second] = before;
    const day = new Date((new Date(newest.date).valueOf() + new Date(second.date).valueOf()) / 2).toISOString().slice(0, 10);
    const tag = newest.tags[0];
    writeFileSync(join(dir, "zz-m4-fixture.md"), `---\ntitle: "M4 fixture post"\nexcerpt: "A post added by the content gate's M4 fixture."\ndate: ${day}\nissue: 9101\ntags: [${tag}, m4-fixture]\nreferences:\n  - label: "Fixture reference"\n    url: "https://example.com/m4"\n---\n\n${"Fixture body with enough words to read. ".repeat(12)}\n\n![A diagram not drawn yet](/images/m4-fixture-missing.png)\n`);
    writeFileSync(join(dir, "zz-m4-draft.md"), `---\ntitle: "M4 fixture draft"\nexcerpt: "A draft no listing may show."\ndate: ${day}\nissue: 9102\ntags: [${tag}]\ndraft: true\n---\n\n${"Draft body. ".repeat(30)}\n`);
    execFileSync("npx", ["astro", "build", "--silent"], { cwd: tmp, env: process.env, stdio: "pipe", timeout: 240000 });
    const out = join(tmp, "dist");
    const posts = publishedPosts(dir);
    assert.ok(posts.some((p) => p.id === "zz-m4-fixture") && !posts.some((p) => p.id === "zz-m4-draft"));
    checkReading(out, posts);   // its tag pages, the archive, its neighbours' previous/next and its References block
    const tagPage = readFileSync(join(out, "tags", tag, "index.html"), "utf8");
    assert.match(tagPage, /href="\/posts\/zz-m4-fixture\/"/, `the fixture is on /tags/${tag}/`);
    assert.doesNotMatch(tagPage, /zz-m4-draft/, "the draft is on no tag page");
    assert.match(readFileSync(join(out, "posts", newest.id, "index.html"), "utf8"), /rel="prev"[^>]*href="\/posts\/zz-m4-fixture\/"|href="\/posts\/zz-m4-fixture\/"[^>]*rel="prev"/, "the newer neighbour points back to it");
    const fixtureHtml = readFileSync(join(out, "posts/zz-m4-fixture/index.html"), "utf8");
    // C10: an inline image whose file is absent renders as a labelled placeholder, not a broken image.
    assert.match(fixtureHtml, /<span class="img-missing" role="img" aria-label="Image not available: A diagram not drawn yet"/, "the missing image renders as a placeholder");
    assert.doesNotMatch(fixtureHtml, /src="\/images\/m4-fixture-missing\.png"/, "no broken <img> is emitted");
    assert.match(readFileSync(join(out, "posts/zz-m4-fixture/index.html"), "utf8"), /data-references[\s\S]*href="https:\/\/example\.com\/m4"/, "its References block renders");
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
