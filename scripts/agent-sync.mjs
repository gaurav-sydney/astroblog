#!/usr/bin/env node
// Keep the assistant's public files in step with its definition, capabilities/experience/site-assistant/assistant.yaml
// (validated by the FRACTEDGE agent assistant factory's AssistantInstance contract).
//
//   node scripts/agent-sync.mjs           write public/aw/partners.json and public/aw/copy.json, then check
//   node scripts/agent-sync.mjs --check   check only (the build and the factory gate run this)
//
// It checks that agent-manifest.json allows exactly the partners' origins, and that the network's link_labels and
// the front agent's tools name exactly the partners' network URLs, so the hero, the manifest and the agent agree.
//
// Which copy of each partner site (live or staging) is configuration: capabilities/experience/site-assistant/
// partner-targets.yaml holds `target` and both URL sets, and AW_PARTNER_TARGET overrides target for one run. Without
// --check, this script first writes the chosen URLs into assistant.yaml (which stays a valid AssistantInstance: the
// factory contract forbids extra keys there), agent-manifest.json allowed_peers and the network (.network.json and
// .hocon). With --check, it also fails when those files name another target's URLs.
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

const DEF_PATH = "capabilities/experience/site-assistant/assistant.yaml";
const TARGETS_PATH = "capabilities/experience/site-assistant/partner-targets.yaml";

/**
 * The partner URL sets and the chosen one: {target, chosen: {label: url}, others: {label: [url]}}.
 */
export function partnerTargets(config, env = process.env) {
  const target = env.AW_PARTNER_TARGET || config.target;
  const sets = config.targets || {};
  if (!sets[target]) {
    throw new Error(`partner target "${target}" is not one of ${Object.keys(sets).join(", ")} (${TARGETS_PATH})`);
  }
  const others = {};
  for (const [name, set] of Object.entries(sets)) {
    if (name === target) continue;
    for (const [label, url] of Object.entries(set)) {
      (others[label] ||= []).push(url);
    }
  }
  return { target, chosen: sets[target], others };
}

/**
 * Replace every other target's URL for each partner with the chosen one. Full https URLs only, so a live host is
 * never matched inside a staging host such as staging.<live host>.
 */
export function retarget(text, targets) {
  let out = text;
  for (const [label, url] of Object.entries(targets.chosen)) {
    for (const old of targets.others[label] || []) {
      out = out.replaceAll(old, url);
    }
  }
  return out;
}

/**
 * Every other target's URL still named in a file, as sentences.
 */
export function staleTargets(files, targets) {
  const list = [];
  for (const [path, text] of Object.entries(files)) {
    for (const [label, urls] of Object.entries(targets.others)) {
      for (const url of urls) {
        if (text.includes(url)) list.push(`${path} names ${label} at ${url}, not target "${targets.target}"`);
      }
    }
  }
  return list;
}

function main() {
  const check = process.argv.includes("--check");
  const targets = partnerTargets(YAML.parse(read(TARGETS_PATH)));
  const networkName = YAML.parse(read(DEF_PATH)).network_name;
  const targeted = [DEF_PATH, "public/agent-manifest.json", `public/${networkName}.network.json`, `public/${networkName}.hocon`];
  if (!check) {
    for (const path of targeted) {
      const text = read(path);
      let out = retarget(text, targets);
      if (path === "public/agent-manifest.json") {
        // allowed_peers holds origins, not network URLs: set it from the chosen set, in partner order.
        const m = JSON.parse(out);
        m.allowed_peers = [...new Set(Object.values(targets.chosen).map((u) => new URL(u).origin))];
        out = JSON.stringify(m, null, 2) + "\n";
      }
      if (out !== text) writeFileSync(join(ROOT, path), out);
    }
  }
  const def = YAML.parse(read(DEF_PATH));
  const manifest = JSON.parse(read("public/agent-manifest.json"));
  const network = JSON.parse(read(`public/${def.network_name}.network.json`));
  const missing = (def.partners || []).filter((p) => targets.chosen[p.label] !== p.network_url);
  if (!check) {
    writeFileSync(join(ROOT, "public/aw/partners.json"), JSON.stringify(partners(def), null, 2) + "\n");
    writeFileSync(join(ROOT, "public/aw/copy.json"), JSON.stringify(copy(def), null, 2) + "\n");
  }
  const stale = JSON.stringify(partners(def), null, 2) + "\n" !== read("public/aw/partners.json")
    || JSON.stringify(copy(def), null, 2) + "\n" !== read("public/aw/copy.json");
  const found = problems(def, manifest, network);
  if (stale) found.push("public/aw/partners.json or copy.json is stale: run node scripts/agent-sync.mjs");
  found.push(...staleTargets(Object.fromEntries(targeted.map((p) => [p, read(p)])), targets));
  for (const p of missing) found.push(`assistant.yaml partner ${p.label} is ${p.network_url}, not ${targets.chosen[p.label] || "in " + TARGETS_PATH}`);
  for (const p of found) console.error(`FAIL ${p}`);
  if (found.length) process.exit(1);
  console.log(`agent-sync: ${Object.keys(partners(def)).length} partners (target ${targets.target}) in step with assistant.yaml`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
