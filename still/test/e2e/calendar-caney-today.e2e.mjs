// Caney's events on TODAY's column show no box (Junyan, 2026-11-29, wf9: "9 yes"). Today's column is tinted (--today-col) and the hours
// already gone are shaded on top (.shade, --past); her card used to be filled with the plain page colour, so it stood out from both.
// The test pins the clock (12:00 Toronto on Thu 2026-11-26), puts one of hers in the hours gone (02:00) and one in the hours to come (20:00),
// and compares the colour PAINTED inside her card (a screenshot pixel, away from the text, the left line and the hour lines) with the
// column beside it (a screenshot pixel in an empty hour, same side of the "now" line), in every look. Her title and time must read 4.5:1 or
// better against that painted colour. Not part of `node --test`: needs playwright-core and the test browser.
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-caney-today.e2e.mjs
//   SHOTS=<folder> also saves half-size pictures of today's column (LOOKS=studio-night,studio-day picks the faces for them).
import { spawn } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(path.join(process.env.PW_DIR || process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
import { launchTestBrowser } from "../helpers/test-browser.mjs";
import { serverReady } from "../helpers/dev-server.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = +(process.env.PORT || 8857), BASE = `http://localhost:${PORT}`;
const URL_ = `${BASE}/still/calendar.html?api=${encodeURIComponent(BASE)}`;
const SHOTS = process.env.SHOTS || "";
const NOW = new Date("2026-11-26T17:00:00Z");   // Thu 12:00 in Toronto
const FACES = ["studio-day", "studio-night", "ink", "stage", "velvet"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };

const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_TODAY: "2026-11-26", DEV_CANEY: "1", DEV_CANEY_TODAY: "1", TZ: "America/Toronto" } });
await serverReady(server);
const browser = await launchTestBrowser(chromium);
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Toronto" });
  const page = await ctx.newPage(), reader = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => { localStorage.setItem("quest-key", "test"); localStorage.setItem("cal-n", "7"); });
  await page.goto(URL_); await page.waitForSelector(".day.today .ev.her"); await sleep(700);
  /** One screenshot pixel (r,g,b) of the page at (x, y), read back through a canvas on a second blank page. */
  const pixel = async (x, y) => {
    const png = await page.screenshot({ clip: { x: Math.round(x), y: Math.round(y), width: 1, height: 1 } });
    return reader.evaluate(async (b64) => { const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode(); const c = document.createElement("canvas"); c.width = c.height = 1; const g = c.getContext("2d"); g.drawImage(img, 0, 0); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); }, png.toString("base64"));
  };
  const same = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 1);
  for (const face of FACES) {
    await page.evaluate((f) => { document.documentElement.dataset.look = f; }, face); await sleep(300);
    const out = {};
    for (const [where, title, ctrl] of [["above the now line", "Her early plan", 2], ["below the now line", "Her evening plan", -1]]) {
      /* bring the card to the middle of the view, then measure where it really is */
      await page.evaluate((title) => { const el = [...document.querySelectorAll(".day.today .ev")].find((x) => x.querySelector(".t")?.textContent === title); const sc = document.querySelector(".sc"); const r = el.getBoundingClientRect(); sc.scrollTop += r.top - 300; }, title);
      await page.mouse.move(5, 5); await sleep(300);
      const g = await page.evaluate((title) => {
        const el = [...document.querySelectorAll(".day.today .ev")].find((x) => x.querySelector(".t")?.textContent === title);
        const r = el.getBoundingClientRect(), sh = document.querySelector(".day.today #shade").getBoundingClientRect(), n = (v) => { const p = /(\d+(?:\.\d+)?)[ ,]+(\d+(?:\.\d+)?)[ ,]+(\d+(?:\.\d+)?)/.exec(v), f = /^color\(/.test(v) ? 255 : 1; return [+p[1] * f, +p[2] * f, +p[3] * f]; };
        return { cls: el.className, l: r.left, rt: r.right, t: r.top, h: r.height, shadeBottom: sh.bottom, ink: n(getComputedStyle(el.querySelector("b")).color), time: n(getComputedStyle(el.querySelector("small")).color) };
      }, title);
      const x = g.rt - 14, y = g.t + g.h / 2;
      const inside = await pixel(x, y), beside = await pixel(x, y + ctrl * g.h);
      const gone = where.startsWith("above") ? g.t + g.h <= g.shadeBottom : g.t >= g.shadeBottom;
      out[where] = { g, inside, beside, y, gone };
      check(`${face}, ${where}: the card sits on the right side of the now line`, gone, `card ${Math.round(g.t)} to ${Math.round(g.t + g.h)}, shade ends ${Math.round(g.shadeBottom)}`);
      check(`${face}, ${where}: colour inside her card ${inside} equals the column beside it ${beside}`, same(inside, beside));
      check(`${face}, ${where}: her title (${ratio(g.ink, beside).toFixed(2)}:1) and time (${ratio(g.time, beside).toFixed(2)}:1) read 4.5:1 or better on what is really behind them`, ratio(g.ink, beside) >= 4.5 && ratio(g.time, beside) >= 4.5, `title ${g.ink} time ${g.time}`);
      /* hour lines: the line at the top of the card's hour is the card's own top edge, so read the one at its bottom */
      if (process.env.REPORT) { const seen = []; for (let d = -3; d <= 3; d++) seen.push(await pixel(x, g.t + g.h + d)); console.log(`      pixels down the card's bottom edge (inside ${inside}): ${seen.map((p) => p.join(",")).join(" | ")}`); }
    }
  }
  /* what must not change: hover keeps its wash on today, and her card on another day keeps its page-coloured fill */
  await page.evaluate(() => { document.documentElement.dataset.look = "studio-night"; }); await sleep(300);
  const bgOf = () => page.evaluate(() => { const o = (d, t) => [...document.querySelectorAll(`.day${d} .ev.her`)].find((x) => x.querySelector(".t")?.textContent === t); return { rest: getComputedStyle(o(".today", "Her early plan")).backgroundColor, other: getComputedStyle(o('[data-day="2026-11-28"]', "Prep focaccia")).backgroundColor }; });
  await page.mouse.move(5, 5); await sleep(300); const rest = await bgOf();
  const box = await page.evaluate(() => { const el = [...document.querySelectorAll(".day.today .ev.her")].find((x) => x.querySelector(".t")?.textContent === "Her early plan"); el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2 }; });
  await page.mouse.move(box.x, box.y); await sleep(400); const hov = await bgOf();
  check("on today her card is see-through at rest and takes its grey wash on hover; another day's card keeps the page fill", /rgba\(0, 0, 0, 0\)|transparent/.test(rest.rest) && !/rgba\(0, 0, 0, 0\)|transparent/.test(hov.rest) && rest.other === "rgb(28, 28, 28)", JSON.stringify({ rest, hov }));
  check("no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
  /* pictures (half size): today's column tall enough to show one of hers above the now line and one below it */
  if (SHOTS) for (const face of (process.env.LOOKS || "studio-night,studio-day").split(",")) {
    const c2 = await browser.newContext({ viewport: { width: 1280, height: 1500 }, deviceScaleFactor: 0.5, timezoneId: "America/Toronto" }), p2 = await c2.newPage();
    await p2.clock.setFixedTime(NOW);
    await p2.addInitScript(() => { localStorage.setItem("quest-key", "test"); localStorage.setItem("cal-n", "7"); });
    await p2.goto(URL_); await p2.waitForSelector(".day.today .ev.her"); await sleep(700);
    await p2.evaluate((f) => { document.documentElement.dataset.look = f; const el = [...document.querySelectorAll(".day.today .ev")].find((x) => x.querySelector(".t")?.textContent === "Her early plan"); document.querySelector(".sc").scrollTop += el.getBoundingClientRect().top - 260; }, face); await sleep(400);
    const col = await p2.evaluate(() => { const r = document.querySelector(".day.today .col").getBoundingClientRect(); return { x: r.left, w: r.width }; });
    await p2.screenshot({ path: path.join(SHOTS, face === "studio-day" ? "after-cream.png" : "after-dark.png"), clip: { x: col.x - 20, y: 200, width: col.w + 40, height: 1200 } });
    await c2.close();
  }
} finally {
  await browser.close(); server.kill();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
