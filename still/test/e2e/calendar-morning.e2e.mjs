// The Morning Routine checklist and its sunrise line, and ticks synced between devices (calendar routines slice 02, Junyan 2026-12-02:
// "wd4 (morning list too): yes"; "17 maybe make a recommendation on the morning routine to show the sunrise time"; "19, 20 , 21, 22, 23,
// 24, 33"; rt1, 2026-12-03: "1 yes, let the calendar use the same server storage").
// A Morning Routine block, his own or suggested, shows "Sunrise <time>" for its day, "Starts after sunrise" only when it starts later, then
// the seven rows. Ticks of both lists live in Day Quest's synced state (/quest/state), so a tick on the phone shows on the computer; a tick
// never undoes a newer deathbed answer; the page draws ticks at once from its own copy; signed out a tick is kept and the page says Sign in.
// The clock is fixed (page.clock). Not part of `node --test`: it needs playwright-core.
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-morning.e2e.mjs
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
const PORT = +(process.env.PORT || 8883), BASE = `http://localhost:${PORT}`, BASE2 = `http://localhost:${PORT + 1}`;
const urlOf = (b) => `${b}/still/calendar.html?api=${encodeURIComponent(b)}`;
const NOW = "2026-12-02T23:00:00Z";   // Wed Dec 2, 6 pm in Toronto. DEV_MORNING: his Morning Routine Thu 8:00 am (after sunrise) and Fri 6:30 am (before)
const THU = "2026-12-03", FRI = "2026-12-04", NIGHT = "2026-12-02";
const ROWS = ["Wake up with a smile", "Rub your hands on waking", "Get up on your right side", "Drink the copper water", "Honey in warm water",
  "Neem and turmeric", "Read Sadhguru's daily quote"];
const IDS = ["smile", "hands", "right", "copper", "honey", "neem", "quote"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };
const dev = async (b, q = "") => (await fetch(`${b}/__dev/state${q}`)).json();

const start = async (port, env = {}) => { const s = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(port)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_NOW: NOW, TZ: "America/Toronto", DEV_MORNING: "1", ...env } }); await serverReady(s); return s; };
const server = await start(PORT), server2 = await start(PORT + 1, { DEV_NO_WIND: "1", DEV_MORNING: "" });
await fetch(BASE + "/__dev/state", { method: "POST", body: JSON.stringify({ ts: 1000, xp: 300, day: { date: NIGHT, log: [] }, night: { "2026-12-01": { feel: 3 } } }) });

const browser = await launchTestBrowser(chromium);
const desk = { viewport: { width: 1280, height: 860 }, timezoneId: "America/Toronto" };
const phone = { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: "America/Toronto" };
async function open(opts, base = BASE, { key = "test" } = {}) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = [];
  await page.clock.install({ time: new Date(NOW) });
  page.on("pageerror", (e) => errors.push(e.message));
  stubOpenMeteo(page);
  await page.addInitScript((key) => { if (key) localStorage.setItem("quest-key", key); localStorage.setItem("cal-n", "3"); }, key);
  await page.goto(urlOf(base)); await page.waitForSelector(".ev", { state: "attached" }); await sleep(800);
  return { ctx, page, errors };
}
/** Open the block with this title on that day, the way a tap does (panel), and say whether it was found. */
const openEv = async (page, re, day, ghost = false) => { const ok = await page.evaluate(([re, k, ghost]) => { const rx = new RegExp(re, "i");
  const ev = (ghost ? ghosts() : eventsFor(k, k)).find((e) => rx.test(e.title) && !e.allDay && C.wall(e.s, S.tz).day === k); if (ev) panel("event", ev); return !!ev; }, [re, day, ghost]); await sleep(500); return ok; };
