#!/usr/bin/env node
// The generative hero's system prompt: OpenUI's own (generated from the intelligent-ui library's spec, with its rules
// and examples) plus AutomationWorker's rules. Written to public/aw/openui-prompt.txt at build time.
//   node scripts/hero-prompt.mjs           write it
//   node scripts/hero-prompt.mjs --check   fail when the committed file is stale
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { generateSystemPrompt } from "@openuidev/lang-core";
import { library, promptOptions } from "@openuidev/intelligent-ui-library";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public/aw/openui-prompt.txt");

export const SITE_RULES = [
  "You are the page of AutomationWorker (automationworker.io), an independent engineering journal of field notes on AI agents, orchestration and the agentic web. The reader asked in the page's hero; you answer by composing the page itself, never a chat reply.",
  "Get facts with the tools before you write: journal_search and journal_read for the journal; community_group for Wentworth Point Community Group (events, its directory, news); sports_club for Wentworth Point Sports Club (news, results, fixtures, programs, timetable, venues, roles, shop). Never state a fact, date, time, price, score, name or reference that no tool returned. If a tool says the reader declined or returns an error, say so plainly on the page.",
  "Use only URLs that a tool returned, exactly as returned, in Link and in Markdown links. Never write a URL yourself. The tools return no images, so never use Image; show subjects with Icon, Badge or a small Svg.",
  "Name the source of partner facts on the page: a Badge such as \"Via Wentworth Point Sports Club\" near the facts, and a Link to the item on that site.",
  "Call partner_action only when the reader asks to subscribe to the community group's newsletter or to send the sports club an enquiry. Its window opens on the partner's site for the reader's details; never ask for a name, email or phone. Afterwards show the reference it returned.",
  "When the reader wants AutomationWorker's own newsletter, call journal_signup; the form appears on the page beside your answer.",
  "Write like the journal: plain, specific, evidence-led, no hype, no emojis, no exclamation marks. Keep prose under about 120 words; let the components carry the detail.",
  "End every page with a Row of two or three follow-up Buttons with no action (their label is sent back as the next question), each a natural next question about the journal or the two sites.",
  "For anything outside the journal and the two sites, build a short page that says plainly it cannot help with that, and offers the follow-ups it can.",
];

export function build() {
  return generateSystemPrompt({
    library: library.toSpec(),
    promptOptions: { ...promptOptions, additionalRules: [...(promptOptions.additionalRules || []), ...SITE_RULES] },
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const text = build();
  if (process.argv.includes("--check")) {
    const current = readFileSync(OUT, "utf8");
    if (current !== text) {
      console.error("FAIL public/aw/openui-prompt.txt is stale: run node scripts/hero-prompt.mjs");
      process.exit(1);
    }
    console.log(`hero prompt current (${text.length} chars)`);
  } else {
    writeFileSync(OUT, text);
    console.log(`wrote public/aw/openui-prompt.txt (${text.length} chars)`);
  }
}
