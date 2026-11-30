// Month writes only all-day things (Junyan, 2026-11-29, wf25: "th emonth view is kind of useless"; then, after his iPhone look at the
// first build, wf38 at 7:49 pm: "let's drop all but allday activities actually"). Checked in a real browser on a phone 375 wide and a
// computer 1280 wide:
//   a day's box writes only its all-day things: the bars across days and the all-day chips, as they were drawn before; no timed thing
//   is written, one-off or repeating, his or Caney's; "N more" counts only all-day things; a thin line at the foot of the box still
//   shows how full the day is (the share of 6 am to 10 pm his timed things cover, the calendar's own suggested blocks included; none
//   on an empty day); one line of help under the grid; a tap on a day still opens 3 days; a week row is one height; nothing scrolls
//   sideways; and the line is the look's own grey in all three faces.
// Made-up data: DEV_MONTH (with DEV_ALLDAY_BARS and DEV_CANEY) in calendar-dev.mjs, today pinned to Thu Nov 12 2026.
// Daily blocks and Commute suggestions are switched off for the minutes counted by hand, and on for one check of their own.
// Not part of `node --test`: needs playwright-core and the test browser.
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-month.e2e.mjs
//   SHOTS=<folder> also saves pictures of Month, 375 wide, in the three faces.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(path.join(process.env.PW_DIR || process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
import { launchTestBrowser } from "../helpers/test-browser.mjs";
import { serverReady } from "../helpers/dev-server.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = +(process.env.PORT || 8894), BASE = `http://localhost:${PORT}`;
const URL_ = `${BASE}/still/calendar.html?api=${encodeURIComponent(BASE)}`;
const SHOTS = process.env.SHOTS || "";
const NOW = new Date("2026-11-12T17:00:00Z");   // Thu Nov 12, 12:00 in Toronto
const HELP = "The line shows how full the day is";
/* timed things in the made-up month, everyday ones, weekly, monthly and one-offs, his and Caney's: none may be written */
const TIMED = ["Dinner", "Morning Yoga", "Wind down", "Sleep", "Morning Routine", "Her work", "Zouk class with Bruno", "Pay the Visa bill", "Dentist", "Work block", "Drive", "Check-in", "Zouk WS", "Recital rehearsal at the studio", "Toronto Zouk Festival: workshops", "Dress fitting", "Caney errand", "Farmers market with Mom", "Book club", "Subway to class", "Commute", "Flight to Montreal (AC 412)", "Zouk Training"];
/* the six one-day all-day things on Mon Nov 9 */
const SIX = ["Renew passport", "Order costumes", "Call the landlord", "Book the hall", "Pay studio insurance", "Mail the cheques"];
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };
const near = (a, b, by = 0.012) => Math.abs(a - b) <= by;
const r1 = (n) => Math.round(n * 10) / 10;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_TODAY: "2026-11-12", DEV_CANEY: "1", DEV_ALLDAY_BARS: "1", DEV_MONTH: "1", TZ: "America/Toronto" } });
await serverReady(server);
const browser = await launchTestBrowser(chromium);

async function open(ctxOpts, look = "ink", blocks = false) {
  const ctx = await browser.newContext({ ...ctxOpts, timezoneId: "America/Toronto" }), page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(([look, blocks]) => { localStorage.setItem("quest-key", "test"); localStorage.setItem("cal-n", "m"); localStorage.setItem("cal-look", look);
    if (!blocks) { localStorage.setItem("cal-routine", "0"); localStorage.setItem("cal-commute-suggest", "0"); }
    addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "*,*::before,*::after{transition:none!important;animation:none!important}"; document.head.appendChild(s); }); }, [look, blocks]);
  await page.goto(URL_);
  /* the month is drawn once his events, the suggestions and the fonts are in: the line on a past day (only his timed events draw one there) and the suggested all-day bar */
  await page.waitForFunction(() => document.querySelector('.mday[data-k="2026-11-03"] .mfull') && [...document.querySelectorAll("div.month .p.ad")].some((p) => p.textContent.includes("Hold for recital")) && document.fonts.status === "loaded");
  return { ctx, page, errors };
}

