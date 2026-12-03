// The Wind Down checklist on the block, with the deathbed minute (calendar routines slice 01, Junyan 2026-12-02: "can it be inside the
// calendar when i click on the actual block?"; "I also want the end of day deathbed question to be on the block (move it over)"; wd3: no prana).
// Tapping a Wind Down block, his own or a suggested one, shows the eight rows in the spec's wording on the computer panel and the phone
// sheet. A tick holds for that night through a reload and a new night starts empty; at 375 wide a tick never changes a row's height and
// every row can be reached. Row 5 opens the guided minute: timer, three answers, the line, saved to Day Quest's state (night[date].bed).
// The clock is fixed (page.clock). Not part of `node --test`: it needs playwright-core.
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-wind-down.e2e.mjs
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
const PORT = +(process.env.PORT || 8881), BASE = `http://localhost:${PORT}`, BASE2 = `http://localhost:${PORT + 1}`;
const urlOf = (b) => `${b}/still/calendar.html?api=${encodeURIComponent(b)}`;
const NOW = "2026-12-02T23:00:00Z";   // Wed Dec 2, 6 pm in Toronto; the sample "Wind down" runs 9:45 to 10:30 pm every night
const NIGHT = "2026-12-02";
const ROWS = ["Shower before sleep", "Dr Ellie PM", "Light the oil lamp", "Remind yourself you are mortal", "Sit as if on your deathbed",
  "Lay out what you need for Bhuta Shuddhi and the Guru Pooja chant", "Quiet until bed: reading or stretching, no screens", "Fall asleep in awareness"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };
const dev = async (b, q = "") => (await fetch(`${b}/__dev/state${q}`)).json();

const start = async (port, env = {}) => { const s = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(port)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_NOW: NOW, TZ: "America/Toronto", ...env } }); await serverReady(s); return s; };
const server = await start(PORT), server2 = await start(PORT + 1, { DEV_NO_WIND: "1" });
await fetch(BASE + "/__dev/state", { method: "POST", body: JSON.stringify({ ts: 1000, xp: 300, day: { date: NIGHT, log: [] }, night: { "2026-12-01": { feel: 3 } } }) });

const browser = await launchTestBrowser(chromium);
const desk = { viewport: { width: 1280, height: 860 }, timezoneId: "America/Toronto" };
const phone = { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: "America/Toronto" };
async function open(opts, base = BASE, ctx0 = null) {
  const ctx = ctx0 || await browser.newContext(opts), page = await ctx.newPage(), errors = [];
  await page.clock.install({ time: new Date(NOW) });
  page.on("pageerror", (e) => errors.push(e.message));
  stubOpenMeteo(page);
  await page.addInitScript(() => { localStorage.setItem("quest-key", "test"); localStorage.setItem("cal-n", "3"); });
  await page.goto(urlOf(base)); await page.waitForSelector(".ev", { state: "attached" }); await sleep(800);
  return { ctx, page, errors };
}
/** Open the block with this title on today + d, the way a tap does (panel), and say whether it was found. */
const openEv = async (page, re, d = 0, ghost = false) => { const ok = await page.evaluate(([re, d, ghost]) => { const k = C.addDays(today(), d), rx = new RegExp(re, "i");
  const ev = (ghost ? ghosts() : eventsFor(k, k)).find((e) => rx.test(e.title) && !e.allDay && C.wall(e.s, S.tz).day === k); if (ev) panel("event", ev); return !!ev; }, [re, d, ghost]); await sleep(400); return ok; };
const rowTexts = (page) => page.evaluate(() => [...document.querySelectorAll("#pbody .rt-row .rt-t")].map((x) => x.textContent.trim()));
const ticked = (page) => page.evaluate(() => [...document.querySelectorAll("#pbody .rt-row")].filter((r) => r.querySelector(".rt-box").getAttribute("aria-checked") === "true").map((r) => r.dataset.rt));
const tick = async (page, id, touch = false) => { const sel = `#pbody .rt-row[data-rt="${id}"] .rt-box`;
  if (touch) { await page.locator(sel).scrollIntoViewIfNeeded(); const b = await page.locator(sel).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); } else await page.click(sel); await sleep(250); };

