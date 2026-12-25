// Gate "factory": the assistant is built from the FRACTEDGE agent assistant factory, not by hand (FE-182).
// The generative hero uses pinned OpenUI packages and a current prompt, and the hub's public partner list, copy,
// manifest and network agree with its definition (capabilities/experience/site-assistant/assistant.yaml).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { ROOT } from "../lib/config.mjs";

test("the generative hero renders with pinned OpenUI packages, and its prompt is current", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  for (const name of ["@openuidev/react-lang", "@openuidev/lang-core", "@openuidev/intelligent-ui-library"]) {
    assert.match(pkg.dependencies[name] || "", /^\d+\.\d+\.\d+$/, `${name} is pinned to an exact version`);
  }
  const out = execFileSync("node", [join(ROOT, "scripts/hero-prompt.mjs"), "--check"], { encoding: "utf8" });
  assert.match(out, /hero prompt current/);
});

test("the partners, copy, manifest and network agree with assistant.yaml", () => {
  const out = execFileSync("node", [join(ROOT, "scripts/agent-sync.mjs"), "--check"], { encoding: "utf8" });
  assert.match(out, /in step with assistant\.yaml/);
});

test("the WordPress agentification kit's own tests pass", () => {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;   // a nested runner would report to this one instead of printing
  const out = execFileSync("node", ["--test", "tests/reads.test.mjs", "tests/build.test.mjs"], { cwd: join(ROOT, "kits/wordpress-agentify"), encoding: "utf8", env });
  assert.match(out, /# fail 0/);
  assert.match(out, /# skipped 0/, "none of the kit's tests is skipped");
  assert.match(out, /# todo 0/);
});

test("the runtime is the pinned reference runtime plus the kit's declared patches", async () => {
  const { applyPatches } = await import(join(ROOT, "kits/wordpress-agentify/runtime-patches/apply.mjs"));
  const { readdir, cp, mkdtemp, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  // Applying to a copy changes nothing when every patch is already in place.
  const copy = await mkdtemp(join(tmpdir(), "aw-runtime-"));
  await cp(join(ROOT, "public/runtime"), copy, { recursive: true });
  const result = await applyPatches(copy);
  await rm(copy, { recursive: true, force: true });
  assert.deepEqual(result.applied, [], `public/runtime is missing runtime patches: ${result.applied.join(", ")}`);
  assert.ok((await readdir(join(ROOT, "public/runtime"))).includes("engine.js"));
});
