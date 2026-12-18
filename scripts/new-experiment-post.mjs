#!/usr/bin/env node
// AW-DIR-001 AC6: start an experiment post for a watched project, as a draft, from the template.
//   node scripts/new-experiment-post.mjs <id> [--watchlist <WATCHLIST.yaml>] [--posts <dir>] [--date YYYY-MM-DD]
// Only the watchlist fills it (name, link, what it is, why it is watched, its public alternatives). The findings
// stay TODO for a person to write from the experiment itself. Default watchlist: the committed public snapshot.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const [id, ...rest] = process.argv.slice(2);
const opt = (name) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : null; };
if (!id) die("usage: node scripts/new-experiment-post.mjs <id> [--watchlist <file>] [--posts <dir>] [--date YYYY-MM-DD]");
const source = resolve(opt("--watchlist") || join(ROOT, "src/data/agentic-directory.json"));
const posts = resolve(opt("--posts") || join(ROOT, "src/content/posts"));
const date = opt("--date") || new Date().toISOString().slice(0, 10);

const doc = YAML.parse(readFileSync(source, "utf8"));   // JSON is YAML
// Only public entries: a raw watchlist's private entries and fields never reach a post.
const entries = (doc.entries || []).filter((e) => doc.kind === "agentic-directory" || e.public === true);
const tool = entries.find((e) => e.id === id);
if (!tool) die(`${id} is not a public entry of ${source}`);
const alt = (tool.alternatives || []).flatMap((a) => {
  if (typeof a === "string" || a.id) { const t = entries.find((e) => e.id === (a.id || a)); return t ? [`- [${t.name}](/agentic-software-directory/${t.id}/)`] : []; }
  return [`- [${a.name}](${a.url})`];
});
// The next free issue number, so the draft builds as soon as it is saved (the schema needs a number; drafts aren't built).
const issues = existsSync(posts) ? readdirSync(posts).filter((f) => f.endsWith(".md"))
  .map((f) => Number((readFileSync(join(posts, f), "utf8").match(/^issue:\s*(\d+)/m) || [])[1] || 0)) : [];
const fill = { issue: String(Math.max(0, ...issues) + 1), id: tool.id, name: tool.name, url: tool.url, what: tool.what, why_watching: tool.why_watching, date,
  alternatives: alt.length ? alt.join("\n") : "TODO: the alternatives the experiment compared, if any." };
const tpl = readFileSync(join(ROOT, "capabilities/content/agentic-directory/templates/experiment-post.md"), "utf8");
const text = tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => fill[k] ?? "");
const file = join(posts, `trying-${tool.id}.md`);
if (existsSync(file)) die(`${file} exists`);
mkdirSync(posts, { recursive: true });
writeFileSync(file, text);
console.log(`draft: ${file}`);
function die(msg) { console.error(msg); process.exit(1); }