const rowTexts = (page) => page.evaluate(() => [...document.querySelectorAll("#pbody .rt-row .rt-t")].map((x) => x.textContent.trim()));
const head = (page) => page.evaluate(() => [...document.querySelectorAll("#pbody .rt-h, #pbody .rt-sun")].map((x) => x.textContent.trim()));
const ticked = (page) => page.evaluate(() => [...document.querySelectorAll("#pbody .rt-row")].filter((r) => r.querySelector(".rt-box").getAttribute("aria-checked") === "true").map((r) => r.dataset.rt));
const tick = async (page, id, touch = false) => { const sel = `#pbody .rt-row[data-rt="${id}"] .rt-box`;
  if (touch) { await page.locator(sel).scrollIntoViewIfNeeded(); const b = await page.locator(sel).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); } else await page.click(sel); await sleep(300); };
/** The server's ticks for a day and list, sorted row ids */
const srvTicks = async (base, day, list) => { const t = ((await dev(base)).state.calTicks || {})[day]; const rows = (t && t[list]) || {}; return Object.keys(rows).filter((k) => rows[k].on).sort(); };
/** Wait until the page has no tick save waiting or running (RT.sync on the page) */
const settle = (page) => page.waitForFunction(() => !rtBusy(), null, { timeout: 5000 }).catch(() => {});

