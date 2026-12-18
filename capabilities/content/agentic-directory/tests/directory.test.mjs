// Gate "directory" (AW-DIR-001, journey J-DIR-01): the Agentic Software Directory. Written before the pages, from
// docs/specs/automation-worker/agentic-directory/acceptance.feature; each test carries its criterion id. It asserts on
// the committed dist/, then on one fixture build from the mock watchlist (tests/fixtures/watchlist.fixture.yaml).
// No network. AC7 (no sideways scroll at 390 and 1280 px) runs in the rendered gate, which needs a browser.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { CONFIG, DIST, ROOT, walk } from "../../../../tests/lib/config.mjs";
import { planFor, typesFor } from "../../../../tests/lib/plan.mjs";

const HERE = join(ROOT, "capabilities/content/agentic-directory");
const FIXTURE = join(HERE, "tests/fixtures/watchlist.fixture.yaml");
const TEMPLATE = join(HERE, "templates/experiment-post.md");
const SYNC = join(ROOT, "scripts/watchlist-sync.mjs");
const NEW_POST = join(ROOT, "scripts/new-experiment-post.mjs");
const SNAPSHOT = join(ROOT, "src/data/agentic-directory.json");
const BASE = "/agentic-software-directory/";
const SITE = CONFIG.site.url.replace(/\/$/, "");
const TERMS = "Fixture Client Pty,FIXTURE-EMPLOYER";

const read = (out, f) => readFileSync(join(out, f), "utf8");
const htmlFiles = (out) => walk(out).filter((f) => f.endsWith(".html"));
const jsonld = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  .flatMap((m) => { const d = JSON.parse(m[1]); return Array.isArray(d) ? d : d["@graph"] || [d]; });
const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const sync = (args, env = {}) => spawnSync("node", [SYNC, ...args], { cwd: ROOT, encoding: "utf8", env: { ...process.env, HOME: tmpdir(), AW_PRIVATE_TERMS: TERMS, ...env } });

// ---- the committed build -------------------------------------------------------------------------------------------

