// The actions this site's own assistant uses on its own pages: the same public reads it shares with partners
// (bridge/bridge-actions.js), registered for the page. Writes are shared through the bridge only.
import { endpoints, loadIndex, runRead } from "./lib/reads.js";

const CONFIG = await fetch(new URL("./agentify.json", import.meta.url), { credentials: "omit" }).then((r) => r.json());
const API = endpoints(import.meta.url);

/**
 * Register the configured reads as page actions.
 *
 * :param actions: The runtime registry facade with a register(definition) method.
 */
export function registerActions(actions) {
  for (const read of CONFIG.reads || []) {
    const search = read.kind === "search";
    actions.register({
      name: read.name,
      description: `${read.description} Changes nothing.`,
      effect: "read",
      availability: "local-only",
      inputSchema: search ? {
        type: "object", additionalProperties: false, required: ["query"],
        properties: { query: { type: "string", maxLength: 200, description: "The visitor's question, in a few words." } },
      } : { type: "object", additionalProperties: false, properties: {} },
      execute: async (args) => runRead(await loadIndex(API.index), read, args),
    });
  }
}
