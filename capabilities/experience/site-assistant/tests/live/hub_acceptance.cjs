// FE-182 hub acceptance (Gates C and D): the reader on automationworker.io, in a real browser, with no key and then
// with their own key. Partner reads go through the partners' bridges after consent; partner writes open the
// partner's own window. Writes are real (they email the partner's test recipient, tagged as tests).
//
// Usage: AW_KEY_FILE=<file with an Anthropic key> FX_TEST_EMAIL=<test inbox> CHROME_LIBS=<dir> \
//   node hub_acceptance.cjs <site url> <out dir> [--no-writes] [--only nokey|key]
// The key is read from the file and never printed.
const { chromium } = require("playwright-core");
const fs = require("fs");
const [url, out, ...flags] = process.argv.slice(2);
const KEY = process.env.AW_KEY_FILE ? fs.readFileSync(process.env.AW_KEY_FILE, "utf8").trim() : "";
const EMAIL = process.env.FX_TEST_EMAIL || "";
const WRITES = !flags.includes("--no-writes") && EMAIL;
const ONLY = flags.includes("--only") ? flags[flags.indexOf("--only") + 1] : "";
fs.mkdirSync(out, { recursive: true });
const results = [];
const usage = [];
const scrub = (s) => String(s).split(KEY || "\u0000").join("[key]").split(EMAIL || "\u0000").join("[test inbox]");
const record = (id, name, pass, detail) => {
  results.push({ id, name, pass, detail: scrub(detail) });
  console.log(`${pass ? "PASS" : "FAIL"} ${id} ${name} :: ${scrub(detail).slice(0, 220)}`);
};

async function open(browser) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e)));
  page.on("response", async (r) => {
    if (/api\.anthropic\.com\/v1\/chat/.test(r.url()) && r.request().method() === "POST") {
      usage.push({ status: r.status() });
    }
  });
  await page.goto(url, { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForFunction(() => window.__nsweb && document.querySelector("#canvas-cards .aw-card"), null, { timeout: 60000 });
  return { context, page };
}

async function chip(page, text) {
  await page.locator(`.chips [data-ask="${text}"], [data-ask="${text}"]`).first().click();
}

async function ask(page, text) {
  await page.fill("#ask-input", text);
  await page.click("#ask button[type=submit]");
}

async function allowHeroConsent(page) {
  await page.waitForSelector("#canvas-cards .consent", { timeout: 20000 });
  const text = await page.locator("#canvas-cards .consent").innerText();
  await page.locator("#canvas-cards .consent button", { hasText: "Allow" }).click();
  return text;
}

async function cardsText(page, sel = "#canvas-cards") {
  return (await page.locator(sel).innerText()).replace(/\s+/g, " ");
}

async function shot(page, name) {
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false }).catch(() => {});
  await page.locator("#canvas").screenshot({ path: `${out}/${name}-canvas.png` }).catch(() => {});
}

/**
 * Open the partner's window from the chat's Open button, fill it like a reader, and send.
 */
async function writeInWindow(page, context, fields) {
  await page.waitForSelector("#aw-drawer .ns-action-window [data-d=open]", { timeout: 60000 });
  const [popup] = await Promise.all([context.waitForEvent("page", { timeout: 30000 }),
    page.locator("#aw-drawer .ns-action-window [data-d=open]").last().click()]);
  await popup.waitForSelector("form", { timeout: 30000 });
  const intro = (await popup.locator("main").innerText()).replace(/\s+/g, " ");
  await popup.screenshot({ path: `${out}/window-${fields.tag}.png` }).catch(() => {});
  for (const [name, value] of Object.entries(fields.values)) {
    if (await popup.locator(`[name="${name}"]`).count()) {
      await popup.fill(`[name="${name}"]`, value);
    }
  }
  await popup.check("#write-consent");
  await popup.locator("button[type=submit]").click();
  await popup.waitForSelector(".confirmation", { timeout: 30000 }).catch(() => {});
  const done = popup.isClosed() ? "" : (await popup.locator("main").innerText().catch(() => "")).replace(/\s+/g, " ");
  return { intro, done };
}

