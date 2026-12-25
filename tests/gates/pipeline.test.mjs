// Gate "pipeline": the delivery pipeline itself. It pins the change-type routing (AC-M1), the CI design (every test
// root runs on every PR, cheapest tier first, nothing can be skipped silently) and the tag-triggered deploy (verify,
// rollback by tag, prod behind a protected environment). It reads files and runs local scripts only; no network.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { parse } from "yaml";
import { join } from "node:path";
import { test } from "node:test";
import { CONFIG, ROOT } from "../lib/config.mjs";
import { GATE_FILES, NESTED, ORDER, gateStatus, planFor, typesFor } from "../lib/plan.mjs";
import { parseTag, previousTag } from "../../deploy/tags.mjs";

const plan = (files) => planFor(typesFor(files));
// The workflows live in .github/workflows. Until the push token has the Workflows permission (FE-130) they wait,
// unchanged, in deploy/ci/. Exactly one of the two holds them.
const LIVE = join(ROOT, ".github/workflows"), STAGED = join(ROOT, "deploy/ci");
const WF_DIR = existsSync(join(LIVE, "ci.yml")) ? LIVE : STAGED;
const wfText = (name) => readFileSync(join(WF_DIR, name), "utf8");
const wf = (name) => parse(wfText(name));

test("AC-M1: a content-only change runs the baseline, content and rendered gates, and nothing else", () => {
  assert.deepEqual(plan(["src/content/posts/new-post.md"]), ["hygiene", "dist", "contract", "content", "rendered"]);
});

test("routing for the other change types", () => {
  assert.deepEqual(plan(["dist/index.html"]), ["hygiene", "dist", "contract"], "dist/ alone is the baseline only");
  assert.deepEqual(plan(["src/styles/global.css"]), ["hygiene", "dist", "contract", "brand", "rendered"]);
  assert.deepEqual(plan(["capabilities/communications/newsletter/capability.yaml"]), ["hygiene", "dist", "contract", "newsletter"]);
  const pipeline = plan(["deploy/deploy.mjs"]);
  for (const g of ["pipeline", "content", "brand", "rendered", "chat"]) assert.ok(pipeline.includes(g), `pipeline changes run ${g}`);
});

test("AC-C1: every test file in the repo is run by a gate (no test root is left out of CI)", () => {
  const reached = new Set([...Object.values(GATE_FILES), ...Object.values(NESTED)].flat());
  const tests = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: ROOT }).toString()
    .split("\n").filter((f) => /(\.test\.m?js|\/test_[^/]+\.py)$/.test(f) && !f.includes("/tests/live/") && !f.startsWith("node_modules/"));
  assert.ok(tests.length >= 12, `found ${tests.length} test files`);
  const missed = tests.filter((f) => !reached.has(f));
  assert.deepEqual(missed, [], "add these to a gate in tests/lib/plan.mjs (GATE_FILES or NESTED)");
  for (const f of reached) assert.ok(existsSync(join(ROOT, f)), `${f} exists`);
});

test("AC-C1: every gate sits in exactly one CI tier, browser gates only in the browser tier", () => {
  const tiers = CONFIG.tiers;
  assert.deepEqual(Object.keys(tiers), ["unit", "browser", "platform"]);
  const all = Object.values(tiers).flat();
  assert.deepEqual([...all].sort(), [...ORDER].sort(), "each gate once");
  assert.deepEqual(tiers.browser, ["rendered", "chat"]);
});

test("AC-C1: a skipped test fails a gate in strict mode (CI), and a failing test always fails it", () => {
  const skipped = "ℹ tests 1\nℹ pass 0\nℹ skipped 1\nℹ fail 0\n";
  const partly = "ℹ tests 3\nℹ pass 2\nℹ skipped 1\nℹ fail 0\n";
  assert.equal(gateStatus(0, skipped, { strict: true }).status, "FAILED");
  assert.equal(gateStatus(0, partly, { strict: true }).status, "FAILED");
  assert.equal(gateStatus(0, skipped, { strict: false }).status, "skipped");
  assert.equal(gateStatus(1, "ℹ pass 5\nℹ fail 1\n", { strict: false }).status, "FAILED");
  assert.equal(gateStatus(0, "ℹ pass 5\nℹ skipped 0\nℹ fail 0\n", { strict: true }).status, "passed");
});

test("the workflows sit in one place, and the old deliver.yml is gone", () => {
  for (const name of ["ci.yml", "deploy.yml"]) assert.ok(existsSync(join(WF_DIR, name)), `${name} in ${WF_DIR}`);
  if (WF_DIR === LIVE) for (const name of ["ci.yml", "deploy.yml"]) assert.ok(!existsSync(join(STAGED, name)), `deploy/ci/${name} was moved, not copied`);
  assert.ok(!existsSync(join(STAGED, "deliver.yml")) && !existsSync(join(LIVE, "deliver.yml")), "deliver.yml is replaced by ci.yml and deploy.yml");
});

