// The home page's generative-UI hero (FE-182): an Ask bar that recomposes the page, a workbench that shows the run as
// it happens, and a canvas of typed components (the FRACTEDGE agent-widget library in aw/components.js).
//
// Two engines, one surface:
// - With the reader's own AI key, a question goes to the agent network through the chat (site.js), so consent cards
//   and partner windows appear there; the agent draws on this page by calling website_show (site-actions.js).
// - Without a key, rules answer: journal questions from the posts, and partner questions through the partner's own
//   agentic-web bridge after the reader agrees on a consent card here (the same bridge the agent would use).
// The model never writes markup: every card is a typed spec, validated against the page's records and the declared
// partners, and rendered with textContent.
import { App } from "./page.js";
import { renderAll, replyTool, validateAll } from "./aw/components.js";

const BASE = new URL("./", import.meta.url).href;
const PARTNERS = await fetch(new URL("aw/partners.json", BASE)).then((r) => r.json());
const SITE_HOST = "automationworker.io";
const CHALLENGE_POST = "how-i-agentified-two-community-websites";

/**
 * The page's generative-UI surface.
 */
export class Hero {
  static mount = null;          // site.js AssistantMount
  static engine = null;         // the runtime engine once booted
  static composedQuestion = "";

  /**
   * Wire the Ask bar and chips, compose the default page, and follow the runtime once it boots.
   */
  static async start(mount) {
    Hero.mount = mount;
    await App.page.load();
    const form = document.querySelector("#ask");
    form?.addEventListener("submit", (event) => {
      event.preventDefault();
      const input = form.querySelector("input");
      const q = input.value.trim();
      if (q) {
        Hero.ask(q);
      }
    });
    for (const chip of document.querySelectorAll("[data-ask]")) {
      chip.addEventListener("click", () => {
        const input = document.querySelector("#ask input");
        input.value = chip.dataset.ask;
        Hero.ask(chip.dataset.ask);
      });
    }
    document.querySelector("#canvas-reset")?.addEventListener("click", () => Hero.compose());
    document.addEventListener("aw:assistant-ready", (event) => Hero.follow(event.detail));
    if (mount.engine) {
      Hero.follow({ engine: mount.engine, trace: mount.trace });
    }
    Hero.compose();
  }

  /**
   * Follow the runtime: its trace feeds the workbench, and a finished turn's text shows on the canvas.
   */
  static follow({ engine, trace }) {
    if (Hero.engine) {
      return;
    }
    Hero.engine = engine;
    Bench.mode(Hero.mount.modelReady() ? "model" : "rules");
    trace.addEventListener("event", (event) => Bench.trace(event.detail));
    let asked = "";
    document.addEventListener("aw:turn-start", (event) => {
      asked = event.detail?.text || "";
      Bench.step("run", "Agent turn started on your key");
    });
    document.addEventListener("aw:turn-end", (event) => {
      const { text, error } = event.detail;
      if (error) {
        Bench.step("fail", `${providerLabel(error)} failed: ${cleanLine(error)}`);
        Hero.fallback(asked, error);
      } else {
        Bench.done();
        if (text) {
          Hero.answer(text);
        }
      }
    });
  }

  /**
   * The model failed (a provider outage, a model the router no longer serves, a spent key): answer the same question
   * without the model, as the rules engine does for a reader with no key, and say so plainly.
   */
  static async fallback(question, error) {
    Bench.step("rule", "Answering without the model");
    Hero.mount.noteInChat(`${providerLabel(error)} couldn't answer just now, so this page answered without the model (on the page, behind this panel). Try again in a moment, or pick another model in ⚙ AI model settings.`);
    if (!question) {
      Hero.answer("The model could not answer. The conversation panel shows what happened; the journal below still works.");
      return;
    }
    Hero.mount.closeDrawerOnSmallScreens();
    await Rules.answer(question);
    const box = document.querySelector("#canvas-answer");
    if (box) {
      const note = document.createElement("p");
      note.className = "canvas-sources";
      note.textContent = `Answered without the model: ${providerLabel(error)} failed (${cleanLine(error).slice(0, 80)}).`;
      box.append(note);
      box.hidden = false;
    }
  }

