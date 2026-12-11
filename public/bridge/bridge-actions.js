// The journal's reads, shared with other agent sites through this folder's action bridge (agentic-web spec,
// skills/agentify-website/references/linking.md). When another site's assistant runs the automation_worker_assistant
// network, it loads action-bridge.html in a hidden frame on this origin, and the bridge loads this module.
// It shares the same list, search and read actions the page registers (../site-actions.js), open to every caller:
// they change nothing and return only published posts. The newsletter subscribe is not shared.
import { registerActions as registerSiteActions } from "../site-actions.js";

// The hidden frame has no subscribe form, so the page's own subscribe facts would say it is not connected.
// A caller gets where to subscribe instead.
function forCaller(definition) {
  if (definition.name !== "list_posts") {
    return definition;
  }
  return {
    ...definition,
    execute: async (...args) => {
      const list = await definition.execute(...args);
      return { ...list, subscribe: { how: `Readers subscribe on the home page: ${list.url}/#subscribe` } };
    },
  };
}

export async function registerActions(actions) {
  await registerSiteActions({
    register: (definition) => {
      if (definition.effect === "read") {
        actions.register({ ...forCaller(definition), availability: "bridge", callerOrigins: ["*"] });
      }
    },
  });
}
