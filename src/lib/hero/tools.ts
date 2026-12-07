// The hero's tools: what the model may look up or do before it writes the page. The journal is read from the site's
// own index; the partners are asked through their agentic-web bridges with the runtime's own transport (reads in a
// hidden frame on the partner's origin, writes in the partner's window), after the reader agrees on the hero.

export interface Partner {
  label: string;
  origin: string;
  network_url: string;
  reads: string[];
  writes: string[];
}

export interface ToolHost {
  /** Ask the reader before the first contact with a partner's origin. Resolves true when they allow it. */
  consent(partner: Partner, purpose: string): Promise<boolean>;
  /** Show the partner's Open button on the hero; resolves with the window the reader opened (spec: a click opens it). */
  windowPrompt(args: { url: string; origin: string; brand: string; signal?: AbortSignal }): Promise<Window>;
  /** Show the journal's own newsletter sign-up on the hero. */
  showSignup(): void;
  /** This turn's tool results, so a fallback engine reuses them instead of asking again. Set per turn by the engine. */
  cache?: Map<string, unknown>;
}

type Post = { id: string; issue: number; title: string; excerpt: string; date: string; tags: string[]; url: string; text: string };

let content: Promise<{ posts: Post[] }> | null = null;
function journal() {
  content ||= fetch("/site-content.json").then((r) => r.json());
  return content;
}

let partners: Promise<Record<string, Partner>> | null = null;
export function loadPartners() {
  partners ||= fetch("/aw/partners.json").then((r) => r.json());
  return partners;
}

const localUrl = (url: string) => {
  const u = new URL(url);
  return u.host === "automationworker.io" ? `${location.origin}${u.pathname}` : url;
};

/** The model's tools, in the OpenAI function format. */
export const TOOLS = [
  fn("journal_search", "Search the AutomationWorker journal's posts. Returns the best matches with title, date, tags, link and a passage. Use for any question about agents, orchestration, the agentic web, automation or what the journal has written.",
    { query: { type: "string", description: "Words from the question." } }, ["query"]),
  fn("journal_read", "Read one journal post in full: title, date, link and text. Use before summarising or quoting a post.",
    { id: { type: "string", description: "A post id from journal_search." } }, ["id"]),
  fn("community_group", "Ask the Wentworth Point Community Group's website (a partner agent site) through its agentic-web bridge: upcoming events, or a search of its pages, business directory and news. The reader is asked to allow the contact first.",
    { request: { type: "string", enum: ["events", "search"] }, query: { type: "string", description: "For search: a few words." } }, ["request"]),
  fn("sports_club", "Ask the Wentworth Point Sports Club's website (a partner agent site) through its agentic-web bridge: what's on (latest news, results and fixtures), its programs and training timetable, or a search of its pages, venues, roles and shop. The reader is asked to allow the contact first.",
    { request: { type: "string", enum: ["whats_on", "programs", "search"] }, query: { type: "string", description: "For search: a few words." } }, ["request"]),
  fn("partner_action", "Do something at a partner site for the reader, only when they ask: subscribe them to the community group's newsletter (community_group, subscribe_newsletter) or send the sports club an enquiry (sports_club, send_enquiry). A window opens on the partner's own site where the reader types their own details; you get only a reference. Never ask for or pass names, emails or phone numbers.",
    { partner: { type: "string", enum: ["community_group", "sports_club"] }, action: { type: "string", enum: ["subscribe_newsletter", "send_enquiry"] },
      topic: { type: "string", description: "What the request is about, in one sentence, no personal details." } }, ["partner", "action", "topic"]),
  fn("journal_signup", "Show the journal's own newsletter sign-up form on the page (the reader types their email there). Use when the reader wants AutomationWorker's newsletter.", {}, []),
];

function fn(name: string, description: string, properties: Record<string, unknown>, required: string[]) {
  return { type: "function", function: { name, description, parameters: { type: "object", properties, required, additionalProperties: false } } };
}

type Progress = (state: "running" | "done" | "failed" | "declined", label: string, detail?: string) => void;

/**
 * Run one tool. Never throws: a failure comes back to the model as {error}, so it can say so on the page.
 */
export async function runTool(name: string, args: Record<string, any>, host: ToolHost, progress: Progress): Promise<unknown> {
  const key = `${name}:${JSON.stringify(args)}`;
  const reads = name !== "partner_action" && name !== "journal_signup";
  if (reads && host.cache?.has(key)) return host.cache.get(key);
  const result = await runToolOnce(name, args, host, progress);
  if (reads) host.cache?.set(key, result);
  return result;
}

