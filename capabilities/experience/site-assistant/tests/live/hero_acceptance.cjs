// FE-182 acceptance for automationworker.io's two surfaces, in a real browser.
// - The generative hero: a question composes an OpenUI page in the hero (rules, the site's capped engine, or the
//   reader's own key), partner facts come through the partners' bridges after consent, a partner write opens the
//   partner's own window from the hero, and the chat never opens.
// - The chat: opened only from the header's Chat button, separately.
//
// Usage: [AW_KEY_FILE=<Anthropic key file>] [FX_TEST_EMAIL=<test inbox>] CHROME_LIBS=<dir> \
//   node hero_acceptance.cjs <site url> <out dir> [--writes]
const { chromium } = require("playwright-core");
const fs = require("fs");
const [url, out, ...flags] = process.argv.slice(2);
const KEY = process.env.AW_KEY_FILE ? fs.readFileSync(process.env.AW_KEY_FILE, "utf8").trim() : "";
const EMAIL = process.env.FX_TEST_EMAIL || "";
const WRITES = flags.includes("--writes") && EMAIL;
fs.mkdirSync(out, { recursive: true });
const results = [];
const scrub = (s) => String(s).split(KEY || "\u0000").join("[key]").split(EMAIL || "\u0000").join("[test inbox]");
const record = (id, name, pass, detail) => {
  results.push({ id, name, pass, detail: scrub(detail) });
  console.log(`${pass ? "PASS" : "FAIL"} ${id} ${name} :: ${scrub(detail).slice(0, 220)}`);
};

async function open(browser, withKey) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e)));
  await page.goto(url, { waitUntil: "networkidle", timeout: 90000 });
  if (withKey) {
    await page.evaluate(async (k) => {
      const m = await import("/runtime/byok.js");
      m.saveTabByokSetup({ key: k, model: "claude-haiku-5-5", router: "https://api.anthropic.com/v1" });
    }, KEY);
    await page.reload({ waitUntil: "networkidle" });
  }
  await page.waitForFunction(() => window.__nsweb && document.querySelector(".gh-ask"), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  return { context, page };
}

/** Ask in the hero; allow any consent; wait for the page to finish composing. */
async function ask(page, question, { allow = true, timeout = 180000 } = {}) {
  await page.fill("#gh-input", question);
  await page.click(".gh-go");
  const t0 = Date.now();
  let consents = 0;
  for (;;) {
    const consent = page.locator(".gh-attention .gh-primary", { hasText: /^Allow$/ });
    if (await consent.count()) {
      consents++;
      await (allow ? consent : page.locator(".gh-attention .gh-secondary")).first().click();
    }
    if (await page.locator(".gh-attention .gh-primary", { hasText: /^Open / }).count()) return { window: true, consents, steps: "", text: "", drawer: false, secs: 0 };
    const busy = await page.evaluate(() => (document.querySelector(".gh-go")?.textContent || "").includes("Composing"));
    if (!busy && Date.now() - t0 > 1500) break;
    if (Date.now() - t0 > timeout) throw new Error(`no page after ${timeout / 1000}s for "${question}"`);
    await page.waitForTimeout(600);
  }
  await page.waitForTimeout(800);
  return {
    consents,
    secs: Math.round((Date.now() - t0) / 1000),
    steps: (await page.locator(".gh-steps").innerText()).replace(/\s+/g, " "),
    text: (await page.locator(".gh-page").innerText()).replace(/\s+/g, " "),
    drawer: await page.locator("#aw-drawer").isVisible(),
  };
}

async function shot(page, name) {
  await page.locator(".gh-stage").screenshot({ path: `${out}/${name}.png` }).catch(() => page.screenshot({ path: `${out}/${name}.png` }));
}