try {
  /* ---- computer: his own Morning Routine, after sunrise and before ---- */
  let mac;
  {
    mac = await open(desk);
    const { page, errors } = mac;
    await page.locator(`.col[data-day="${THU}"] .ev`, { hasText: "Morning Routine" }).first().click(); await sleep(500);
    check("1280: a click on his own Morning Routine shows the seven rows, in the spec's words and order", JSON.stringify(await rowTexts(page)) === JSON.stringify(ROWS), (await rowTexts(page)).join(" | "));
    const want = await page.evaluate((d) => "Sunrise " + C.clock(C.wall(C.sunTimes(d, C.placeOf(S.tz)).rise, S.tz).min), THU);
    const h = await head(page);
    check("the list is headed Morning Routine, then that day's sunrise from the calendar's sunrise code", h[0] === "Morning Routine" && h[1] === want && /^Sunrise 7:\d\d AM$/.test(h[1]), h.join(" | ") + " / " + want);
    check("an 8:00 am start (after sunrise) adds 'Starts after sunrise'", h[2] === "Starts after sunrise" && h.length === 3, h.join(" | "));
    check("BUILD names this copy", await page.evaluate(() => /dinner warning/i.test(CalHook.BUILD)), await page.evaluate(() => CalHook.BUILD));
    check("no prana anywhere in the panel", !/prana|points|\bxp\b/i.test(await page.evaluate(() => document.querySelector("#pbody").textContent)));
    check("the block still starts at 8:00 (the sunrise is a recommendation only)", (await page.inputValue("#pStart")) === "08:00", await page.inputValue("#pStart"));
    await openEv(page, "^morning routine$", FRI);
    const h2 = await head(page);
    check("a 6:30 am start (before sunrise) shows the sunrise but no 'Starts after sunrise'", h2.length === 2 && /^Sunrise 7:\d\d AM$/.test(h2[1] || ""), h2.join(" | "));
    await openEv(page, "^morning yoga$", THU);
    check("Morning Yoga shows no checklist", (await rowTexts(page)).length === 0);
    await openEv(page, "wind down", NIGHT);
    check("Wind Down keeps its eight rows and has no sunrise line", (await rowTexts(page)).length === 8 && JSON.stringify(await head(page)) === JSON.stringify(["Wind Down"]), (await head(page)).join(" | "));
    check("no page errors (computer)", !errors.length, errors.join("; "));
  }
  /* ---- the suggested Morning Routine (no Morning plan of his own) ---- */
  {
    const { ctx, page, errors } = await open(desk, BASE2);
    const found = await openEv(page, "^morning routine$", THU, true);
    check("1280: the suggested Morning Routine shows the sunrise line and the seven rows", found && JSON.stringify(await rowTexts(page)) === JSON.stringify(ROWS) && /^Sunrise /.test((await head(page))[1] || ""), String(found) + " " + (await head(page)).join(" | "));
    check("its Skip and Accept are still there", await page.evaluate(() => !!document.querySelector("#pSkip") && !!document.querySelector("#pAcc")));
    check("no page errors (suggested)", !errors.length, errors.join("; "));
    await ctx.close();
  }
  /* ---- the phone ticks, the computer (opened earlier, so its copy is old) sees it; and the other way ---- */
  {
    const ph = await open(phone), { page, errors } = ph;
    await openEv(page, "^morning routine$", THU);
    check("375: the sheet shows the sunrise line and the seven rows", JSON.stringify(await rowTexts(page)) === JSON.stringify(ROWS) && (await head(page)).length === 3, (await head(page)).join(" | "));
    const heights = () => page.evaluate(() => [...document.querySelectorAll("#pbody .rt-row")].map((r) => r.getBoundingClientRect().height));
    const before = await heights();
    for (const r of IDS) await tick(page, r, true);
    const after = await heights();
    check("375: a tick changes no row's height (all seven)", JSON.stringify(before) === JSON.stringify(after) && before.every((x) => x >= 44), `${before.join()} / ${after.join()}`);
    for (const r of IDS) if (r !== "copper") await tick(page, r, true);   // leave only "Drink the copper water"
    await settle(page); await sleep(800);
    check("the phone's tick is saved to Day Quest's state (calTicks), by its day", JSON.stringify(await srvTicks(BASE, THU, "morning")) === JSON.stringify(["copper"]), (await srvTicks(BASE, THU, "morning")).join());
    const st = await dev(BASE);
    check("the tick save left the rest of the state alone", st.state.night["2026-12-01"].feel === 3 && st.state.xp === 300 && st.state.day.date === NIGHT, JSON.stringify(st.state).slice(0, 200));

    const mp = mac.page;
    await openEv(mp, "^morning routine$", THU); await settle(mp); await sleep(800);
    check("the computer, opened before the tick, shows it once it opens the block", JSON.stringify(await ticked(mp)) === JSON.stringify(["copper"]), (await ticked(mp)).join());
    await tick(mp, "honey"); await settle(mp); await sleep(800);
    await page.evaluate(() => closeSheet()); await sleep(300); await openEv(page, "^morning routine$", THU); await settle(page); await sleep(800);
    check("the phone, reopening the block, shows its own tick and the computer's", JSON.stringify((await ticked(page)).sort()) === JSON.stringify(["copper", "honey"]), (await ticked(page)).join());
    check("the server holds both ticks", JSON.stringify(await srvTicks(BASE, THU, "morning")) === JSON.stringify(["copper", "honey"]), (await srvTicks(BASE, THU, "morning")).join());
    check("Friday's Morning Routine starts empty", await openEv(page, "^morning routine$", FRI) && (await ticked(page)).length === 0, (await ticked(page)).join());

    // a deathbed answer on the phone, then a Wind Down tick on the computer from its older copy: both kept
    await openEv(mp, "wind down", NIGHT); await settle(mp); await sleep(600);
    await openEv(page, "wind down", NIGHT);
    { await page.locator('#pbody .rt-row[data-rt="deathbed"] .rt-t').scrollIntoViewIfNeeded(); const b = await page.locator('#pbody .rt-row[data-rt="deathbed"] .rt-t').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await sleep(400); }
    await page.locator('#pbody [data-bed="partly"]').click(); await settle(page); await sleep(900);
    await tick(mp, "lamp"); await settle(mp); await sleep(900);
    const s2 = await dev(BASE);
    check("a Wind Down tick from the computer never undoes the phone's newer deathbed answer", s2.state.night[NIGHT] && s2.state.night[NIGHT].bed && s2.state.night[NIGHT].bed.answer === "partly", JSON.stringify(s2.state.night));
    check("the server holds the computer's Wind Down tick and the phone's deathbed tick", JSON.stringify(await srvTicks(BASE, NIGHT, "wind")) === JSON.stringify(["deathbed", "lamp"]), (await srvTicks(BASE, NIGHT, "wind")).join());
    check("the Morning ticks are still there after the Wind Down saves", JSON.stringify(await srvTicks(BASE, THU, "morning")) === JSON.stringify(["copper", "honey"]), (await srvTicks(BASE, THU, "morning")).join());

    // the page draws the ticks at once from its own copy, even when the server does not answer
    await page.route("**/quest/state", (r) => r.abort());
    await page.reload(); await page.waitForSelector(".ev", { state: "attached" }); await sleep(600);
    await openEv(page, "^morning routine$", THU);
    check("with the server down, a reload still draws the ticks (from this device's copy)", JSON.stringify((await ticked(page)).sort()) === JSON.stringify(["copper", "honey"]), (await ticked(page)).join());
    await tick(page, "neem"); await sleep(600);
    check("a tick with the server down stays ticked", (await ticked(page)).includes("neem"));
    await page.unroute("**/quest/state");
    await page.evaluate(() => closeSheet()); await sleep(300); await openEv(page, "^morning routine$", THU); await settle(page); await sleep(900);
    check("once the server answers, that tick is sent (not lost)", JSON.stringify(await srvTicks(BASE, THU, "morning")) === JSON.stringify(["copper", "honey", "neem"]), (await srvTicks(BASE, THU, "morning")).join());
    check("no page errors (phone)", !errors.length, errors.join("; "));
    await ph.ctx.close();
    check("no page errors (computer, after sync)", !mac.errors.length, mac.errors.join("; "));
    await mac.ctx.close();
  }
  /* ---- two devices at once: the other device's save lands between this page's read and its save, and takes calTicks whole on the
     server (its ts is newer). The page's check after its save finds its tick missing and sends it again: both ticks end up kept ---- */
  {
    const { ctx, page, errors } = await open(phone);
    await openEv(page, "^morning routine$", FRI); await settle(page); await sleep(400);
    let raced = false;
    await page.route("**/quest/state", async (route) => {
      if (route.request().method() === "POST" && !raced) {
        raced = true;
        const st = (await dev(BASE)).state, other = JSON.parse(JSON.stringify(st.calTicks || {}));
        ((other[FRI] ||= {}).morning ||= {}).honey = { on: true, at: Date.now() };
        await fetch(BASE + "/quest/state", { method: "POST", headers: { "x-quest-key": "test" }, body: JSON.stringify({ ts: Date.now() + 1e9, xp: st.xp || 0, calTicks: other }) });
      }
      await route.continue();
    });
    await tick(page, "quote", true); await sleep(900); await settle(page); await sleep(300);
    const s1 = await srvTicks(BASE, FRI, "morning");
    check("two devices at once: the other device's save did land in between", raced);
    check("two devices at once: the server keeps both ticks (this page sent its own again)", s1.includes("honey") && s1.includes("quote"), s1.join());
    check("two devices at once: this page shows both", (await ticked(page)).includes("honey") && (await ticked(page)).includes("quote"), (await ticked(page)).join());
    await page.unroute("**/quest/state");
    check("no page errors (two devices at once)", !errors.length, errors.join("; "));
    await ctx.close();
  }
  /* ---- signed out (12 hours away): the tick is kept on the device, the page says Sign in, and it goes up once signed in again ---- */
  {
    const { ctx, page, errors } = await open(phone);
    await page.evaluate(() => localStorage.removeItem("quest-key"));   // signed out after the page drew
    const posts = (await dev(BASE)).posts;
    await openEv(page, "^morning routine$", FRI);
    await tick(page, "smile", true);
    const msg = await page.evaluate(() => document.querySelector("#toast.on")?.textContent || "");
    check("signed out: the tick shows and the page says Sign in", (await ticked(page)).includes("smile") && /sign in/i.test(msg), msg);
    await sleep(1000);
    check("signed out: nothing is sent to the server", (await dev(BASE)).posts === posts);
    await page.evaluate(() => localStorage.setItem("quest-key", "test"));   // signed in again
    await page.reload(); await page.waitForSelector(".ev", { state: "attached" }); await sleep(600);
    await openEv(page, "^morning routine$", FRI); await settle(page); await sleep(800);
    check("signed in again: the tick is still there and has gone up to the server (kept, not lost)", (await ticked(page)).includes("smile") && (await srvTicks(BASE, FRI, "morning")).includes("smile"), (await ticked(page)).join() + " / " + (await srvTicks(BASE, FRI, "morning")).join());
    check("no page errors (signed out)", !errors.length, errors.join("; "));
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