async function runToolOnce(name: string, args: Record<string, any>, host: ToolHost, progress: Progress): Promise<unknown> {
  try {
    switch (name) {
      case "journal_search": {
        progress("running", `Searching the journal for "${String(args.query || "").slice(0, 40)}"`);
        const out = search((await journal()).posts, String(args.query || ""));
        progress("done", `Journal: ${out.length} match${out.length === 1 ? "" : "es"}`);
        return { results: out };
      }
      case "journal_read": {
        const post = (await journal()).posts.find((p) => p.id === args.id);
        if (!post) return { error: `No post with id ${args.id}.` };
        progress("done", `Read "${post.title}"`);
        return { id: post.id, issue: post.issue, title: post.title, date: post.date, url: localUrl(post.url), text: post.text.slice(0, 8000) };
      }
      case "community_group":
      case "sports_club": {
        const key = name === "community_group" ? "wpcg" : "wpsc";
        const action = key === "wpcg" ? (args.request === "events" ? "list_events" : "search_site")
          : args.request === "whats_on" ? "whats_on" : args.request === "programs" ? "list_programs" : "search_site";
        return await partnerCall(key, action, action === "search_site" ? { query: String(args.query || "").slice(0, 200) } : {}, host, progress);
      }
      case "partner_action": {
        const key = args.partner === "community_group" ? "wpcg" : "wpsc";
        return await partnerCall(key, String(args.action), { topic: String(args.topic || "").slice(0, 200) }, host, progress);
      }
      case "journal_signup":
        host.showSignup();
        progress("done", "Newsletter sign-up shown");
        return { shown: true, note: "The sign-up form is on the page; the reader types their email there." };
      default:
        return { error: `Unknown tool ${name}.` };
    }
  } catch (error: any) {
    progress("failed", `${name} failed`, String(error?.message || error));
    return { error: String(error?.message || error) };
  }
}

const STOP = new Set("the and are can you your for with what how why who when where which this that from have has had did does not but about into tonight today please show tell give book table".split(" "));

function search(posts: Post[], query: string) {
  const words = query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !STOP.has(w));
  return posts.map((p) => {
    const title = p.title.toLowerCase();
    const body = `${p.excerpt} ${p.text}`.toLowerCase();
    const score = words.reduce((s, w) => s + 3 * (title.split(w).length - 1) + Math.min(5, body.split(w).length - 1), 0);
    return { p, score };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 5)
    .map(({ p }) => ({ id: p.id, issue: p.issue, title: p.title, date: p.date, tags: p.tags, url: localUrl(p.url), excerpt: p.excerpt }));
}

// The agentic-web runtime's transport, the same module instance the page's runtime uses (loaded at run time).
const TRANSPORT = "/runtime/action-transport.js";

const allowed = new Set<string>();
const loaded = new Map<string, Promise<{ base: string; network: string }>>();

/**
 * One partner action through its bridge, with the runtime's transport. Reads run in a hidden frame on the partner's
 * origin; writes open the partner's window from a button on the hero.
 */
async function partnerCall(key: string, action: string, args: Record<string, unknown>, host: ToolHost, progress: Progress) {
  const partner = (await loadPartners())[key];
  const write = partner.writes.includes(action);
  const host_ = new URL(partner.origin).host;
  if (!allowed.has(partner.origin)) {
    progress("running", `Asking you before contacting ${partner.label}`);
    const purpose = write ? `do this for you: ${action.replace(/_/g, " ")} (its own window opens for your details)`
      : `read its public ${action.replace(/_/g, " ")}; nothing about you is sent`;
    if (!(await host.consent(partner, purpose))) {
      progress("declined", `You declined contact with ${host_}`);
      return { declined: true, note: `The reader declined contact with ${partner.label}. Nothing was sent.` };
    }
    allowed.add(partner.origin);
  }
  const engine = (window as any).__nsweb?.engine;
  if (!engine) throw new Error("the agentic-web runtime is still starting");
  const scope = await (loaded.get(key) || loaded.set(key, register(partner, engine)).get(key)!);
  const entry = [...engine.actions.entries.values()].find((e: any) => e.base === scope.base && e.network === scope.network && e.name === action);
  if (!entry) throw new Error(`${partner.label} does not share ${action} with this site`);
  progress("running", `${partner.label} · ${action.replace(/_/g, " ")} on ${host_}`);
  const transport: any = await import(/* @vite-ignore */ TRANSPORT);
  const previous = transport.getActionWindowPrompt?.();
  if (write) transport.setActionWindowPrompt(host.windowPrompt);
  try {
    const receipts = await engine.actions.execute([{ entry, args }], async () => true, `hero-${Date.now()}`);
    const r = receipts?.[0];
    if (!r || r.status !== "succeeded") throw new Error(r?.error || "no answer");
    progress("done", write ? `${partner.label}: ${r.result?.ok ? `reference ${r.result.reference}` : "not sent"}` : `${partner.label} answered`);
    return { partner: partner.label, website: `${partner.origin}/`, result: r.result };
  } finally {
    if (write) transport.setActionWindowPrompt(previous || null);
  }
}

async function register(partner: Partner, engine: any) {
  const base = partner.network_url.slice(0, partner.network_url.lastIndexOf("/"));
  const network = partner.network_url.slice(partner.network_url.lastIndexOf("/") + 1);
  const manifest = await fetch(`${base}/agent-manifest.json`, { credentials: "omit" }).then((r) => {
    if (!r.ok) throw new Error(`its manifest answered ${r.status}`);
    return r.json();
  });
  const transport: any = await import(/* @vite-ignore */ TRANSPORT);
  await transport.registerRemoteActions(engine.actions, { base, network }, manifest);
  return { base, network };
}
