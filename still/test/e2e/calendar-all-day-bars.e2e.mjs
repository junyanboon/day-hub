// An all-day event over several days is ONE bar across the days it covers (Junyan, 2026-11-29, wf22: "for the all day thigns taht
// are multiple day they should be merged across the dates"). Checked in a real browser, on a phone 375 wide (touch, the days slide
// with a finger) and a computer 1280 wide (the days scroll sideways), in the 1, 3 and 7 day views and in Month:
//   the bar is one element as wide as the days it covers, its title shows once, it moves with the day columns, the title stays at
//   the left edge of what is on screen when the bar starts before it (also with the finger still down), a one-day all-day event is
//   the same pill in the same place as before, Caney's bar keeps her hollow look, a Suggested one stays dashed, a tap opens the
//   event, and no all-day title shows fewer letters than on slice 02's head (commit 6b74980, served beside this copy).
// Made-up data: DEV_ALLDAY_BARS in calendar-dev.mjs. Not part of `node --test`: needs playwright-core and the test browser.
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-all-day-bars.e2e.mjs
//   SHOTS=<folder> also saves half-size pictures.
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(path.join(process.env.PW_DIR || process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
import { launchTestBrowser } from "../helpers/test-browser.mjs";
import { serverReady } from "../helpers/dev-server.mjs";
const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.join(here, "../../..");
const PORT = +(process.env.PORT || 8893), BASE = `http://localhost:${PORT}`, OLD = `http://localhost:${PORT + 1}`;
const url = (b) => `${b}/still/calendar.html?api=${encodeURIComponent(b)}`;
const SHOTS = process.env.SHOTS || "";
const NOW = new Date("2026-11-26T17:00:00Z");   // Thu 12:00 in Toronto
const BEFORE = "6b74980";   // slice 02's head: the page before the bars
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };
const near = (a, b, by = 2) => Math.abs(a - b) <= by;
const r1 = (n) => Math.round(n * 10) / 10;

const env = { ...process.env, DEV_TODAY: "2026-11-26", DEV_CANEY: "1", DEV_ALLDAY_BARS: "1", TZ: "America/Toronto" };
const start = async (port, extra = {}) => { const s = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(port)], { stdio: ["ignore", "pipe", "inherit"], env: { ...env, ...extra } }); await serverReady(s); return s; };
/* the page as it was before the bars, in a temp folder, served by this copy's made-up backend (same events) */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cal-bars-before-"));
let oldServer = null;
try { execFileSync("tar", ["-x", "-C", tmp], { input: execFileSync("git", ["archive", BEFORE, "still"], { cwd: repo, maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] }) }); oldServer = await start(PORT + 1, { DEV_ROOT: tmp }); }
catch { console.log(`SKIP  commit ${BEFORE} is not in this checkout: the "same as before" comparisons are not run`); }
const server = await start(PORT);
const browser = await launchTestBrowser(chromium);

/** What the all-day row shows right now: the days on screen and every all-day pill or bar that is on screen, with where its title
    starts and how many of its letters fit. */
