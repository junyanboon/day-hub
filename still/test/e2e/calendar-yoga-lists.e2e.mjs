// Both routine lists on the Yoga page: add, remove, reorder; the blocks read their rows from there (calendar routines slice 05, Junyan
// 2026-12-02, wd1: "can it be inside the calendar when i click on the actual block? I'm decommisioning the day quest so it probably makes
// more sense to make it part of the Yoga Page"; wd2: "I want to choose the items..").
// The lists live in Day Quest's synced state (/quest/state, at calLists, beside the ticks, rt1), so an edit on the computer shows on the
// phone and the other way. The deathbed row has no remove button and keeps its guided minute wherever it moves.
// The clock is fixed (page.clock). Not part of `node --test`: it needs playwright-core.
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-yoga-lists.e2e.mjs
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
const PORT = +(process.env.PORT || 8885), BASE = `http://localhost:${PORT}`;
const urlOf = (b) => `${b}/still/calendar.html?api=${encodeURIComponent(b)}`;
const NOW = "2026-12-02T23:00:00Z";   // Wed Dec 2, 6 pm in Toronto. Sample "Wind down" 9:45 pm nightly; DEV_MORNING: his Morning Routine Thu 8:00 am
const THU = "2026-12-03", NIGHT = "2026-12-02";
const WIND = ["Shower before sleep", "Dr Ellie PM", "Light the oil lamp", "Remind yourself you are mortal", "Sit as if on your deathbed",
  "Lay out what you need for Bhuta Shuddhi and the Guru Pooja chant", "Quiet until bed: reading or stretching, no screens", "Fall asleep in awareness"];
const MORN = ["Wake up with a smile", "Rub your hands on waking", "Get up on your right side", "Drink the copper water", "Honey in warm water",
  "Neem and turmeric", "Read Sadhguru's daily quote"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };
const dev = async (b, q = "") => (await fetch(`${b}/__dev/state${q}`)).json();
const J = JSON.stringify;

const start = async (port, env = {}) => { const s = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(port)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_NOW: NOW, TZ: "America/Toronto", DEV_MORNING: "1", ...env } }); await serverReady(s); return s; };
const server = await start(PORT);
await fetch(BASE + "/__dev/state", { method: "POST", body: JSON.stringify({ ts: 1000, xp: 300, day: { date: NIGHT, log: [] }, night: { "2026-12-01": { feel: 3 } } }) });

const browser = await launchTestBrowser(chromium);
const desk = { viewport: { width: 1280, height: 860 }, timezoneId: "America/Toronto" };
const phone = { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: "America/Toronto" };
async function open(opts, { key = "test" } = {}) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = [];
  await page.clock.install({ time: new Date(NOW) });
  page.on("pageerror", (e) => errors.push(e.message));
  stubOpenMeteo(page);
  await page.addInitScript((key) => { if (key) localStorage.setItem("quest-key", key); localStorage.setItem("cal-n", "3"); }, key);
  await page.goto(urlOf(BASE)); await page.waitForSelector(".ev", { state: "attached" }); await sleep(800);
  return { ctx, page, errors };
}
const openEv = async (page, re, day) => { const ok = await page.evaluate(([re, k]) => { const rx = new RegExp(re, "i");
  const ev = eventsFor(k, k).find((e) => rx.test(e.title) && !e.allDay && C.wall(e.s, S.tz).day === k); if (ev) panel("event", ev); return !!ev; }, [re, day]); await sleep(500); return ok; };
const blockRows = (page) => page.evaluate(() => [...document.querySelectorAll("#pbody .rt-row .rt-t")].map((x) => x.textContent.trim()));
/** The rows of one list on the Yoga page, as he sees them */
const pageRows = (page, list) => page.evaluate((l) => [...document.querySelectorAll(`#page .yl[data-yl="${l}"] .yl-row .yl-t`)].map((x) => x.textContent.trim()), list);
const rowBtn = (list, text, what) => `#page .yl[data-yl="${list}"] .yl-row:has(.yl-t:text-is("${text}")) ${what}`;
const tap = async (page, sel, touch) => { const l = page.locator(sel).first(); if (touch) { await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); } else await l.click(); await sleep(250); };
const addRow = async (page, list, text, touch = false) => { await tap(page, `#page .yl[data-yl="${list}"] .yl-in`, touch); await page.keyboard.type(text); await tap(page, `#page .yl[data-yl="${list}"] .yl-addbtn`, touch); };
const srvRows = async (list) => { const l = ((await dev(BASE)).state.calLists || {})[list]; return l && Array.isArray(l.rows) ? l.rows.map((r) => r.t) : null; };
const settle = (page) => page.waitForFunction(() => !rtBusy(), null, { timeout: 5000 }).catch(() => {});

