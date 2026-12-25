#!/usr/bin/env node
// Gate "live": after a deploy, the live site is the release. It retries for a while, because a deploy and a cache
// purge take a little time to show.
//   node deploy/verify_live.mjs --target staging|prod [--ref <git-ref>] [--tries 10] [--drill] [--files-only]
// prod checks the live site. staging serves the staging root (deploy.mjs --target staging) with tests/lib/serve.mjs,
// which applies the host's MIME and cache rules, and checks it the same way.
// --drill fails at once, on purpose and without any request, so the pipeline's rollback can be proven (FE-129 M1).
// --files-only stops after steps 1 and 2 (the pipeline gate's quick staging check; deploys always run all three).
// 1. Headers: .mjs and .js as JavaScript, no-cache on the stable-name files.
// 2. The live files equal dist/ at the ref (every HTML page, the assistant's files, site-content.json, the sitemap,
//    RSS and robots.txt).
// 3. The rendered gate against the live URL (SITE_URL), at every viewport.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CONFIG, REPORTS, ROOT, walk } from "../tests/lib/config.mjs";
import { serve } from "../tests/lib/serve.mjs";

const args = process.argv.slice(2);
const ref = args.includes("--ref") ? args[args.indexOf("--ref") + 1] : "HEAD";
const tries = Number(args.includes("--tries") ? args[args.indexOf("--tries") + 1] : 10);
const targetName = args.includes("--target") ? args[args.indexOf("--target") + 1] : null;
const target = CONFIG.targets[targetName];
if (!target) { console.error("name the target: --target staging|prod"); process.exit(2); }
if (args.includes("--drill")) {
  const base = target.url || targetName;
  mkdirSync(REPORTS, { recursive: true });
  writeFileSync(join(REPORTS, "live.json"), JSON.stringify({ ref, base, drill: true, problems: ["drill"], at: new Date().toISOString() }, null, 1) + "\n");
  console.error("drill: live check failed on purpose (the rollback step should now restore the previous release)");
  process.exit(1);
}
const server = target.kind === "local" ? await serve(process.env.AW_STAGING_ROOT || join(ROOT, target.root)) : null;
const base = server ? server.url : target.url;
const out = CONFIG.build.out;
const sha = (b) => createHash("sha256").update(b).digest("hex");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The release's files, extracted once (one git call, not one per file).
const release = mkdtempSync(join(tmpdir(), "release-"));
execFileSync("sh", ["-c", `git archive "${ref}" ${out} | tar -x -C "${release}"`], { cwd: ROOT });
const tracked = walk(join(release, out));
const compare = tracked.filter((f) => /\.(html|js|mjs|json|hocon|xml|txt)$/.test(f) && !f.startsWith("runtime/") || f === "runtime/langchain-runner.mjs");
const urlFor = (f) => new URL(f.replace(/(^|\/)index\.html$/, "$1"), base).href;

async function check() {
  const problems = [];
  for (const [file, type] of [["runtime/langchain-runner.mjs", /javascript/], ["site.js", /javascript/]]) {
    const r = await fetch(urlFor(file), { method: "HEAD", cache: "no-store" });
    if (!type.test(r.headers.get("content-type") || "")) problems.push(`${file}: content-type ${r.headers.get("content-type")}`);
    if (!/no-cache/.test(r.headers.get("cache-control") || "")) problems.push(`${file}: cache-control ${r.headers.get("cache-control")}`);
  }
  for (const f of compare) {
    const want = sha(readFileSync(join(release, out, f)));
    const r = await fetch(urlFor(f) + `?v=${Date.now()}`, { cache: "no-store" });
    if (!r.ok) { problems.push(`${f}: HTTP ${r.status}`); continue; }
    if (sha(Buffer.from(await r.arrayBuffer())) !== want) problems.push(`${f}: live content differs from the release`);
  }
  return problems;
}

let problems = [];
for (let i = 1; i <= tries; i++) {
  problems = await check();
  console.log(`try ${i}: ${problems.length ? `${problems.length} differences` : "the live files equal the release"}`);
  if (!problems.length || i === tries) break;
  await sleep(15000);
}
let rendered = { status: null };
if (!problems.length && !args.includes("--files-only")) {
  rendered = await spawnAsync("node", ["--test", "tests/gates/rendered.test.mjs"], { cwd: ROOT, env: { ...process.env, SITE_URL: base }, encoding: "utf8" });
  if (rendered.status !== 0) problems.push(`rendered check against the live site failed:\n${(rendered.stdout + rendered.stderr).split("\n").filter((l) => /not ok|error/.test(l)).join("\n")}`);
}
if (server) await server.close();
rmSync(release, { recursive: true, force: true });
mkdirSync(REPORTS, { recursive: true });
writeFileSync(join(REPORTS, "live.json"), JSON.stringify({ target: targetName, ref, base, compared: compare.length, problems, at: new Date().toISOString() }, null, 1) + "\n");
if (problems.length) { console.error(problems.slice(0, 30).join("\n")); process.exit(1); }
console.log(`${targetName}: ${compare.length} files match the release${args.includes("--files-only") ? " (files only)" : "; rendered check passed"}`);

// The rendered gate as a child process, without blocking this process's event loop: for staging, this process is the
// server the browser loads from.
function spawnAsync(cmd, argv, opts) {
  return new Promise((resolve) => {
    const child = spawn(cmd, argv, opts);
    let stdout = "", stderr = "";
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => { stderr += d; });
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}