// Ratchet (FE-129 M1): a staged workflow once held invalid YAML that GitHub would have rejected.
test("every workflow parses, and no test step can be made to pass regardless", () => {
  for (const dir of [LIVE, STAGED].filter(existsSync)) {
    for (const f of readdirSync(dir).filter((n) => /\.ya?ml$/.test(n))) {
      const text = readFileSync(join(dir, f), "utf8");
      const doc = parse(text);
      assert.ok(doc && doc.jobs && doc.on, `${f}: has on and jobs`);
      // factory-gate.yml is the factory's generated copy and runs no test of ours: its "exit 0" ends a wait, or holds a merge.
      const never = f === "factory-gate.yml" ? /\|\|\s*true|continue-on-error|--passWithNoTests/ : /\|\|\s*true|continue-on-error|--passWithNoTests|exit 0\b/;
      assert.doesNotMatch(text, never, `${f}: a step that cannot fail`);
    }
  }
});

test("AC-C1: CI runs on every PR, unit tier on everything, browser tier only where the change needs it", () => {
  const ci = wf("ci.yml");
  assert.ok("pull_request" in ci.on, "runs on pull requests");
  assert.deepEqual(ci.on.push.branches, ["main"]);
  assert.deepEqual(Object.keys(ci.jobs), ["unit", "browser", "newsletter"]);
  const run = (job) => ci.jobs[job].steps.map((s) => s.run || "").join("\n");
  assert.match(run("unit"), /node tests\/run\.mjs --all --tier unit --strict/);
  assert.match(run("browser"), /node tests\/run\.mjs --changed "\$BASE" --tier browser --strict/);
  assert.deepEqual(ci.jobs.browser.needs, "unit", "cheapest tier first");
  assert.match(run("newsletter"), /node tests\/run\.mjs --gates newsletter --strict/);
  assert.doesNotMatch(run("unit"), /playwright/, "no browser in the unit tier");
});

test("AC-C2: deploys are triggered by deploy tags only, verified, and rolled back to the previous tag", () => {
  const d = wf("deploy.yml"), text = wfText("deploy.yml");
  assert.deepEqual(d.on.push, { tags: ["deploy/staging/*", "deploy/prod/*"] }, "tag pushes only, never a branch");
  assert.deepEqual(Object.keys(d.on.workflow_dispatch.inputs), ["tag", "drill"], "a manual run redeploys an existing tag");
  assert.deepEqual(Object.keys(d.jobs), ["plan", "verify", "deploy"]);
  assert.equal(d.jobs.deploy.environment, "${{ needs.plan.outputs.environment }}");
  assert.deepEqual(d.jobs.deploy.needs, ["plan", "verify"]);
  assert.match(text, /node deploy\/tags\.mjs/, "the tag decides the target and the previous release");
  assert.match(text, /required_reviewers/, "prod refuses to run without a required reviewer on the environment");
  const steps = d.jobs.deploy.steps;
  const idx = (re) => steps.findIndex((s) => re.test(s.run || ""));
  const [dep, ver, back] = [idx(/deploy\/deploy\.mjs --target/), idx(/verify_live\.mjs --target/), steps.findIndex((s) => /roll back/i.test(s.name || ""))];
  assert.ok(dep >= 0 && ver > dep && back > ver, "deploy, then verify, then the rollback step");
  assert.match(steps[back].if, /failure\(\)/);
  assert.match(steps[back].run, /needs\.plan\.outputs\.previous/);
  assert.match(steps[back].run, /verify_live\.mjs/, "the rollback is verified too");
  assert.match(text, /verify_live\.mjs[^\n]*--drill/, "the drill reaches verify_live");
  assert.doesNotMatch(text, /--files-only/, "a deploy always runs the rendered check");
  assert.ok(d.jobs.deploy.concurrency, "one deploy per target at a time");
});