const look = (page) => page.evaluate(() => {
  const gut = document.querySelector("#strip .gut").getBoundingClientRect(), W = document.querySelector("#view").getBoundingClientRect().right, g = document.createElement("canvas").getContext("2d");
  const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; };
  const days = [...document.querySelectorAll("#strip .day")].map((d) => ({ day: d.dataset.day, ...box(d), head: box(d.querySelector(".dhead")), shapeB: d.querySelector(".shape").getBoundingClientRect().bottom }))
    .filter((d) => d.l >= gut.right - 2 && d.l < W - 2);
  const items = [...document.querySelectorAll("#strip button.pill")].map((el) => {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el), t = el.querySelector(".bt"), tr = t ? t.getBoundingClientRect() : null, text = el.textContent.trim();
    const from = Math.max(tr ? tr.left : r.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth), gut.right), to = Math.min(r.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth), W), avail = to - from;
    g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    let letters = text.length;
    if (g.measureText(text).width > avail + 0.5) { const dots = g.measureText("…").width; letters = 0; while (letters < text.length && g.measureText(text.slice(0, letters + 1)).width + dots <= avail) letters++; }
    return { text, cls: el.className, more: el.hasAttribute("data-allday"), inHead: !!el.closest(".dhead"), day: el.closest(".day")?.dataset.day || "", ...box(el), tl: tr ? tr.left : r.left + parseFloat(cs.paddingLeft), tr: tr ? tr.right : 0, letters, len: text.length,
      border: cs.borderTopStyle, bg: cs.backgroundColor, color: cs.color, shadow: cs.boxShadow, radius: cs.borderTopLeftRadius, on: r.right > gut.right + 2 && r.left < W - 2 && cs.visibility !== "hidden" };
  }).filter((x) => x.on);
  const probe = document.createElement("i"); probe.style.color = "var(--her-ink)"; document.body.append(probe); const herInk = getComputedStyle(probe).color; probe.remove();
  return { gut: gut.right, W, days, items, herInk, hh: parseFloat(getComputedStyle(document.querySelector("#view")).getPropertyValue("--hh")) };
});
const named = (s, title) => s.items.filter((x) => x.text === title);
const dayOf = (s, day) => s.days.find((d) => d.day === day);
/** The best a title shows on screen: the most letters of it in any one pill or bar. */
const best = (s) => { const m = {}; for (const x of s.items) if (!x.more) m[x.text] = Math.max(m[x.text] || 0, x.letters); return m; };
const shot = async (page, name) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  const vp = page.viewportSize(), big = await page.screenshot({ scale: "css" }), p = await page.context().newPage();
  await p.setViewportSize({ width: Math.round(vp.width / 2), height: Math.round(vp.height / 2) });
  await p.setContent(`<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0"><img src="data:image/png;base64,${big.toString("base64")}" style="display:block;width:${vp.width / 2}px"></body>`);
  await p.screenshot({ path: path.join(SHOTS, name + ".png"), scale: "css" }); await p.close();
};

