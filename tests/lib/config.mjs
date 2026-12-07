// Shared paths and the delivery config for the gates, the deploy and the live check.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));
export const CONFIG = JSON.parse(readFileSync(join(ROOT, "deploy/delivery.json"), "utf8"));
export const DIST = join(ROOT, CONFIG.build.out);
// Public build values from the config, unless the environment sets them. Child processes inherit them.
for (const [name, value] of Object.entries(CONFIG.build.env || {})) if (!process.env[name]) process.env[name] = value;
export const REPORTS = join(ROOT, "reports");

/** Every file under dir, as paths relative to dir, sorted. */
export function walk(dir, base = dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full, base));
    else out.push(relative(base, full));
  }
  return out.sort();
}

/**
 * The frontmatter of a Markdown file as an object: strings, numbers, booleans, [flow lists], and block lists under a
 * key (`key:` then `  - item` lines), whose items are scalars or small maps (`  - label: x` / `    url: y`, as M4's
 * `references` uses).
 */
export function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return null;
  const data = {};
  let list = null;   // the block list being read, and its current item
  for (const line of m[1].split("\n")) {
    const item = line.match(/^\s+-\s+(.*)$/);
    const field = line.match(/^\s{3,}([A-Za-z_][\w-]*):\s*(.*)$/);
    if (list && item) {
      const kv = item[1].match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
      list.items.push(kv ? { [kv[1]]: scalar(kv[2]) } : scalar(item[1]));
      continue;
    }
    if (list && field && typeof list.items.at(-1) === "object") { list.items.at(-1)[field[1]] = scalar(field[2]); continue; }
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    list = null;
    if (kv[2].trim() === "") { list = { items: [] }; data[kv[1]] = list.items; continue; }
    data[kv[1]] = scalar(kv[2]);
  }
  for (const [k, v] of Object.entries(data)) if (Array.isArray(v) && v.length === 0 && !/\[\s*\]/.test(m[1].match(new RegExp(`^${k}:.*$`, "m"))[0])) data[k] = "";
  return { data, body: text.slice(m[0].length) };
}

function scalar(raw) {
  let v = raw.trim();
  if (/^".*"$|^'.*'$/.test(v)) return v.slice(1, -1);
  if (/^\[.*\]$/.test(v)) return v.slice(1, -1).split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
  if (v === "true" || v === "false") return v === "true";
  if (/^-?\d+$/.test(v)) return Number(v);
  return v;
}
