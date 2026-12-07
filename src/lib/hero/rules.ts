// No model: the hero still answers with a composed OpenUI page, built by rule from the same tools the model uses (the
// journal, and the partners through their bridges after the reader agrees). The page is OpenUI Lang, rendered by the
// same renderer, so a reader without a key sees the same kind of interface, only less tailored.
import { runTool, type ToolHost } from "./tools";
import type { HeroEvent } from "./engine";

const s = (text: unknown) => JSON.stringify(String(text ?? ""));

/**
 * Answer by rule. Returns an OpenUI Lang program.
 */
export async function rulesAnswer(question: string, host: ToolHost, emit: (e: HeroEvent) => void): Promise<string> {
  const q = question.toLowerCase();
  const progress = (id: string, name: string) => (state: any, label: string, detail?: string) => emit({ type: "tool", id, name, label, state, detail });
  const journalFirst = /\b(agentif\w*|challenge|journal|issue|post|wrote|written|mcp|orchestration|n8n|windmill)\b/.test(q);
  const club = !journalFirst && /\b(wpsc|sports? club|football|soccer|fixtures?|results?|matches|training|junior|programs?|venue hire|club)\b/.test(q);
  const group = !journalFirst && /\b(wpcg|community group|what'?s on|events?|local business(es)?|newsletter)\b/.test(q) && !club;
  if (/\b(subscribe|newsletter|sign me up)\b/.test(q) && group) {
    const r: any = await runTool("partner_action", { partner: "community_group", action: "subscribe_newsletter", topic: "Subscribe to the community newsletter" }, host, progress("w1", "partner_action"));
    return receiptPage("Wentworth Point Community Group", "Newsletter", r);
  }
  if (/\b(enquir\w*|inquir\w*|contact|message)\b/.test(q) && club) {
    const r: any = await runTool("partner_action", { partner: "sports_club", action: "send_enquiry", topic: question.slice(0, 200) }, host, progress("w2", "partner_action"));
    return receiptPage("Wentworth Point Sports Club", "Enquiry", r);
  }
  if (/\b(subscribe|newsletter|sign me up)\b/.test(q)) {
    await runTool("journal_signup", {}, host, progress("s1", "journal_signup"));
    return `root = Col([title, intro, next])
title = Title("New field notes, by email", "xl")
intro = Text("One email when a new piece is published. Brevo sends a confirmation first; nothing else arrives until you confirm. The form is just below.", "md", "muted")
next = Row([Button("What has the journal published?", null, "outline"), Button("Show me the agentic web challenge entry", null, "ghost")], 2, null, null, true)`;
  }
  if (club) {
    const request = /\b(program|junior|kids|training|timetable|sessions?)\b/.test(q) ? "programs" : "whats_on";
    const r: any = await runTool("sports_club", { request }, host, progress("p1", "sports_club"));
    return partnerPage("Wentworth Point Sports Club", "sports club", r, ["Send the sports club an enquiry", "What programs does the sports club run?"]);
  }
  if (group) {
    const r: any = await runTool("community_group", { request: "events" }, host, progress("p2", "community_group"));
    return partnerPage("Wentworth Point Community Group", "community group", r, ["Subscribe me to the community group newsletter", "Search the community group for local businesses"]);
  }
  const r: any = await runTool("journal_search", { query: /challenge|entry|agentic|agentif/.test(q) ? "agentified agentic web" : question }, host, progress("j1", "journal_search"));
  return journalPage(question, r.results || []);
}

function journalPage(question: string, results: any[]): string {
  if (!results.length) {
    return `root = Col([title, intro, next])
title = Title("The journal hasn't covered that yet", "xl")
intro = Text("Try a topic it writes about: agents, orchestration, workflows or the agentic web. Add your own AI key in the assistant's settings for a fuller, composed answer.", "md", "muted")
next = Row([Button("What has the journal published?", null, "outline"), Button("Show me the agentic web challenge entry", null, "ghost")], 2, null, null, true)`;
  }
  const cards = results.slice(0, 4).map((p, i) => `c${i} = Card([Col([Row([Badge("Issue ${String(p.issue).padStart(3, "0")}", "info"), Caption(${s(p.date)})], 2), Title(${s(p.title)}, "md")], 2), Text(${s(p.excerpt)}, "sm", "muted", null, null, null, null, 4), Row([Link("Read the issue", ${s(p.url)}), Spacer(), Caption(${s((p.tags || []).slice(0, 2).join(", "))})], 2)])`);
  return `root = Col([title, intro, grid, next])
title = Title(${s(results.length === 1 ? "One issue covers this" : `${results.length} issues cover this`)}, "xl")
intro = Text(${s(`From the journal, for “${question.slice(0, 80)}”. Add your own AI key in the assistant's settings and this page is composed for your exact question.`)}, "md", "muted")
grid = Grid([${cards.map((_, i) => `c${i}`).join(", ")}], 2, 280, 4)
${cards.join("\n")}
next = Row([Button("Summarise ${results[0].title.replace(/"/g, "'").slice(0, 60)}", null, "outline"), Button("What's on at the community group?", null, "ghost")], 2, null, null, true)`;
}

function partnerPage(name: string, short: string, r: any, follow: string[]): string {
  if (r?.declined) {
    return `root = Col([title, intro, next])
title = Title("Nothing was sent to the ${short}", "xl")
intro = Text("You declined the contact, so this page did not reach ${name}. You can still visit its website directly.", "md", "muted")
next = Row([Link("Open ${name}'s website", ${s(r.website || "")})], 2)`;
  }
  if (r?.error) {
    return `root = Col([title, intro])
title = Title("The ${short} didn't answer just now", "xl")
intro = Text(${s(`${name} could not be reached (${String(r.error).slice(0, 120)}). Nothing was sent.`)}, "md", "muted")`;
  }
  const result = r?.result || {};
  const rows: any[] = [];
  let note = "";
  for (const block of Object.values(result.collections || {}) as any[]) {
    if (block.note) note = block.note;
    for (const item of block.items || []) rows.push({ ...item, _label: block.label });
  }
  for (const item of result.results || []) rows.push(item);
  const items = rows.slice(0, 6).map((x, i) => {
    const when = x.day ? `${x.day} ${x.start || ""}`.trim() : formatWhen(x.start || x.date || "", Boolean(x.start || x.home));
    const where = x.venue || (x.home && x.away ? `${x.home} v ${x.away}` : "") || "";
    const result_ = x.played === "1" && x.score ? Badge(`Result ${x.score}`, "success") : x._label ? Badge(x._label, "neutral") : "";
    const detail = x.summary || x.ages || x.text || "";
    return `i${i} = Card([Col([Row([${[result_, when ? `Caption(${s(String(when).slice(0, 32))})` : ""].filter(Boolean).join(", ")}], 2), Title(${s(x.title)}, "md")], 2)${where ? `, Text(${s(where)}, "sm")` : ""}${detail ? `, Text(${s(String(detail).slice(0, 180))}, "sm", "muted", null, null, null, null, 3)` : ""}${x.url ? `, Link("Open on ${short.replace(/"/g, "")}'s site", ${s(x.url)})` : ""}])`;
  });
  return `root = Col([title, intro, grid, foot, next])
title = Title(${s(`What's on at the ${short}`)}, "xl")
intro = Row([Badge("Via ${name}'s agent", "info", "radio"), Caption(${s(note || "Read through its agentic-web bridge, on its own site, after you agreed.")})], 2, null, null, true)
grid = Grid([${items.map((_, i) => `i${i}`).join(", ")}], 3, 240, 4)
${items.join("\n")}
foot = Caption("Every link opens the item on ${name}'s own website.")
next = Row([${follow.map((f) => `Button(${s(f)}, null, "outline")`).join(", ")}], 2, null, null, true)`;
}

/** "Sat 24 Oct 2026, 8:00 am" for events and matches; the date alone for news and pages. */
function formatWhen(value: string, withTime: boolean): string {
  const d = new Date(String(value).replace(" ", "T"));
  if (!value || Number.isNaN(d.valueOf())) return String(value || "");
  const date = d.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  return withTime && !/[ T]00:00(:00)?$/.test(value) ? `${date}, ${d.toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" })}` : date;
}

function Badge(text: string, color: string) {
  return `Badge(${s(text)}, "${color}")`;
}

function receiptPage(name: string, what: string, r: any): string {
  const result = r?.result || {};
  if (r?.declined || !result.ok) {
    return `root = Col([title, intro])
title = Title("Nothing was sent", "xl")
intro = Text(${s(result.reason || r?.note || `The ${what.toLowerCase()} to ${name} was not sent.`)}, "md", "muted")`;
  }
  return `root = Col([title, card, next])
title = Title(${s(`${what} sent to ${name}`)}, "xl")
card = Card([Row([Badge("Reference", "success"), Title(${s(result.reference)}, "lg")], 2), Text(${s(result.summary || "Done.")}, "sm"), Caption("You typed your details in ${name}'s own window; this page only received the reference.")], "soft")
next = Row([Button("What's on at the community group?", null, "outline"), Button("What's happening at the sports club?", null, "ghost")], 2, null, null, true)`;
}
