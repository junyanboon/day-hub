// Rename a row in place on the Yoga page (calendar routines slice 05b, Junyan 2026-12-03, yl2: "yl2 yes rename row").
// Tap a row's name, type the new name, Save. The row keeps its place and its tick, and the new name syncs through calLists in Day
// Quest's state (/quest/state), so the phone and the computer agree. Cancel (or Escape) leaves the name as it was.
// The clock is fixed (page.clock). Not part of `node --test`: it needs playwright-core.
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-yoga-rename.e2e.mjs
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
const PORT = +(process.env.PORT || 8895), BASE = `http://localhost:${PORT}`;
const urlOf = (b) => `${b}/still/calendar.html?api=${encodeURIComponent(b)}`;
const NOW = "2026-12-02T23:00:00Z";   // Wed Dec 2, 6 pm in Toronto. Sample "Wind down" 9:45 pm nightly; DEV_MORNING: Morning Routine Thu 8:00 am
const THU = "2026-12-03", NIGHT = "2026-12-02";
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
async function open(opts) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = [];
  await page.clock.install({ time: new Date(NOW) });
  page.on("pageerror", (e) => errors.push(e.message));
  stubOpenMeteo(page);
  await page.addInitScript(() => { localStorage.setItem("quest-key", "test"); localStorage.setItem("cal-n", "3"); });
  await page.goto(urlOf(BASE)); await page.waitForSelector(".ev", { state: "attached" }); await sleep(800);
  return { ctx, page, errors };
}
const openEv = async (page, re, day) => { const ok = await page.evaluate(([re, k]) => { const rx = new RegExp(re, "i");
  const ev = eventsFor(k, k).find((e) => rx.test(e.title) && !e.allDay && C.wall(e.s, S.tz).day === k); if (ev) panel("event", ev); return !!ev; }, [re, day]); await sleep(500); return ok; };
const blockRows = (page) => page.evaluate(() => [...document.querySelectorAll("#pbody .rt-row .rt-t")].map((x) => x.textContent.trim()));
const pageRows = (page, list) => page.evaluate((l) => [...document.querySelectorAll(`#page .yl[data-yl="${l}"] .yl-row`)].map((x) => (x.querySelector(".yl-t")?.textContent || x.querySelector(".yl-rin")?.value || "").trim()), list);
const row = (list, id) => `#page .yl[data-yl="${list}"] .yl-row[data-id="${id}"]`;
const tap = async (page, sel, touch) => { const l = page.locator(sel).first(); if (touch) { await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); } else await l.click(); await sleep(250); };
const srvRows = async (list) => { const l = ((await dev(BASE)).state.calLists || {})[list]; return l && Array.isArray(l.rows) ? l.rows : null; };
const settle = (page) => page.waitForFunction(() => !rtBusy(), null, { timeout: 5000 }).catch(() => {});
/** The rename box has closed */
const gone = (page) => page.waitForSelector("#page .yl-rin", { state: "detached", timeout: 3000 }).catch(() => {});
/** Every list edit made here is on the server (nothing waiting in the queue) */
const synced = (page) => page.waitForFunction(() => !rtBusy() && rlQueue().length === 0, null, { timeout: 5000 }).catch(() => {});
const toYoga = async (page) => { await page.locator('#rail [data-page="yoga"]').click(); await page.waitForSelector("#page .yl"); await sleep(300); };
/** Open a row's edit box, put new text in it */
const rename = async (page, list, id, text, touch = false) => {
  await tap(page, `${row(list, id)} .yl-t`, touch);
  await page.locator(`${row(list, id)} .yl-rin`).fill(text);
};

