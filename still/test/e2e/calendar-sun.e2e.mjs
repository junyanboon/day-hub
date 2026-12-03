// The Sun and soil suggestion and its checklist (calendar routines slice 04, Junyan 2026-12-02: "32 and 31 have to be made it's own joined block
// (suggested) in the day"; wd11: "wherever possible"; wd12: "yes").
// A dashed "Sun and soil" block, 15 min, in daylight only: 10 am when free, else the free daylight time nearest it, never on top of another block or
// suggestion, none on a day with no 15 free minutes of daylight. Skip and Accept work as on the other suggestions; it is gone once its start passes.
// Its checklist ("Sit in the sun", "Feet in the soil") ticks into Day Quest's synced state (calTicks, rt1), list "sun", by the block's day.
// The clock is fixed (page.clock). Not part of `node --test`: it needs playwright-core.
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-sun.e2e.mjs
import { spawn } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(path.join(process.env.PW_DIR || process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
import { launchTestBrowser } from "../helpers/test-browser.mjs";
import { serverReady } from "../helpers/dev-server.mjs";
import { stubOpenMeteo } from "../helpers/open-meteo-stub.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = +(process.env.PORT || 8885), BASE = `http://localhost:${PORT}`, BASE2 = `http://localhost:${PORT + 1}`;
const urlOf = (b) => `${b}/still/calendar.html?api=${encodeURIComponent(b)}`;
const NOW = "2026-12-02T23:00:00Z";   // Wed Dec 2, 6 pm in Toronto. DEV_SUN: Thu free mid-morning, Fri taken 7 am to 2:30 pm, Sat taken all daylight
const THU = "2026-12-03", FRI = "2026-12-04", SAT = "2026-12-05";
const ROWS = ["Sit in the sun", "Feet in the soil"];
const KEY = { "X-Quest-Key": "test", "content-type": "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };
const dev = async (b) => (await fetch(`${b}/__dev/state`)).json();
const serverEvents = async (b) => (await (await fetch(b + "/planner/events?from=2026-11-30T00:00:00Z&to=2026-12-10T00:00:00Z", { headers: KEY })).json()).events;

const start = async (port) => { const s = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(port)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_NOW: NOW, TZ: "America/Toronto", DEV_SUN: "1" } }); await serverReady(s); return s; };
const server = await start(PORT), server2 = await start(PORT + 1);

const browser = await launchTestBrowser(chromium);
const desk = { viewport: { width: 1280, height: 860 }, timezoneId: "America/Toronto" };
const phone = { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: "America/Toronto" };
async function open(opts, base = BASE, time = NOW) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = [];
  await page.clock.install({ time: new Date(time) });
  page.on("pageerror", (e) => errors.push(e.message));
  stubOpenMeteo(page);
  await page.addInitScript(() => { localStorage.setItem("quest-key", "test"); localStorage.setItem("cal-n", "3"); });
  await page.goto(urlOf(base)); await page.waitForSelector(".ev", { state: "attached" }); await sleep(800);
  return { ctx, page, errors };
}
/** Sun and soil's ghost on a day as drawn: {s, e} as "H:MM" Toronto, or null */
const sunOf = (page, day) => page.evaluate((d) => { const g = (S.autoG || []).find((x) => x.id === `auto:sun:${d}`); if (!g) return null;
  const f = (ms) => { const m = C.wall(ms, S.tz).min; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; }; return { s: f(g.s), e: f(g.e), el: !!document.querySelector(`.ev.ghost[data-key$="|auto:sun:${d}"]`) }; }, day);
