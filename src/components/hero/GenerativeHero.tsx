// The generative hero (FE-182): ask in the hero, and the page answers by composing itself, streamed as OpenUI Lang
// and rendered with OpenUI's own renderer and the intelligent-ui component library. It is its own surface: it never
// opens the chat. A follow-up button or a submitted form on the generated page asks the next question here.
import { useCallback, useEffect, useRef, useState } from "react";
import { Renderer } from "@openuidev/react-lang";
import { ThemeProvider, library } from "@openuidev/intelligent-ui-library";
import { answer, pickEngine, type HeroEvent, type Turn } from "../../lib/hero/engine";
import { loadPartners, type Partner, type ToolHost } from "../../lib/hero/tools";

type Step = { id: string; label: string; state: string; detail?: string };
type Note = { text: string; detail?: string };
type Attention =
  | { kind: "consent"; partner: Partner; purpose: string; resolve: (ok: boolean) => void }
  | { kind: "window"; brand: string; url: string; origin: string; resolve: (w: Window) => void; reject: (e: Error) => void; blocked?: boolean }
  | null;

const THEME = {
  intelligentFont: "var(--body)",
  intelligentMono: "var(--mono)",
  intelligentCanvas: "var(--charcoal)",
  intelligentSurface: "var(--slate)",
  intelligentSurfaceStrong: "var(--slate)",
  intelligentInk: "var(--mist)",
  intelligentMuted: "var(--hero-muted)",
  intelligentFaint: "var(--hero-faint)",
  intelligentBorder: "var(--hero-line)",
  intelligentBorderStrong: "var(--hero-line-strong)",
  intelligentInfo: "var(--mint)",
  intelligentInfoSoft: "var(--hero-mint-soft)",
  intelligentSuccess: "var(--mint)",
  intelligentSuccessSoft: "var(--hero-mint-soft)",
  intelligentWarning: "var(--amber)",
  intelligentWarningSoft: "var(--hero-amber-soft)",
  intelligentChart1: "var(--mint)",
  intelligentChart2: "var(--amber)",
  intelligentChart3: "var(--teal)",
  intelligentChart4: "var(--sky)",
  intelligentFocus: "var(--mint)",
  intelligentRadiusMd: "10px",
  intelligentRadiusLg: "14px",
};

const SITE_ORIGINS = new Set<string>();