test("AW-DIR-001-AC1: every page's header and footer link the directory", () => {
  const pages = htmlFiles(DIST).filter((f) => !f.startsWith("_"));
  assert.ok(pages.length > 5, "the build has pages");
  for (const f of pages) {
    const html = read(DIST, f);
    if (!/<header class="site/.test(html)) continue;   // only pages on the site layout
    const header = html.match(/<header class="site[\s\S]*?<\/header>/)[0];
    const link = header.match(new RegExp(`<a href="${BASE}"[^>]*>([\\s\\S]*?)</a>`));
    assert.ok(link, `${f}: header link`);
    assert.equal(link[1].replace(/<[^>]+>/g, ""), "Agentic Software Directory", `${f}: header link text`);
    const footer = html.match(/<footer class="site[\s\S]*?<\/footer>/)[0];
    assert.match(footer, new RegExp(`href="${BASE}"`), `${f}: footer link`);
  }
});

test("AW-DIR-001-AC2: the built directory lists exactly the snapshot's entries", () => {
  const snap = JSON.parse(readFileSync(SNAPSHOT, "utf8"));
  const html = read(DIST, "agentic-software-directory/index.html");
  const cards = [...html.matchAll(/data-tool="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(cards, snap.entries.map((e) => e.id), "one card per snapshot entry, in snapshot order");
  if (!snap.entries.length) assert.match(html, /data-empty/, "an empty snapshot shows the empty state");
  for (const e of snap.entries) assert.ok(existsSync(join(DIST, `agentic-software-directory/${e.id}/index.html`)), `${e.id}: page built`);
});

test("AW-DIR-001-AC5: the built directory names no private term (when terms are set on this machine)", (t) => {
  const terms = privateTerms();
  if (!terms.length) return t.skip("no AW_PRIVATE_TERMS or ~/.config/fractedge/private-terms.txt here");
  for (const f of htmlFiles(join(DIST, "agentic-software-directory"))) {
    const text = read(join(DIST, "agentic-software-directory"), f).toLowerCase();
    for (const term of terms) assert.ok(!text.includes(term.toLowerCase()), `${f} names a private term`);
  }
});

test("the directory change type routes to the directory gate", () => {
  for (const f of ["capabilities/content/agentic-directory/capability.yaml", "src/data/agentic-directory.json", "scripts/watchlist-sync.mjs"]) {
    assert.ok(planFor(typesFor([f])).includes("directory"), `${f} runs the directory gate`);
  }
  assert.ok(planFor(typesFor(["src/pages/agentic-software-directory/index.astro"])).includes("directory"), "page changes run it");
});

// ---- the sync ------------------------------------------------------------------------------------------------------

let tmp, snap;
before(() => {
  tmp = mkdtempSync(join(tmpdir(), "directory-fixture-"));
  const r = sync(["--in", FIXTURE, "--out", join(tmp, "snapshot.json"), "--posts", join(tmp, "no-posts")]);
  assert.equal(r.status, 0, `sync failed: ${r.stderr}`);
  snap = JSON.parse(readFileSync(join(tmp, "snapshot.json"), "utf8"));
});
after(() => rmSync(tmp, { recursive: true, force: true }));

test("AW-DIR-001-AC4: the sync keeps public entries and public fields only", () => {
  assert.deepEqual(snap.entries.map((e) => e.id), ["fixture-orchestrator", "fixture-runner"], "public entries, by name");
  const text = JSON.stringify(snap);
  for (const secret of ["FIXTURE-PRIVATE-NOTE", "FIXTURE-SECRET-REASON", "Fixture Secret Tool", "fixture-secret-tool", '"private_notes"', '"public"']) {
    assert.ok(!text.includes(secret), `snapshot holds ${secret}`);
  }
  const orch = snap.entries[0];
  assert.deepEqual(orch.alternatives, [{ id: "fixture-runner" }, { name: "Outside Fixture", url: "https://example.com/outside-fixture" }],
    "an alternative that is private is dropped, not named");
});

test("AW-DIR-001-AC5: the sync refuses a private term, and refuses to run without a term list", () => {
  const bad = join(tmp, "bad.yaml");
  writeFileSync(bad, readFileSync(FIXTURE, "utf8").replace("Fixture reason two.", "Built for Fixture Client Pty."));
  const r = sync(["--in", bad, "--out", join(tmp, "bad.json")]);
  assert.notEqual(r.status, 0, "the sync must fail");
  assert.match(r.stderr, /fixture-runner/, "it names the entry");
  assert.ok(!existsSync(join(tmp, "bad.json")), "nothing is written");
  const none = sync(["--in", FIXTURE, "--out", join(tmp, "none.json")], { AW_PRIVATE_TERMS: "" });
  assert.notEqual(none.status, 0, "no term list, no sync");
});

test("the sync rejects an invalid entry", () => {
  const bad = join(tmp, "invalid.yaml");
  writeFileSync(bad, readFileSync(FIXTURE, "utf8").replace("status: watching\n    public: true", "status: maybe\n    public: true"));
  const r = sync(["--in", bad, "--out", join(tmp, "invalid.json")]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /fixture-runner.*status/);
});

// ---- the experiment post template ----------------------------------------------------------------------------------

test("AW-DIR-001-AC6: the template has the four sections and the script drafts from the watchlist only", () => {
  const tpl = readFileSync(TEMPLATE, "utf8");
  for (const h of ["## What we tried", "## Tests", "## Conclusion", "## Alternatives"]) assert.ok(tpl.includes(h), `template has ${h}`);
  const posts = join(tmp, "posts");
  const r = spawnSync("node", [NEW_POST, "fixture-orchestrator", "--watchlist", FIXTURE, "--posts", posts, "--date", "2099-01-03"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const draft = readFileSync(join(posts, "trying-fixture-orchestrator.md"), "utf8");
  assert.match(draft, /^draft: true$/m, "it is a draft");
  assert.match(draft, /^tools: \[fixture-orchestrator\]$/m, "it names its project");
  assert.match(draft, /Fixture Runner/, "alternatives come from the watchlist");
  assert.ok(!draft.includes("Fixture Secret Tool") && !draft.includes("FIXTURE-PRIVATE-NOTE"), "nothing private");
  assert.match(draft, /TODO/, "the findings are left for a person to write");
});

// ---- one fixture build ---------------------------------------------------------------------------------------------

test("AW-DIR-001-AC2, AC3, AC4, AC6: a fixture build has the directory, the project pages and the two-way links", () => {
  const site = join(tmp, "site");
  for (const f of ["src", "public", "astro.config.mjs", "package.json", "tsconfig.json"]) if (existsSync(join(ROOT, f))) cpSync(join(ROOT, f), join(site, f), { recursive: true });
  symlinkSync(join(ROOT, "node_modules"), join(site, "node_modules"), "dir");
  cpSync(join(tmp, "snapshot.json"), join(site, "src/data/agentic-directory.json"));
  writeFileSync(join(site, CONFIG.content.posts, "zz-dir-fixture-experiment.md"),
    `---\ntitle: "Directory fixture experiment"\nexcerpt: "A fixture experiment post."\ndate: 2099-01-01\nissue: 9101\ntags: [fixture]\ntools: [fixture-runner]\n---\n\nFixture body.\n`);
  execFileSync("npx", ["astro", "build", "--silent"], { cwd: site, env: process.env, stdio: "pipe", timeout: 240000 });
  const out = join(site, "dist");

  // AC2: one card per public entry, sorted by name
  const index = read(out, "agentic-software-directory/index.html");
  assert.deepEqual([...index.matchAll(/data-tool="([^"]+)"/g)].map((m) => m[1]), ["fixture-orchestrator", "fixture-runner"]);
  assert.match(index, /A fixture project that orchestrates fixture agents\./);
  assert.match(index, /href="\/agentic-software-directory\/fixture-runner\/"/);
  assert.doesNotMatch(index, /data-empty/);

  // AC3: the project page
  const page = read(out, "agentic-software-directory/fixture-orchestrator/index.html");
  for (const s of ["Fixture Orchestrator", "A fixture project that orchestrates fixture agents.", "Fixture reason one",
    "Trialling", "Fixture verdict", "Apache-2.0", 'href="https://example.org/fixture-orchestrator"']) assert.ok(page.includes(s), `page shows ${s}`);
  assert.match(page, /data-alternatives[\s\S]*href="\/agentic-software-directory\/fixture-runner\/"/, "an internal alternative links to its page");
  assert.match(page, /data-alternatives[\s\S]*href="https:\/\/example\.com\/outside-fixture"/, "an outside alternative links out");
  assert.match(page, /<link rel="canonical" href="https:\/\/automationworker\.io\/agentic-software-directory\/fixture-orchestrator\/"/);
  assert.match(page, /<meta name="description" content="[^"]*orchestrates fixture agents/);
  const app = jsonld(page).find((d) => d["@type"] === "SoftwareApplication");
  assert.ok(app && app.name === "Fixture Orchestrator" && app.url === "https://example.org/fixture-orchestrator", "SoftwareApplication JSON-LD");
  assert.equal(jsonld(page).filter((d) => d["@type"] === "BreadcrumbList").length, 1, "one BreadcrumbList");
  const urls = locs(read(out, "sitemap-0.xml"));
  for (const p of ["", "fixture-orchestrator/", "fixture-runner/"]) assert.ok(urls.includes(`${SITE}${BASE}${p}`), `sitemap lists ${BASE}${p}`);

  // AC4: nothing private anywhere in the build
  for (const f of htmlFiles(out)) {
    const html = read(out, f);
    for (const secret of ["Fixture Secret Tool", "FIXTURE-SECRET-REASON", "FIXTURE-PRIVATE-NOTE"]) assert.ok(!html.includes(secret), `${f} holds ${secret}`);
  }
  assert.ok(!existsSync(join(out, "agentic-software-directory/fixture-secret-tool")), "no page for a private entry");

  // AC6: the post names fixture-runner in tools; the orchestrator names the post in experiment_posts. Both link both ways.
  const runner = read(out, "agentic-software-directory/fixture-runner/index.html");
  assert.match(runner, /data-experiments[\s\S]*href="\/posts\/zz-dir-fixture-experiment\/"/, "the project lists the post that names it");
  assert.match(page, /data-experiments[\s\S]*href="\/posts\/zz-dir-fixture-experiment\/"/, "the project lists its experiment_posts");
  const post = read(out, "posts/zz-dir-fixture-experiment/index.html");
  assert.match(post, /data-directory-tools[\s\S]*href="\/agentic-software-directory\/fixture-runner\/"/, "the post links back");
  const plain = read(out, `posts/${walk(join(out, "posts")).find((f) => !f.startsWith("zz-")).split("/")[0]}/index.html`);
  assert.doesNotMatch(plain, /data-directory-tools/, "a post without tools is unchanged");
});

function privateTerms() {
  const env = (process.env.AW_PRIVATE_TERMS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const file = join(process.env.HOME || "", ".config/fractedge/private-terms.txt");
  const fromFile = existsSync(file) ? readFileSync(file, "utf8").split("\n").map((s) => s.trim()).filter((s) => s && !s.startsWith("#")) : [];
  return [...env, ...fromFile];
}
