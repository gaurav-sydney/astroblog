// The journal's reads, shared with other agent sites through this folder's action bridge (agentic-web spec,
// skills/agentify-website/references/linking.md). When another site's assistant runs the automation_worker_assistant
// network, it loads action-bridge.html in a hidden frame on this origin, and the bridge loads this module.
// It shares the same list, search and read actions the page registers (../site-actions.js), open to every caller:
// they change nothing and return only published posts. The newsletter subscribe is not shared.
import { registerActions as registerSiteActions } from "../site-actions.js";

export async function registerActions(actions) {
  await registerSiteActions({
    register: (definition) => {
      if (definition.effect === "read") {
        actions.register({ ...definition, availability: "bridge", callerOrigins: ["*"] });
      }
    },
  });
}
