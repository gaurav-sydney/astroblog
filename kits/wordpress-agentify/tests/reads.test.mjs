// The kit's shared reads: what a partner site gets back, on a small fictional index.
import { test } from "node:test";
import assert from "node:assert/strict";
import { endpoints, list, search, runRead, terms } from "../plugin/agentify/agent/lib/reads.js";

const INDEX = {
  today: "2026-12-06",
  labels: { events: "Events", news: "News" },
  pages: [{ title: "Contact us", url: "https://harbour.example/contact/", text: "Email the committee or call us." }],
  collections: {
    events: [
      { id: "1", title: "Lantern walk", url: "https://harbour.example/event/lantern/", start: "2026-12-20 18:00:00", venue: "Foreshore" },
      { id: "2", title: "Spring fair", url: "https://harbour.example/event/fair/", start: "2026-10-01 10:00:00", venue: "" },
      { id: "3", title: "Movie night", url: "https://harbour.example/event/movie/", start: "2026-12-08 19:00:00" },
    ],
    news: [
      { id: "9", title: "New playground opens", url: "https://harbour.example/news/playground/", date: "2026-11-30 09:00" },
      { id: "8", title: "Clean-up day thanks", url: "https://harbour.example/news/cleanup/", date: "2026-11-02 09:00" },
    ],
  },
};

test("endpoints come from the plugin's own URL, with or without a subfolder", () => {
  const a = endpoints("https://harbour.example/wp-content/plugins/agentify/agent/lib/reads.js");
  assert.equal(a.index, "https://harbour.example/?rest_route=/agentify/v1/index");
  const b = endpoints("https://host.example/site/wp-content/plugins/agentify/agent/bridge/bridge-actions.js");
  assert.equal(b.write("send_enquiry"), "https://host.example/site/?rest_route=/agentify/v1/write/send_enquiry");
});

test("upcoming lists start today and come soonest first, with empty fields dropped", () => {
  const out = list(INDEX, { collections: ["events"], upcoming: true, date_field: "start", limit: 5 });
  assert.equal(out.collections.events.upcoming, true);
  assert.deepEqual(out.collections.events.items.map((e) => e.title), ["Movie night", "Lantern walk"]);
  assert.equal("venue" in out.collections.events.items[0], false);
});

test("with nothing upcoming, the latest past items come back marked as past, never as upcoming", () => {
  const past = { ...INDEX, today: "2027-01-01" };
  const out = list(past, { collections: ["events"], upcoming: true, date_field: "start", limit: 2 });
  assert.equal(out.collections.events.past, true);
  assert.match(out.collections.events.note, /Nothing upcoming/);
  assert.deepEqual(out.collections.events.items.map((e) => e.title), ["Lantern walk", "Movie night"]);
});

test("a plain list is newest first", () => {
  const out = list(INDEX, { collections: ["news"], limit: 1 });
  assert.equal(out.collections.news.items[0].title, "New playground opens");
});

test("search ranks title matches first and returns links; stop words and plurals fold", () => {
  assert.deepEqual(terms("What are the lanterns?"), ["lantern"]);
  const out = runRead(INDEX, { kind: "search", limit: 3 }, { query: "when is the lantern walk" });
  assert.equal(out.results[0].title, "Lantern walk");
  assert.equal(out.results[0].url, "https://harbour.example/event/lantern/");
  assert.equal(search(INDEX, "contact").results[0].kind, "page");
});
