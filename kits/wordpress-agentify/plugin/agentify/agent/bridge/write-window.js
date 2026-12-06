// A write this site shares with other agent sites, such as an enquiry or a newsletter subscription.
// Generic: the fields, wording and callers come from ../agentify.json. Based on the agentic-web skill's
// templates/bridge/write-window.js.
//
// A partner's write runs in a window on this site that the visitor sees, not in the partner's page. It shows what
// will happen and a form for the visitor's own details, then sends them to this site's own endpoint. The calling
// assistant gets back only a reference and what was done, never what the visitor typed.

/**
 * One shared write, made in one call, in this site's window.
 */
export class WriteWindow {
  /**
   * Describe the shared write for the bridge.
   *
   * :param write: The write's config: name, title, description, purpose, confirm_label, fields, callers.
   * :param config: The whole site config (site name, test tag).
   * :param api: The site's endpoints.
   * :return: The action definition.
   */
  static definition(write, config, api) {
    return {
      name: write.name,
      description: `${write.description} Call it only when the visitor asks. A window opens on ${config.site.name}'s website, where the visitor checks it and types their own details, so never ask for their name, email or phone. Put only what the request is about in "topic". Returns a reference and what was done, or ok false with the reason, such as the visitor cancelling.`,
      effect: write.effect || "write",
      availability: "bridge",
      callerOrigins: write.callers,
      confirmsInWindow: true,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["topic"],
        properties: {
          topic: { type: "string", maxLength: 200, description: "What the request is about, in one sentence. No personal details." },
        },
      },
      execute: (args, context) => WriteWindow.start(write, config, api, args, context),
    };
  }

  /**
   * Refuse a caller the config does not list; otherwise ask the visitor in this window.
   */
  static start(write, config, api, args, context) {
    const caller = context?.callerOrigin || "";
    if (!(write.callers || []).includes(caller)) {
      return { ok: false, reason: `${config.site.name} does not take this request from ${WriteWindow.hostOf(caller)}.` };
    }
    const state = { write, config, api, caller, topic: String(args.topic || "").slice(0, 200), done: false };
    return new Promise((resolve) => WriteWindow.showForm(state, resolve));
  }

  /**
   * Show what will happen and the details form, and wait for the visitor.
   */
  static showForm(state, resolve) {
    state.resolve = resolve;
    document.title = `${state.write.title} - ${state.config.site.name}`;
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = new URL("./window.css", import.meta.url).href;
    document.head.append(sheet);
    const header = document.createElement("header");
    header.append(WriteWindow.element("span", state.config.site.org || state.config.site.name, "brand"));
    const box = WriteWindow.element("main", "");
    const intro = WriteWindow.element("section", "", "intro");
    intro.append(
      WriteWindow.element("h1", state.write.title),
      WriteWindow.element("p", `The assistant on ${WriteWindow.hostOf(state.caller)} asked ${state.config.site.name} to do this for you. Type your details here, not in the chat. When you confirm, that chat gets only a reference, not your details.`),
    );
    const summary = WriteWindow.element("section", "", "panel");
    summary.setAttribute("aria-label", "What you are confirming");
    summary.append(WriteWindow.element("p", state.write.purpose));
    if (state.topic) {
      summary.append(WriteWindow.element("p", `About: ${state.topic}`));
    }
    box.append(intro, summary, WriteWindow.form(state, box));
    document.body.append(header, box);
    state.form.elements[state.write.fields[0].name].focus();
  }

  /**
   * The details form: the configured fields, consent, a hidden honeypot, confirm and Cancel.
   */
  static form(state, box) {
    const form = WriteWindow.element("form", "", "panel");
    form.noValidate = true;
    state.form = form;
    state.messages = { request: WriteWindow.message("request") };
    state.messages.request.setAttribute("role", "alert");
    const fieldset = document.createElement("fieldset");
    fieldset.append(WriteWindow.element("legend", "Your details"));
    for (const field of state.write.fields) {
      fieldset.append(WriteWindow.field(state, field));
    }
    const consent = WriteWindow.field(state, { name: "consent", type: "checkbox", required: true,
      label: `I agree to send these details to ${state.config.site.org || state.config.site.name} so they can reply.` });
    const trap = document.createElement("input");
    trap.name = "website";
    trap.tabIndex = -1;
    trap.autocomplete = "off";
    trap.className = "trap";
    trap.setAttribute("aria-hidden", "true");
    const confirmButton = WriteWindow.element("button", state.write.confirm_label || "Send");
    confirmButton.type = "submit";
    const cancelButton = WriteWindow.element("button", "Cancel", "secondary");
    cancelButton.type = "button";
    const actions = WriteWindow.element("div", "", "actions");
    actions.append(confirmButton, cancelButton);
    form.append(state.messages.request, fieldset, consent, trap, actions);
    form.addEventListener("submit", (event) => WriteWindow.submit(state, box, event));
    cancelButton.addEventListener("click", () => WriteWindow.cancel(state, box));
    return form;
  }

  /**
   * One labelled input (text, email, tel, textarea or checkbox) with its error line.
   */
  static field(state, field) {
    const id = `write-${field.name}`;
    const wrap = WriteWindow.element("div", "", field.type === "checkbox" ? "field check" : "field");
    const label = WriteWindow.element("label", field.label + (field.required ? "" : " (optional)"));
    label.htmlFor = id;
    const input = document.createElement(field.type === "textarea" ? "textarea" : "input");
    input.id = id;
    input.name = field.name;
    if (field.type !== "textarea") input.type = field.type || "text";
    if (field.autocomplete) input.autocomplete = field.autocomplete;
    if (field.maxLength) input.maxLength = field.maxLength;
    if (field.type === "textarea" && field.name === "message" && state.topic) input.value = state.topic;
    input.required = Boolean(field.required);
    state.messages[field.name] = WriteWindow.message(field.name);
    input.setAttribute("aria-describedby", state.messages[field.name].id);
    if (field.type === "checkbox") wrap.append(input, label, state.messages[field.name]);
    else wrap.append(label, input, state.messages[field.name]);
    return wrap;
  }

  /**
   * The checks the site's endpoint also runs, so the visitor sees them before sending.
   */
  static errors(state, details, consent) {
    const errors = {};
    for (const field of state.write.fields) {
      const value = String(details[field.name] || "").trim();
      if (field.required && !value) errors[field.name] = `Please fill in ${field.label.toLowerCase()}.`;
      else if (value && field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) errors[field.name] = "Please enter a valid email address.";
    }
    if (!consent) errors.consent = "Please tick the box so we can send your details.";
    return errors;
  }

  /**
   * Check the details, send them to this site, and give the calling chat only the reference.
   */
  static async submit(state, box, event) {
    event.preventDefault();
    if (state.done || state.sending) return;
    const details = {};
    for (const field of state.write.fields) details[field.name] = state.form.elements[field.name].value;
    const consent = state.form.elements.consent.checked;
    const errors = WriteWindow.errors(state, details, consent);
    WriteWindow.showErrors(state, errors);
    if (Object.keys(errors).length) return;
    state.sending = true;
    let reply;
    try {
      const response = await fetch(state.api.write(state.write.name), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fields: details, topic: state.topic, caller: state.caller, consent: true,
          website: state.form.elements.website.value }),
      });
      reply = await response.json();
    } catch {
      reply = { ok: false, reason: "The site could not be reached. Nothing was sent; please try again." };
    }
    state.sending = false;
    if (!reply.ok) {
      WriteWindow.showErrors(state, { request: reply.reason || "The site could not take this request." });
      return;
    }
    state.done = true;
    const done = WriteWindow.element("section", "", "confirmation");
    done.append(
      WriteWindow.element("h2", "Sent"),
      WriteWindow.element("p", `Your reference is ${reply.reference}. ${reply.summary || ""}`),
      WriteWindow.element("p", `This window closes now. The chat on ${WriteWindow.hostOf(state.caller)} shows the reference too.`),
    );
    box.replaceChildren(done);
    state.resolve({ ok: true, reference: reply.reference, summary: reply.summary,
      note: "Done. The visitor checked it and typed their details in this site's window, which has now closed." });
  }

  /**
   * Show each error under its field and focus the first.
   */
  static showErrors(state, errors) {
    let first = null;
    for (const name of Object.keys(state.messages)) {
      const text = errors[name] || "";
      state.messages[name].textContent = text;
      state.messages[name].hidden = !text;
      const input = state.form.elements[name];
      if (input && input.setAttribute) {
        input.setAttribute("aria-invalid", text ? "true" : "false");
        if (text && !first) first = input;
      }
    }
    first?.focus();
  }

  /**
   * End without a change after Cancel.
   */
  static cancel(state, box) {
    if (state.done) return;
    state.done = true;
    const notice = WriteWindow.element("section", "", "panel");
    notice.append(WriteWindow.element("h2", "Cancelled"),
      WriteWindow.element("p", `Nothing was sent. This window closes now, and the chat on ${WriteWindow.hostOf(state.caller)} carries on.`));
    box.replaceChildren(notice);
    state.resolve({ ok: false, reason: "The visitor cancelled in this site's window. Nothing was sent." });
  }

  static hostOf(origin) {
    try {
      return new URL(origin).host;
    } catch {
      return "another site";
    }
  }

  static message(name) {
    const line = WriteWindow.element("p", "", "error");
    line.id = `write-error-${name}`;
    line.hidden = true;
    return line;
  }

  static element(tag, text, className = "") {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
}