/** What Month shows: per day its written lines (in order), its "N more", its line's share, and the boxes needed for the layout checks. */
const read = (page) => page.evaluate(() => {
  const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; };
  const view = document.querySelector("#view"), days = {};
  for (const m of document.querySelectorAll(".mday")) {
    const full = m.querySelector(".mfull"), fill = full && full.querySelector("i");
    days[m.dataset.k] = { ...box(m), cut: m.scrollHeight - m.clientHeight, wide: m.scrollWidth - m.clientWidth,
      lines: [...m.querySelectorAll(".p")].map((p) => p.textContent.trim()), timed: [...m.querySelectorAll(".p:not(.ad)")].map((p) => p.textContent.trim()),
      hers: [...m.querySelectorAll(".p.her")].map((p) => p.textContent.trim()), more: m.querySelector(".more")?.textContent.trim() || "",
      full: full ? box(full) : null, share: full && fill ? fill.getBoundingClientRect().width / full.getBoundingClientRect().width : 0, fullCount: m.querySelectorAll(".mfull").length, cakes: m.querySelectorAll(".n .bd").length,
      nB: m.querySelector(".n").getBoundingClientRect().bottom, last: Math.max(0, ...[...m.querySelectorAll(".p,.more,.msp")].map((x) => x.getBoundingClientRect().bottom)) };
  }
  const chips = [...document.querySelectorAll("div.month .p.ad")].filter((el) => getComputedStyle(el).visibility !== "hidden").map((el) => ({ text: el.textContent.trim(), bar: el.classList.contains("mbar"), her: el.classList.contains("her"), ...box(el) }));
  const under = [...document.querySelectorAll(".mday .more")].map((el) => ({ text: el.textContent.trim(), ...box(el) }));
  const overlaps = []; for (const x of chips) for (const y of under) if (x.l < y.r - 1 && y.l < x.r - 1 && x.t < y.b - 1 && y.t < x.b - 1) overlaps.push(`${x.text} over ${y.text}`);
  const help = [...document.querySelectorAll(".mhelp")], grid = document.querySelector("div.month");
  const probe = (expr) => { const x = document.createElement("i"); x.style.color = expr; document.body.appendChild(x); const c = getComputedStyle(x).color; x.remove(); return c; };
  const mark = document.querySelector(".mday.today .n span"), fillEl = document.querySelector(".mday .mfull i");
  return { days, chips, overlaps, metas: document.querySelectorAll(".mday .meta").length, timedInGrid: document.querySelectorAll("div.month .p:not(.ad)").length, text: [...document.querySelectorAll(".mday .p, div.month > .mbar")].map((p) => p.textContent.trim()),
    help: help.map((h) => ({ text: h.textContent.trim(), ...box(h), shown: getComputedStyle(h).display !== "none" && h.getBoundingClientRect().height > 0 })), gridB: grid.getBoundingClientRect().bottom,
    view: { sw: view.scrollWidth, cw: view.clientWidth, sh: view.scrollHeight, ch: view.clientHeight, t: view.getBoundingClientRect().top }, docW: document.documentElement.scrollWidth, winW: innerWidth,
    today: document.querySelector(".mday.today")?.dataset.k || "", markBg: mark ? getComputedStyle(mark).backgroundColor : "", accent: probe("var(--accent)"),
    fill: fillEl ? getComputedStyle(fillEl).backgroundColor : "", faint: probe("var(--faint)"), n: S.n, cur: S.cur };
});
const rgb = (hex) => { const n = hex.replace("#", ""); return `rgb(${[0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16)).join(", ")})`; };
const rowsOf = (m) => { const by = {}; for (const [k, d] of Object.entries(m.days)) (by[Math.round(d.t)] = by[Math.round(d.t)] || []).push({ k, ...d }); return Object.values(by); };

