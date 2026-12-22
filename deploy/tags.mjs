#!/usr/bin/env node
// Deploy tags: deploy/<target>/<YYYY-MM-DD>.<n>, for example deploy/prod/2026-12-22.1. The tag is the release: it is
// pushed before anything changes, the deploy workflow deploys dist/ as committed at it, and a rollback redeploys the
// previous tag of the same target.
//   node deploy/tags.mjs <tag> [--remote]   prints tag, sha, target, environment and previous as key=value lines
//                                           (the deploy workflow appends them to $GITHUB_OUTPUT); exits 2 on a bad tag
// A prod tag must point at a commit on origin/main: what goes live is what was reviewed and merged.
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { CONFIG, ROOT } from "../tests/lib/config.mjs";

export const TAG = /^deploy\/(staging|prod)\/(\d{4}-\d{2}-\d{2})\.([1-9]\d*)$/;

/** The target, its GitHub environment, and the tag's date and sequence number. Throws on anything else. */
export function parseTag(tag, config = CONFIG) {
  const m = TAG.exec(tag);
  if (!m) throw new Error(`${tag} is not a deploy tag (deploy/<staging|prod>/<YYYY-MM-DD>.<n>)`);
  return { target: m[1], environment: config.targets[m[1]].environment, date: m[2], n: Number(m[3]) };
}

const key = (t) => { const p = parseTag(t); return [p.date, p.n]; };
const before = (a, b) => { const [ka, kb] = [key(a), key(b)]; return ka[0] < kb[0] || (ka[0] === kb[0] && ka[1] < kb[1]); };

/** The newest tag of the same target that sorts before this one, or null (the first release has no rollback). */
export function previousTag(tag, tags) {
  const { target } = parseTag(tag);
  return tags.filter((t) => TAG.test(t) && parseTag(t).target === target && before(t, tag))
    .reduce((best, t) => (best === null || before(best, t) ? t : best), null);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const tag = process.argv[2];
  const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8" }).trim();
  let info;
  try { info = parseTag(tag || ""); } catch (e) { console.error(e.message); process.exit(2); }
  let sha;
  try { sha = git("rev-parse", `refs/tags/${tag}^{commit}`); } catch { console.error(`tag ${tag} does not exist: push the tag first`); process.exit(2); }
  if (info.target === "prod") {
    try { git("merge-base", "--is-ancestor", sha, "origin/main"); }
    catch { console.error(`${tag} (${sha.slice(0, 8)}) is not on origin/main: prod deploys merged commits only`); process.exit(2); }
  }
  const previous = previousTag(tag, git("tag", "--list", "deploy/*").split("\n").filter(Boolean)) || "";
  for (const [k, v] of Object.entries({ tag, sha, target: info.target, environment: info.environment, previous })) console.log(`${k}=${v}`);
}
