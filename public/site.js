// Mounts the assistant on the blog's home page (FE-122). Loaded with <script type="module" src="/site.js">.
// It imports the page object from page.js, by the same URL site-actions.js uses.
import { App } from "./page.js";

/**
 * Boots the browser runtime in the page's assistant section.
 *
 * It points the runtime at this folder, so the manifest, network and actions load from
 * the same place as the page. Before each irreversible action, it shows its own
 * confirmation dialog, written for the visitor.
 */
export class AssistantMount {
  /**
   * The first chat message once the visitor has a key: what the assistant can do here.
   */
  static GREETING = "Hi — I'm the Automationworker assistant. Ask me about the journal, the agentic web, or the two community sites I'm connected to.";

  /**
   * The confirmation dialog's words for each irreversible action. Name each button after
   * what it does, so that "Cancel" never has two meanings. With no irreversible action,
   * leave this empty.
   */
  static DIALOGS = {
    "subscribe": {
      title: "Subscribe to Automationworker?",
      sentence: "We will ask Brevo to email a confirmation link to this address. Nothing else arrives until you click it.",
      confirm: "Send the confirmation email",
      decline: "Don't subscribe",
    },
  };

  /**
   * The D10 visitor copy (welcome note and BYOK blurb), filled in from assistant.yaml by scripts/agent-sync.mjs.
   */
  static COPY = { opening: AssistantMount.GREETING, byok: "" };

