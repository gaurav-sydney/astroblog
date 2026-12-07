// Agentify reads: the public facts a WordPress site shares with its own assistant and with partner agent sites.
// Pure functions over the site index the plugin builds (wp-json agentify/v1/index), so they run the same in the
// page, in the bridge frame that partner sites load, and in Node tests.

/**
 * Where the site's index and write endpoint live, from this module's own URL.
 *
 * The plugin is served from <home>/wp-content/plugins/agentify/, so the site's home is the part before
 * /wp-content/. `?rest_route=` works with or without pretty permalinks.
 *
 * :param moduleUrl: import.meta.url of a module inside the plugin.
 * :return: {home, index, write(name)}.
 */
export function endpoints(moduleUrl) {
  const home = String(moduleUrl).split("/wp-content/")[0];
  return {
    home,
    index: `${home}/?rest_route=/agentify/v1/index`,
    write: (name) => `${home}/?rest_route=/agentify/v1/write/${encodeURIComponent(name)}`,
  };
}

/**
 * Fetch the site index once per frame or page.
 *
 * :param url: The index URL from endpoints().
 * :param fetchImpl: fetch, injectable for tests.
 * :return: A promise of the index.
 */
let cached = null;
export function loadIndex(url, fetchImpl = fetch) {
  if (!cached) {
    cached = fetchImpl(url, { credentials: "omit" }).then((r) => {
      if (!r.ok) throw new Error(`The site index answered ${r.status}.`);
      return r.json();
    }).catch((error) => {
      cached = null;
      throw error;
    });
  }
  return cached;
}

/**
 * Today's date in the site's own time zone, as YYYY-MM-DD, from the index.
 */
export function today(index, now = new Date()) {
  return index.today || now.toISOString().slice(0, 10);
}

/**
 * One record as a reader sees it: no internal keys, empty fields dropped.
 */
function shape(record) {
  const out = {};
  for (const [key, value] of Object.entries(record)) {
    if (value !== "" && value !== null && value !== undefined && !key.startsWith("_")) {
      out[key] = value;
    }
  }
  return out;
}

/**
 * List one or more collections. With `upcoming`, records dated today or later come first; when there are none,
 * the latest past ones are returned and marked as past, so an answer never invents a future event.
 *
 * :param index: The site index.
 * :param spec: {collections, limit, upcoming, date_field}.
 * :return: {collections: {name: {label, upcoming?, items, past?}}, today}.
 */
export function list(index, spec) {
  const day = today(index);
  const result = { today: day, collections: {} };
  for (const name of spec.collections) {
    const rows = ((index.collections || {})[name] || []).slice();
    const label = (index.labels || {})[name] || name;
    const limit = spec.limit || 5;
    const field = spec.date_field || "date";
    if (spec.upcoming) {
      const dated = rows.filter((r) => r[field]).sort((a, b) => String(a[field]).localeCompare(String(b[field])));
      const ahead = dated.filter((r) => String(r[field]).slice(0, 10) >= day);
      if (ahead.length) {
        result.collections[name] = { label, upcoming: true, items: ahead.slice(0, limit).map(shape) };
      } else {
        result.collections[name] = {
          label, upcoming: false, past: true,
          note: `Nothing upcoming is listed on the site today (${day}). These are the most recent.`,
          items: dated.reverse().slice(0, limit).map(shape),
        };
      }
    } else {
      const field2 = spec.sort_field || field;
      rows.sort((a, b) => String(b[field2] || "").localeCompare(String(a[field2] || "")));
      result.collections[name] = { label, items: rows.slice(0, limit).map(shape) };
    }
  }
  return result;
}

const STOP = new Set("a an and are at be can do does for from how i in is it me my of on or our the to us we what when where which who why will with you your".split(" "));

/**
 * The words of a question worth matching, with a light plural fold.
 */
export function terms(text) {
  return String(text || "").toLowerCase().match(/[a-z0-9]+/g)?.filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w)) || [];
}

/**
 * Search the site's pages and records for a question; best matches first, each with its link.
 *
 * :param index: The site index.
 * :param query: The question.
 * :param limit: How many results.
 * :return: {query, results: [{kind, title, url, text?, ...fields}]}.
 */
export function search(index, query, limit = 6) {
  const words = terms(query);
  const scored = [];
  const score = (title, body) => {
    const t = ` ${terms(title).join(" ")} `;
    const b = ` ${terms(body).join(" ")} `;
    let s = 0;
    for (const w of words) {
      if (t.includes(` ${w} `)) s += 3;
      else if (t.includes(w)) s += 1.5;
      if (b.includes(` ${w} `)) s += 1;
    }
    return s;
  };
  for (const page of index.pages || []) {
    const s = score(page.title, page.text);
    if (s > 0) scored.push([s, { kind: "page", title: page.title, url: page.url, text: String(page.text || "").slice(0, 600) }]);
  }
  for (const [name, rows] of Object.entries(index.collections || {})) {
    const label = (index.labels || {})[name] || name;
    for (const row of rows) {
      const s = score(`${row.title} ${label}`, Object.values(row).join(" "));
      if (s > 0) scored.push([s + 0.5, { kind: label, ...shape(row) }]);
    }
  }
  scored.sort((a, b) => b[0] - a[0]);
  return { query: String(query || ""), results: scored.slice(0, limit).map((x) => x[1]) };
}

/**
 * Run one configured read by its spec.
 *
 * :param index: The site index.
 * :param spec: The read's config: {kind: "list"|"search", ...}.
 * :param args: The agent's arguments ({query} for a search).
 */
export function runRead(index, spec, args = {}) {
  if (spec.kind === "search") {
    return search(index, args.query, spec.limit || 6);
  }
  return list(index, spec);
}