const rowTexts = (page) => page.evaluate(() => [...document.querySelectorAll("#pbody .rt-row .rt-t")].map((x) => x.textContent.trim()));
const head = (page) => page.evaluate(() => [...document.querySelectorAll("#pbody .rt-h, #pbody .rt-sun")].map((x) => x.textContent.trim()));
const ticked = (page) => page.evaluate(() => [...document.querySelectorAll("#pbody .rt-row")].filter((r) => r.querySelector(".rt-box").getAttribute("aria-checked") === "true").map((r) => r.dataset.rt));
const settle = (page) => page.waitForFunction(() => !rtBusy(), null, { timeout: 5000 }).catch(() => {});
const srvTicks = async (base, day, list) => { const t = ((await dev(base)).state.calTicks || {})[day]; const rows = (t && t[list]) || {}; return Object.keys(rows).filter((k) => rows[k].on).sort(); };
/** Every Sun and soil ghost sits in that day's daylight and on top of no other block (his own or suggested) */
const clear = (page) => page.evaluate(() => {
  const bad = [];
  for (const g of (S.autoG || []).filter((x) => /^auto:sun:/.test(x.id))) {
    const d = C.wall(g.s, S.tz).day, sun = C.sunTimes(d, C.placeOf(S.tz));
    if (g.s < sun.rise || g.e > sun.set) bad.push(g.id + " outside daylight");
    if (g.e - g.s !== 15 * 60000) bad.push(g.id + " not 15 min");
    const others = eventsFor(C.addDays(d, -1), C.addDays(d, 1)).filter((e) => !e.allDay && calOf(e.calId).writable && !/staff/i.test(calOf(e.calId).name)).concat(ghosts().filter((x) => !x.allDay && x.id !== g.id));
    for (const o of others) if (o.s < g.e && o.e > g.s) bad.push(`${g.id} on ${o.title}`);
  }
  return bad;
});

