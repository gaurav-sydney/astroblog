// Opens the agentic-web runtime's chat in a corner panel, booted on first open so pages stay light.
const launcher = document.querySelector("#agentify-launcher");
const panel = document.querySelector("#agentify");
let booted = null;

launcher?.addEventListener("click", async () => {
  const open = panel.hidden;
  panel.hidden = !open;
  launcher.setAttribute("aria-expanded", String(open));
  if (open && !booted) {
    const base = new URL("./", import.meta.url).href;
    const { boot } = await import("./runtime/index.js");
    booted = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
  }
});