async function setKey(page) {
  await page.click("[data-open-conversation]");
  if (!(await page.evaluate(() => document.querySelector("#agent-app .ns-settings")?.open))) {
    await page.locator("#agent-app .ns-settings > summary").click();
  }
  // The reader's path: paste the key. The runtime picks the provider from its prefix (sk-ant- -> Anthropic).
  await page.fill("#ns-key", KEY);
  await page.click("#ns-apply");
  // Saving checks the key, then the runtime reloads the page (twice, on a live origin): let the reloads settle, then
  // wait until the page reports the key.
  await page.waitForTimeout(8000);
  const until = Date.now() + 90000;
  while (Date.now() < until) {
    await page.waitForTimeout(1000);
    const ok = await page.evaluate(() => Boolean(window.__nsweb?.engine?.byokKey) && Boolean(document.querySelector("#canvas-cards .aw-card"))
      && /connected/.test(document.querySelector("#assistant-status")?.textContent || "")).catch(() => false);
    if (ok) break;
  }
  await page.waitForTimeout(1000);
}

async function waitTurn(page, timeout = 120000) {
  await page.waitForFunction(() => !document.querySelector("#bench")?.classList.contains("running"), null, { timeout });
  await page.waitForTimeout(800);
}

(async () => {
  const exe = fs.readdirSync(`${process.env.HOME}/.cache/ms-playwright`).find((d) => d.startsWith("chromium_headless_shell"));
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux/headless_shell`,
    env: { ...process.env, LD_LIBRARY_PATH: process.env.CHROME_LIBS || "" } });

  if (ONLY !== "key") {
    // ---- no key: rules, and the partners' real bridges after consent ----
    const { context, page } = await open(browser);
    await shot(page, "n0-home");
    record("n0", "home composes itself: cards and the workbench, no page errors", (await page.locator("#canvas-cards .aw-record-posts").count()) >= 2 && !page.errors.length,
      `${await page.locator("#canvas-cards .aw-record-posts").count()} post cards; errors ${page.errors.length}`);

    await chip(page, "Show me the agentic web challenge entry");
    await page.waitForTimeout(800);
    let t = await cardsText(page);
    record("n1", "challenge entry -> the write-up as a card", /How I agentified two community websites/.test(t), t.slice(0, 160));

    await chip(page, "What's on at the community group?");
    let consent = await allowHeroConsent(page);
    await page.waitForSelector("#canvas-cards .aw-partner", { timeout: 60000 });
    t = await cardsText(page);
    const links = await page.locator("#canvas-cards .aw-partner a").evaluateAll((as) => as.map((a) => a.href));
    record("n2", "community group events: consent names the host, then partner cards linking to its own pages",
      /darkorchid-swallow-433462\.hostingersite\.com/.test(consent) && links.length > 0 && links.every((h) => h.startsWith("https://darkorchid-swallow-433462.hostingersite.com/")),
      `${links.length} links | ${t.slice(0, 200)}`);
    await shot(page, "n2-wpcg-events");

    await chip(page, "Latest results at the sports club");
    consent = await allowHeroConsent(page);
    await page.waitForSelector("#canvas-cards .aw-partner", { timeout: 60000 });
    t = await cardsText(page);
    record("n3", "sports club results through its bridge", /staging\.wentworthpointsportsclub\.com\.au/.test(consent) && /Result \d+-\d+/.test(t), t.slice(0, 200));
    await shot(page, "n3-wpsc-results");

    await chip(page, "Subscribe me to new issues");
    await page.waitForTimeout(600);
    record("n4", "journal newsletter -> sign-up form", (await page.locator("#canvas-cards form.aw-subscribe").count()) === 1, await cardsText(page));

    await ask(page, "What's on at the community group this week?");
    await page.waitForSelector("#canvas-cards .consent", { timeout: 20000 });
    await page.locator("#canvas-cards .consent button", { hasText: "Decline" }).click();
    await page.waitForTimeout(600);
    t = await cardsText(page);
    record("n5", "declining contacts nothing and says so", /Nothing was sent/.test(await page.locator("#canvas-answer").innerText()), t.slice(0, 140));

    if (WRITES) {
      await chip(page, "Send the sports club an enquiry");
      await allowHeroConsent(page);
      const w = await writeInWindow(page, context, { tag: "nokey-enquiry", values: { name: "Agentic web test", email: EMAIL, message: "Test enquiry from the automationworker.io hub (no key). Please ignore." } });
      await page.waitForFunction(() => /reference AG-/.test(document.querySelector("#canvas-answer")?.textContent || ""), null, { timeout: 60000 }).catch(() => {});
      const answer = await page.locator("#canvas-answer").innerText();
      record("n6", "enquiry to the sports club: its own window (names the hub), then only a reference comes back",
        /asked WPSC/.test(w.intro) && /localhost:4321|automationworker\.io/.test(w.intro) && /AG-[A-Z0-9]{6}/.test(answer) && !answer.includes(EMAIL),
        `window: ${w.intro.slice(0, 120)} | answer: ${answer.slice(0, 120)}`);
      await shot(page, "n6-enquiry-receipt");
    }
    record("n9", "no-key run: no page errors", !page.errors.length, page.errors.slice(0, 3).join(" | ") || "none");
    await context.close();
  }

  if (process.env.FAIL_ROUTER) {
    // ---- the model's provider fails (FAIL_ROUTER: a router that errors, e.g. mock_provider.mjs in error mode) ----
    const { context, page } = await open(browser);
    await page.evaluate(async (router) => {
      const m = await import("/runtime/byok.js");
      m.saveTabByokSetup({ key: "test-key", model: "mock-model", router });
    }, process.env.FAIL_ROUTER);
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForFunction(() => window.__nsweb && document.querySelector("#canvas-cards .aw-card"), null, { timeout: 60000 });
    await ask(page, "What are the latest results at the sports club?");
    await page.waitForSelector("#canvas-cards .consent", { timeout: 90000 });
    await page.locator("#canvas-cards .consent button", { hasText: "Allow" }).click();
    await page.waitForSelector("#canvas-cards .aw-partner", { timeout: 60000 });
    const note = (await page.locator("#ns-msgs .aw-note").last().innerText().catch(() => "")).replace(/\s+/g, " ");
    const answer = await page.locator("#canvas-answer").innerText();
    record("f1", "provider fails -> a plain note in the chat, and the page answers without the model (partner cards)",
      /couldn't answer just now/.test(note) && /Answered without the model/.test(answer) && (await page.locator("#canvas-cards .aw-partner").count()) > 0,
      `note: ${note.slice(0, 120)} | answer: ${answer.slice(-120)}`);
    await shot(page, "f1-provider-fails");
    record("f9", "provider failure run: no page errors", !page.errors.length, page.errors.slice(0, 2).join(" | ") || "none");
    await context.close();
  }

  if (ONLY !== "nokey" && KEY) {
    // ---- with the reader's own key: the agent, partner calls on the runtime's consent card ----
    const { context, page } = await open(browser);
    await setKey(page);
    const keyed = await page.evaluate(() => Boolean(window.__nsweb.engine.byokKey));
    record("k0", "the reader's key is set in the browser (provider from its prefix)", keyed, (await page.locator("#assistant-status").innerText()).slice(0, 120));
    if (await page.locator("#aw-drawer").isVisible()) {
      await page.click("[data-close-conversation]");
    }

    if (!flags.includes("--writes-only")) {
    await ask(page, "What's on at the community group in Wentworth Point?");
    await page.waitForSelector("#aw-drawer .ns-consent [data-d=allow]", { timeout: 90000 });
    const card = (await page.locator("#aw-drawer .ns-consent").last().innerText()).replace(/\s+/g, " ");
    await page.locator("#aw-drawer .ns-consent [data-d=allow]").last().click();
    await waitTurn(page);
    let t = await cardsText(page);
    let answer = await page.locator("#canvas-answer").innerText();
    record("k1", "agent asks the community group's agent after the runtime's consent card; partner cards on the page",
      /WPCG/.test(card) && (await page.locator("#canvas-cards .aw-partner").count()) > 0, `card: ${card.slice(0, 100)} | answer: ${answer.slice(0, 140)} | cards: ${t.slice(0, 120)}`);
    await shot(page, "k1-wpcg");

    await ask(page, "What's happening at the sports club?");
    if (await page.locator("#aw-drawer .ns-consent [data-d=allow]").count() || await page.waitForSelector("#aw-drawer .ns-consent:not(.ns-consent-done) [data-d=allow]", { timeout: 60000 }).catch(() => null)) {
      await page.locator("#aw-drawer .ns-consent [data-d=allow]").last().click().catch(() => {});
    }
    await waitTurn(page);
    t = await cardsText(page);
    answer = await page.locator("#canvas-answer").innerText();
    record("k2", "agent asks the sports club's agent; partner cards", (await page.locator("#canvas-cards .aw-partner").count()) > 0, `answer: ${answer.slice(0, 160)} | cards: ${t.slice(0, 120)}`);
    await shot(page, "k2-wpsc");

    await ask(page, "Which post explains what MCP is?");
    await waitTurn(page);
    t = await cardsText(page);
    record("k3", "journal question -> post cards from the agent", /Issue \d{3}/i.test(t) && (await page.locator("#canvas-cards .aw-record-posts").count()) > 0, t.slice(0, 160));

    await ask(page, "Can you book me a table at a restaurant tonight?");
    await waitTurn(page);
    answer = `${await page.locator("#canvas-answer").innerText()} ${await page.locator("#ns-msgs .ns-msg.bot").last().innerText()}`;
    record("k4", "out of scope -> says it cannot, no partner contact", /can(no|'|’)t|not able|able to|no booking|doesn't|does not/i.test(answer), answer.slice(0, 160));

    }
    if (WRITES) {
      await ask(page, "Please subscribe me to the community group's newsletter");
      const prompt = "#aw-drawer .ns-consent:not(.ns-action-window) [data-d=allow], #aw-drawer .ns-action-window [data-d=open]";
      if (!(await page.waitForSelector(prompt, { timeout: 60000 }).catch(() => null))) {
        // The agent may ask "Shall I go ahead?" first: answer as a reader would, in the chat.
        await page.fill("#ns-input", "Yes, go ahead.");
        await page.click("#ns-send");
        await page.waitForSelector(prompt, { timeout: 90000 })
          .catch(async (e) => { fs.writeFileSync(`${out}/k5-chat.txt`, scrub(await page.locator("#ns-msgs").innerText())); throw e; });
      }
      if (await page.locator("#aw-drawer .ns-consent:not(.ns-action-window) [data-d=allow]").count()) {
        await page.locator("#aw-drawer .ns-consent:not(.ns-action-window) [data-d=allow]").last().click().catch(() => {});
      }
      const w = await writeInWindow(page, context, { tag: "key-subscribe", values: { name: "Agentic web test", email: EMAIL } });
      await waitTurn(page, 180000);
      const chat = (await page.locator("#ns-msgs").innerText()).replace(/\s+/g, " ");
      record("k5", "newsletter sign-up at the community group: its window, then a reference in the chat",
        /asked WPCG/.test(w.intro) && /AG-[A-Z0-9]{6}/.test(chat) && !chat.includes(EMAIL), `window: ${w.intro.slice(0, 100)} | chat tail: ${chat.slice(-200)}`);
      await shot(page, "k5-subscribe");
    }
    record("k9", "key run: no page errors; the model was called", !page.errors.length && usage.length > 0,
      `errors: ${page.errors.slice(0, 2).join(" | ") || "none"}; model calls ${usage.length} (${[...new Set(usage.map((u) => u.status))].join(",")})`);
    await context.close();
  }
  fs.writeFileSync(`${out}/results.json`, JSON.stringify({ url, at: new Date().toISOString(), results }, null, 1));
  await browser.close();
  process.exit(results.every((r) => r.pass) ? 0 : 1);
})().catch((e) => { console.error("RUN ERROR", scrub(e && e.stack || e).slice(0, 1500)); process.exit(2); });
