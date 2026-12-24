// FE-129 M4, in headless Chromium: the reading pages (a post with code, the archive, the tag index, a tag page) never
// scroll sideways and throw nothing at one viewport, every code block gets a working Copy control, and screenshots go
// to the given folder. Reuses the site-assistant's CDP helper read-only (that capability is frozen, BL-6).
//   node tests/lib/reading_check.mjs <site url> <screenshot prefix> <width> <height>   → JSON on stdout
import { writeFile } from "node:fs/promises";
import { launch, sleep } from "../../capabilities/experience/site-assistant/tests/live/cdp.mjs";

const [url, prefix, width, height] = process.argv.slice(2);
const base = url.replace(/\/$/, "");
const b = await launch({ width: +width, height: +height, mobile: +width <= 480 });
const pages = [];
try {
  await b.send("Browser.grantPermissions", { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"], origin: new URL(base).origin });
  // The post with highlighted code, and one tag page, found from the built archive and tag index.
  await go("/archive/");
  const firstPost = await b.evaluate(`document.querySelector('.post-list a')?.getAttribute('href')`);
  await go("/tags/");
  const firstTag = await b.evaluate(`document.querySelector('.tag-index a')?.getAttribute('href')`);
  const codePost = "/posts/how-i-agentified-two-community-websites/";
  // AW-DIR-001 AC7: the directory and its first project page (when the snapshot has one).
  await go("/agentic-software-directory/");
  const firstTool = await b.evaluate(`document.querySelector('[data-tool] a')?.getAttribute('href')`);
  for (const path of [codePost, firstPost, "/archive/", "/tags/", firstTag, "/agentic-software-directory/", firstTool]) {
    if (!path) continue;
    await go(path);
    const r = await b.evaluate(`(() => {
      const over = [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 4).map((e) => e.tagName.toLowerCase() + '.' + [...e.classList].join('.'));
      return { scrollWidth: document.documentElement.scrollWidth, innerWidth, overflowing: over,
        pres: document.querySelectorAll('.prose pre').length, copies: document.querySelectorAll('.code-wrap > .copy-code').length,
        crumbs: !!document.querySelector('nav.crumbs'), title: document.title };
    })()`);
    if (r.pres) {
      r.copied = await b.evaluate(`(async () => {
        const pre = document.querySelector('.prose pre'); const button = pre.parentElement.querySelector('.copy-code');
        window.focus(); button.click(); await new Promise((res) => setTimeout(res, 400));
        const got = await navigator.clipboard.readText().catch((e) => 'ERR ' + e.message);
        return { same: got === (pre.querySelector('code')?.innerText ?? pre.innerText), label: button.textContent };
      })()`);
    }
    const shot = await b.send("Page.captureScreenshot", { format: "png" });
    await writeFile(`${prefix}${path.replace(/\W+/g, "-")}.png`, Buffer.from(shot.result.data, "base64"));
    pages.push({ path, ...r });
  }
} finally {
  const logs = b.logs;
  await b.close();
  process.stdout.write(JSON.stringify({ pages, logs }));
}

async function go(path) {
  await b.send("Page.navigate", { url: base + path });
  for (let i = 0; i < 50; i++) {
    await sleep(150);
    if ((await b.evaluate("document.readyState")) === "complete") break;
  }
  await sleep(300);
}
