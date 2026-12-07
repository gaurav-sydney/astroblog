#!/usr/bin/env node
// Keep the assistant's public files in step with its definition, capabilities/experience/site-assistant/assistant.yaml
// (validated by the FRACTEDGE agent assistant factory's AssistantInstance contract).
//
//   node scripts/agent-sync.mjs           write public/aw/partners.json and public/aw/copy.json, then check
//   node scripts/agent-sync.mjs --check   check only (the build and the factory gate run this)
//
// It checks that agent-manifest.json allows exactly the partners' origins, and that the network's link_labels and
// the front agent's tools name exactly the partners' network URLs, so the hero, the manifest and the agent agree.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(ROOT, p), "utf8");

/**
 * The tool name the runtime gives a partner network: its URL path, non-word characters as underscores.
 */
export function toolName(networkUrl) {
  return new URL(networkUrl).pathname.replace(/^\/+|\/+$/g, "").replace(/[^A-Za-z0-9_]+/g, "_").slice(0, 64);
}

/**
 * The hero's partner list from the definition: key, label, origin, network URL, tool name, reads and writes.
 */
export function partners(def) {
  const out = {};
  for (const p of def.partners || []) {
    out[p.label.toLowerCase()] = { label: p.label, origin: new URL(p.network_url).origin, network_url: p.network_url,
      tool: toolName(p.network_url), reads: p.reads || [], writes: p.writes || [] };
  }
  return out;
}

/**
 * The D10 visitor copy, filled in.
 */
export function copy(def) {
  const fill = (s) => String(s || "").replaceAll("{Org}", def.org_name).replaceAll("{top_sections}", def.top_sections).trim();
  return { opening: fill(def.copy?.opening), byok: fill(def.copy?.byok) };
}

/**
 * Every disagreement between the definition, the manifest and the network, as sentences.
 */
export function problems(def, manifest, network) {
  const list = [];
  const ps = Object.values(partners(def));
  const origins = [...new Set(ps.map((p) => p.origin))].sort();
  const allowed = [...(manifest.allowed_peers || [])].sort();
  if (JSON.stringify(origins) !== JSON.stringify(allowed)) {
    list.push(`agent-manifest.json allowed_peers ${JSON.stringify(allowed)} should be ${JSON.stringify(origins)}`);
  }
  const urls = ps.map((p) => p.network_url).sort();
  const labels = Object.keys(network.link_labels || {}).sort();
  if (JSON.stringify(urls) !== JSON.stringify(labels)) {
    list.push(`the network's link_labels name ${JSON.stringify(labels)}, not the partners ${JSON.stringify(urls)}`);
  }
  const front = (network.tools || [])[0] || {};
  for (const url of urls) {
    if (!(front.tools || []).includes(url)) {
      list.push(`the front agent's tools do not include ${url}`);
    }
    if (!String(front.instructions || "").includes(toolName(url))) {
      list.push(`the front agent's instructions never name ${toolName(url)}`);
    }
  }
  return list;
}

function main() {
  const def = YAML.parse(read("capabilities/experience/site-assistant/assistant.yaml"));
  const manifest = JSON.parse(read("public/agent-manifest.json"));
  const network = JSON.parse(read(`public/${def.network_name}.network.json`));
  if (!process.argv.includes("--check")) {
    writeFileSync(join(ROOT, "public/aw/partners.json"), JSON.stringify(partners(def), null, 2) + "\n");
    writeFileSync(join(ROOT, "public/aw/copy.json"), JSON.stringify(copy(def), null, 2) + "\n");
  }
  const stale = JSON.stringify(partners(def), null, 2) + "\n" !== read("public/aw/partners.json")
    || JSON.stringify(copy(def), null, 2) + "\n" !== read("public/aw/copy.json");
  const found = problems(def, manifest, network);
  if (stale) found.push("public/aw/partners.json or copy.json is stale: run node scripts/agent-sync.mjs");
  for (const p of found) console.error(`FAIL ${p}`);
  if (found.length) process.exit(1);
  console.log(`agent-sync: ${Object.keys(partners(def)).length} partners in step with assistant.yaml`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
