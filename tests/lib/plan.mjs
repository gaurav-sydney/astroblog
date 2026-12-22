// Which gates a change runs. Used by tests/run.mjs and asserted by the pipeline gate, so CI and its test share one rule.
import { CONFIG } from "./config.mjs";

// dist rebuilds dist/, so it runs before every gate that reads dist/.
export const ORDER = ["hygiene", "dist", "contract", "factory", "pipeline", "content", "seo", "brand", "rendered", "chat", "newsletter"];

// The test files each gate runs. The pipeline gate checks that every test file in the repo is reached by one of these
// or by NESTED, so a new test root cannot be left out of CI.
export const GATE_FILES = {
  hygiene: ["tests/gates/hygiene.test.mjs"],
  dist: ["tests/gates/dist.test.mjs"],
  contract: ["capabilities/experience/site-assistant/tests/agentified.test.mjs"],
  pipeline: ["tests/gates/pipeline.test.mjs"],
  content: ["tests/gates/content.test.mjs"],
  seo: ["capabilities/experience/seo/tests/seo.test.mjs"],
  brand: ["tests/gates/brand.test.mjs"],
  rendered: ["tests/gates/rendered.test.mjs"],
  chat: ["tests/gates/chat.test.mjs"],
  newsletter: ["tests/gates/newsletter.test.mjs"],
  factory: ["tests/gates/factory.test.mjs"],
};
// Test files a gate runs from inside its own test (another runner or another working directory).
export const NESTED = {
  factory: ["kits/wordpress-agentify/tests/reads.test.mjs", "kits/wordpress-agentify/tests/build.test.mjs"],
  newsletter: ["capabilities/communications/newsletter/tests/test_n8n_workflows.py"],
};

/**
 * A gate's result from its runner's exit code and output. A failing test always fails the gate. A skipped test fails
 * it in strict mode (CI: a suite that cannot run must show red, not pass quietly); otherwise a gate whose tests were
 * all skipped reports "skipped".
 */
export function gateStatus(code, output, { strict = false } = {}) {
  const count = (label) => [...output.matchAll(new RegExp(`ℹ ${label} (\\d+)`, "g"))].reduce((n, m) => n + Number(m[1]), 0);
  const skipped = count("skipped") + count("todo"), passed = count("pass");
  if (code !== 0) return { status: "FAILED", skipped };
  if (skipped && strict) return { status: "FAILED", skipped, why: `${skipped} test(s) skipped: strict mode allows none` };
  if (skipped && !passed) return { status: "skipped", skipped };
  return { status: "passed", skipped };
}

/** The change types that a list of changed files sets. Files under dist/ alone set none: the dist gate covers them. */
export function typesFor(changed, config = CONFIG) {
  const src = changed.filter((f) => !f.startsWith(`${config.build.out}/`));
  return config.change_types.filter((ct) => src.some((f) => ct.paths.some((p) => f.startsWith(p)))).map((ct) => ct.type);
}

/** The ordered gate plan for change types (plus the baseline), or for every gate; limited to CI tiers when given. */
export function planFor(types, { all = false, tiers = null, config = CONFIG } = {}) {
  const gates = new Set(config.baseline_gates);
  if (all) ORDER.forEach((g) => gates.add(g));
  for (const t of types) {
    const ct = config.change_types.find((c) => c.type === t);
    if (!ct) throw new Error(`unknown change type ${t}`);
    ct.gates.forEach((g) => gates.add(g));
  }
  for (const t of tiers || []) if (!config.tiers[t]) throw new Error(`unknown tier ${t}`);
  const inTier = (g) => !tiers || tiers.some((t) => config.tiers[t].includes(g));
  return ORDER.filter((g) => gates.has(g) && inTier(g));
}
