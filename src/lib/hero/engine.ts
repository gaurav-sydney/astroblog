// The generative hero's engine (FE-182): a question in, an OpenUI page out, streamed. It is its own surface: it never
// uses the chat. It gathers facts with tools (the journal, and the two partner sites through their agentic-web
// bridges, after the reader agrees), then the model writes the answer as OpenUI Lang, which the hero renders while it
// streams.
//
// Engines, in order, each falling back to the next when it is missing or fails:
//   byok    the reader's own key and model, as set in the assistant's settings (the runtime's saved profile)
//   server  the site's capped engine at /api/hero.php, when it is switched on (testing and the challenge window)
//   rules   no model: an OpenUI page composed from the same tools' results by rule (rules.ts)
import { TOOLS, runTool, type ToolHost } from "./tools";
import { rulesAnswer } from "./rules";

export type Engine = "byok" | "server" | "rules";

export type HeroEvent =
  | { type: "engine"; engine: Engine; label: string }
  | { type: "tool"; id: string; name: string; label: string; state: "running" | "done" | "failed" | "declined"; detail?: string }
  | { type: "text"; text: string }
  | { type: "fallback"; from: Engine; to: Engine; reason: string }
  | { type: "done" }
  | { type: "error"; message: string };

type Message = { role: "system" | "user" | "assistant" | "tool"; content: string | null; tool_calls?: ToolCall[]; tool_call_id?: string };
type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

export interface Turn {
  question: string;
  context?: string;               // form values or the follow-up's context, from the page
  history: { question: string; answer: string }[];
}

const ANTHROPIC = "https://api.anthropic.com/v1";
const PRESETS: Record<string, string> = { "api.anthropic.com": "claude-haiku-5-5" };

/**
 * The reader's own inference settings, from the booted agentic-web runtime (the same ⚙ settings the chat uses).
 */
function readerSetup(): { baseUrl: string; model: string; key: string } | null {
  const engine = (window as any).__nsweb?.engine;
  const key = engine?.byokKey;
  if (!key || key === "demo") return null;
  let baseUrl = String(engine.routerOverride || "").replace(/\/$/, "");
  if (!baseUrl && /^sk-ant-/.test(key)) baseUrl = ANTHROPIC;
  if (!baseUrl) baseUrl = "https://api.otari.ai/api/v1";
  const host = new URL(baseUrl).host;
  const model = String(engine.modelOverride || "") || PRESETS[host] || "alibaba/qwen3.8-flash";
  return { baseUrl, model, key };
}

let serverStatus: Promise<boolean> | null = null;
function serverEnabled(): Promise<boolean> {
  serverStatus ||= fetch("/api/hero.php", { credentials: "omit" })
    .then((r) => (r.ok ? r.json() : { enabled: false }))
    .then((s) => Boolean(s.enabled))
    .catch(() => false);
  return serverStatus;
}

/**
 * Which engine answers first.
 */
export async function pickEngine(): Promise<Engine> {
  if (readerSetup()) return "byok";
  if (await serverEnabled()) return "server";
  return "rules";
}

/**
 * One streamed chat completion. Returns the assistant message (text and tool calls); calls onText with the text so far.
 */
async function complete(engine: Engine, messages: Message[], withTools: boolean, onText: (t: string) => void, signal: AbortSignal) {
  const body: any = { messages, max_tokens: 4000, stream: true };
  if (withTools) {
    body.tools = TOOLS;
    body.tool_choice = "auto";
  }
  let url: string;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (engine === "byok") {
    const setup = readerSetup();
    if (!setup) throw new Error("no key");
    url = `${setup.baseUrl}/chat/completions`;
    body.model = setup.model;
    headers.Authorization = `Bearer ${setup.key}`;
    if (new URL(setup.baseUrl).host === "api.anthropic.com") headers["anthropic-dangerous-direct-browser-access"] = "true";
  } else {
    url = "/api/hero.php";
  }
  const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal, credentials: "omit" });
  if (!response.ok || !response.body) {
    let detail = "";
    try { detail = (await response.text()).slice(0, 300); } catch { /* none */ }
    throw new Error(`${engine === "byok" ? "Your AI provider" : "The site's AI engine"} answered ${response.status}${detail ? `: ${detail}` : ""}`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  const calls: ToolCall[] = [];
  let streamError = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (line.startsWith("{") && line.includes('"error"')) {   // a provider's JSON error body, not an event
        try { const j = JSON.parse(line); streamError = j.error?.message || JSON.stringify(j.error); } catch { /* not JSON */ }
        continue;
      }
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") continue;
      let json: any;
      try { json = JSON.parse(data); } catch { continue; }
      if (json.error) streamError = json.error.message || JSON.stringify(json.error);
      const delta = json.choices?.[0]?.delta;
      if (!delta) continue;
      if (delta.content) {
        text += delta.content;
        onText(text);
      }
      for (const tc of delta.tool_calls || []) {
        const i = tc.index ?? calls.length;
        calls[i] ||= { id: tc.id || `call_${i}`, type: "function", function: { name: "", arguments: "" } };
        if (tc.id) calls[i].id = tc.id;
        if (tc.function?.name) calls[i].function.name += tc.function.name;
        if (tc.function?.arguments) calls[i].function.arguments += tc.function.arguments;
      }
    }
  }
  if (streamError && !text && !calls.length) throw new Error(streamError);
  return { text, calls: calls.filter(Boolean) };
}