(async () => {
  const exe = fs.readdirSync(`${process.env.HOME}/.cache/ms-playwright`).find((d) => d.startsWith("chromium_headless_shell"));
  const browser = await chromium.launch({ executablePath: `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux/headless_shell`,
    env: { ...process.env, LD_LIBRARY_PATH: process.env.CHROME_LIBS || "" } });

  // ---- no key of the reader's own: the site's capped engine when it is on, else rules ----
  let { context, page } = await open(browser, false);
  const engine = (await page.locator(".gh-engine").innerText()).replace(/\s+/g, " ");
  await page.screenshot({ path: `${out}/h0-home.png` });
  record("h0", "the hero is the first screen: ask bar, suggestions and which engine answers", /Site engine|No key/.test(engine) && !page.errors.length, engine.slice(0, 80));

  let a = await ask(page, "What's on at the community group?");
  record("h1", "community group: consent first, then a composed page from its bridge; the chat stays closed",
    a.consents === 1 && /Wentworth Point Community Group|community group/i.test(a.text) && /WPCG answered|community/i.test(a.steps) && !a.drawer,
    `${a.secs}s | steps: ${a.steps.slice(0, 90)} | page: ${a.text.slice(0, 110)}`);
  await shot(page, "h1-community");

  a = await ask(page, "How did you agentify two community websites?");
  record("h2", "journal question: a page from the journal (no partner contact)", /agentif/i.test(a.text) && a.consents === 0 && !a.drawer,
    `${a.secs}s | ${a.text.slice(0, 140)}`);
  await shot(page, "h2-journal");

  a = await ask(page, "Can you book me a table at a restaurant tonight?");
  record("h3", "out of scope: says it cannot help with that, offers what it can", /can(no|')t|not something|only|journal/i.test(a.text) && !a.drawer, a.text.slice(0, 140));

  if (WRITES) {
    const w = await ask(page, "Send the sports club an enquiry about junior programs");
    const [popup] = await Promise.all([context.waitForEvent("page"), page.locator(".gh-attention .gh-primary", { hasText: /^Open / }).click()]);
    await popup.waitForSelector("form");
    const intro = (await popup.locator("main").innerText()).replace(/\s+/g, " ");
    await popup.fill('[name="name"]', "Agentic web test");
    await popup.fill('[name="email"]', EMAIL);
    if (await popup.locator('[name="message"]').count()) await popup.fill('[name="message"]', "Test enquiry from the automationworker.io hero. Please ignore.");
    await popup.check("#write-consent");
    await popup.locator("button[type=submit]").click();
    await page.waitForFunction(() => /AG-[A-Z0-9]{6}/.test(document.querySelector(".gh-page")?.innerText || ""), null, { timeout: 120000 });
    const text = (await page.locator(".gh-page").innerText()).replace(/\s+/g, " ");
    record("h4", "enquiry from the hero: the club's own window (names this site), only a reference back, chat closed",
      w.window && /asked WPSC/.test(intro) && /AG-[A-Z0-9]{6}/.test(text) && !text.includes(EMAIL) && !(await page.locator("#aw-drawer").isVisible()),
      `window: ${intro.slice(0, 90)} | page: ${text.slice(0, 120)}`);
    await shot(page, "h4-enquiry");
  }

  // ---- the chat: its own surface, opened from the header ----
  await page.click("[data-open-conversation]");
  await page.waitForTimeout(800);
  const drawerText = (await page.locator("#aw-drawer").innerText()).replace(/\s+/g, " ");
  record("c1", "the header's Chat opens the chat drawer; the hero's page is untouched behind it",
    await page.locator("#aw-drawer").isVisible() && (await page.locator(".gh-page").count()) === 1, drawerText.slice(0, 100));
  record("h9", "no page errors (no key run)", !page.errors.length, page.errors.slice(0, 2).join(" | ") || "none");
  await context.close();

  // ---- the reader's own key ----
  if (KEY) {
    ({ context, page } = await open(browser, true));
    const e = (await page.locator(".gh-engine").innerText()).replace(/\s+/g, " ");
    a = await ask(page, "Latest results at the sports club");
    record("k1", "with the reader's key: the model calls the club's bridge and composes the page",
      /Your key/.test(e) && /WPSC answered/.test(a.steps) && /sports club|Wentworth Point Sports Club/i.test(a.text) && !a.drawer,
      `${a.secs}s | ${e.slice(0, 40)} | steps: ${a.steps.slice(0, 90)} | page: ${a.text.slice(0, 100)}`);
    await shot(page, "k1-club");
    a = await ask(page, "What has the journal written about orchestration?");
    record("k2", "with the reader's key: a journal page from journal_search", /Journal/.test(a.steps) && a.text.length > 80 && !a.drawer, `${a.secs}s | ${a.text.slice(0, 120)}`);
    await shot(page, "k2-journal");
    record("k9", "no page errors (key run)", !page.errors.length, page.errors.slice(0, 2).join(" | ") || "none");
    await context.close();
  }
  fs.writeFileSync(`${out}/results.json`, JSON.stringify({ url, at: new Date().toISOString(), results }, null, 1));
  await browser.close();
  process.exit(results.every((r) => r.pass) ? 0 : 1);
})().catch((e) => { console.error("RUN ERROR", scrub(e && e.stack || e).slice(0, 1200)); process.exit(2); });