/** The checks that hold on a phone and on a computer alike. */
function common(m, where) {
  const all = Object.keys(m.days).sort();
  check(`${where}: six weeks, Mon Oct 26 to Sun Dec 6`, all.length === 42 && all[0] === "2026-10-26" && all[41] === "2026-12-06", `${all.length} days, ${all[0]} to ${all[41]}`);
  const novBars = ["Caney at her sister's", "Conference", "Hold for recital", "Mom visits", "Montreal trip", "Stay at FICTION", "Stay at FICTION"];
  const want = { "2026-11-12": ["Pay hydro"], "2026-11-15": ["Caney away", "Pay rent"], "2026-12-05": ["Renew car insurance"] };
  const written = m.text.filter((t) => TIMED.includes(t)), withTimed = all.filter((k) => m.days[k].timed.length);
  check(`${where}: no timed thing is written in any day's box, one-off or repeating, his or Caney's`, written.length === 0 && withTimed.length === 0 && m.timedInGrid === 0, `${[...new Set(written)].join(", ")} ${withTimed.join(" ")}`);
  check(`${where}: a day with only timed things writes nothing and has no "more" (Tue Nov 3: the dentist and the class; Sat Nov 14: seven timed; Tue Nov 17: five)`, ["2026-11-03", "2026-11-04", "2026-11-14", "2026-11-17", "2026-11-20", "2026-11-28"].every((k) => m.days[k].lines.length === 0 && !m.days[k].more), JSON.stringify(["2026-11-03", "2026-11-14", "2026-11-17"].map((k) => [m.days[k].lines, m.days[k].more])));
  check(`${where}: the all-day chips are still written, each in its own day (Pay hydro Thu Nov 12; Caney away and Pay rent Sun Nov 15; Renew car insurance Sat Dec 5), and no other day but Mon Nov 9 writes anything`, all.filter((k) => k !== "2026-11-09").every((k) => same(m.days[k].lines, want[k] || [])), JSON.stringify(all.filter((k) => m.days[k].lines.length).map((k) => [k, m.days[k].lines])));
  check(`${where}: the bars across days are still drawn, one piece a week (Stay at FICTION, Sun Nov 15 to Tue Nov 17, is two)`, same(m.chips.filter((c) => c.bar).map((c) => c.text).sort(), novBars), JSON.stringify(m.chips.filter((c) => c.bar).map((c) => c.text).sort()));
  check(`${where}: no clock time is written in a box`, m.metas === 0 && !m.text.some((t) => /\d{1,2}:\d\d/.test(t)), m.text.filter((t) => /\d{1,2}:\d\d/.test(t)).join(", "));
  check(`${where}: a suggested block is not written (Pack for FICTION stay); a suggested all-day event is (Hold for recital, Wed Nov 18 and Thu Nov 19)`, !m.text.includes("Pack for FICTION stay") && m.chips.some((c) => c.text === "Hold for recital" && c.bar && near(c.l, m.days["2026-11-18"].l, 8) && near(c.r, m.days["2026-11-19"].r, 8)));
  /* Mon Nov 9 has six one-day all-day things and four timed ones (yoga, the morning routine, dinner, wind down; sleep too) */
  const nine = m.days["2026-11-09"];
  check(`${where}: "N more" counts only all-day things (Mon Nov 9: six all-day and timed things too, four written, "2 more"); no other day has a "more"`, nine.lines.length === 4 && new Set(nine.lines).size === 4 && nine.lines.every((t) => SIX.includes(t)) && nine.more === "2 more" && all.filter((k) => m.days[k].more).join() === "2026-11-09", `${JSON.stringify(nine.lines)} ${nine.more}; more on ${all.filter((k) => m.days[k].more).join(" ")}`);
  check(`${where}: Caney's all-day things are written in her look (her chip Sun Nov 15, her bar Fri Nov 13 and Sat Nov 14); her timed ones are not`, same(m.days["2026-11-15"].hers, ["Caney away"]) && same(m.chips.filter((c) => c.her).map((c) => c.text).sort(), ["Caney at her sister's", "Caney away"]) && m.days["2026-11-18"].lines.length === 0 && m.days["2026-11-21"].lines.length === 0, JSON.stringify(m.chips.filter((c) => c.her).map((c) => c.text)));
  check(`${where}: a multi-day all-day event is still one bar (Montreal trip, Thu 12 to Sat 14)`, m.chips.filter((c) => c.text === "Montreal trip").length === 1 && m.chips.find((c) => c.text === "Montreal trip").bar && near(m.chips.find((c) => c.text === "Montreal trip").l, m.days["2026-11-12"].l, 8) && near(m.chips.find((c) => c.text === "Montreal trip").r, m.days["2026-11-14"].r, 8));
  check(`${where}: no "more" sits under an all-day chip`, !m.overlaps.length, m.overlaps.join("; "));
  /* "Conference" (Wed, Thu) holds the week's first row, so "Mom visits" (Thu to Sat) is on the second and ends on Sat Nov 28 */
  check(`${where}: a bar on the week's second row still ends on its last day (Mom visits, to Sat Nov 28)`, m.chips.some((c) => c.text === "Mom visits" && c.bar && near(c.l, m.days["2026-11-26"].l, 8) && near(c.r, m.days["2026-11-28"].r, 8)) && m.chips.find((c) => c.text === "Mom visits").t > m.chips.find((c) => c.text === "Conference").t + 8);
  /* how full: the day window is 6 am to 10 pm (960 minutes), the one the strip under each date draws. A plain weekday: Sleep and
     Morning Yoga 6:00 to 8:00 (120), Morning Routine 45, Dinner 60, Wind down to 10 pm 15 = 240 */
  const share = (k) => m.days[k].share;
  check(`${where}: the line on a plain weekday (Wed Nov 4) is 240 of 960 minutes long`, near(share("2026-11-04"), 240 / 960), r1(share("2026-11-04") * 100) + "%");
  check(`${where}: the line on the festival day (Fri Nov 20) is 900 of 960 minutes long`, near(share("2026-11-20"), 900 / 960), r1(share("2026-11-20") * 100) + "%");
  /* Sat Nov 14, 6 am to 10 pm: sleep and yoga 120 (6 to 8), subway 45, commute 15, work 90, bank 30, packing 120, dinner 60, the suggested block 60, dinner out 90, wind down 15 (to 10 pm) = 645; Caney's focaccia is not his */
  check(`${where}: a suggested block counts toward how full the day is (Sat Nov 14: 645 of 960 minutes, 585 without it)`, near(share("2026-11-14"), 645 / 960), r1(share("2026-11-14") * 100) + "%");
  check(`${where}: Caney's events do not fill his day (Wed Nov 18 is as long as a plain weekday)`, near(share("2026-11-18"), 240 / 960), r1(share("2026-11-18") * 100) + "%");
  check(`${where}: an empty day (Sun Nov 22) has no line; every other day has exactly one`, m.days["2026-11-22"].fullCount === 0 && all.filter((k) => k !== "2026-11-22").every((k) => m.days[k].fullCount === 1 && m.days[k].full.h >= 2 && m.days[k].full.h <= 4), all.filter((k) => m.days[k].fullCount !== (k === "2026-11-22" ? 0 : 1)).join(" "));
  check(`${where}: the line sits at the foot of the day's box, under everything written in it`, all.every((k) => !m.days[k].full || (m.days[k].full.t >= m.days[k].nB && m.days[k].full.t >= m.days[k].last - 0.5 && m.days[k].full.b <= m.days[k].b && m.days[k].full.l >= m.days[k].l && m.days[k].full.r <= m.days[k].r)), all.filter((k) => m.days[k].full && !(m.days[k].full.t >= m.days[k].last - 0.5 && m.days[k].full.b <= m.days[k].b)).join(" "));
  check(`${where}: one line of help under the grid, word for word`, m.help.length === 1 && m.help[0].text === HELP && m.help[0].shown && m.help[0].t >= m.gridB - 0.5, JSON.stringify(m.help.map((h) => h.text)));
  check(`${where}: the help can be reached (it is inside what the view scrolls)`, m.help[0] && m.help[0].b - m.view.t <= m.view.sh + 0.5, m.help[0] ? `help ends at ${r1(m.help[0].b - m.view.t)} of ${m.view.sh}` : "no help");
  /* layout */
  const rows = rowsOf(m);
  check(`${where}: a week row is one height, as tall as its tallest day`, rows.length === 6 && rows.every((r) => r.length === 7 && r.every((d) => near(d.h, r[0].h, 0.5) && near(d.t, r[0].t, 0.5))), rows.map((r) => r.map((d) => r1(d.h)).join("/")).join(" | "));
  check(`${where}: nothing written in a day's box is cut off at the bottom`, all.every((k) => m.days[k].cut <= 1), all.filter((k) => m.days[k].cut > 1).map((k) => `${k} by ${m.days[k].cut}`).join(", "));
  check(`${where}: an all-day chip or bar is one line high`, m.chips.length >= 13 && m.chips.every((c) => c.h >= 12 && c.h <= 20), m.chips.filter((c) => !(c.h >= 12 && c.h <= 20)).map((c) => `${c.text}: ${r1(c.h)}`).join(", "));
  /* the birthday calendar's days (Thu Nov 12, Fri Nov 13, Tue Nov 17) keep one cake by the day number, and none of its titles is written */
  check(`${where}: the birthday marks by the day number are as before (one cake on Nov 12, 13 and 17, nowhere else, no birthday written)`, all.filter((k) => m.days[k].cakes).join() === "2026-11-12,2026-11-13,2026-11-17" && all.every((k) => m.days[k].cakes <= 1) && !m.text.some((t) => /Birthday|Remembrance|Cake/.test(t)), all.filter((k) => m.days[k].cakes).join(" "));
  check(`${where}: today's number keeps its mark`, m.today === "2026-11-12" && m.markBg === m.accent && m.markBg !== "rgba(0, 0, 0, 0)", `${m.today} ${m.markBg} vs ${m.accent}`);
}