try {
  /* ---- computer: where it goes ---- */
  {
    const { ctx, page, errors } = await open(desk);
    const thu = await sunOf(page, THU), fri = await sunOf(page, FRI), sat = await sunOf(page, SAT);
    check("1280: Thursday (free mid-morning) gets Sun and soil at 10:00 to 10:15, drawn dashed", thu && thu.s === "10:00" && thu.e === "10:15" && thu.el, JSON.stringify(thu));
    check("Friday (taken 7 am to 2:30 pm) gets it in the afternoon, after the suggested Domestic and Nutty Pudding: 3:30 to 3:45", fri && fri.s === "15:30" && fri.e === "15:45" && fri.el, JSON.stringify(fri));
    check("Saturday (no 15 free minutes of daylight) gets none", sat === null, JSON.stringify(sat));
    const bad = await clear(page);
    check("every Sun and soil is 15 min, in daylight, and on top of nothing", !bad.length, bad.join("; "));
    check("BUILD names this copy", await page.evaluate(() => /sun and soil/i.test(CalHook.BUILD)), await page.evaluate(() => CalHook.BUILD));
    await page.locator(`.ev.ghost[data-key$="|auto:sun:${THU}"]`).click(); await sleep(500);
    check("a click on it shows the Sun and soil list, two rows, in the spec's words", JSON.stringify(await head(page)) === JSON.stringify(["Sun and soil"]) && JSON.stringify(await rowTexts(page)) === JSON.stringify(ROWS), (await head(page)).join(" | ") + " / " + (await rowTexts(page)).join(" | "));
    check("its Skip and Accept are there", await page.evaluate(() => !!document.querySelector("#pSkip") && !!document.querySelector("#pAcc")));
    await page.click('#pbody .rt-row[data-rt="soil"] .rt-box'); await sleep(300); await settle(page); await sleep(800);
    check("a tick goes to Day Quest's synced state, list sun, by the block's day", JSON.stringify(await srvTicks(BASE, THU, "sun")) === JSON.stringify(["soil"]), JSON.stringify((await dev(BASE)).state.calTicks));
    // Skip Friday's: gone, and still gone after a reload; Thursday's stays
    await page.locator(`.ev.ghost[data-key$="|auto:sun:${FRI}"]`).click(); await sleep(400);
    await page.click("#pSkip"); await sleep(600);
    check("Skip takes Friday's away", (await sunOf(page, FRI)) === null && !!(await sunOf(page, THU)), JSON.stringify(await sunOf(page, FRI)));
    await page.reload(); await page.waitForSelector(".ev", { state: "attached" }); await sleep(800);
    check("a skipped one stays gone after a reload", (await sunOf(page, FRI)) === null);
    // Accept Thursday's: a real 10:00 to 10:15 Sun and soil, no second suggestion that day, and the real block keeps the list and its tick
    await page.locator(`.ev.ghost[data-key$="|auto:sun:${THU}"]`).click(); await sleep(400);
    await page.click("#pAcc"); await sleep(1200);
    const saved = (await serverEvents(BASE)).filter((e) => e.title === "Sun and soil");
    const tor = (iso) => new Date(iso).toLocaleTimeString("en-CA", { timeZone: "America/Toronto", hour: "numeric", minute: "2-digit", hour12: false });
    check("Accept saves one Sun and soil, Thursday 10:00 to 10:15", saved.length === 1 && tor(saved[0].start) === "10:00" && tor(saved[0].end) === "10:15" && saved[0].start.startsWith("2026-12-03"), JSON.stringify(saved));
    check("after Accept there is no second Sun and soil suggestion that day", (await sunOf(page, THU)) === null, JSON.stringify(await sunOf(page, THU)));
    await page.locator(`.col[data-day="${THU}"] .ev:not(.ghost)`, { hasText: "Sun and soil" }).first().click(); await sleep(500); await settle(page); await sleep(500);
    check("the accepted block shows the same list, with the tick made on the suggestion", JSON.stringify(await rowTexts(page)) === JSON.stringify(ROWS) && JSON.stringify(await ticked(page)) === JSON.stringify(["soil"]), (await rowTexts(page)).join(" | ") + " / " + (await ticked(page)).join());
    check("no page errors (computer)", !errors.length, errors.join("; "));
    await ctx.close();
  }
  /* ---- phone ---- */
  {
    const { ctx, page, errors } = await open(phone, BASE2);
    const fri = await sunOf(page, FRI);
    check("375: Friday's Sun and soil is drawn at 3:30 pm", fri && fri.s === "15:30" && fri.el, JSON.stringify(fri));
    const found = await page.evaluate((d) => { const g = ghosts().find((x) => x.id === `auto:sun:${d}`); if (g) panel("event", g); return !!g; }, FRI); await sleep(500);
    check("375: its sheet shows the two rows", found && JSON.stringify(await rowTexts(page)) === JSON.stringify(ROWS), (await rowTexts(page)).join(" | "));
    const heights = () => page.evaluate(() => [...document.querySelectorAll("#pbody .rt-row")].map((r) => r.getBoundingClientRect().height));
    const before = await heights();
    for (const id of ["sun", "soil"]) { const sel = `#pbody .rt-row[data-rt="${id}"] .rt-box`; await page.locator(sel).scrollIntoViewIfNeeded(); const b = await page.locator(sel).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await sleep(300); }
    const after = await heights();
    check("375: a tick changes no row's height", JSON.stringify(before) === JSON.stringify(after) && before.every((x) => x >= 44), `${before.join()} / ${after.join()}`);
    await settle(page); await sleep(800);
    check("375: both ticks are on the server", JSON.stringify(await srvTicks(BASE2, FRI, "sun")) === JSON.stringify(["soil", "sun"]), (await srvTicks(BASE2, FRI, "sun")).join());
    check("375: every Sun and soil is in daylight and on top of nothing", !(await clear(page)).length, (await clear(page)).join("; "));
    check("no page errors (phone)", !errors.length, errors.join("; "));
    await ctx.close();
  }
  /* ---- gone once its start passes: Thursday 9:59:30 am, then the clock runs past 10:00 with the page left open ---- */
  {
    const { ctx, page, errors } = await open(desk, BASE2, "2026-12-03T14:59:30Z");
    check("at 9:59 am Thursday's Sun and soil is still there", !!(await sunOf(page, THU)), JSON.stringify(await sunOf(page, THU)));
    await page.clock.runFor(70000); await sleep(600);
    const thu = await sunOf(page, THU), el = await page.evaluate((d) => !!document.querySelector(`.ev.ghost[data-key$="|auto:sun:${d}"]`), THU);
    check("once 10:00 has passed it is gone, without a reload", !thu && !el, JSON.stringify(thu) + " " + el);
    check("Friday's is still there", !!(await sunOf(page, FRI)));
    check("no page errors (start passes)", !errors.length, errors.join("; "));
    await ctx.close();
  }
} catch (e) {
  check("the run finished", false, e.stack);
} finally {
  await browser.close(); server.kill(); server2.kill();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
