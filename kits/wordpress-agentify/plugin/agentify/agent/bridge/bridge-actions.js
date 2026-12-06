// The actions this WordPress site shares with other agent sites, through its action bridge (agentic-web spec,
// skills/agentify-website/references/linking.md). Generic: which reads and writes, and which callers may use them,
// come from ../agentify.json, which the build writes from the site's assistant definition.
//
// When another site's assistant calls this site, the bridge loads this module in a hidden frame on this site's
// origin. Reads run here against the site's public index. A write opens this site's own window (write-window.js),
// where the visitor types their own details; the calling chat gets only a reference.
import { endpoints, loadIndex, runRead } from "../lib/reads.js";
import { WriteWindow } from "./write-window.js";

const CONFIG = await fetch(new URL("../agentify.json", import.meta.url), { credentials: "omit" }).then((r) => r.json());
const API = endpoints(import.meta.url);

/**
 * Shares the site's configured reads, and its writes, with the partner sites they name.
 */
export class BridgeActions {
  /**
   * Register every shared read and write from the config.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    for (const read of CONFIG.reads || []) {
      actions.register(BridgeActions.readAction(read));
    }
    for (const write of CONFIG.writes || []) {
      actions.register(WriteWindow.definition(write, CONFIG, API));
    }
  }

  /**
   * One shared read: public facts only, so it may be open to every site when the config says "*".
   *
   * :param read: The read's config.
   * :return: The action definition.
   */
  static readAction(read) {
    const search = read.kind === "search";
    return {
      name: read.name,
      description: `${read.description} Changes nothing. Each result has its page link on ${CONFIG.site.name}'s website.`,
      effect: "read",
      availability: "bridge",
      callerOrigins: read.callers,
      inputSchema: search ? {
        type: "object",
        additionalProperties: false,
        required: ["query"],
        properties: { query: { type: "string", maxLength: 200, description: "The visitor's question, in a few words." } },
      } : { type: "object", additionalProperties: false, properties: {} },
      execute: async (args) => runRead(await loadIndex(API.index), read, args),
    };
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