try {
  /* ---------------- a phone, 375 wide, a finger ---------------- */
  {
    const { ctx, page, errors } = await open({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const m = await read(page);
    common(m, "phone");
    check("phone: nothing scrolls sideways", m.docW <= m.winW && m.view.sw <= m.view.cw, `page ${m.docW} of ${m.winW}, view ${m.view.sw} of ${m.view.cw}`);
    check("phone: a day's box is as big to tap as before (a seventh of the width, 92 or more high)", Object.values(m.days).every((d) => d.w >= 52 && d.h >= 92 && d.wide <= 0), Object.entries(m.days).filter(([, d]) => !(d.w >= 52 && d.h >= 92)).map(([k, d]) => `${k} ${r1(d.w)}x${r1(d.h)}`).join(", "));
    /* with only all-day things written, this month fits a phone screen 812 tall: the weeks share the room evenly, and only the week with six all-day things on one day (Mon Nov 9) is taller */
    const plainRows = rowsOf(m).filter((r) => !r.some((d) => d.k === "2026-11-09"));
    check("phone: the month fits the screen with nothing to scroll down, and the weeks without a crowded day are one height", m.view.sh <= m.view.ch + 1 && plainRows.length === 5 && plainRows.every((r) => near(r[0].h, plainRows[0][0].h, 0.5)), `view ${m.view.sh} of ${m.view.ch}; rows ${rowsOf(m).map((r) => r1(r[0].h)).join(" ")}`);
    const fest = m.days["2026-11-20"], plain = m.days["2026-11-04"];
    check("phone: the festival day's line is about four times as long as a plain day's", fest.share > plain.share * 3.5, `${r1(fest.share * 100)}% and ${r1(plain.share * 100)}%`);

    /* the three faces: the line is the look's own grey (the chips' colours are checked in calendar-one-colour) */
    for (const [face, name, grey] of [["ink", "Ink", "#6e7686"], ["studio-day", "Studio by day", "#736a5e"], ["studio-night", "Studio at night", "#8c8c8c"]]) {
      await page.evaluate((f) => { const r = document.documentElement; if (f === "ink") delete r.dataset.look; else r.dataset.look = f; }, face);
      const c = await read(page);
      check(`phone, ${name}: the line is the look's grey (${grey})`, c.fill === rgb(grey), `line ${c.fill}`);
      if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `month-phone-${face}.png`), scale: "css" }); }
    }
    await page.evaluate(() => { delete document.documentElement.dataset.look; });

    /* a tap on a day sets that day and opens 3 days, as before */
    const cell = m.days["2026-11-10"];
    await page.touchscreen.tap((cell.l + cell.r) / 2, (cell.t + cell.b) / 2);
    await page.waitForFunction(() => S.n === 3, null, { timeout: 5000 }).catch(() => {});
    const after = await page.evaluate(() => ({ n: S.n, cur: S.cur }));
    check("phone: a tap on Tue Nov 10 opens 3 days from that day", after.n === 3 && after.cur === "2026-11-10", JSON.stringify(after));

    /* December: the grid redraws for another month. Tue Dec 1 has the bill and the class, Wed Dec 2 a flight: none is written. Sat Dec 5 keeps its all-day chip */
    await page.evaluate(() => { S.cur = "2026-12-10"; setN("m"); });
    await page.waitForFunction(() => document.querySelector('.mday[data-k="2026-12-29"] .mfull'));
    const dec = await read(page), decDays = Object.keys(dec.days);
    check("phone, December: no timed thing is written (Tue Dec 1, Wed Dec 2 and every other day); Sat Dec 5 keeps its all-day chip", decDays.length === 42 && decDays.every((k) => dec.days[k].timed.length === 0 && same(dec.days[k].lines, k === "2026-12-05" ? ["Renew car insurance"] : [])) && !dec.text.some((t) => TIMED.includes(t)) && near(dec.days["2026-12-01"].share, 345 / 960), JSON.stringify(decDays.filter((k) => dec.days[k].lines.length).map((k) => [k, dec.days[k].lines])));
    check("phone, December: one line of help, a week row is one height, nothing scrolls sideways", dec.help.length === 1 && dec.help[0].text === HELP && rowsOf(dec).every((r) => r.length === 7 && r.every((d) => near(d.h, r[0].h, 0.5))) && dec.view.sw <= dec.view.cw);
    check("phone: no page errors", errors.length === 0, errors.join(" | "));
    await ctx.close();

    /* Month can be taller than the screen (a week row is as tall as its tallest day). On a short phone screen (375 by 520, where this
       sample month is taller than the view, which both checks need): back to Month from a day view scrolled well down the day, Month
       starts at its top, week one in full under the weekday names; it must not keep the day view's place */
    {
      const short = await open({ viewport: { width: 375, height: 520 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await short.page.evaluate(() => { S.cur = "2026-11-10"; setN(3); });
      await short.page.waitForFunction(() => S.n === 3 && document.querySelector("#view .strip"));
      const dayTop = await short.page.evaluate(() => { const v = document.querySelector("#view"); v.scrollTop = 600; return v.scrollTop; });
      await short.page.locator('button[data-n="m"]').tap();
      await short.page.waitForFunction(() => document.querySelector('.mday[data-k="2026-11-10"]'));
      const back = await short.page.evaluate(() => { const v = document.querySelector("#view"), b = (el) => el.getBoundingClientRect();
        return { top: v.scrollTop, taller: v.scrollHeight - v.clientHeight, names: b(document.querySelector("div.month .mh")).bottom, first: b(document.querySelector(".mday")).top }; });
      check("short phone: Month opened from a scrolled day view starts at its top, week one in full under the weekday names", dayTop >= 300 && back.taller > 9 && back.top === 0 && back.first >= back.names - 0.5, JSON.stringify({ dayTop, ...back }));
      /* the same month drawn again (a refresh while he reads) keeps his place */
      const kept = await short.page.evaluate(() => { const v = document.querySelector("#view"); v.scrollTop = 9; const at = v.scrollTop; render(); return { at, top: v.scrollTop }; });
      check("short phone: the same month drawn again keeps his place", back.taller > 9 && kept.at === 9 && kept.top === 9, JSON.stringify(kept));
      check("short phone: no page errors", short.errors.length === 0, short.errors.join(" | "));
      await short.ctx.close();
    }

    /* Daily blocks on, as he has them: the calendar's own suggested blocks (Domestic, meals) are worked out for today and later days.
       Month writes none of them, and they count in the line like any other suggested block (Wed Nov 25 gets a Domestic hour, 5 to 6 pm) */
    {
      const on = await open({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, "ink", true), b = await read(on.page);
      const ks = Object.keys(m.days), diff = ks.filter((k) => !same(b.days[k].lines, m.days[k].lines) || b.days[k].more !== m.days[k].more);
      check("phone, Daily blocks on: nothing the calendar suggests is written (every day's lines are the same as with them off)", diff.length === 0 && !b.text.includes("Domestic"), diff.join(" "));
      check("phone, Daily blocks on: a coming day's line is longer with them (Wed Nov 25), a past day's is the same (Wed Nov 4)", b.days["2026-11-25"].share > m.days["2026-11-25"].share + 0.05 && near(b.days["2026-11-04"].share, m.days["2026-11-04"].share, 0.002), `Nov 25 ${r1(m.days["2026-11-25"].share * 100)}% off, ${r1(b.days["2026-11-25"].share * 100)}% on; Nov 4 ${r1(b.days["2026-11-04"].share * 100)}%`);
      check("phone, Daily blocks on: no page errors", on.errors.length === 0, on.errors.join(" | "));
      await on.ctx.close();
    }
  }

  /* ---------------- a computer, 1280 wide ---------------- */
  {
    const { ctx, page, errors } = await open({ viewport: { width: 1280, height: 900 } });
    const m = await read(page);
    common(m, "computer");
    check("computer: nothing scrolls sideways", m.docW <= m.winW && m.view.sw <= m.view.cw, `page ${m.docW} of ${m.winW}, view ${m.view.sw} of ${m.view.cw}`);
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, "month-computer-ink.png"), scale: "css" }); }
    const cell = m.days["2026-11-25"];
    await page.mouse.click((cell.l + cell.r) / 2, cell.b - 14);
    await page.waitForFunction(() => S.n === 3, null, { timeout: 5000 }).catch(() => {});
    const after = await page.evaluate(() => ({ n: S.n, cur: S.cur }));
    check("computer: a click on Wed Nov 25 opens 3 days from that day", after.n === 3 && after.cur === "2026-11-25", JSON.stringify(after));
    check("computer: no page errors", errors.length === 0, errors.join(" | "));
    await ctx.close();
  }
} finally {
  await browser.close(); server.kill();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