try {
  /* ---------------- a phone, 375 wide, a finger ---------------- */
  {
    const mk = async (u) => {
      const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: "America/Toronto" });
      const page = await ctx.newPage(), errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.clock.setFixedTime(NOW);
      await page.addInitScript(() => { localStorage.setItem("quest-key", "test"); localStorage.setItem("cal-n", "3"); });
      await page.goto(u); await page.waitForSelector("#strip .day.today .ev"); await sleep(700);
      return { ctx, page, errors };
    };
    const { ctx, page, errors } = await mk(url(BASE));
    const old = oldServer ? await mk(url(OLD)) : null;
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts });
    const go = async (p, day) => { await p.evaluate((d) => goTo(d, false), day); await sleep(350); };

    let s = await look(page);
    const dw = s.days[0].w;
    check("phone, 3 days: Thu 26, Fri 27 and Sat 28 are on screen", s.days.map((d) => d.day).join() === "2026-11-26,2026-11-27,2026-11-28", s.days.map((d) => d.day).join());
    let trip = named(s, "Montreal trip");
    check("phone, 3 days: his three-day event is ONE element and its title shows once", trip.length === 1, `${trip.length} elements`);
    check("phone, 3 days: that bar is about three columns wide, from Thu to Sat", trip.length === 1 && near(trip[0].w, 3 * dw, 16) && near(trip[0].l, dayOf(s, "2026-11-26").l, 9) && near(trip[0].r, dayOf(s, "2026-11-28").r, 9), trip[0] ? `bar ${r1(trip[0].l)} to ${r1(trip[0].r)}, columns ${r1(s.days[0].l)} to ${r1(s.days[2].r)}` : "");
    check("phone, 3 days: the whole title fits in the bar", trip[0]?.letters === trip[0]?.len, `${trip[0]?.letters} of ${trip[0]?.len} letters`);
    let hers = named(s, "Caney at her sister's");
    check("phone, 3 days: Caney's two-day event is one bar under Fri and Sat", hers.length === 1 && near(hers[0].l, dayOf(s, "2026-11-27").l, 9) && near(hers[0].r, dayOf(s, "2026-11-28").r, 9), hers[0] ? `bar ${r1(hers[0].l)} to ${r1(hers[0].r)}` : `${hers.length} elements`);
    check("phone, 3 days: her bar is in her look (her grey ink, no fill, her thin line)", hers.length === 1 && / her\b/.test(hers[0].cls) && hers[0].color === s.herInk && hers[0].bg === "rgba(0, 0, 0, 0)" && /inset/.test(hers[0].shadow), hers[0] ? `${hers[0].color} on ${hers[0].bg}, ${hers[0].shadow}` : "");
    let pay = named(s, "Pay hydro");
    check("phone, 3 days: the one-day event is a pill in Thursday's own header", pay.length === 1 && pay[0].inHead && pay[0].day === "2026-11-26", pay[0] ? `${pay[0].day} inHead ${pay[0].inHead}` : `${pay.length} elements`);
    check("phone, 3 days: two rows, the trip on top, Pay hydro and Caney's bar on the second", trip[0] && hers[0] && pay[0] && near(hers[0].t, pay[0].t, 1) && near(trip[0].h, pay[0].h, 1) && trip[0].b < pay[0].t, trip[0] && hers[0] && pay[0] ? `trip ${r1(trip[0].t)}, pay ${r1(pay[0].t)}, hers ${r1(hers[0].t)}` : "");
    check("phone, 3 days: the header is as tall as two rows need and holds every bar", s.hh === 96 && s.items.every((x) => x.t >= s.days[0].shapeB && x.b <= s.days[0].head.b - 4), `--hh ${s.hh}, header to ${r1(s.days[0].head.b)}, lowest bar ${r1(Math.max(...s.items.map((x) => x.b)))}`);
    if (old) {
      const o = await look(old.page), op = named(o, "Pay hydro")[0];
      check("phone, 3 days: Pay hydro is the same pill in the same place as before", !!op && !!pay[0] && ["l", "r", "t", "b"].every((k) => near(pay[0][k], op[k], 0.5)) && pay[0].bg === op.bg && pay[0].color === op.color && pay[0].radius === op.radius, op && pay[0] ? `now ${r1(pay[0].l)},${r1(pay[0].t)} ${r1(pay[0].w)}x${r1(pay[0].h)}; before ${r1(op.l)},${r1(op.t)} ${r1(op.w)}x${r1(op.h)}` : "");
      const oh = named(o, "Caney at her sister's")[0];
      check("phone, 3 days: her bar has the colours her pill had before", !!oh && hers[0]?.color === oh.color && hers[0]?.bg === oh.bg && hers[0]?.shadow === oh.shadow, oh ? `${oh.color}, ${oh.shadow}` : "");
      check("phone, 3 days: the header is as tall as before", o.hh === s.hh, `${s.hh} now, ${o.hh} before`);
    }
    await shot(page, "phone-3days-bars");

    /* a finger drags the days left and holds: the bar moves with the columns and its title stays on screen */
    const y = 400, x0 = 330;
    await touch("touchStart", [{ x: x0, y }]);
    for (let i = 1; i <= 12; i++) { await touch("touchMove", [{ x: x0 - (0.7 * dw) * i / 12, y }]); await sleep(16); }
    await sleep(120);
    let h = await look(page);
    const fri = h.days.find((d) => d.day === "2026-11-27"), sat = h.days.find((d) => d.day === "2026-11-28");
    trip = named(h, "Montreal trip");
    check("finger down, dragged left: the days moved with the finger", !!fri && fri.l < s.days[1].l - 0.5 * dw, fri ? `Fri at ${r1(fri.l)}, was ${r1(s.days[1].l)}` : "Fri not found");
    check("finger down: the trip is still one bar, under the same dates", trip.length === 1 && !!sat && near(trip[0].r, sat.r, 9) && trip[0].l < h.gut - 0.3 * dw, trip[0] && sat ? `bar ${r1(trip[0].l)} to ${r1(trip[0].r)}, Sat ends ${r1(sat.r)}` : "");
    check("finger down: its title sits at the left edge of what is on screen", trip.length === 1 && trip[0].tl >= h.gut - 0.5 && trip[0].tl <= h.gut + 12 && trip[0].letters === trip[0].len, trip[0] ? `title from ${r1(trip[0].tl)}, the days start at ${r1(h.gut)}, ${trip[0].letters} of ${trip[0].len} letters` : "");
    for (let i = 1; i <= 6; i++) { await touch("touchMove", [{ x: x0 - 0.7 * dw - (0.4 * dw) * i / 6, y }]); await sleep(16); }
    await touch("touchEnd", []); await sleep(600);
    s = await look(page);
    check("after the swipe: Fri 27, Sat 28 and Sun 29 are on screen", s.days.map((d) => d.day).join() === "2026-11-27,2026-11-28,2026-11-29", s.days.map((d) => d.day).join());
    trip = named(s, "Montreal trip"); hers = named(s, "Caney at her sister's");
    check("after the swipe: the trip bar ends under Sat and starts off screen", trip.length === 1 && near(trip[0].r, dayOf(s, "2026-11-28")?.r, 9) && trip[0].l < s.gut - 0.5 * dw, trip[0] ? `bar ${r1(trip[0].l)} to ${r1(trip[0].r)}` : `${trip.length} elements`);
    check("after the swipe: its title shows at the left edge of what is on screen, whole", trip.length === 1 && trip[0].tl >= s.gut - 0.5 && trip[0].tl <= s.gut + 12 && trip[0].letters === trip[0].len, trip[0] ? `title from ${r1(trip[0].tl)}, days start ${r1(s.gut)}, ${trip[0].letters} of ${trip[0].len}` : "");
    check("after the swipe: Caney's bar sits under Fri and Sat", hers.length === 1 && near(hers[0].l, dayOf(s, "2026-11-27")?.l, 9) && near(hers[0].r, dayOf(s, "2026-11-28")?.r, 9), hers[0] ? `bar ${r1(hers[0].l)} to ${r1(hers[0].r)}` : "");
    let stay = named(s, "Stay at FICTION");
    check("after the swipe: Stay at FICTION starts under Sun and runs off the right, one bar", stay.length === 1 && near(stay[0].l, dayOf(s, "2026-11-29")?.l, 9) && stay[0].r > s.W + dw, stay[0] ? `bar ${r1(stay[0].l)} to ${r1(stay[0].r)}` : `${stay.length} elements`);
    const more = s.items.filter((x) => x.more);
    check("after the swipe: Sunday still says 2 more under the stay", more.length === 1 && more[0].text === "2 more" && more[0].day === "2026-11-29" && more[0].inHead && stay[0] && more[0].t > stay[0].b, more.map((x) => `${x.text} on ${x.day}`).join());
    await shot(page, "phone-3days-after-swipe");

    /* no all-day title shows fewer letters than before, on four windows of three days */
    if (old) {
      for (const day of ["2026-11-26", "2026-11-27", "2026-11-29", "2026-11-30", "2026-12-02"]) {
        await go(page, day); await go(old.page, day);
        const a = best(await look(page)), b = best(await look(old.page));
        const worse = Object.keys(b).filter((t) => (a[t] || 0) < b[t]).map((t) => `${t}: ${a[t] || 0} now, ${b[t]} before`);
        check(`375 wide, 3 days from ${day}: no all-day title shows fewer letters than before`, Object.keys(b).length > 0 && !worse.length, worse.join("; ") || Object.entries(a).map(([t, n]) => `${t} ${n}/${b[t] ?? "-"}`).join(", "));
      }
    }

    /* a tap anywhere on the bar opens the event, as its pill did */
    await go(page, "2026-11-29");
    s = await look(page); stay = named(s, "Stay at FICTION");
    check("3 days from Sun 29: the stay is one bar across all three days", stay.length === 1 && near(stay[0].w, 3 * dw, 16), stay[0] ? `${r1(stay[0].w)} wide` : `${stay.length} elements`);
    if (stay[0]) { await page.touchscreen.tap(stay[0].r - 30, (stay[0].t + stay[0].b) / 2); await sleep(700); }
    const sheet = await page.evaluate(() => ({ title: S.ev?.title || "", open: document.body.classList.contains("popen"), travel: document.querySelector(".panel [data-page]")?.textContent.trim() || "" }));
    check("a tap on the far end of the bar opens the event's sheet", sheet.title === "Stay at FICTION" && sheet.open, JSON.stringify(sheet));
    check("the sheet still offers Open the Travel page", sheet.travel.startsWith("Open the Travel page"), sheet.travel);
    await page.evaluate(() => closeSheet()); await sleep(300);

    /* a Suggested all-day item over two days: one bar, still dashed */
    await go(page, "2026-12-02");
    s = await look(page);
    const hold = named(s, "Hold for recital");
    check("a Suggested two-day item is one dashed bar under Wed 2 and Thu 3", hold.length === 1 && hold[0].border === "dashed" && near(hold[0].l, dayOf(s, "2026-12-02")?.l, 9) && near(hold[0].r, dayOf(s, "2026-12-03")?.r, 9), hold[0] ? `${hold[0].border}, bar ${r1(hold[0].l)} to ${r1(hold[0].r)}` : `${hold.length} elements`);
    if (hold[0]) { await page.touchscreen.tap(hold[0].r - 30, (hold[0].t + hold[0].b) / 2); await sleep(700); }
    check("a tap on it opens the suggestion", await page.evaluate(() => S.ev?.title === "Hold for recital" && !!S.ev.ghost), await page.evaluate(() => S.ev?.title || "nothing open"));
    await page.evaluate(() => closeSheet()); await sleep(300);

    /* one day and seven days */
    await page.evaluate(() => { S.cur = "2026-11-27"; setN(1); }); await sleep(600);
    s = await look(page); trip = named(s, "Montreal trip"); hers = named(s, "Caney at her sister's");
    check("phone, 1 day (Fri 27): each bar shows once, across the day, title at the left edge", trip.length === 1 && hers.length === 1 && trip[0].tl >= s.gut - 0.5 && trip[0].tl <= s.gut + 12 && trip[0].letters === trip[0].len && hers[0].letters === hers[0].len && hers[0].t > trip[0].b, trip[0] ? `trip title from ${r1(trip[0].tl)}, ${trip.length}+${hers.length} elements` : `${trip.length}+${hers.length} elements`);
    await page.evaluate(() => { S.cur = "2026-11-26"; setN(7); }); await sleep(600);
    s = await look(page); trip = named(s, "Montreal trip"); hers = named(s, "Caney at her sister's"); pay = named(s, "Pay hydro");
    const dw7 = s.days[0]?.w || 0;
    check("phone, 7 days: Mon 23 to Sun 29 are on screen", s.days.length === 7 && s.days[0].day === "2026-11-23", s.days.map((d) => d.day.slice(8)).join());
    check("phone, 7 days: the trip is one bar under Thu, Fri and Sat", trip.length === 1 && near(trip[0].w, 3 * dw7, 10) && near(trip[0].l, dayOf(s, "2026-11-26")?.l, 6) && near(trip[0].r, dayOf(s, "2026-11-28")?.r, 6), trip[0] ? `bar ${r1(trip[0].l)} to ${r1(trip[0].r)}, a day is ${r1(dw7)}` : `${trip.length} elements`);
    check("phone, 7 days: the rows sit inside the header, below the day's shape line", s.items.length >= 4 && s.items.every((x) => x.t >= s.days[0].shapeB && x.b <= s.days[0].head.b - 4) && hers[0] && pay[0] && near(hers[0].t, pay[0].t, 1), `header to ${r1(s.days[0]?.head.b)}, bars ${s.items.map((x) => `${r1(x.t)}-${r1(x.b)}`).join(" ")}`);
    if (old) {
      await old.page.evaluate(() => { S.cur = "2026-11-26"; setN(7); }); await sleep(600);
      const a = best(s), b = best(await look(old.page));
      const worse = Object.keys(b).filter((t) => (a[t] || 0) < b[t]).map((t) => `${t}: ${a[t] || 0} now, ${b[t]} before`);
      check("375 wide, 7 days: no all-day title shows fewer letters than before", Object.keys(b).length > 0 && !worse.length, worse.join("; ") || Object.entries(a).map(([t, n]) => `${t} ${n}/${b[t] ?? "-"}`).join(", "));
    }
    await shot(page, "phone-7days-bars");

    /* Month on the phone */
    await page.evaluate(() => { S.cur = "2026-11-26"; setN("m"); }); await sleep(600);
    const m = await month(page);
    const mt = m.items.filter((x) => x.text === "Montreal trip");
    check("phone, Month: the trip is one chip across the cells of Thu 26 to Sat 28", mt.length === 1 && near(mt[0].l, m.cells["2026-11-26"].l, 8) && near(mt[0].r, m.cells["2026-11-28"].r, 8), mt[0] ? `chip ${r1(mt[0].l)} to ${r1(mt[0].r)}, cells ${r1(m.cells["2026-11-26"].l)} to ${r1(m.cells["2026-11-28"].r)}` : `${mt.length} chips`);
    await shot(page, "phone-month-bars");
    /* a bar never hangs below the day header. Mon 23, Tue 24 and Wed 25 have no all-day event, so the header is short. A finger drags
       Thu 26 (the trip, Pay hydro) half into view and holds: the short header cuts Thursday's pill off, and it cuts the bars off too. */
    await page.evaluate(() => setN(3)); await go(page, "2026-11-23");
    const short = await look(page);
    await touch("touchStart", [{ x: x0, y }]);
    for (let i = 1; i <= 12; i++) { await touch("touchMove", [{ x: x0 - (0.6 * dw) * i / 12, y }]); await sleep(16); }
    await sleep(120);
    const hang = await page.evaluate(() => {
      const view = document.querySelector("#view").getBoundingClientRect(), gut = document.querySelector("#strip .gut").getBoundingClientRect().right;
      const head = document.querySelector('.day[data-day="2026-11-23"] .dhead').getBoundingClientRect();
      const on = [...document.querySelectorAll("#strip .pill.adbar")].map((el) => ({ el, r: el.getBoundingClientRect() })).filter(({ r }) => r.right > gut + 20 && r.left < view.right - 20);
      const low = on.filter(({ r }) => r.bottom > head.bottom + 2);
      const hit = low.filter(({ el, r }) => { const at = document.elementFromPoint(Math.max(r.left, gut) + 12, r.top + r.height / 2); return !!at && at.closest(".adbar") === el; });
      return { head: head.height, on: on.length, low: low.length, hanging: hit.map(({ el }) => el.textContent.trim()) };
    });
    check("finger down, days with no all-day event, the trip's day half in view: no bar shows below the short header", short.hh === 46 && hang.on >= 1 && !hang.hanging.length, `header ${hang.head}px (--hh ${short.hh}); ${hang.on} bars in view, ${hang.low} reach below the header; showing there: ${hang.hanging.join(", ") || "none"}`);
    for (let i = 1; i <= 6; i++) { await touch("touchMove", [{ x: x0 - 0.6 * dw + (0.6 * dw) * i / 6, y }]); await sleep(16); }
    await touch("touchEnd", []); await sleep(600);
    check("phone: no page errors", !errors.length, errors.join(" | "));
    await ctx.close(); if (old) await old.ctx.close();
  }

  /* ---------------- a computer, 1280 wide, a mouse ---------------- */
  {
    const mk = async (u) => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Toronto" });
      const page = await ctx.newPage(), errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.clock.setFixedTime(NOW);
      await page.addInitScript(() => { localStorage.setItem("quest-key", "test"); localStorage.setItem("cal-n", "7"); });
      await page.goto(u); await page.waitForSelector("#strip .day.today .ev"); await sleep(700);
      return { ctx, page, errors };
    };
    const { ctx, page, errors } = await mk(url(BASE));
    const old = oldServer ? await mk(url(OLD)) : null;
    let s = await look(page);
    const dw = s.days[0].w;
    check("computer, 7 days: Mon 23 to Sun 29 are on screen", s.days.length === 7 && s.days[0].day === "2026-11-23", s.days.map((d) => d.day.slice(8)).join());
    let trip = named(s, "Montreal trip"), hers = named(s, "Caney at her sister's"), pay = named(s, "Pay hydro");
    check("computer, 7 days: his three-day event is ONE element, its title once", trip.length === 1, `${trip.length} elements`);
    check("computer, 7 days: that bar is about three columns wide, under Thu, Fri and Sat", trip.length === 1 && near(trip[0].w, 3 * dw, 16) && near(trip[0].l, dayOf(s, "2026-11-26").l, 9) && near(trip[0].r, dayOf(s, "2026-11-28").r, 9), trip[0] ? `bar ${r1(trip[0].l)} to ${r1(trip[0].r)}, a day is ${r1(dw)}` : "");
    check("computer, 7 days: Caney's bar is under Fri and Sat in her look, on the second row beside Pay hydro", hers.length === 1 && pay.length === 1 && near(hers[0].l, dayOf(s, "2026-11-27").l, 9) && near(hers[0].r, dayOf(s, "2026-11-28").r, 9) && hers[0].color === s.herInk && hers[0].bg === "rgba(0, 0, 0, 0)" && near(hers[0].t, pay[0].t, 1) && trip[0] && trip[0].b < hers[0].t, hers[0] ? `bar ${r1(hers[0].l)} to ${r1(hers[0].r)}, ${hers[0].color}` : `${hers.length} elements`);
    const stay0 = named(s, "Stay at FICTION");
    check("computer, 7 days: the stay starts under Sun 29, one bar", stay0.length === 1 && near(stay0[0].l, dayOf(s, "2026-11-29").l, 9), stay0[0] ? `from ${r1(stay0[0].l)}` : `${stay0.length} elements`);
    if (old) {
      const o = await look(old.page), op = named(o, "Pay hydro")[0];
      check("computer, 7 days: Pay hydro is the same pill in the same place as before", !!op && !!pay[0] && ["l", "r", "t", "b"].every((k) => near(pay[0][k], op[k], 0.5)) && pay[0].bg === op.bg && pay[0].color === op.color, op && pay[0] ? `now ${r1(pay[0].l)},${r1(pay[0].t)} ${r1(pay[0].w)}x${r1(pay[0].h)}; before ${r1(op.l)},${r1(op.t)} ${r1(op.w)}x${r1(op.h)}` : "");
      check("computer, 7 days: the header is as tall as before", o.hh === s.hh, `${s.hh} now, ${o.hh} before`);
    }
    await shot(page, "computer-7days-bars");

    /* the days scroll sideways by four: Fri is first; the trip started the day before */
    await page.evaluate((x) => { document.querySelector("#view").scrollLeft += x; }, 4 * dw); await sleep(900);
    s = await look(page);
    trip = named(s, "Montreal trip");
    check("computer, scrolled to Fri 27: the first day on screen is Fri 27", s.days[0]?.day === "2026-11-27", s.days.map((d) => d.day.slice(8)).join());
    check("computer, scrolled: the trip bar still ends under Sat 28", trip.length === 1 && near(trip[0].r, dayOf(s, "2026-11-28")?.r, 9), trip[0] ? `bar ${r1(trip[0].l)} to ${r1(trip[0].r)}` : `${trip.length} elements`);
    check("computer, scrolled: its title shows at the left edge of what is on screen, whole", trip.length === 1 && trip[0].tl >= s.gut - 0.5 && trip[0].tl <= s.gut + 12 && trip[0].letters === trip[0].len, trip[0] ? `title from ${r1(trip[0].tl)}, days start ${r1(s.gut)}, ${trip[0].letters} of ${trip[0].len}` : "");
    const stay = named(s, "Stay at FICTION");
    check("computer, scrolled: the stay is one bar three columns wide", stay.length === 1 && near(stay[0].w, 3 * dw, 16), stay[0] ? `${r1(stay[0].w)} wide, a day is ${r1(dw)}` : `${stay.length} elements`);
    if (stay[0]) { await page.mouse.click(stay[0].r - 40, (stay[0].t + stay[0].b) / 2); await sleep(600); }
    const open = await page.evaluate(() => ({ title: S.ev?.title || "", travel: document.querySelector(".panel [data-page]")?.textContent.trim() || "" }));
    check("computer: a click on the far end of the bar opens the event, with Open the Travel page", open.title === "Stay at FICTION" && open.travel.startsWith("Open the Travel page"), JSON.stringify(open));
    await page.keyboard.press("Escape"); await sleep(300);

    /* Month */
    await page.evaluate(() => { S.cur = "2026-11-26"; setN("m"); }); await sleep(700);
    const m = await month(page), c = m.cells;
    const mt = m.items.filter((x) => x.text === "Montreal trip"), mh = m.items.filter((x) => x.text === "Caney at her sister's"), mp = m.items.filter((x) => x.text === "Pay hydro"), ms = m.items.filter((x) => x.text === "Stay at FICTION").sort((a, b) => a.t - b.t);
    check("Month: the trip is ONE chip across the cells of Thu 26, Fri 27 and Sat 28", mt.length === 1 && near(mt[0].l, c["2026-11-26"].l, 8) && near(mt[0].r, c["2026-11-28"].r, 8), mt[0] ? `chip ${r1(mt[0].l)} to ${r1(mt[0].r)}, cells ${r1(c["2026-11-26"].l)} to ${r1(c["2026-11-28"].r)}` : `${mt.length} chips`);
    check("Month: Caney's is one chip across Fri and Sat, in her look, on the line under the trip", mh.length === 1 && near(mh[0].l, c["2026-11-27"].l, 8) && near(mh[0].r, c["2026-11-28"].r, 8) && mh[0].color === m.herInk && mh[0].bg === "rgba(0, 0, 0, 0)" && mt[0] && mh[0].t >= mt[0].b - 0.5, mh[0] ? `chip ${r1(mh[0].l)} to ${r1(mh[0].r)}, ${mh[0].color}` : `${mh.length} chips`);
    check("Month: Pay hydro is a one-cell chip in Thu 26, on the same line as Caney's", mp.length === 1 && mp[0].cell === "2026-11-26" && mh[0] && near(mp[0].t, mh[0].t, 1) && near(mp[0].h, mh[0].h, 1), mp[0] ? `in ${mp[0].cell} at ${r1(mp[0].t)}, hers at ${r1(mh[0]?.t)}` : `${mp.length} chips`);
    check("Month: the stay is one chip in Sun 29 and carries on across Mon 30 and Tue 1 in the next week's row", ms.length === 2 && near(ms[0].l, c["2026-11-29"].l, 8) && near(ms[0].r, c["2026-11-29"].r, 8) && near(ms[1].l, c["2026-11-30"].l, 8) && near(ms[1].r, c["2026-12-01"].r, 8) && ms[1].t > ms[0].b, ms.map((x) => `${r1(x.l)} to ${r1(x.r)} at ${r1(x.t)}`).join("; ") || "no chips");
    check("Month: every chip sits inside its week's cells, under the date", m.items.length > 0 && m.items.every((x) => x.t >= x.rowTop + 14 && x.b <= x.rowBottom), m.items.filter((x) => !(x.t >= x.rowTop + 14 && x.b <= x.rowBottom)).map((x) => `${x.text} ${r1(x.t)}-${r1(x.b)} in ${r1(x.rowTop)}-${r1(x.rowBottom)}`).join("; "));
    check("Month: no timed line sits under a chip", !m.overlaps.length, m.overlaps.join("; "));
    await shot(page, "computer-month-bars");
    /* the pointer over a cell lights the cell up; the chip that crosses that cell must stay on top of it (also in a cell of the next month, which is faded) */
    const dot = async (x, y) => (await page.screenshot({ clip: { x: Math.round(x) - 3, y: Math.round(y) - 3, width: 6, height: 6 } })).toString("base64");
    for (const [name, chip, day] of [["the trip over Fri 27", mt[0], "2026-11-27"], ["the stay over Tue Dec 1", ms[1], "2026-12-01"]]) {
      if (!chip) { check(`Month: the pointer over a cell does not cover ${name}`, false, "no chip"); continue; }
      const x = c[day].l + c[day].w * 0.7, y = (chip.t + chip.b) / 2;
      await page.mouse.move(4, 4); await sleep(150); const calm = await dot(x, y);
      await page.mouse.move(c[day].l + c[day].w / 2, chip.rowBottom - 8); await sleep(150); const over = await dot(x, y);
      const lit = await page.evaluate((k) => document.querySelector(`.mday[data-k="${k}"]`).matches(":hover"), day);
      check(`Month: the pointer over a cell does not cover ${name}`, lit && calm === over, lit ? (calm === over ? "the chip's fill is unchanged" : "the chip's fill changed under the pointer's cell") : "the cell is not under the pointer");
    }
    await page.mouse.move(4, 4);
    if (mt[0]) { await page.mouse.click(c["2026-11-27"].l + c["2026-11-27"].w / 2, (mt[0].t + mt[0].b) / 2); await sleep(600); }
    check("Month: a click on the chip over Fri 27 still opens that day", await page.evaluate(() => S.n === 3 && S.cur === "2026-11-27"), await page.evaluate(() => `${S.n} days from ${S.cur}`));
    check("computer: no page errors", !errors.length, errors.join(" | "));
    await ctx.close(); if (old) await old.ctx.close();
  }
} finally {
  await browser.close(); server.kill(); oldServer?.kill(); fs.rmSync(tmp, { recursive: true, force: true });
}