try {
  /* ---- computer: tick a row on tonight's block, rename it on the Yoga page; it keeps its place and its tick ---- */
  const mac = await open(desk);
  {
    const { page } = mac;
    await openEv(page, "wind down", NIGHT); await settle(page);
    await page.locator('#pbody .rt-row[data-rt="lamp"] .rt-box').click(); await settle(page); await sleep(400);
    await toYoga(page);
    const before = await pageRows(page, "wind");
    check("the row's name says what a tap does (Rename)", (await page.locator(`${row("wind", "lamp")} .yl-t`).getAttribute("aria-label")) === "Rename: Light the oil lamp");
    await tap(page, `${row("wind", "lamp")} .yl-t`);
    check("a tap on the name opens an edit box holding the name, with the cursor in it",
      (await page.inputValue(`${row("wind", "lamp")} .yl-rin`)) === "Light the oil lamp" && await page.evaluate(() => document.activeElement?.classList.contains("yl-rin")));
    check("the edit box shows Save and Cancel, and hides the row's up, down and remove",
      J(await page.locator(`${row("wind", "lamp")} button`).allTextContents()) === J(["Save", "Cancel"]), J(await page.locator(`${row("wind", "lamp")} button`).allTextContents()));
    await page.locator(`${row("wind", "lamp")} .yl-rin`).fill("Light the ghee lamp");
    await page.evaluate(() => ylPaint());   // a sync redraws the rows while he types
    check("a redraw while typing keeps what is typed and the cursor", (await page.inputValue(`${row("wind", "lamp")} .yl-rin`)) === "Light the ghee lamp"
      && await page.evaluate(() => document.activeElement?.classList.contains("yl-rin")));
    await tap(page, `${row("wind", "lamp")} button:text-is("Save")`);
    const after = await pageRows(page, "wind");
    check("Save: the row shows the new name in the same place", after[2] === "Light the ghee lamp" && J(after.filter((_, i) => i !== 2)) === J(before.filter((_, i) => i !== 2)), after.join(" | "));
    check("Save closes the edit box", await page.locator("#page .yl-rin").count() === 0);
    await synced(page);
    const srv = await srvRows("wind");
    check("the new name is saved to the synced state, same row id", srv && srv[2] && srv[2].id === "lamp" && srv[2].t === "Light the ghee lamp", J(srv));
    check("the rename left the rest of the state alone", (await dev(BASE)).state.night["2026-12-01"].feel === 3);

    // one box at a time: opening another row's box while one is open shows that row's own name (review 2026-12-03)
    await rename(page, "wind", "mortal", "Half typed");
    await tap(page, `${row("wind", "shower")} .yl-t`);
    check("tapping another row's name while a box is open opens that row's box with its own name, and only one box",
      await page.locator("#page .yl-rin").count() === 1 && (await page.inputValue(`${row("wind", "shower")} .yl-rin`)) === "Shower before sleep"
      && (await pageRows(page, "wind"))[3] === "Remind yourself you are mortal", await page.locator("#page .yl-rin").count() + " " + (await pageRows(page, "wind")).join(" | "));
    await page.keyboard.press("Escape"); await gone(page);
    // Cancel and Escape leave the name as it was; empty text saves nothing
    await rename(page, "wind", "shower", "Cold shower");
    await tap(page, `${row("wind", "shower")} button:text-is("Cancel")`);
    check("Cancel: the old name stays and the box closes", (await pageRows(page, "wind"))[0] === "Shower before sleep" && await page.locator("#page .yl-rin").count() === 0);
    await rename(page, "wind", "shower", "Cold shower"); await page.keyboard.press("Escape"); await gone(page);
    check("Escape: the old name stays and the box closes", (await pageRows(page, "wind"))[0] === "Shower before sleep" && await page.locator("#page .yl-rin").count() === 0);
    await rename(page, "wind", "shower", "   "); await tap(page, `${row("wind", "shower")} button:text-is("Save")`);
    check("Save with no text keeps the box open and the old name", await page.locator(`${row("wind", "shower")} .yl-rin`).count() === 1);
    await page.keyboard.press("Escape"); await gone(page);
    // Enter saves
    await rename(page, "morning", "quote", "Read the daily quote"); await page.keyboard.press("Enter"); await gone(page);
    check("Enter saves", (await pageRows(page, "morning")).at(-1) === "Read the daily quote" && await page.locator("#page .yl-rin").count() === 0);

    // the deathbed row: it can be renamed and still opens the guided minute
    await rename(page, "wind", "deathbed", "Deathbed minute"); await page.keyboard.press("Enter"); await gone(page);
    check("the deathbed row can be renamed and still says it opens the guided minute", /Deathbed minute/.test(await page.locator(row("wind", "deathbed")).textContent())
      && /guided minute/i.test(await page.locator(row("wind", "deathbed")).textContent()));
    await synced(page);

    await page.locator('#page [data-page="cal"]').first().click(); await sleep(400);
    await openEv(page, "wind down", NIGHT); await settle(page);
    check("tonight's block shows the new names", (await blockRows(page)).includes("Light the ghee lamp") && (await blockRows(page)).includes("Deathbed minute"), (await blockRows(page)).join(" | "));
    check("the renamed row is still ticked", await page.locator('#pbody .rt-row[data-rt="lamp"].done').count() === 1);
    await page.locator('#pbody .rt-row[data-rt="deathbed"] .rt-t').click(); await sleep(300);
    check("the renamed deathbed row still opens the guided minute", await page.locator("#pbody .rt-bed").count() === 1);
  }

  /* ---- phone: sees the computer's names; renames by touch; the box does not zoom and fits ---- */
  {
    const { ctx, page, errors } = await open(phone);
    await openEv(page, "wind down", NIGHT); await settle(page); await sleep(400);
    check("375: tonight's sheet shows the computer's new name", (await blockRows(page)).includes("Light the ghee lamp"), (await blockRows(page)).join(" | "));
    await tap(page, '#pbody .rt [data-page="yoga"]', true); await page.waitForSelector("#page .yl"); await sleep(300);
    const nh = await page.evaluate(() => [...document.querySelectorAll("#page .yl-row .yl-t")].map((b) => b.getBoundingClientRect().height));
    check("375: every row's name (the rename tap) is at least 44px tall", nh.length > 0 && nh.every((h) => h >= 44), nh.join());
    await tap(page, `${row("morning", "smile")} .yl-t`, true);
    const fs = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector("#page .yl-rin")).fontSize));
    check("375: the edit box's text is 16px or more (no zoom on focus)", fs >= 16, String(fs));
    const hs = await page.evaluate(() => [...document.querySelectorAll("#page .yl-row .yl-ren button")].map((b) => b.getBoundingClientRect().height));
    check("375: Save and Cancel are at least 44px tall", hs.length === 2 && hs.every((h) => h >= 44), hs.join());
    check("375: the page does not scroll sideways while editing", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.locator(`${row("morning", "smile")} .yl-rin`).fill("Wake up smiling");
    await tap(page, `${row("morning", "smile")} button:text-is("Save")`, true);
    check("375: rename by touch", (await pageRows(page, "morning"))[0] === "Wake up smiling", (await pageRows(page, "morning")).join(" | "));
    await synced(page);
    const m = await srvRows("morning");
    check("the phone's rename is on the server, beside the computer's", m && m[0].t === "Wake up smiling" && m.at(-1).t === "Read the daily quote", J(m));
    await page.reload(); await page.waitForSelector(".ev", { state: "attached" }); await sleep(600);
    await openEv(page, "^morning routine$", THU); await settle(page);
    check("375: after a reload tomorrow's Morning Routine reads the new name", (await blockRows(page))[0] === "Wake up smiling", (await blockRows(page)).join(" | "));
    check("no page errors (phone)", !errors.length, errors.join("; "));
    await ctx.close();
  }

  /* ---- the computer sees the phone's rename once it syncs ---- */
  {
    const { page, errors } = mac;
    await openEv(page, "^morning routine$", THU); await settle(page); await sleep(600);
    check("1280: the computer shows the phone's rename once it syncs", (await blockRows(page))[0] === "Wake up smiling", (await blockRows(page)).join(" | "));
    check("no page errors (computer)", !errors.length, errors.join("; "));
    await mac.ctx.close();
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