test("AC-C2: deploy tags name a target, and the previous tag of the same target is the rollback", () => {
  assert.deepEqual(parseTag("deploy/prod/2026-12-22.1"), { target: "prod", environment: "production", date: "2026-12-22", n: 1 });
  assert.equal(parseTag("deploy/staging/2026-12-22.3").environment, "staging");
  for (const bad of ["deploy/live/2026-12-22.1", "deploy/prod/latest", "v1.0.0", "deploy/prod/2026-12-22"]) assert.throws(() => parseTag(bad));
  const tags = ["deploy/prod/2026-12-01.1", "deploy/staging/2026-12-21.1", "deploy/prod/2026-12-20.2", "deploy/prod/2026-12-20.10", "deploy/prod/2026-12-22.1"];
  assert.equal(previousTag("deploy/prod/2026-12-22.1", tags), "deploy/prod/2026-12-20.10", "numeric, not text, order");
  assert.equal(previousTag("deploy/prod/2026-12-20.10", tags), "deploy/prod/2026-12-20.2");
  assert.equal(previousTag("deploy/staging/2026-12-21.1", tags), null, "first staging release: nothing to roll back to");
  assert.equal(previousTag("deploy/prod/2026-12-30.1", tags), "deploy/prod/2026-12-22.1", "a redeploy of an old tag still rolls back below it only");
});

test("AC-C2: deploy.mjs refuses to run without a target", () => {
  const r = spawnSync("node", ["deploy/deploy.mjs", "--ref", "HEAD"], { cwd: ROOT, encoding: "utf8", env: { ...process.env, HOSTINGER_API_TOKEN: "", HOSTINGER_USERNAME: "" } });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--target staging\|prod/);
});

test("AC-C2: a staging deploy releases the archive to the staging root and its file check passes", () => {
  const root = mkdtempSync(join(tmpdir(), "aw-staging-"));
  try {
    const env = { ...process.env, AW_STAGING_ROOT: root };
    const d = spawnSync("node", ["deploy/deploy.mjs", "--target", "staging", "--ref", "HEAD"], { cwd: ROOT, env, encoding: "utf8" });
    assert.equal(d.status, 0, d.stdout + d.stderr);
    assert.ok(existsSync(join(root, "index.html")) && existsSync(join(root, ".htaccess")), "the archive was extracted");
    const v = spawnSync("node", ["deploy/verify_live.mjs", "--target", "staging", "--ref", "HEAD", "--tries", "1", "--files-only"], { cwd: ROOT, env, encoding: "utf8" });
    assert.equal(v.status, 0, v.stdout + v.stderr);
    assert.match(v.stdout, /files match the release/);
    rmSync(join(root, "index.html"));
    const broken = spawnSync("node", ["deploy/verify_live.mjs", "--target", "staging", "--ref", "HEAD", "--tries", "1", "--files-only"], { cwd: ROOT, env, encoding: "utf8" });
    assert.equal(broken.status, 1, "a missing page fails the verify");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("verify_live --drill fails on purpose without touching the network", () => {
  const r = spawnSync("node", ["deploy/verify_live.mjs", "--target", "prod", "--drill", "--tries", "1"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(r.status, 1, "the drill exits 1");
  assert.match(r.stderr, /drill: live check failed on purpose/);
});

test("AC-C3: the lane's context pack is complete, and names every secret the workflows use", () => {
  for (const f of ["context/README.md", "context/runbooks/DEPLOY.md", "context/environments.yaml", "context/secrets.md", "context/skills/aw-lane/SKILL.md"])
    assert.ok(existsSync(join(ROOT, f)), `${f} exists`);
  const envs = parse(readFileSync(join(ROOT, "context/environments.yaml"), "utf8"));
  assert.deepEqual(Object.keys(envs.targets), ["staging", "prod"]);
  const secrets = readFileSync(join(ROOT, "context/secrets.md"), "utf8");
  const used = new Set();
  for (const dir of [LIVE, STAGED].filter(existsSync))
    for (const f of readdirSync(dir).filter((n) => /\.ya?ml$/.test(n)))
      for (const m of readFileSync(join(dir, f), "utf8").matchAll(/secrets\.([A-Z0-9_]+)/g)) used.add(m[1]);
  for (const line of readFileSync(join(ROOT, ".env.example"), "utf8").split("\n")) { const m = line.match(/^([A-Z0-9_]+)=/); if (m) used.add(m[1]); }
  used.delete("GITHUB_TOKEN");
  for (const name of used) assert.match(secrets, new RegExp("`" + name + "`"), `context/secrets.md names ${name}`);
  const skill = readFileSync(join(ROOT, "context/skills/aw-lane/SKILL.md"), "utf8");
  assert.match(skill, /^---\nname: aw-lane\ndescription: .+\n---/, "the skill has its frontmatter");
});

test("AC-R1: the repo's rules keep live behind Gaurav's yes, and track work in GitHub issues", () => {
  const rules = readFileSync(join(ROOT, "CLAUDE.md"), "utf8");
  assert.match(rules, /nothing goes live without Gaurav's yes/);
  assert.match(rules, /Work is tracked in GitHub issues/);
  assert.doesNotMatch(rules, /linear issue create/);
});
