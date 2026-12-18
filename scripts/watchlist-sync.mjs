#!/usr/bin/env node
// AW-DIR-001: copy the public part of the factory's experiments watchlist into the blog's committed snapshot.
//   node scripts/watchlist-sync.mjs [--in <WATCHLIST.yaml>] [--out <snapshot.json>] [--posts <posts dir>]
// Default input: $FRACTEDGE_PLATFORM/experiments/WATCHLIST.yaml, else ~/fractedge/experiments/WATCHLIST.yaml.
// Only entries with `public: true` are copied, and only the public fields. Any public text that contains a private
// term (a client or employer name) stops the sync. The terms are never in this public repo: they come from
// AW_PRIVATE_TERMS (comma-separated) and ~/.config/fractedge/private-terms.txt (one per line). The build reads the
// snapshot only, so CI never needs the platform checkout.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const platform = process.env.FRACTEDGE_PLATFORM || join(homedir(), "fractedge");
const input = resolve(opt("--in") || join(platform, "experiments/WATCHLIST.yaml"));
const output = resolve(opt("--out") || join(ROOT, "src/data/agentic-directory.json"));
const postsDir = resolve(opt("--posts") || join(ROOT, "src/content/posts"));

export const STATUSES = ["watching", "trialling", "adopted", "parked", "rejected"];
const PUBLIC_FIELDS = ["id", "name", "url", "license", "category", "what", "why_watching", "status", "verdict",
  "alternatives", "experiment_posts", "first_watched", "last_reviewed"];
const REQUIRED = ["id", "name", "url", "what", "why_watching", "status"];
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const errors = [];
const fail = (id, msg) => errors.push(`${id}: ${msg}`);

const terms = privateTerms();
if (!terms.length) die("no private terms set (AW_PRIVATE_TERMS or ~/.config/fractedge/private-terms.txt): refusing to publish without the client-name check");
if (!existsSync(input)) die(`no watchlist at ${input} (set --in or FRACTEDGE_PLATFORM)`);

const doc = YAML.parse(readFileSync(input, "utf8")) || {};
if (doc.kind !== "watchlist" || !Array.isArray(doc.entries)) die(`${input} is not a watchlist (kind: watchlist, entries: [...])`);

const all = doc.entries;
const ids = new Set();
for (const e of all) {
  if (!e || typeof e.id !== "string" || !SLUG.test(e.id)) { fail(e?.id ?? "?", "id must be a lowercase slug"); continue; }
  if (ids.has(e.id)) fail(e.id, "duplicate id");
  ids.add(e.id);
}
const isPublic = (e) => e && e.public === true;
const publicIds = new Set(all.filter(isPublic).map((e) => e.id));
const published = existsSync(postsDir) ? new Set(readdirSync(postsDir).filter((f) => f.endsWith(".md")).map((f) => f.replace(/\.md$/, ""))) : new Set();

const entries = [];
for (const e of all.filter(isPublic)) {
  for (const k of REQUIRED) if (typeof e[k] !== "string" || !e[k].trim()) fail(e.id, `${k} is required`);
  if (e.status && !STATUSES.includes(e.status)) fail(e.id, `status must be one of ${STATUSES.join(", ")}`);
  if (e.url && !/^https:\/\/[^\s"<>]+$/.test(e.url)) fail(e.id, "url must be https");
  for (const k of ["first_watched", "last_reviewed"]) if (e[k] != null && !DATE.test(String(e[k] instanceof Date ? e[k].toISOString().slice(0, 10) : e[k]))) fail(e.id, `${k} must be YYYY-MM-DD`);
  const out = {};
  for (const k of PUBLIC_FIELDS) {
    if (e[k] == null || e[k] === "") continue;
    out[k] = e[k] instanceof Date ? e[k].toISOString().slice(0, 10) : e[k];
  }
  // Alternatives: an id on the list becomes {id} when that entry is public, and is dropped (unnamed) when it is
  // private; an outside project is {name, url}. An unknown id is an error.
  out.alternatives = (e.alternatives || []).flatMap((a) => {
    if (typeof a === "string") {
      if (!ids.has(a)) { fail(e.id, `alternative ${a} is not on the watchlist`); return []; }
      return publicIds.has(a) ? [{ id: a }] : [];
    }
    if (a && typeof a.name === "string" && /^https:\/\//.test(a.url || "")) return [{ name: a.name, url: a.url }];
    fail(e.id, "an alternative is an id or {name, url} with an https url");
    return [];
  });
  out.experiment_posts = (e.experiment_posts || []).filter((slug) => {
    if (typeof slug !== "string" || !SLUG.test(slug)) { fail(e.id, `experiment post ${slug} is not a post slug`); return false; }
    if (!published.has(slug)) console.warn(`WARNING ${e.id}: experiment post ${slug} is not in ${postsDir} yet (listed once it is published)`);
    return true;
  });
  const text = JSON.stringify(out).toLowerCase();
  const hit = terms.find((t) => text.includes(t.toLowerCase()));
  if (hit) fail(e.id, "public text names a private term (client or employer); reword it or move it to private_notes");
  entries.push(out);
}
if (errors.length) die(`watchlist ${input} is not publishable:\n  ${errors.join("\n  ")}`);

entries.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
const snapshot = { schema_version: "0.1", kind: "agentic-directory", source: "FRACTEDGE-platform experiments/WATCHLIST.yaml", entries };
writeFileSync(output, JSON.stringify(snapshot, null, 2) + "\n");
console.log(`agentic directory: ${entries.length} public of ${all.length} watched → ${output}`);

function privateTerms() {
  const env = (process.env.AW_PRIVATE_TERMS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const file = join(homedir(), ".config/fractedge/private-terms.txt");
  const fromFile = existsSync(file) ? readFileSync(file, "utf8").split("\n").map((s) => s.trim()).filter((s) => s && !s.startsWith("#")) : [];
  return [...env, ...fromFile];
}
function die(msg) { console.error(msg); process.exit(1); }