/** Month: the cells by date, every all-day chip (in a cell or across cells), and any timed line that a chip covers. */
function month(page) {
  return page.evaluate(() => {
    const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; };
    const cells = {}; for (const m of document.querySelectorAll(".mday")) cells[m.dataset.k] = box(m);
    const els = [...document.querySelectorAll("div.month .p.ad")].filter((el) => getComputedStyle(el).visibility !== "hidden");
    const items = els.map((el) => { const cs = getComputedStyle(el), b = box(el), mid = (b.t + b.b) / 2, row = Object.values(cells).find((c) => mid >= c.t && mid <= c.b) || { t: 0, b: 0 };
      return { text: el.textContent.trim(), cell: el.closest(".mday")?.dataset.k || "", ...b, color: cs.color, bg: cs.backgroundColor, rowTop: row.t, rowBottom: row.b }; });
    const lines = [...document.querySelectorAll(".mday .p:not(.ad), .mday .more")].map((el) => ({ text: el.textContent.trim(), ...box(el) }));
    const overlaps = [];
    for (const x of items) for (const y of lines) if (x.l < y.r - 1 && y.l < x.r - 1 && x.t < y.b - 1 && y.t < x.b - 1) overlaps.push(`${x.text} over ${y.text}`);
    const probe = document.createElement("i"); probe.style.color = "var(--her-ink)"; document.body.append(probe); const herInk = getComputedStyle(probe).color; probe.remove();
    return { cells, items, overlaps, herInk };
  });
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
