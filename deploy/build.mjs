#!/usr/bin/env node
// npm run build: the Astro build with the public build values from deploy/delivery.json (the environment overrides
// them), so a plain build always produces the release, never a site with the subscribe form missing.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CONFIG, ROOT } from "../tests/lib/config.mjs";

const missing = CONFIG.build.required_env.filter((name) => !process.env[name]);
if (missing.length) { console.error(`missing build values: ${missing.join(", ")} (set them in deploy/delivery.json build.env)`); process.exit(2); }
// The partner sites (live or staging, capabilities/experience/site-assistant/partner-targets.yaml or AW_PARTNER_TARGET)
// are written into the assistant's definition, manifest, network and partner list before the site is built.
const sync = spawnSync("node", ["scripts/agent-sync.mjs"], { cwd: ROOT, stdio: "inherit", env: process.env });
if (sync.status) process.exit(sync.status);
// The generative hero's system prompt is built from the pinned OpenUI library before the site.
const prompt = spawnSync("node", ["scripts/hero-prompt.mjs"], { cwd: ROOT, stdio: "inherit" });
if (prompt.status) process.exit(prompt.status);
const r = spawnSync("npx", ["astro", "build", ...process.argv.slice(2)], { cwd: ROOT, stdio: "inherit", env: process.env });
if (r.status !== 0) process.exit(r.status ?? 1);

// Astro hashes each island's absolute source path into its uid, so a build in another checkout changes dist/.
// The uid only matches islands for dev-server HMR: replace it with a hash of the island's own published attributes.
function stableIslandIds(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) { stableIslandIds(path); continue; }
    if (!entry.name.endsWith(".html")) continue;
    const html = readFileSync(path, "utf8");
    const out = html.replace(/<astro-island uid="[^"]*"([^>]*)>/g, (_, rest) =>
      `<astro-island uid="${createHash("sha256").update(rest).digest("base64url").slice(0, 8)}"${rest}>`);
    if (out !== html) writeFileSync(path, out);
  }
}
stableIslandIds(join(ROOT, "dist"));