  /**
   * Boot the runtime, wire the conversation drawer, and report the result in the status line.
   *
   * The hero on the home page (hero.js) asks through the same engine: a question goes into this chat, so consent
   * cards and partner windows appear here, while the generative UI renders on the page.
   *
   * :return: The runtime engine, or null when boot failed.
   */
  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    AssistantMount.wireDrawer();
    try {
      AssistantMount.COPY = await fetch(new URL("aw/copy.json", siteBase)).then((r) => r.json());
    } catch {
      // The built-in greeting stays.
    }
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.trace = booted.trace;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      AssistantMount.watchTurns(booted.engine);
      const needsKey = !AssistantMount.modelReady();
      status.textContent = needsKey
        ? "No AI key yet: the journal still answers, and connected sites answer with your OK. Add your own key in ⚙ AI model settings for the full agent."
        : "Your AI key is connected. Ask anything — the journal, or the connected community sites.";
      AssistantMount.addSuggestions();
      AssistantMount.addByokNote();
      AssistantMount.greet();
      document.dispatchEvent(new CustomEvent("aw:assistant-ready", { detail: { engine: booted.engine, trace: booted.trace } }));
      return booted.engine;
    } catch (error) {
      status.textContent = "The assistant could not load. You can still read and use the page directly.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * True when the visitor has a usable model: a real key on a real router, or the published mock in tests.
   */
  static modelReady() {
    const engine = AssistantMount.engine;
    return Boolean(engine) && (engine.mockLLM || (engine.byokKey && engine.byokKey !== "demo"));
  }

  /**
   * Open and close the conversation drawer from any [data-open-conversation] or [data-close-conversation] button.
   */
  static wireDrawer() {
    for (const button of document.querySelectorAll("[data-open-conversation]")) {
      button.addEventListener("click", () => AssistantMount.openDrawer(true));
    }
    for (const button of document.querySelectorAll("[data-close-conversation]")) {
      button.addEventListener("click", () => AssistantMount.closeDrawer());
    }
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !document.querySelector("#aw-drawer")?.hidden && !document.querySelector("dialog[open]")) {
        AssistantMount.closeDrawer();
      }
    });
    // Saving AI settings reloads the page: reopen the conversation the reader had open.
    try {
      if (sessionStorage.getItem("aw-drawer") === "open") {
        AssistantMount.openDrawer(false);
      }
    } catch {
      // storage blocked: the drawer starts closed
    }
  }

  static openDrawer(focusInput = false) {
    const drawer = document.querySelector("#aw-drawer");
    if (!drawer) {
      return;
    }
    drawer.hidden = false;
    document.body.classList.add("aw-drawer-open");
    try {
      sessionStorage.setItem("aw-drawer", "open");
    } catch {
      // storage blocked
    }
    for (const b of document.querySelectorAll("[data-open-conversation]")) {
      b.setAttribute("aria-expanded", "true");
    }
    if (focusInput) {
      setTimeout(() => document.querySelector("#ns-input")?.focus(), 50);
    }
  }

  static closeDrawer() {
    const drawer = document.querySelector("#aw-drawer");
    if (drawer) {
      drawer.hidden = true;
    }
    document.body.classList.remove("aw-drawer-open");
    try {
      sessionStorage.removeItem("aw-drawer");
    } catch {
      // storage blocked
    }
    for (const b of document.querySelectorAll("[data-open-conversation]")) {
      b.setAttribute("aria-expanded", "false");
    }
  }

  /**
   * Ask through the chat, as if the visitor typed it: the turn, its consent cards and any partner window show in
   * the conversation.
   *
   * :param question: The visitor's question.
   */
  static send(question) {
    const input = document.querySelector("#ns-input");
    const send = document.querySelector("#ns-send");
    if (!input || !send) {
      return false;
    }
    AssistantMount.openDrawer(false);
    input.value = question;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    send.click();
    return true;
  }

  /**
   * Tell the page when a model turn starts and ends, with its final text, so the hero can show it.
   *
   * :param engine: The runtime engine.
   */
  static watchTurns(engine) {
    const run = engine.runTurn.bind(engine);
    engine.runTurn = async (text, options) => {
      document.dispatchEvent(new CustomEvent("aw:turn-start", { detail: { text } }));
      try {
        const result = await run(text, options);
        document.dispatchEvent(new CustomEvent("aw:turn-end", { detail: { text: result?.text || "" } }));
        return result;
      } catch (error) {
        document.dispatchEvent(new CustomEvent("aw:turn-end", { detail: { error: String(error.message || error) } }));
        throw error;
      }
    };
  }

  /**
   * A plain note from the site in the chat, under whatever the runtime showed (such as a provider error).
   */
  static noteInChat(text) {
    const msgs = document.querySelector("#ns-msgs");
    if (!msgs) {
      return;
    }
    const note = document.createElement("div");
    note.className = "ns-msg bot aw-note";
    note.textContent = text;
    msgs.append(note);
    msgs.scrollTop = msgs.scrollHeight;
  }

  /**
   * On a phone the drawer covers the page; close it so the reader sees the answer drawn there.
   */
  static closeDrawerOnSmallScreens() {
    if (window.matchMedia && window.matchMedia("(max-width: 760px)").matches) {
      AssistantMount.closeDrawer();
    }
  }

  /**
   * The D10 BYOK note, next to the AI model settings.
   */
  static addByokNote() {
    const settings = document.querySelector('#agent-app [data-ns-slot="settings"]');
    if (!settings || !AssistantMount.COPY.byok || settings.querySelector(".aw-byok")) {
      return;
    }
    const note = document.createElement("p");
    note.className = "aw-byok";
    note.textContent = AssistantMount.COPY.byok;
    settings.prepend(note);
  }

  /**
   * Questions a reader can send with one tap. Each is answerable from the posts; the last shows the confirmed action.
   */
  static SUGGESTIONS = [
    "Show me the agentic web challenge entry",
    "What's on at the community group?",
    "What's happening at the sports club?",
    "Send the sports club an enquiry",
  ];

  /**
   * Add the suggestion chips above the chat input. A tap sends the question through the chat's own input and Send
   * button, so it follows exactly the same path as typing it; the chips go away after the first question.
   */
  static addSuggestions() {
    const bar = document.querySelector("#agent-app .ns-inputbar");
    const input = document.querySelector("#ns-input");
    const send = document.querySelector("#ns-send");
    if (!bar || !input || !send) {
      return;
    }
    const chips = document.createElement("div");
    chips.className = "assistant-chips";
    chips.setAttribute("aria-label", "Suggested questions");
    for (const question of AssistantMount.SUGGESTIONS) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.textContent = question;
      chip.addEventListener("click", () => {
        input.value = question;
        send.click();
      });
      chips.append(chip);
    }
    bar.before(chips);
    // Any question sent, typed or tapped, starts the conversation: the input is empty once the chat has taken it.
    const startedCheck = () => setTimeout(() => { if (!input.value) chips.remove(); }, 0);
    send.addEventListener("click", startedCheck);
    input.addEventListener("keydown", (event) => { if (event.key === "Enter") startedCheck(); });
  }

  /**
   * Replace the runtime's general first chat message with GREETING. "New chat" keeps the
   * first message, so the greeting stays for the whole visit.
   */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.COPY.opening || AssistantMount.GREETING;
    }
  }

  /**
   * Ask the visitor to confirm actions before they run. One of this page's actions listed
   * in DIALOGS gets this page's dialog. Anything else, such as a partner site's action,
   * gets the runtime's own dialog.
   *
   * :param items: The actions waiting for confirmation, each with action, origin, effect
   *   and arguments.
   * :return: True when the visitor confirms.
   * :raises Error: The site's reason, when its own check refuses the action, or when a
   *   chat form bundles one of this page's DIALOGS actions with other actions.
   */
  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    // This page's dialog shows one action with its details and runs the site's own check.
    // A chat form that bundles such an action with others would skip both, so nothing
    // runs.
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    // A partner's action can have the same name as one of this page's. It gets the
    // runtime's dialog, which names the partner's origin, and this page's check never runs.
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        // A dialog would offer a button that cannot work. The runtime runs nothing
        // and gives the agent this reason as an "Error from tool" message.
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Ask the visitor, with the runtime's consent card, whether to contact a partner site.
   * Focus the card while it waits, then put focus back in the chat.
   *
   * :param info: What the card shows, such as the partner's label and host and the request.
   * :return: The card's answer, unchanged: "allow", "always" or "decline". The runtime
   *   allows the call when this returns nothing.
   */
  static async consent(info) {
    // defaultConsent() adds the card at once. The card has no role, and the stylesheet
    // hides the status line while it waits, so name the card and focus its title.
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    // Answering the card removes its buttons, so focus may fall to the page body.
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /**
   * Name the newest consent card after its title, for screen readers. Move focus to that
   * title when focus is in the chat or on the page body, not from the page's own form.
   */
  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    // A visitor typing in the page's own form keeps focus, and their keystrokes.
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    // tabIndex -1 lets the title take focus. Enter cannot activate a title, so a stray
    // Enter answers nothing.
    title.tabIndex = -1;
    title.focus();
  }

  /**
   * Work out what the dialog says for one action: its words from DIALOGS, the readable
   * details and the exact call. This is plain data, so tests can check it.
   *
   * :param item: An action waiting for confirmation, with action, origin, effect and
   *   arguments.
   * :return: The title, sentence, button labels, details, exact call text and the
   *   site's refusal, if any.
   */
  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      // The dialog then opens the exact call, and the visitor decides.
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details: details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  /**
   * Give the readable details of one irreversible action, such as items, total, name,
   * email and what undoing it would cost, from the page's own read-only operations, so
   * no rule is copied here. When the operation's own check refuses the call, return
   * {refusal: reason}, and review() opens no dialog.
   *
   * :param action: The action name.
   * :param args: The action's arguments.
   * :return: Details by label, {refusal: reason}, or {} when the action has none.
   */
  static reviewDetails(action, args) {
    if (action === "subscribe") {
      const check = App.page.checkSubscribe(args.email);
      if (!check.ok) {
        return {refusal: check.reason};
      }
      return {
        "Email": check.email,
        "List": "Automation Worker newsletter (new issues only)",
        "What happens": "Brevo sends a confirmation email; you can unsubscribe in one click.",
      };
    }
    return {};
  }

  /**
   * Open the confirmation dialog: a question, a plain sentence, the readable details,
   * the exact call under "Technical details", and two buttons.
   *
   * :param content: What the dialog says, from dialogContent().
   * :param resolve: Receives true when the visitor confirms, and false otherwise.
   */
  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    // Start on the heading, which Enter cannot activate, so a stray Enter confirms nothing.
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      // Without readable details, open the exact call, so the visitor still sees it.
      exact.open = true;
    }
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    // Escape also closes the dialog, without "confirm".
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  /**
   * Remove the closed dialog and report the visitor's choice.
   *
   * :param dialog: The dialog that just closed.
   * :param resolve: Receives true when the visitor pressed the confirm button.
   */
  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  /**
   * Put focus back in the chat input when a dialog or the consent card left it on the
   * page body. A chat form disables its controls when it is sent, so focus can fall to
   * the body, and the next Tab would start at the top of the page.
   */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

// Boot only in a browser. Node tests import this file to check the dialog's words.
if (typeof window !== "undefined") {
  if (document.querySelector("#hero")) {
    import("./hero.js").then(({ Hero }) => Hero.start(AssistantMount)).catch((error) => console.error("Hero failed", error));
  }
  await AssistantMount.start();
}