export default function GenerativeHero({ chips }: { chips: string[] }) {
  const [input, setInput] = useState("");
  const [asked, setAsked] = useState("");
  const [page, setPage] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [steps, setSteps] = useState<Step[]>([]);
  const [engine, setEngine] = useState("");
  const [notes, setNotes] = useState<Note[]>([]);
  const [attention, setAttention] = useState<Attention>(null);
  const [signup, setSignup] = useState(false);
  const [blocked, setBlocked] = useState("");
  const history = useRef<{ question: string; answer: string }[]>([]);
  const abort = useRef<AbortController | null>(null);
  const stage = useRef<HTMLDivElement | null>(null);
  const lastPage = useRef("");

  useEffect(() => {
    SITE_ORIGINS.add(location.origin);
    loadPartners().then((p) => Object.values(p).forEach((x) => SITE_ORIGINS.add(x.origin)));
    const label = () => pickEngine().then((e) => setEngine(e === "byok" ? "Your key" : e === "server" ? "Site engine (capped)" : "No key · composed by rule"));
    label();
    document.addEventListener("aw:assistant-ready", label);
    return () => document.removeEventListener("aw:assistant-ready", label);
  }, []);

  const host: ToolHost = {
    consent: (partner, purpose) => new Promise((resolve) => setAttention({ kind: "consent", partner, purpose, resolve })),
    windowPrompt: ({ url, origin, brand }) => new Promise((resolve, reject) => setAttention({ kind: "window", url, origin, brand, resolve, reject })),
    showSignup: () => setSignup(true),
  };

  const run = useCallback(async (question: string, context?: string) => {
    const q = question.trim();
    if (!q) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setAsked(q);
    document.getElementById("hero")?.classList.add("asked");
    setPage(null);
    setSteps([]);
    setNotes([]);
    setSignup(false);
    setBlocked("");
    setStreaming(true);
    lastPage.current = "";
    requestAnimationFrame(() => stage.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    const turn: Turn = { question: q, context, history: history.current };
    const prompt = await fetch("/aw/openui-prompt.txt").then((r) => r.text());
    await answer(turn, prompt, host, (e: HeroEvent) => {
      if (controller.signal.aborted) return;
      if (e.type === "engine") setEngine(e.label);
      else if (e.type === "tool") setSteps((s) => [...s.filter((x) => x.id !== e.id), { id: e.id, label: e.label, state: e.state, detail: e.detail }]);
      else if (e.type === "text") { lastPage.current = e.text; setPage(e.text); }
      else if (e.type === "fallback") setNotes((n) => [...n, { text: `${e.from === "byok" ? "Your AI provider" : "The site's engine"} couldn't answer (${e.reason}). Answered ${e.to === "server" ? "with the site's engine" : "without a model"} instead.` }]);
      else if (e.type === "error") setNotes((n) => [...n, { text: "This question couldn't be answered just now.", detail: e.message }]);
    }, controller.signal);
    if (abort.current !== controller) return;   // a newer question, or Stop, took over
    setStreaming(false);
    setAttention(null);
    history.current = [...history.current, { question: q, answer: lastPage.current }].slice(-3);
  }, []);

  const stop = () => {
    abort.current?.abort();
    abort.current = null;
    setStreaming(false);
    setAttention(null);
    setNotes((n) => [...n, { text: "Stopped. Nothing more is sent from this page for that question." }]);
  };

  const onAction = useCallback((event: any) => {
    const type = String(event?.type || "");
    if (/open_?url/i.test(type)) {
      const url = String(event?.params?.url || "");
      try {
        if (SITE_ORIGINS.has(new URL(url, location.href).origin)) window.open(url, "_blank", "noopener");
        else setBlocked(url);
      } catch { setBlocked(url); }
      return;
    }
    const message = String(event?.humanFriendlyMessage || event?.params?.message || "").trim();
    const form = event?.formState && Object.keys(event.formState).length ? JSON.stringify(event.formState).slice(0, 2000) : undefined;
    if (message) {
      setInput(message);
      run(message, form);
    }
  }, [run]);

  // Generated pages may link only to this site and the declared partner sites.
  const guardLinks = (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest("a");
    if (!a || !a.href) return;
    try {
      if (!SITE_ORIGINS.has(new URL(a.href).origin)) {
        e.preventDefault();
        setBlocked(a.href);
      }
    } catch { e.preventDefault(); }
  };

  return (
    <div className="gh">
      <form className="gh-ask" onSubmit={(e) => { e.preventDefault(); run(input); }} role="search" aria-label="Ask AutomationWorker">
        <label className="sr" htmlFor="gh-input">Ask the journal, or the two community sites it is connected to</label>
        <svg className="gh-spark" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z" /></svg>
        <input id="gh-input" value={input} onChange={(e) => setInput(e.target.value)} maxLength={300} autoComplete="off"
          placeholder="Ask anything about the journal, or the two community sites it's connected to" />
        <button type="submit" className="gh-go" disabled={streaming && !page}>{streaming ? "Composing" : "Ask"}</button>
      </form>
      <div className="gh-chips" aria-label="Try asking">
        {chips.map((c) => <button type="button" key={c} className="gh-chip" onClick={() => { setInput(c); run(c); }}>{c}</button>)}
      </div>
      <p className="gh-engine" aria-live="polite"><span className="gh-dot" data-engine={engine} aria-hidden="true" />{engine || "Starting"}<span className="gh-engine-hint">Your own AI key, if you set one in the assistant's settings, always comes first.</span></p>

      {asked && (
        <div className="gh-stage" ref={stage}>
          <aside className="gh-run" aria-label="What the page is doing">
            <p className="gh-run-q">{asked}</p>
            <ol className="gh-steps">
              <li className="gh-step done">{engine}</li>
              {steps.map((s) => <li key={s.id} className={`gh-step ${s.state}`} title={s.detail || ""}>{s.label}</li>)}
              {streaming && <li className="gh-step running">{page ? "Composing the page" : "Thinking"}</li>}
            </ol>
            {streaming && <button type="button" className="gh-stop" onClick={stop}>Stop</button>}
            {notes.map((n, i) => (
              <div key={i} className="gh-note">{n.text}{n.detail && <details><summary>Details</summary><code>{n.detail.slice(0, 300)}</code></details>}</div>
            ))}
          </aside>
          <div className="gh-page" onClickCapture={guardLinks}>
            {attention?.kind === "consent" && (
              <div className="gh-attention" role="group" aria-label={`Contact ${attention.partner.label}?`}>
                <p className="gh-att-title">Contact {attention.partner.label}'s site?</p>
                <p>This page will contact {new URL(attention.partner.origin).host} to {attention.purpose}.</p>
                <div className="gh-att-actions">
                  <button type="button" className="gh-primary" onClick={() => { attention.resolve(true); setAttention(null); }} autoFocus>Allow</button>
                  <button type="button" className="gh-secondary" onClick={() => { attention.resolve(false); setAttention(null); }}>Decline</button>
                </div>
              </div>
            )}
            {attention?.kind === "window" && (
              <div className="gh-attention" role="group" aria-label={`Open ${attention.brand}`}>
                <p className="gh-att-title">Continue on {new URL(attention.origin).host}</p>
                <p>Its own window opens for your details. This page only gets the reference back.{attention.blocked ? " Your browser blocked the window: allow pop-ups for this page, then press again." : ""}</p>
                <div className="gh-att-actions">
                  <button type="button" className="gh-primary" autoFocus onClick={() => {
                    const w = window.open(attention.url, "_blank", "popup,width=720,height=680");
                    if (!w) { setAttention({ ...attention, blocked: true }); return; }
                    attention.resolve(w); setAttention(null);
                  }}>Open {attention.brand}</button>
                  <button type="button" className="gh-secondary" onClick={() => { attention.reject(new Error("Action window cancelled; action not started.")); setAttention(null); }}>Cancel</button>
                </div>
              </div>
            )}
            {blocked && <p className="gh-note" role="alert">That link points outside this site and its partner sites, so it was not opened: {blocked.slice(0, 80)}</p>}
            {page ? (
              <ThemeProvider mode="dark" darkTheme={THEME as any}>
                <Renderer response={page} library={library} isStreaming={streaming} onAction={onAction} />
              </ThemeProvider>
            ) : streaming && !attention ? (
              <div className="gh-skeleton" aria-hidden="true"><span /><span /><span className="short" /><div><i /><i /><i /></div></div>
            ) : null}
            {signup && <Signup />}
          </div>
        </div>
      )}
    </div>
  );
}

function Signup() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("");
  return (
    <form className="gh-signup" onSubmit={async (e) => {
      e.preventDefault();
      const pageModule = "/page.js";   // the site's own public module, loaded at run time
      const page: any = await import(/* @vite-ignore */ pageModule);
      const r = page.App.page.subscribe(email);
      setStatus(r.ok ? "Check your inbox and click the confirmation link. Nothing else arrives until you do." : r.reason);
    }}>
      <p className="gh-att-title">AutomationWorker by email</p>
      <div className="gh-signup-row">
        <label className="sr" htmlFor="gh-email">Email address</label>
        <input id="gh-email" type="email" required autoComplete="email" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button type="submit" className="gh-primary">Subscribe</button>
      </div>
      <p className="gh-signup-status" role="status">{status}</p>
    </form>
  );
}
