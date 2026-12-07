// The generative hero never shows a blank page (FE-182 fix, 7 Dec 2026). A scripted provider stands in for the model
// (no key, no network): when the model's final reply is not a drawable OpenUI page (prose, or nothing), the hero asks
// once more without tools; if that fails too, it falls back to the next engine (here: rules) with a note.
//
// Usage: CHROME_LIBS=<dir> node hero_recovery.cjs <local site url> [out dir]
const { chromium } = require("playwright-core");
const fs = require("fs");
const [url, out] = process.argv.slice(2);
if (out) fs.mkdirSync(out, { recursive: true });
const FAKE_KEY = "scripted-provider-test-key";   // not a real key: the provider URL is set explicitly
const PAGE = 'root = Col([title, intro])\ntitle = Title("Scripted page", "xl")\nintro = Text("Composed by the scripted model after a correction.", "md")';
const PROSE = "## Orchestration\n\nThe journal discusses orchestration in its posts about n8n and Windmill.";
// A scripted reply: a string is the model's text; { tool, args } is one tool call.
const sse = (reply) => [
  `data: ${JSON.stringify({ choices: [{ index: 0, delta: { role: "assistant" } }] })}`,
  ...(typeof reply === "object"
    ? [`data: ${JSON.stringify({ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: "call_scripted_1", type: "function", function: { name: reply.tool, arguments: JSON.stringify(reply.args) } }] } }] })}`]
    : reply ? [`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: reply } }] })}`] : []),
  `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: typeof reply === "object" ? "tool_calls" : "stop" }] })}`,
  "data: [DONE]", "", ""].join("\n\n");
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST, OPTIONS" };

const results = [];
const record = (id, name, pass, detail) => { results.push({ id, name, pass, detail }); console.log(`${pass ? "PASS" : "FAIL"} ${id} ${name} :: ${String(detail).slice(0, 200)}`); };

async function scenario(browser, replies, question = "What has the journal written about orchestration?") {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const requests = [];
  await page.route("https://api.anthropic.com/**", async (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    if (route.request().method() !== "POST" || !route.request().url().endsWith("/chat/completions")) {
      return route.fulfill({ status: 404, headers: CORS, body: "" });   // e.g. the runtime's manifest probe: not a model call
    }
    const body = JSON.parse(route.request().postData() || "{}");
    requests.push(body);
    const text = replies[Math.min(requests.length - 1, replies.length - 1)];
    return route.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" }, body: sse(text) });
  });
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(async (k) => { const m = await import("/runtime/byok.js"); m.saveTabByokSetup({ key: k, model: "claude-haiku-5-5", router: "https://api.anthropic.com/v1" }); }, FAKE_KEY);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => document.querySelector(".gh-ask"), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.fill("#gh-input", question);
  await page.click(".gh-go");
  const t0 = Date.now();
  for (;;) {
    await page.waitForTimeout(400);
    if (await page.locator(".gh-attention").count()) break;   // a consent or window card: report it, don't wait on it
    const busy = await page.evaluate(() => (document.querySelector(".gh-go")?.textContent || "").includes("Composing"));
    if (!busy && Date.now() - t0 > 1500) break;
    if (Date.now() - t0 > 60000) throw new Error("the turn did not finish");
  }
  await page.waitForTimeout(800);
  const attention = await page.locator(".gh-attention").count();
  const text = (await page.locator(".gh-page").innerText()).replace(/\s+/g, " ").trim();
  const notes = (await page.locator(".gh-note").allInnerTexts()).join(" | ");
  const engine = (await page.locator(".gh-run .gh-step").first().innerText()).trim();
  return { page, context, text, notes, requests, errors, engine, attention };
}

(async () => {
  const exe = fs.readdirSync(`${process.env.HOME}/.cache/ms-playwright`).find((d) => d.startsWith("chromium_headless_shell"));
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux/headless_shell`,
    env: { ...process.env, LD_LIBRARY_PATH: process.env.CHROME_LIBS || "" } });

  let r = await scenario(browser, [PROSE, PAGE]);
  const fix = r.requests[1] || {};
  const lastUser = (fix.messages || []).filter((m) => m.role === "user").at(-1)?.content || "";
  record("r1", "prose instead of a page: one corrective round without tools, then the page renders, no fallback",
    r.text.includes("Scripted page") && r.requests.length === 2 && !fix.tools && /not an OpenUI Lang program/.test(lastUser) && !r.notes && !r.errors.length,
    `calls ${r.requests.length} | tools on retry: ${Boolean(fix.tools)} | page: ${r.text.slice(0, 60)} | notes: ${r.notes || "-"}`);
  if (out) await r.page.locator(".gh-stage").screenshot({ path: `${out}/r1-corrected.png` });
  await r.context.close();

  r = await scenario(browser, ["", PAGE]);
  record("r2", "an empty reply: one corrective round, then the page renders, no fallback",
    r.text.includes("Scripted page") && r.requests.length === 2 && !r.notes && !r.errors.length,
    `calls ${r.requests.length} | page: ${r.text.slice(0, 60)} | notes: ${r.notes || "-"}`);
  await r.context.close();

  r = await scenario(browser, [PROSE, PROSE]);
  record("r3", "prose twice: no blank page; the next engine answers (rules here) and a note says why",
    r.text.length > 40 && !r.text.includes("Scripted page") && /not a page/.test(r.notes) && r.requests.length === 2 && !r.errors.length,
    `calls ${r.requests.length} | page: ${r.text.slice(0, 70)} | notes: ${r.notes}`);
  if (out) await r.page.locator(".gh-stage").screenshot({ path: `${out}/r3-fallback.png` });
  await r.context.close();

  r = await scenario(browser, [PAGE]);
  record("r4", "a good page first time: shown as is, one call, no correction",
    r.text.includes("Scripted page") && r.requests.length === 1 && !r.notes && !r.errors.length, `calls ${r.requests.length} | notes: ${r.notes || "-"}`);
  await r.context.close();

  r = await scenario(browser, [{ tool: "partner_action", args: { partner: "community_group", action: "subscribe_newsletter", topic: "newsletter" } }, PAGE],
    "What's on at the community group?");
  const toolMsg = (r.requests[1]?.messages || []).find((m) => m.role === "tool")?.content || "";
  record("r5", "a read question: a write the model reaches for is refused in code (no consent, no window), the page still renders",
    r.attention === 0 && /refused/.test(toolMsg) && r.text.includes("Scripted page") && !r.errors.length,
    `attention cards ${r.attention} | tool result: ${toolMsg.slice(0, 70)} | page: ${r.text.slice(0, 40)}`);
  await r.context.close();

  await browser.close();
  if (out) fs.writeFileSync(`${out}/results.json`, JSON.stringify({ url, at: new Date().toISOString(), results }, null, 1));
  process.exit(results.every((x) => x.pass) ? 0 : 1);
})().catch((e) => { console.error("RUN ERROR", String(e && e.stack || e).slice(0, 800)); process.exit(2); });