/**
 * Answer one question on the hero. Emits events as it goes; the last text event is the OpenUI page.
 */
export async function answer(turn: Turn, prompt: string, host: ToolHost, emit: (e: HeroEvent) => void, signal: AbortSignal) {
  let engine = await pickEngine();
  // One turn's tool results, shared by every engine it falls back to: a partner is contacted once per question.
  host.cache = new Map();
  for (;;) {
    emit({ type: "engine", engine, label: engineLabel(engine) });
    try {
      if (engine === "rules") {
        const page = await rulesAnswer(turn.question, host, emit);
        emit({ type: "text", text: page });
        emit({ type: "done" });
        return;
      }
      await modelAnswer(engine, turn, prompt, host, emit, signal);
      emit({ type: "done" });
      return;
    } catch (error: any) {
      if (signal.aborted) return;
      const next: Engine = engine === "byok" && (await serverEnabled()) ? "server" : "rules";
      if (engine === "rules") {
        emit({ type: "error", message: String(error?.message || error) });
        return;
      }
      emit({ type: "fallback", from: engine, to: next, reason: shortReason(String(error?.message || error)) });
      engine = next;
    }
  }
}

/** A provider error as a few plain words; the full text stays in the details. */
function shortReason(message: string): string {
  if (/upstream providers failed|502|503|overloaded/i.test(message)) return "its service was unavailable";
  if (/401|403|invalid.*key|authentication/i.test(message)) return "the key was refused";
  if (/429|rate|limit|budget/i.test(message)) return "it is at its limit";
  if (/empty answer/i.test(message)) return "it returned nothing";
  return message.slice(0, 80);
}

function engineLabel(engine: Engine): string {
  if (engine === "byok") {
    const s = readerSetup();
    return s ? `Your key · ${s.model}` : "Your key";
  }
  return engine === "server" ? "Site engine (capped)" : "No model · composed by rule";
}

async function modelAnswer(engine: Engine, turn: Turn, prompt: string, host: ToolHost, emit: (e: HeroEvent) => void, signal: AbortSignal) {
  const messages: Message[] = [{ role: "system", content: prompt }];
  // Earlier turns as context only: their pages were composed from that turn's tool results, which are not repeated
  // here, so the model is told not to doubt them and to call tools again for any fact it needs now.
  for (const h of turn.history.slice(-3)) {
    const title = (h.answer.match(/Title\("([^"]{1,120})"/) || [])[1] || "a composed page";
    messages.push({ role: "user", content: h.question },
      { role: "assistant", content: `(An earlier page, "${title}", composed from that turn's tool results.)` });
  }
  messages.push({ role: "user", content: turn.context ? `${turn.question}\n\nContext and form values from the page: ${turn.context}` : turn.question });
  // Up to four rounds of tools, then the page. The last round has no tools, so the model must write the page.
  for (let round = 0; round < 5; round++) {
    const withTools = round < 4;
    const result = await complete(engine, messages, withTools, (t) => {
      if (!looksLikeToolPreamble(t)) emit({ type: "text", text: t });
    }, signal);
    if (!result.calls.length) {
      if (!result.text.trim()) throw new Error("The model returned an empty answer.");
      emit({ type: "text", text: result.text });
      return;
    }
    messages.push({ role: "assistant", content: result.text || null, tool_calls: result.calls });
    for (const call of result.calls) {
      const output = await runTool(call.function.name, safeJson(call.function.arguments), host, (state, label, detail) =>
        emit({ type: "tool", id: call.id, name: call.function.name, label, state, detail }));
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(output).slice(0, 12000) });
    }
  }
  throw new Error("The model kept calling tools and never wrote the page.");
}

function looksLikeToolPreamble(text: string): boolean {
  return !/^\s*root\s*=/.test(text) && text.length < 400 && !text.includes("\n");
}

function safeJson(text: string): Record<string, unknown> {
  try { return JSON.parse(text || "{}"); } catch { return {}; }
}