try {
  /* ---- computer: his own Wind Down block ---- */
  {
    const { ctx, page, errors } = await open(desk);
    // a real click on the block in the grid
    await page.locator(`.col[data-day="${NIGHT}"] .ev`, { hasText: "Wind down" }).first().click(); await sleep(500);
    check("1280: a click on his own Wind down block shows the eight rows, in the spec's words and order", JSON.stringify(await rowTexts(page)) === JSON.stringify(ROWS), (await rowTexts(page)).join(" | "));
    check("BUILD names this copy", await page.evaluate(() => /dinner warning/i.test(CalHook.BUILD)), await page.evaluate(() => CalHook.BUILD));
    check("no prana anywhere in the panel (wd3)", !/prana|points|\bxp\b/i.test(await page.evaluate(() => document.querySelector("#pbody").textContent)));
    check("the checklist names its night", await page.evaluate((n) => document.querySelector("#pbody .rt")?.dataset.night === n, NIGHT));
    // tick and untick, in place (the panel is not redrawn: the title box keeps what was typed)
    await page.fill("#pTitle", "Wind down (typed)");
    await tick(page, "shower"); await tick(page, "lamp");
    check("a tick shows on the row (round box checked)", JSON.stringify(await ticked(page)) === JSON.stringify(["shower", "lamp"]), (await ticked(page)).join());
    check("a ticked row greys and strikes through", await page.evaluate(() => { const t = document.querySelector('.rt-row[data-rt="shower"] .rt-t'); return getComputedStyle(t).textDecorationLine.includes("line-through"); }));
    check("a tick does not redraw the panel (typing kept)", (await page.inputValue("#pTitle")) === "Wind down (typed)");
    await tick(page, "shower");
    check("a second tap unticks", JSON.stringify(await ticked(page)) === JSON.stringify(["lamp"]), (await ticked(page)).join());
    // a reload keeps the night's ticks
    await page.reload(); await page.waitForSelector(".ev", { state: "attached" }); await sleep(800);
    await openEv(page, "wind down");
    check("after a reload the night's ticks are still there", JSON.stringify(await ticked(page)) === JSON.stringify(["lamp"]), (await ticked(page)).join());
    // tomorrow's block starts empty
    await openEv(page, "wind down", 1);
    check("tomorrow night's Wind down starts with nothing ticked", (await rowTexts(page)).length === 8 && (await ticked(page)).length === 0, (await ticked(page)).join());
    // the list is only on Wind Down: Dinner and a Sleep block have none
    await openEv(page, "^dinner$");
    check("Dinner shows no checklist", (await rowTexts(page)).length === 0);
    check("no page errors (computer, own block)", !errors.length, errors.join("; "));
    await ctx.close();
  }
  /* ---- computer: the suggested Wind Down (no Wind down of his own that night), and Sleep beside it gets none ---- */
  {
    const { ctx, page, errors } = await open(desk, BASE2);
    const found = await openEv(page, "^wind down$", 0, true);
    check("1280: the suggested Wind Down shows the same eight rows", found && JSON.stringify(await rowTexts(page)) === JSON.stringify(ROWS), String(found) + " " + (await rowTexts(page)).join(" | "));
    check("its Skip and Accept are still there", await page.evaluate(() => !!document.querySelector("#pSkip") && !!document.querySelector("#pAcc")));
    await tick(page, "mortal");
    check("a row ticks on the suggested block too", JSON.stringify(await ticked(page)) === JSON.stringify(["mortal"]));
    const sl = await openEv(page, "^sleep$", 0, true);
    check("the suggested Sleep (same kind as Wind Down) shows no checklist", sl && (await rowTexts(page)).length === 0, String(sl));
    check("no page errors (computer, suggested)", !errors.length, errors.join("; "));
    await ctx.close();
  }
  /* ---- phone, 375 wide: his own block in the sheet; row heights; every row reachable; the deathbed minute ---- */
  {
    const { ctx, page, errors } = await open(phone);
    await openEv(page, "wind down");
    check("375: the sheet shows the eight rows", JSON.stringify(await rowTexts(page)) === JSON.stringify(ROWS), (await rowTexts(page)).join(" | "));
    const heights = () => page.evaluate(() => [...document.querySelectorAll("#pbody .rt-row")].map((r) => r.getBoundingClientRect().height));
    const before = await heights();
    // ticks are synced now (rt1): rows the computer ticked earlier arrive already ticked, so tap only the rest
    await sleep(800); const already = await ticked(page);
    for (const r of ["shower", "drellie", "lamp", "mortal", "deathbed", "layout", "quiet", "asleep"]) if (!already.includes(r)) await tick(page, r, true);
    const after = await heights();
    check("375: a tick changes no row's height (all eight, the long row 6 too)", JSON.stringify(before) === JSON.stringify(after) && before.every((h) => h >= 44), `${before.join()} / ${after.join()}`);
    check("375: all eight ticked by touch", (await ticked(page)).length === 8, (await ticked(page)).join());
    // every row can be reached: scrolled into view, it sits inside the screen and is the thing under a tap
    const reach = await page.evaluate(async () => { const out = [];
      for (const r of document.querySelectorAll("#pbody .rt-row")) { r.scrollIntoView({ block: "center" }); await new Promise((ok) => setTimeout(ok, 60));
        const b = r.querySelector(".rt-box").getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        out.push(b.bottom <= innerHeight && b.top >= 0 && !!hit && r.contains(hit)); } return out; });
    check("375: every row can be scrolled to and tapped in the sheet", reach.length === 8 && reach.every(Boolean), reach.join());
    for (const r of ["shower", "drellie", "lamp", "mortal", "deathbed", "layout", "quiet", "asleep"]) await tick(page, r, true);   // clear them again

    // the deathbed row: the text opens the sitting below it
    await page.locator('#pbody .rt-row[data-rt="deathbed"] .rt-t').scrollIntoViewIfNeeded();
    { const b = await page.locator('#pbody .rt-row[data-rt="deathbed"] .rt-t').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await sleep(400); }
    const bed = () => page.evaluate(() => { const x = document.querySelector("#pbody .rt-bed"); return x ? x.textContent.replace(/\s+/g, " ") : ""; });
    check("375: the deathbed row opens the guided sitting: the three things to look at", /last minute/i.test(await bed()) && /Run back through the day/i.test(await bed()) && /kind to the people/i.test(await bed()), (await bed()).slice(0, 160));
    check("the sitting has the question and three answers", /Was today worthwhile\?/.test(await bed()) && (await page.evaluate(() => [...document.querySelectorAll("#pbody [data-bed]")].map((b) => b.textContent).join("|"))) === "Yes, it was|Partly|Not really");
    check("opening the sitting does not tick the row", !(await ticked(page)).includes("deathbed"));
    await page.locator("#rtMin").click(); await sleep(200);
    check("Start the minute shows 60 seconds", (await page.evaluate(() => document.querySelector("#rtMinN")?.textContent)) === "60");
    await page.clock.runFor(10_000); await sleep(100);
    // 49 or 50: the fake clock's tick can land a beat before the 100 ms read; 49 was seen once in a run of this file alone (2026-12-03)
    check("the timer counts down", (await page.evaluate(() => document.querySelector("#rtMinN")?.textContent)) .match(/^(49|50)$/) !== null, await page.evaluate(() => document.querySelector("#rtMinN")?.textContent));
    await page.clock.runFor(51_000); await sleep(200);
    check("after the minute the timer gives way to 'Sit the minute again' or 'Start the minute'", await page.evaluate(() => !document.querySelector("#rtMinN") && !!document.querySelector("#rtMin")));
    // an answer saves at once and ticks row 5
    await page.locator('#pbody [data-bed="partly"]').click(); await sleep(900);
    let st = await dev(BASE);
    check("an answer is saved to Day Quest's state at night[date].bed", st.state.night && st.state.night[NIGHT] && st.state.night[NIGHT].bed && st.state.night[NIGHT].bed.answer === "partly", JSON.stringify(st.state.night));
    check("the night before keeps its own record", st.state.night["2026-12-01"] && st.state.night["2026-12-01"].feel === 3);
    check("Day Quest's day (that night) is marked sat", typeof st.state.day.deathbed === "string");
    check("an answer ticks the deathbed row", (await ticked(page)).includes("deathbed"));
    check("the answer shows its follow-up line", /Name the part that was/.test(await bed()));
    await page.fill("#rtBedLine", "I was kind to Caney at dinner");
    await page.locator("#rtBedSave").click(); await sleep(900);
    st = await dev(BASE);
    check("Keep it saves the line beside the answer", st.state.night[NIGHT].bed.line === "I was kind to Caney at dinner" && st.state.night[NIGHT].bed.answer === "partly", JSON.stringify(st.state.night[NIGHT]));
    check("Keep it reads Kept once saved", /Kept/.test(await page.evaluate(() => document.querySelector("#rtBedSave").textContent)));
    // a failed save says so and does not say Kept
    await dev(BASE, "?fail=1");
    await page.fill("#rtBedLine", "second thought"); await page.locator("#rtBedSave").click(); await sleep(900);
    check("a failed save does not read Kept", !/Kept/.test(await page.evaluate(() => document.querySelector("#rtBedSave").textContent)), await page.evaluate(() => document.querySelector("#rtBedSave").textContent));
    await dev(BASE, "?fail=0");
    // opening the block again shows the answer kept
    await page.evaluate(() => closeSheet()); await sleep(300); await openEv(page, "wind down");
    { const b = await page.locator('#pbody .rt-row[data-rt="deathbed"] .rt-t').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await sleep(500); }
    check("reopened, the sitting shows the saved answer", await page.evaluate(() => document.querySelector('#pbody [data-bed="partly"]')?.classList.contains("on")));
    check("no page errors (phone)", !errors.length, errors.join("; "));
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