  /**
   * The component context: the page's records, card templates, declared partners and actions.
   */
  static ctx() {
    const posts = (App.page.content?.posts || []).map((p) => ({ ...p, url: localUrl(p.url) }));
    return {
      document,
      enabled: ["record_cards", "partner_cards", "subscribe_form"],
      records: { posts },
      cardTemplates: {
        posts: {
          heading: "From the journal",
          badge: (r) => `Issue ${String(r.issue).padStart(3, "0")}`,
          title: "title",
          facts: [
            { label: "Published", field: (r) => formatDate(r.date) },
            { label: "Topics", field: (r) => (r.tags || []).slice(0, 3).join(" · ") },
          ],
          summary: "excerpt",
          actions: [{ label: "Read the issue", url: "url", primary: true }],
        },
      },
      partners: Object.fromEntries(Object.entries(PARTNERS).map(([key, p]) => [key, { label: p.label, origin: p.origin }])),
      actions: {
        subscribe: async ({ email }) => {
          const result = App.page.subscribe(email);
          return result.ok ? { ok: true, message: "Thanks — check your inbox and click the confirmation link. Nothing else arrives until you do." }
            : { ok: false, message: result.reason };
        },
      },
      subscribeTitle: "Get new field notes by email",
      subscribeIntro: "One email when a new piece is published. Double opt-in; unsubscribe in one click.",
      subscribeConsent: "Yes, email me new Automationworker issues.",
      sameHost: localUrl,
      formatDate,
    };
  }

  /**
   * The JSON schema of website_show's components, from the library's own reply tool.
   */
  static componentSchema() {
    const ctx = Hero.ctx();
    const tool = replyTool(ctx.enabled, {}, ctx.cardTemplates, ctx.partners);
    return tool.function.parameters.properties.components;
  }

  /**
   * Render components on the canvas. Called by website_show and by the rules. Invalid specs are dropped, not shown.
   *
   * :return: {shown, dropped} for the agent.
   */
  static show(components, { label = "Composed for your question", silent = false } = {}) {
    const ctx = Hero.ctx();
    const { specs, dropped } = validateAll(components, ctx);
    const cards = document.querySelector("#canvas-cards");
    const node = specs.length ? renderAll(specs, ctx) : null;
    if (cards) {
      cards.replaceChildren(...(node ? [node] : []));
    }
    Hero.label(label, true);
    if (!silent) {
      document.querySelector("#canvas")?.scrollIntoView({ behavior: "smooth", block: "start" });
      Bench.step("render", specs.length ? `Rendered ${specs.map((s) => s.type).join(", ")}` : "Nothing to render");
    }
    return { shown: specs.map((s) => s.type), dropped };
  }

