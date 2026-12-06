// The kit's build: the network, manifest and public config it writes for a site.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hocon, instructions, manifest, publicConfig } from "../build.mjs";

const CONFIG = JSON.parse(readFileSync(new URL("./fixtures/harbour.agentify.json", import.meta.url), "utf8"));
const TEMPLATE = `"grounding_rules": """
Facts come only from website_* tool results.
TODO: list what this site cannot do (for example coupons).
Give a link from website_<read_action>.
""",
"cruse_rules": """
PRESENTATION: short Markdown.
"""`;

test("the manifest lists every shared read and write as an agent tool, and calls no partners", () => {
  const m = manifest(CONFIG);
  assert.deepEqual(m.actions.agentTools, ["search_site", "list_events", "subscribe_newsletter"]);
  assert.equal(m.actions.bridge, "./bridge/action-bridge.html");
  assert.deepEqual(m.allowed_peers, []);
  assert.equal(m.networks[0].hocon, "./harbour_agent.network.json");
});

test("the instructions name each read and write, and never ask for personal details in chat", () => {
  const text = instructions(CONFIG);
  assert.match(text, /call website_list_events/);
  assert.match(text, /call website_subscribe_newsletter with only what it is about/);
  assert.match(text, /type their own details/);
});

test("the network fills the template's rules: what the site cannot do, and the read that has links", () => {
  const text = hocon(CONFIG, TEMPLATE);
  assert.match(text, /This site cannot: take payments\./);
  assert.match(text, /website_search_site/);
  assert.doesNotMatch(text, /TODO/);
});

test("the public config keeps no build-only network details", () => {
  const pub = publicConfig(CONFIG);
  assert.deepEqual(pub.network, { name: "harbour_agent" });
  assert.equal(pub.writes[0].callers[0], "https://notes.example");
});
