// Dinner too close to bed (calendar routines slice 03, Junyan 2026-12-02: "#2 should be set up so that dinner has a warning if it's too close to
// bed"; "wd12 yes"). His own Dinner that ends under 3 hours before that night's Sleep shows "Under 3 hours before bed" on the block (a card tall
// enough for it) and in its panel, on the computer panel and the phone sheet. A warning only: nothing moves and nothing is saved. The line never
// pushes the block's title out of view. Plus the slice 01 review gap: "Wind down before sleep" gets the Wind Down list.
// The clock is fixed (page.clock). Not part of `node --test`: it needs playwright-core.
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-dinner.e2e.mjs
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
const NOW = "2026-12-02T23:00:00Z";   // Wed Dec 2, 6 pm in Toronto. DEV_DINNER: Thu Dinner 8:30 to 9:30 pm (warns), Fri 6:30 to 7:30 pm (exactly 3 h), Sat 9 to 9:45 pm (short, warns); Sleep 10:30 pm
const THU = "2026-12-03", FRI = "2026-12-04", SAT = "2026-12-05", WED = "2026-12-02";
const WARN = "Under 3 hours before bed";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };

const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_NOW: NOW, TZ: "America/Toronto", DEV_DINNER: "1" } });
await serverReady(server);

const browser = await launchTestBrowser(chromium);
const desk = { viewport: { width: 1280, height: 860 }, timezoneId: "America/Toronto" };
const phone = { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: "America/Toronto" };
async function open(opts, { hour } = {}) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = [], writes = [];
  await page.clock.install({ time: new Date(NOW) });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (r.method() !== "GET" && /\/planner\//.test(r.url())) writes.push(r.method() + " " + r.url()); });
  stubOpenMeteo(page);
  await page.addInitScript((hour) => { localStorage.setItem("quest-key", "test"); localStorage.setItem("cal-n", "3"); if (hour) localStorage.setItem("cal-hour", String(hour)); }, hour);
  await page.goto(urlOf(BASE)); await page.waitForSelector(".ev", { state: "attached" }); await sleep(800);
  return { ctx, page, errors, writes };
}
/** Bring a day into the strip (the strip shows a window of days around S.cur). */
const goDay = async (page, k) => { await page.evaluate((k) => { S.cur = k; if (typeof render === "function") render(); }, k); await sleep(500); };
/** The Dinner card on day k: its warning line (text and whether it shows), and whether its title and the line sit inside the card */
const card = (page, k) => page.evaluate(([k]) => {
  const el = [...document.querySelectorAll(`.col[data-day="${k}"] .ev`)].find((x) => /^Dinner$/.test(x.querySelector(".t")?.textContent.trim()));
  if (!el) return null;
  const r = el.getBoundingClientRect(), t = el.querySelector(".t").getBoundingClientRect(), dw = el.querySelector(".dw");
  const d = dw && dw.getBoundingClientRect(), shown = !!dw && getComputedStyle(dw).display !== "none";
  return { text: dw ? dw.textContent.trim() : "", shown, tall: el.classList.contains("tall"), cls: el.className.replace(/\s+/g, " ").trim(), tip: el.title,
    titleIn: t.top >= r.top - 0.5 && t.bottom <= r.bottom + 0.5 && t.width > 0, lineIn: !shown || (d.top >= r.top - 0.5 && d.bottom <= r.bottom + 0.5),
    below: !shown || d.top >= t.bottom - 0.5, h: Math.round(r.height) };
}, [k]);
const openEv = async (page, re, day) => { const ok = await page.evaluate(([re, k]) => { const rx = new RegExp(re, "i");
  const ev = eventsFor(k, k).find((e) => rx.test(e.title) && !e.allDay && C.wall(e.s, S.tz).day === k); if (ev) panel("event", ev); return !!ev; }, [re, day]); await sleep(500); return ok; };
const panelWarn = (page) => page.evaluate(() => [...document.querySelectorAll("#pbody .dw-p")].map((x) => x.textContent.trim()));