  /**
   * The answer text above the cards.
   */
  static answer(text, links = []) {
    const box = document.querySelector("#canvas-answer");
    if (!box) {
      return;
    }
    box.replaceChildren();
    for (const para of String(text).split(/\n{2,}/).slice(0, 6)) {
      const p = document.createElement("p");
      Hero.inline(p, para.replace(/[*_`#>]+/g, "").trim());
      if (p.textContent) {
        box.append(p);
      }
    }
    if (links.length) {
      const p = document.createElement("p");
      p.className = "canvas-sources";
      for (const { url, title } of links) {
        const a = document.createElement("a");
        a.href = url;
        a.textContent = title;
        p.append(a, " ");
      }
      box.append(p);
    }
    box.hidden = !box.childElementCount;
  }

  /**
   * Plain text with Markdown links turned into links, only to this site or a declared partner; other links keep
   * their text and lose the address.
   */
  static inline(node, text) {
    const allowed = (url) => {
      try {
        const u = new URL(url, location.href);
        return u.protocol === "https:" && Object.values(PARTNERS).some((p) => p.origin === u.origin) ? u.href : localUrl(url);
      } catch {
        return null;
      }
    };
    let rest = text;
    const pattern = /\[([^\]]{1,120})\]\((\S{1,300}?)\)/;
    for (let m = rest.match(pattern); m; m = rest.match(pattern)) {
      node.append(rest.slice(0, m.index));
      const href = allowed(m[2]);
      if (href) {
        const a = document.createElement("a");
        a.href = href;
        a.textContent = m[1];
        if (!href.startsWith(location.origin)) {
          a.target = "_blank";
          a.rel = "noopener noreferrer";
        }
        node.append(a);
      } else {
        node.append(m[1]);
      }
      rest = rest.slice(m.index + m[0].length);
    }
    node.append(rest);
  }

  static label(text, canReset) {
    const label = document.querySelector("#canvas-label");
    if (label) {
      label.textContent = text;
    }
    const reset = document.querySelector("#canvas-reset");
    if (reset) {
      reset.hidden = !canReset;
    }
  }

  /**
   * The default composition: the challenge entry first, then the latest field notes.
   */
  static compose() {
    const posts = App.page.content?.posts || [];
    const ids = [...new Set([CHALLENGE_POST, ...posts.map((p) => p.id)])].filter((id) => posts.some((p) => p.id === id)).slice(0, 3);
    Hero.answer("");
    Hero.show([{ type: "record_cards", collection: "posts", ids, title: "Start here" }], { label: "Composed for you · from the journal", silent: true });
    Hero.label("Composed for you · from the journal", false);
    Bench.idle();
  }

  /**
   * Answer a question: through the agent when the reader has a key, else by rule.
   */
  static async ask(question) {
    Hero.composedQuestion = question;
    document.querySelector("#canvas")?.scrollIntoView({ behavior: "smooth", block: "start" });
    Bench.start(question, Hero.mount.modelReady() ? "model" : "rules");
    Hero.label("Working on it…", false);
    if (Hero.mount.modelReady() && Hero.mount.send(question)) {
      Hero.answer("The agent is working — follow along in the conversation panel. Cards will appear here.");
      return;
    }
    await Rules.answer(question);
  }
}

/**
 * The no-key engine: deterministic answers from the journal, and partner reads and writes through the partner's own
 * bridge after the reader agrees here.
 */
class Rules {
  static async answer(question) {
    const q = question.toLowerCase();
    const partner = Rules.partnerFor(q);
    const write = partner && Rules.writeFor(partner, q);
    if (write) {
      return Rules.partnerWrite(partner, write, question);
    }
    if (partner) {
      return Rules.partnerRead(partner, q, question);
    }
    if (/\b(subscribe|newsletter|sign me up|email me)\b/.test(q)) {
      Bench.step("rule", "Intent: subscribe to the journal");
      Hero.answer("Here's the journal's newsletter: one email per new issue, double opt-in.");
      return Hero.show([{ type: "subscribe_form" }]);
    }
    if (/\b(challenge|entry|submission|agentic|agentif|how (does|did) (this|it) work|how .* built)\b/.test(q)) {
      Bench.step("rule", "Intent: the agentic web challenge entry");
      Hero.answer("This journal is the hub of an Open Agentic Web Challenge entry: two community WordPress sites, agentified with a reusable kit, that this site's agent can ask — with your consent — for what's on, and send an enquiry or a newsletter sign-up for you. Start with the write-up below; then try a question about the community group or the sports club.");
      return Hero.show([{ type: "record_cards", collection: "posts", ids: [CHALLENGE_POST, "the-agentic-web"], title: "The entry" }]);
    }
    Bench.step("rule", "Search the journal");
    const found = App.page.searchPosts(question, 3);
    if (!found.results.length) {
      Hero.answer("The journal hasn't written about that yet. Try a topic like agents, orchestration or the agentic web — or add your own AI key in ⚙ for a fuller answer.");
      return Hero.show([{ type: "record_cards", collection: "posts", ids: (App.page.content?.posts || []).slice(0, 3).map((p) => p.id), title: "Latest field notes" }]);
    }
    Hero.answer(`${found.results.length === 1 ? "One issue covers" : "These issues cover"} that. Open one to read it, or add your own AI key in ⚙ for a summarised answer.`);
    return Hero.show([{ type: "record_cards", collection: "posts", ids: found.results.map((r) => r.id) }]);
  }

  /**
   * Which partner a question is about, if any: by name first, then by topic.
   */
  static partnerFor(q) {
    if (/\b(wpsc|sports? club|football|soccer|fixtures?|results?|matches|training|junior|venue hire)\b/.test(q)) {
      return "wpsc";
    }
    if (/\b(wpcg|community group|community|what'?s on|events?|local business|wentworth point)\b/.test(q)) {
      return "wpcg";
    }
    return null;
  }

  static writeFor(key, q) {
    const writes = PARTNERS[key].writes;
    if (writes.includes("subscribe_newsletter") && /\b(subscribe|newsletter|sign me up)\b/.test(q)) {
      return "subscribe_newsletter";
    }
    if (writes.includes("send_enquiry") && /\b(enquir\w*|inquir\w*|contact|ask the club|message)\b/.test(q)) {
      return "send_enquiry";
    }
    return null;
  }

  static readFor(key, q) {
    const reads = PARTNERS[key].reads;
    if (key === "wpcg" && reads.includes("list_events") && /\b(events?|what'?s on|happening|coming up)\b/.test(q)) {
      return { name: "list_events", args: {} };
    }
    if (key === "wpsc" && reads.includes("whats_on") && /\b(happening|news|results?|fixtures?|what'?s on|latest)\b/.test(q)) {
      return { name: "whats_on", args: {} };
    }
    if (key === "wpsc" && reads.includes("list_programs") && /\b(programs?|juniors?|kids|training|timetable|sessions?)\b/.test(q)) {
      return { name: "list_programs", args: {} };
    }
    return { name: "search_site", args: { query: q.slice(0, 200) } };
  }

  /**
   * Ask the reader, then read through the partner's bridge and show its answer as partner cards.
   */
  static async partnerRead(key, q, question) {
    const partner = PARTNERS[key];
    const read = Rules.readFor(key, q);
    Bench.step("rule", `Intent: ${partner.label} · ${read.name}`);
    const allowed = await Consent.ask(partner, `read ${partner.label}'s public ${read.name.replace(/_/g, " ")} — nothing about you is sent`);
    if (!allowed) {
      Bench.step("declined", `You declined contact with ${new URL(partner.origin).host}`);
      Hero.answer(`Nothing was sent to ${partner.label}. You can still visit its website directly.`);
      return Hero.show([{ type: "partner_cards", partner: key, items: [{ title: `${partner.label}'s website`, url: `${partner.origin}/` }] }]);
    }
    try {
      const result = await Bridge.run(key, read.name, read.args);
      const { items, note } = partnerItems(result);
      Hero.answer(note || `${partner.label} answered through its own agent bridge. Each card links to its page on ${partner.label}'s website.`);
      return Hero.show([{ type: "partner_cards", partner: key, items: items.length ? items : [{ title: `${partner.label}'s website`, url: `${partner.origin}/` }],
        note: `Read through ${partner.label}'s agentic-web bridge, on its own site, after you agreed.` }]);
    } catch (error) {
      Bench.step("fail", cleanLine(error.message || error));
      Hero.answer(`${partner.label} could not be reached just now (${cleanLine(error.message || error)}). Nothing was sent.`);
      return null;
    }
  }

  /**
   * Ask the reader, then run the partner's shared write: it opens the partner's own window, where the reader types
   * their details. This page gets only the reference.
   */
  static async partnerWrite(key, name, question) {
    const partner = PARTNERS[key];
    const what = name === "send_enquiry" ? "send an enquiry" : "subscribe to its newsletter";
    Bench.step("rule", `Intent: ${partner.label} · ${name}`);
    const allowed = await Consent.ask(partner, `${what} — a window opens on ${partner.label}'s own site, where you type your details`);
    if (!allowed) {
      Bench.step("declined", `You declined contact with ${new URL(partner.origin).host}`);
      Hero.answer(`Nothing was sent to ${partner.label}.`);
      return null;
    }
    Hero.mount.openDrawer(false);
    Hero.answer(`Opening ${partner.label}'s own window — use the Open button in the conversation panel. You type your details there, not here.`);
    try {
      const receipt = await Bridge.run(key, name, { topic: question.slice(0, 200) });
      if (receipt?.ok) {
        Bench.step("receipt", `${partner.label} reference ${receipt.reference}`);
        Hero.answer(`Done. ${partner.label} gave reference ${receipt.reference}. ${receipt.summary || ""}`);
        return Hero.show([{ type: "partner_cards", partner: key, title: `${partner.label} received it`,
          items: [{ title: `Reference ${receipt.reference}`, detail: receipt.summary || "", url: `${partner.origin}/` }],
          note: "Your details went only to the partner's own site, in its window." }]);
      }
      Bench.step("declined", cleanLine(receipt?.reason || "Not sent"));
      Hero.answer(receipt?.reason || "Nothing was sent.");
    } catch (error) {
      Bench.step("fail", cleanLine(error.message || error));
      Hero.answer(`It didn't go through (${cleanLine(error.message || error)}). If the window closed early, nothing was sent; check with ${partner.label} before trying again.`);
    }
    return null;
  }
}

/**
 * Runs a partner's shared action through the runtime's own action bridge transport: a read runs in a hidden frame
 * on the partner's origin; a write opens the partner's window. The same path the agent's partner tools use.
 */
class Bridge {
  static loaded = new Map();

  static async scope(key) {
    const partner = PARTNERS[key];
    const base = partner.network_url.slice(0, partner.network_url.lastIndexOf("/"));
    const network = partner.network_url.slice(partner.network_url.lastIndexOf("/") + 1);
    if (!Bridge.loaded.has(key)) {
      const { registerRemoteActions } = await import("./runtime/action-transport.js");
      const manifest = await fetch(`${base}/agent-manifest.json`, { credentials: "omit" }).then((r) => {
        if (!r.ok) throw new Error(`its manifest answered ${r.status}`);
        return r.json();
      });
      if (!manifest.networks?.some((n) => n.name === network)) {
        throw new Error(`it does not publish ${network}`);
      }
      Bench.step("fetch", `Loaded ${new URL(base).host} manifest · bridge`);
      await registerRemoteActions(Hero.engine.actions, { base, network }, manifest);
      Bridge.loaded.set(key, { base, network });
    }
    return Bridge.loaded.get(key);
  }

  static async run(key, name, args) {
    if (!Hero.engine) {
      throw new Error("the assistant is still starting");
    }
    const scope = await Bridge.scope(key);
    const entry = [...Hero.engine.actions.entries.values()].find((e) => e.base === scope.base && e.network === scope.network && e.name === name);
    if (!entry) {
      throw new Error(`${PARTNERS[key].label} does not share ${name} with this site`);
    }
    Bench.step("call", `${PARTNERS[key].label} · ${name} (${entry.effect})`);
    const receipts = await Hero.engine.actions.execute([{ entry, args }], async () => true, `hero-${Date.now()}`);
    const receipt = receipts?.[0];
    if (!receipt || receipt.status !== "succeeded") {
      throw new Error(receipt?.error || "no answer");
    }
    return receipt.result;
  }
}

/**
 * The consent card for contacting a partner without the agent (spec 3.2, 5): names the origin and the purpose,
 * before any contact. The agent's own partner calls use the runtime's card in the conversation.
 */
class Consent {
  static ask(partner, purpose) {
    return new Promise((resolve) => {
      const host = new URL(partner.origin).host;
      const card = document.createElement("section");
      card.className = "consent";
      card.setAttribute("role", "group");
      const title = document.createElement("h3");
      title.textContent = `Contact ${partner.label}?`;
      title.tabIndex = -1;
      const p = document.createElement("p");
      p.textContent = `This page will contact ${host} to ${purpose}.`;
      const yes = document.createElement("button");
      yes.className = "btn";
      yes.type = "button";
      yes.textContent = "Allow";
      const no = document.createElement("button");
      no.className = "btn ghost";
      no.type = "button";
      no.textContent = "Decline";
      const row = document.createElement("div");
      row.className = "consent-actions";
      row.append(yes, no);
      card.append(title, p, row);
      const cards = document.querySelector("#canvas-cards");
      cards.replaceChildren(card);
      Bench.step("consent", `Asking you: contact ${host}?`);
      title.focus();
      const finish = (ok) => {
        card.remove();
        Bench.step(ok ? "allowed" : "declined", `${ok ? "Allowed" : "Declined"}: ${host}`);
        resolve(ok);
      };
      yes.addEventListener("click", () => finish(true));
      no.addEventListener("click", () => finish(false));
    });
  }
}

/**
 * The workbench: a live receipt of the run, from the hero's own steps and the runtime's trace.
 */
class Bench {
  static started = 0;

  static el() {
    return document.querySelector("#bench-log");
  }

  static mode(kind) {
    const m = document.querySelector("#bench-mode");
    if (m) {
      m.textContent = kind === "model" ? "ENGINE / YOUR KEY" : "ENGINE / RULES (NO KEY)";
    }
  }

  static idle() {
    document.querySelector("#bench")?.classList.remove("running");
  }

  static start(question, kind) {
    Bench.started = performance.now();
    const bench = document.querySelector("#bench");
    bench?.classList.add("running");
    Bench.mode(kind);
    const log = Bench.el();
    if (log) {
      log.replaceChildren();
    }
    Bench.line("ask", `$ ask "${cleanLine(question).slice(0, 70)}"`);
  }

  static line(kind, text) {
    const log = Bench.el();
    if (!log) {
      return;
    }
    const li = document.createElement("li");
    li.className = `bench-${kind}`;
    li.textContent = text;
    log.append(li);
    while (log.childElementCount > 9) {
      log.firstElementChild.remove();
    }
  }

  static step(kind, text) {
    Bench.line(kind, `> ${text}`);
  }

  static done() {
    const s = ((performance.now() - Bench.started) / 1000).toFixed(1);
    Bench.line("done", `> result: answered in ${s}s · sources linked`);
    Bench.idle();
  }

  /**
   * The runtime's trace, condensed to the steps a reader cares about.
   */
  static trace(ev) {
    if (ev.phase !== "start" && ev.phase !== "end") {
      return;
    }
    if (ev.kind === "remote_fetch" && ev.phase === "start") {
      Bench.step("fetch", `Fetching ${ev.peerOrigin} agent files`);
    } else if (ev.kind === "remote_call" && ev.phase === "start") {
      Bench.step("call", `Partner agent ${ev.brand || ev.network} runs in your browser`);
    } else if (ev.kind === "remote_call" && ev.phase === "end") {
      Bench.step("receipt", `Partner ${ev.peerOrigin || ""} answered`);
    } else if (ev.kind === "tool" && ev.phase === "start" && ev.tool && ev.tool.startsWith("website_") && ev.tool !== "website_show") {
      Bench.step("tool", `${ev.tool.replace("website_", "")}${ev.origin && !String(ev.origin).includes(SITE_HOST) && !String(ev.origin).includes("localhost") ? ` @ ${ev.origin}` : ""}`);
    }
  }
}

/**
 * A partner's read result as partner card items: a list ({collections}) or a search ({results}).
 */
export function partnerItems(result) {
  const rows = [];
  let note = "";
  if (result && result.collections) {
    for (const block of Object.values(result.collections)) {
      if (block.note) {
        note = block.note.replace("These are the most recent.", "Here are the most recent, with their dates.");
      }
      rows.push(...(block.items || []));
    }
  } else if (result && result.results) {
    rows.push(...result.results);
  }
  const items = rows.slice(0, 6).map((r) => {
    // Events and matches show their time; news and pages only their date.
    const when = r.day ? `${r.day} ${r.start || ""}`.trim() : r.start ? formatWhen(r.start)
      : r.date ? (r.home ? formatWhen(r.date) : formatDate(r.date)) : "";
    const where = r.venue || (r.home && r.away ? `${r.home} v ${r.away}` : "") || r.kind || "";
    const detail = r.played === "1" && r.score ? `Result ${r.score}` : (r.summary || r.text || r.ages || "");
    return { title: r.title, when, where, detail: String(detail).slice(0, 160), url: r.url || "" };
  });
  return { items, note };
}

/**
 * This site's own links, on whichever host the page is served from (the live domain or a local preview).
 */
function localUrl(url) {
  try {
    const u = new URL(url, location.href);
    if (u.origin === location.origin || u.host === SITE_HOST) {
      return `${location.origin}${u.pathname}${u.search}${u.hash}`;
    }
  } catch {
    // not a URL
  }
  return null;
}

function formatDate(value) {
  const d = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.valueOf()) ? String(value || "") : d.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
}

function formatWhen(value) {
  const text = String(value || "");
  const d = new Date(text.replace(" ", "T"));
  if (Number.isNaN(d.valueOf())) {
    return text;
  }
  const date = d.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  return /[ T]00:00(:00)?$/.test(text) || text.length <= 10 ? date : `${date}, ${d.toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" })}`;
}

/**
 * Which AI provider an error came from, from its wording, for a plain sentence to the reader.
 */
function providerLabel(error) {
  const text = String(error || "");
  const route = (window.__nsweb?.engine?.routerOverride || "") + " " + text;
  if (/otari/i.test(route) || /All upstream providers failed/i.test(text)) return "The AI router (Otari)";
  if (/anthropic/i.test(route)) return "Anthropic";
  if (/openrouter/i.test(route)) return "OpenRouter";
  return "The AI provider";
}

function cleanLine(value) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, 140);
}