try {
  /* ---- computer: the Yoga page shows both lists; add, remove, reorder ---- */
  const mac = await open(desk);
  {
    const { page } = mac;
    await page.locator('#rail [data-page="yoga"]').click(); await sleep(500);
    check("1280: the Yoga page shows Wind Down and Morning Routine, headed so", J(await page.evaluate(() => [...document.querySelectorAll("#page .yl .yl-h")].map((x) => x.textContent.trim()))) === J(["Wind Down", "Morning Routine"]));
    check("Wind Down shows its eight rows in the spec's words and order", J(await pageRows(page, "wind")) === J(WIND), (await pageRows(page, "wind")).join(" | "));
    check("Morning Routine shows its seven rows in the spec's words and order", J(await pageRows(page, "morning")) === J(MORN), (await pageRows(page, "morning")).join(" | "));
    check("the deathbed row has no remove button; every other row has one", await page.locator(rowBtn("wind", "Sit as if on your deathbed", "[data-ylrm]")).count() === 0
      && await page.locator('#page .yl[data-yl="wind"] [data-ylrm]').count() === 7);
    check("the deathbed row says it opens the guided minute", /guided minute/i.test(await page.locator('#page .yl[data-yl="wind"] .yl-row[data-id="deathbed"]').textContent()));
    check("the top row cannot go up and the bottom row cannot go down", await page.locator('#page .yl[data-yl="morning"] .yl-row').first().locator('[data-ylmove="-1"]').isDisabled()
      && await page.locator('#page .yl[data-yl="morning"] .yl-row').last().locator('[data-ylmove="1"]').isDisabled());

    await addRow(page, "wind", "Brush teeth");
    await tap(page, rowBtn("wind", "Dr Ellie PM", "[data-ylrm]"));
    await tap(page, rowBtn("wind", "Sit as if on your deathbed", '[data-ylmove="-1"]'));
    const want = ["Shower before sleep", "Light the oil lamp", "Sit as if on your deathbed", "Remind yourself you are mortal",
      "Lay out what you need for Bhuta Shuddhi and the Guru Pooja chant", "Quiet until bed: reading or stretching, no screens", "Fall asleep in awareness", "Brush teeth"];
    check("add, remove and move up show at once on the page", J(await pageRows(page, "wind")) === J(want), (await pageRows(page, "wind")).join(" | "));
    check("the add box is empty again after Add", (await page.inputValue('#page .yl[data-yl="wind"] .yl-in')) === "");
    await settle(page); await sleep(500);
    check("the edit is saved to the synced state (calLists)", J(await srvRows("wind")) === J(want), J(await srvRows("wind")));
    const st = await dev(BASE);
    check("the list save left the rest of the state alone", st.state.night["2026-12-01"].feel === 3 && st.state.xp === 300 && st.state.day.date === NIGHT);

    await page.reload(); await page.waitForSelector(".ev", { state: "attached" }); await sleep(600);
    await page.locator('#rail [data-page="yoga"]').click(); await sleep(500);
    check("after a reload the Yoga page shows the edited list", J(await pageRows(page, "wind")) === J(want), (await pageRows(page, "wind")).join(" | "));
    await page.locator('#page [data-page="cal"]').first().click(); await sleep(400);
    await openEv(page, "wind down", NIGHT); await settle(page);
    check("tonight's Wind Down block reads the edited list", J(await blockRows(page)) === J(want), (await blockRows(page)).join(" | "));
    await page.locator('#pbody .rt-row[data-rt="deathbed"] .rt-t').click(); await sleep(300);
    check("the moved deathbed row still opens the guided minute", await page.locator("#pbody .rt-bed").count() === 1 && await page.locator("#pbody #rtMin").count() === 1);
    check("the block's checklist has a way to the Yoga page to change it", await page.locator('#pbody .rt [data-page="yoga"]').count() === 1);
  }

  /* ---- phone: sees the computer's edit on the block; changes the Morning list from the Yoga page; reorder by touch ---- */
  {
    const { ctx, page, errors } = await open(phone);
    await openEv(page, "wind down", NIGHT); await settle(page); await sleep(400);
    check("375: tonight's Wind Down sheet shows the computer's edit", (await blockRows(page)).includes("Brush teeth") && !(await blockRows(page)).includes("Dr Ellie PM"), (await blockRows(page)).join(" | "));
    await tap(page, '#pbody .rt [data-page="yoga"]', true); await sleep(400);
    check("375: the checklist's button opens the Yoga page with both lists", await page.locator("#page .yl").count() === 2 && await page.evaluate(() => S.page === "yoga"));
    const fs = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector("#page .yl-in")).fontSize));
    check("375: the add box's text is 16px or more (no zoom on focus)", fs >= 16, String(fs));
    const hs = await page.evaluate(() => [...document.querySelectorAll("#page .yl-row button")].map((b) => b.getBoundingClientRect().height));
    check("375: every row button is at least 44px tall", hs.length > 0 && hs.every((h) => h >= 44), hs.join());
    const wide = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    check("375: the page does not scroll sideways", wide);
    await addRow(page, "morning", "Ten minutes of sun", true);
    await tap(page, rowBtn("morning", "Read Sadhguru's daily quote", '[data-ylmove="-1"]'), true);
    await tap(page, rowBtn("morning", "Neem and turmeric", "[data-ylrm]"), true);
    const wantM = ["Wake up with a smile", "Rub your hands on waking", "Get up on your right side", "Drink the copper water", "Honey in warm water",
      "Read Sadhguru's daily quote", "Ten minutes of sun"];
    check("375: add, move up and remove by touch", J(await pageRows(page, "morning")) === J(wantM), (await pageRows(page, "morning")).join(" | "));
    await settle(page); await sleep(500);
    check("the phone's edit is on the server", J(await srvRows("morning")) === J(wantM), J(await srvRows("morning")));
    check("the computer's Wind Down edit is still on the server", (await srvRows("wind") || []).includes("Brush teeth"));
    await page.reload(); await page.waitForSelector(".ev", { state: "attached" }); await sleep(600);
    await openEv(page, "^morning routine$", THU); await settle(page);
    check("375: after a reload tomorrow's Morning Routine reads the edited list", J(await blockRows(page)) === J(wantM), (await blockRows(page)).join(" | "));
    check("no page errors (phone)", !errors.length, errors.join("; "));
    await ctx.close();
  }

  /* ---- the computer (opened before the phone's edit) sees it once it opens the block ---- */
  {
    const { page, errors } = mac;
    await openEv(page, "^morning routine$", THU); await settle(page); await sleep(600);
    check("1280: the computer's Morning Routine shows the phone's edit once it syncs", (await blockRows(page)).includes("Ten minutes of sun") && !(await blockRows(page)).includes("Neem and turmeric"), (await blockRows(page)).join(" | "));
    check("no page errors (computer)", !errors.length, errors.join("; "));
    await mac.ctx.close();
  }

  /* ---- the server down: an edit is kept on this device and sent once it answers ---- */
  {
    const { ctx, page, errors } = await open(desk);
    await page.route("**/quest/state", (r) => r.abort());
    await page.locator('#rail [data-page="yoga"]').click(); await sleep(500);
    await addRow(page, "wind", "Feet in warm water"); await sleep(600);
    check("with the server down the edit still shows", (await pageRows(page, "wind")).includes("Feet in warm water"));
    await page.unroute("**/quest/state");
    await page.locator('#page [data-page="cal"]').first().click(); await sleep(300);
    await openEv(page, "wind down", NIGHT); await settle(page); await sleep(800);
    check("once the server answers, the edit is sent (not lost)", (await srvRows("wind") || []).includes("Feet in warm water") && (await srvRows("wind")).includes("Brush teeth"), J(await srvRows("wind")));
    check("no page errors (server down)", !errors.length, errors.join("; "));
    await ctx.close();
  }

  /* ---- signed out while the Yoga page is open (signed out, the calendar shows only the sign-in): an edit is kept here, the page says Sign
     in, nothing is sent; signed in again it goes up ---- */
  {
    const { ctx, page, errors } = await open(desk);
    await page.locator('#rail [data-page="yoga"]').click(); await settle(page); await sleep(500);
    await page.evaluate(() => localStorage.removeItem("quest-key"));
    const posts = (await dev(BASE)).posts;
    await addRow(page, "morning", "Stretch on the floor");
    const msg = await page.evaluate(() => document.querySelector("#toast.on")?.textContent || "");
    check("signed out: the edit shows and the page says Sign in", (await pageRows(page, "morning")).includes("Stretch on the floor") && /sign in/i.test(msg), msg);
    await sleep(1000);
    check("signed out: nothing is sent to the server", (await dev(BASE)).posts === posts);
    await page.evaluate(() => localStorage.setItem("quest-key", "test"));
    await page.reload(); await page.waitForSelector(".ev", { state: "attached" }); await sleep(600);
    await page.locator('#rail [data-page="yoga"]').click(); await settle(page); await sleep(800);
    check("signed in again: the edit is kept and has gone up, beside the phone's edits", (await srvRows("morning") || []).includes("Stretch on the floor") && (await srvRows("morning")).includes("Ten minutes of sun"), J(await srvRows("morning")));
    check("no page errors (signed out)", !errors.length, errors.join("; "));
    await ctx.close();
  }
} catch (e) {
  check("the run finished", false, e.stack || e.message);
} finally {
  await browser.close();
  server.kill();
}
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} passed`);
process.exit(bad.length ? 1 : 0);