try {
  /* ---- computer width ---- */
  {
    const { ctx, page, errors, writes } = await open(desk);
    check("BUILD names this copy", await page.evaluate(() => /dinner warning/i.test(CalHook.BUILD)), await page.evaluate(() => CalHook.BUILD));
    const sleepAt = (k) => page.evaluate((k) => ghosts().concat(eventsFor(k, k)).filter((e) => /^sleep$/i.test(e.title) && !e.allDay && C.wall(e.s, S.tz).day === k).map((e) => C.wall(e.s, S.tz).min), k);
    const sThu = await sleepAt(THU), sFri = await sleepAt(FRI);
    check("the sample nights: Thursday's and Friday's Sleep (suggested) start at 10:30 pm", sThu.length === 1 && sThu[0] === 22 * 60 + 30 && sFri.length === 1 && sFri[0] === 22 * 60 + 30, sThu.join(",") + " / " + sFri.join(","));
    const thu = await card(page, THU);
    check("1280: Thursday's 8:30 to 9:30 pm Dinner (an hour before Sleep) shows the warning on the block", thu && thu.shown && thu.text === WARN, JSON.stringify(thu));
    check("1280: the block's title is fully in view and the line sits under it, inside the block", thu && thu.titleIn && thu.lineIn && thu.below, JSON.stringify(thu));
    check("1280: the block's tooltip names the warning too", thu && thu.tip.includes(WARN), thu && thu.tip);
    const fri = await card(page, FRI);
    check("1280: Friday's 6:30 to 7:30 pm Dinner (exactly 3 hours before Sleep) shows no warning", fri && !fri.text && !fri.tip.includes(WARN), JSON.stringify(fri));
    const wed = await card(page, WED);
    check("1280: tonight's usual 6 to 7 pm Dinner shows no warning", wed && !wed.text, JSON.stringify(wed));
    const others = await page.evaluate(() => [...document.querySelectorAll(".ev .dw")].map((x) => x.closest(".ev").querySelector(".t").textContent.trim()));
    check("only Dinner blocks carry the line", others.every((t) => t === "Dinner"), others.join(","));
    await page.locator(`.col[data-day="${THU}"] .ev`, { hasText: "Dinner" }).first().click(); await sleep(500);
    check("1280: the panel of Thursday's Dinner says it", JSON.stringify(await panelWarn(page)) === JSON.stringify([WARN]), (await panelWarn(page)).join(" | "));
    check("a warning only: the block still starts at 8:30 pm and ends 9:30 pm", (await page.inputValue("#pStart")) === "20:30" && (await page.inputValue("#pEnd")) === "21:30", (await page.inputValue("#pStart")) + "-" + (await page.inputValue("#pEnd")));
    await openEv(page, "^dinner$", FRI);
    check("1280: Friday's Dinner panel has no warning", (await panelWarn(page)).length === 0);
    await openEv(page, "^wind down$", THU);
    check("1280: the Wind Down panel has no dinner warning", (await panelWarn(page)).length === 0);
    // the short block: on Saturday, 9 to 9:45 pm
    await goDay(page, SAT);
    const sat = await card(page, SAT);
    check("1280: Saturday's short 45 min Dinner keeps its title in view", sat && sat.titleIn, JSON.stringify(sat));
    check("1280: a short card shows the line only when it fits (else it is in the tooltip)", sat && (sat.tall ? sat.shown && sat.lineIn : !sat.shown) && sat.tip.includes(WARN), JSON.stringify(sat));
    await openEv(page, "^dinner$", SAT);
    check("1280: Saturday's Dinner panel says it", JSON.stringify(await panelWarn(page)) === JSON.stringify([WARN]));
    // no Sleep that night: suggestions off, so no Sleep at all
    await page.evaluate(() => { panel("now"); S.routine = false; render(); }); await sleep(500);
    await goDay(page, THU);
    const noSleep = await card(page, THU);
    check("no Sleep that night (the calendar's own blocks turned off): no warning", noSleep && !noSleep.text, JSON.stringify(noSleep));
    await page.evaluate(() => { S.routine = true; render(); }); await sleep(300);
    // title fix (slice 01 review gap): a block titled "Wind down before sleep" gets the Wind Down list, "Sleep" none
    const rt = await page.evaluate((k) => { const base = eventsFor(k, k).find((e) => /^wind down$/i.test(e.title));
      const one = (title) => { panel("event", { ...base, title }); return [...document.querySelectorAll("#pbody .rt-row")].length; };
      return { combo: one("Wind down before sleep"), sleep: one("Sleep") }; }, THU);
    check("'Wind down before sleep' gets the Wind Down list (8 rows); 'Sleep' gets none", rt.combo === 8 && rt.sleep === 0, JSON.stringify(rt));
    check("1280: nothing was saved to the calendar (no write)", writes.length === 0, writes.join(","));
    check("1280: no page errors", errors.length === 0, errors.join(" | "));
    await ctx.close();
  }
  /* ---- phone, 375 wide ---- */
  for (const hour of [0, 40]) {
    const { ctx, page, errors, writes } = await open(phone, { hour });
    const tag = hour ? `375 at ${hour} px an hour` : "375";
    await goDay(page, THU);
    const thu = await card(page, THU);
    check(`${tag}: Thursday's Dinner keeps its title fully in view`, thu && thu.titleIn, JSON.stringify(thu));
    check(`${tag}: the line shows only inside the card, under the title (or not at all on a short card)`, thu && thu.lineIn && thu.below && (thu.tall ? thu.shown : !thu.shown) && thu.text === WARN, JSON.stringify(thu));
    if (!hour) {
      const b = await page.locator(`.col[data-day="${THU}"] .ev`, { hasText: "Dinner" }).first().boundingBox();
      await page.touchscreen.tap(b.x + b.width / 2, b.y + Math.min(10, b.height / 2)); await sleep(700);
      const sheet = await page.evaluate(() => !!document.querySelector("#pbody .sheet"));
      const w = await panelWarn(page);
      check("375: a tap opens the phone sheet and it says the warning", sheet && JSON.stringify(w) === JSON.stringify([WARN]), `sheet ${sheet}; ${w.join(" | ")}`);
      const vis = await page.evaluate(() => { const x = document.querySelector("#pbody .dw-p"); if (!x) return false; const r = x.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.width > 0; });
      check("375: the warning in the sheet is on screen", vis);
      await goDay(page, SAT);
      const sat = await card(page, SAT);
      check("375: Saturday's short Dinner keeps its title in view", sat && sat.titleIn && sat.lineIn, JSON.stringify(sat));
    }
    check(`${tag}: nothing was saved (no write)`, writes.length === 0, writes.join(","));
    check(`${tag}: no page errors`, errors.length === 0, errors.join(" | "));
    if (!hour) await page.screenshot({ path: path.join(process.env.SHOT_DIR || "/tmp", "dinner-phone.png") }).catch(() => {});
    await ctx.close();
  }
} finally {
  await browser.close(); server.kill();
}
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length} of ${results.length} passed`);
process.exit(bad.length ? 1 : 0);
