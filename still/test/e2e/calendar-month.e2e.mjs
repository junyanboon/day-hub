// Month shows only what stands out (Junyan, 2026-11-29, wf25: "th emonth view is kind of useless"; wf27: "27 B"; wf28: "28 yes" to
// "hide what repeats on 3 or more days a week; weekly and monthly things show; an all-day event always shows"; wf29: "29 two", a
// title may run onto two lines). Checked in a real browser on a phone 375 wide and a computer 1280 wide:
//   a day's box writes all-day things first, then the timed ones that stand out by start time, with no clock times; everyday things
//   (a daily series, and the calendar's own daily blocks saved with no series id) and suggested blocks are not written; "N more"
//   counts only what stands out; a title takes at most two lines; a thin line at the foot of the box shows how full the day is
//   (the share of 6 am to 10 pm his timed things cover, the calendar's own suggested blocks included; none on an empty day); one
//   line of help under the grid; a tap on a day still opens 3 days; a week row is one height; nothing
//   scrolls sideways; and the line is the look's own grey in all three faces.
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
const EVERYDAY = ["Dinner", "Morning Yoga", "Wind down", "Sleep", "Morning Routine", "Her work"];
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
  /* the month is drawn once his events, the suggestions and the fonts are in: a one-off far from today and the suggested all-day bar */
  await page.waitForFunction(() => [...document.querySelectorAll(".mday .p")].some((p) => p.textContent.includes("Dentist")) && [...document.querySelectorAll("div.month .p.ad")].some((p) => p.textContent.includes("Hold for recital")) && document.fonts.status === "loaded");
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
      full: full ? box(full) : null, share: full && fill ? fill.getBoundingClientRect().width / full.getBoundingClientRect().width : 0, fullCount: m.querySelectorAll(".mfull").length,
      nB: m.querySelector(".n").getBoundingClientRect().bottom, last: Math.max(0, ...[...m.querySelectorAll(".p,.more,.msp")].map((x) => x.getBoundingClientRect().bottom)) };
  }
  const titles = [...document.querySelectorAll(".mday .p:not(.ad) .t")].map((t) => { const lh = parseFloat(getComputedStyle(t).lineHeight); return { text: t.textContent.trim(), rows: Math.round(t.getBoundingClientRect().height / lh), cutOff: t.scrollHeight > t.clientHeight + 1, lh }; });
  const chips = [...document.querySelectorAll("div.month .p.ad")].filter((el) => getComputedStyle(el).visibility !== "hidden").map((el) => ({ text: el.textContent.trim(), bar: el.classList.contains("mbar"), ...box(el) }));
  const under = [...document.querySelectorAll(".mday .p:not(.ad), .mday .more")].map((el) => ({ text: el.textContent.trim(), ...box(el) }));
  const overlaps = []; for (const x of chips) for (const y of under) if (x.l < y.r - 1 && y.l < x.r - 1 && x.t < y.b - 1 && y.t < x.b - 1) overlaps.push(`${x.text} over ${y.text}`);
  const help = [...document.querySelectorAll(".mhelp")], grid = document.querySelector("div.month");
  const probe = (expr) => { const x = document.createElement("i"); x.style.color = expr; document.body.appendChild(x); const c = getComputedStyle(x).color; x.remove(); return c; };
  const mark = document.querySelector(".mday.today .n span"), fillEl = document.querySelector(".mday .mfull i"), dot = document.querySelector(".mday .p:not(.ad):not(.her) i"), herDot = document.querySelector(".mday .p.her:not(.ad) i");
  return { days, titles, chips, overlaps, metas: document.querySelectorAll(".mday .meta").length, text: [...document.querySelectorAll(".mday .p, div.month > .mbar")].map((p) => p.textContent.trim()),
    help: help.map((h) => ({ text: h.textContent.trim(), ...box(h), shown: getComputedStyle(h).display !== "none" && h.getBoundingClientRect().height > 0 })), gridB: grid.getBoundingClientRect().bottom,
    view: { sw: view.scrollWidth, cw: view.clientWidth, sh: view.scrollHeight, ch: view.clientHeight, t: view.getBoundingClientRect().top }, docW: document.documentElement.scrollWidth, winW: innerWidth,
    today: document.querySelector(".mday.today")?.dataset.k || "", markBg: mark ? getComputedStyle(mark).backgroundColor : "", accent: probe("var(--accent)"),
    fill: fillEl ? getComputedStyle(fillEl).backgroundColor : "", dot: dot ? getComputedStyle(dot).backgroundColor : "", herDot: herDot ? getComputedStyle(herDot).backgroundColor : "", faint: probe("var(--faint)"), n: S.n, cur: S.cur };
});
const rgb = (hex) => { const n = hex.replace("#", ""); return `rgb(${[0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16)).join(", ")})`; };
const rowsOf = (m) => { const by = {}; for (const [k, d] of Object.entries(m.days)) (by[Math.round(d.t)] = by[Math.round(d.t)] || []).push({ k, ...d }); return Object.values(by); };

/** The checks that hold on a phone and on a computer alike. */
function common(m, where) {
  const all = Object.keys(m.days).sort();
  check(`${where}: six weeks, Mon Oct 26 to Sun Dec 6`, all.length === 42 && all[0] === "2026-10-26" && all[41] === "2026-12-06", `${all.length} days, ${all[0]} to ${all[41]}`);
  const everyday = m.text.filter((t) => EVERYDAY.includes(t));
  check(`${where}: no everyday thing is written (${EVERYDAY.join(", ")})`, everyday.length === 0, [...new Set(everyday)].join(", "));
  check(`${where}: a plain day (Wed Nov 4) writes nothing and has no "more"`, m.days["2026-11-04"].lines.length === 0 && !m.days["2026-11-04"].more, JSON.stringify(m.days["2026-11-04"].lines));
  /* Tue Nov 17 has a chip and five timed things: three are written, the class is one of its "2 more" */
  check(`${where}: the weekly class is written on the five Tuesdays with room for it`, ["2026-10-27", "2026-11-03", "2026-11-10", "2026-11-24", "2026-12-01"].every((k) => m.days[k].timed.includes("Zouk class with Bruno")) && m.text.filter((t) => t === "Zouk class with Bruno").length === 5 && m.days["2026-11-17"].more === "2 more", `${m.text.filter((t) => t === "Zouk class with Bruno").length} written; Nov 17 ${m.days["2026-11-17"].more}`);
  check(`${where}: the monthly bill shows on the 1st of each month`, same(m.days["2026-11-01"].timed, ["Pay the Visa bill"]) && m.days["2026-12-01"].timed[0] === "Pay the Visa bill" && m.text.filter((t) => t === "Pay the Visa bill").length === 2, JSON.stringify([m.days["2026-11-01"].timed, m.days["2026-12-01"].timed]));
  check(`${where}: one-offs are written, by start time (Tue Nov 3: Dentist at 2, then the class at 7:30)`, same(m.days["2026-11-03"].lines, ["Dentist", "Zouk class with Bruno"]) && same(m.days["2026-11-07"].lines, ["Recital rehearsal at the studio"]) && same(m.days["2026-11-20"].lines, ["Toronto Zouk Festival: workshops"]), JSON.stringify([m.days["2026-11-03"].lines, m.days["2026-11-07"].lines, m.days["2026-11-20"].lines]));
  check(`${where}: all-day things come first, then timed ones by start time (Sun Nov 15 under its bar, Mon Nov 16)`, same(m.days["2026-11-16"].lines, ["Zouk WS", "Lambada WS", "Solo Battle WS"]) && same(m.days["2026-11-15"].lines, ["Caney away", "Pay rent", "Drive"]) && m.days["2026-11-15"].more === "1 more" && m.chips.some((c) => c.text === "Stay at FICTION" && c.bar && c.t < m.days["2026-11-15"].full.t && near(c.l, m.days["2026-11-15"].l, 8)), JSON.stringify([m.days["2026-11-16"].lines, m.days["2026-11-15"].lines]));
  check(`${where}: no clock time is written in a box`, m.metas === 0 && !m.text.some((t) => /\d{1,2}:\d\d/.test(t)), m.text.filter((t) => /\d{1,2}:\d\d/.test(t)).join(", "));
  check(`${where}: a suggested block is not written (Pack for FICTION stay); a suggested all-day event is (Hold for recital)`, !m.text.includes("Pack for FICTION stay") && m.chips.some((c) => c.text === "Hold for recital"));
  check(`${where}: "N more" counts only what stands out (Sat Nov 14: 2 all-day and 7 timed, 4 written, "5 more")`, m.days["2026-11-14"].more === "5 more" && same(m.days["2026-11-14"].timed, ["Subway to class", "Commute"]), `${m.days["2026-11-14"].more}; ${JSON.stringify(m.days["2026-11-14"].timed)}`);
  check(`${where}: Caney's one-off is written in her look; her daily work is not`, same(m.days["2026-11-18"].hers, ["Dress fitting"]) && same(m.days["2026-11-21"].hers, ["Caney errand"]), JSON.stringify([m.days["2026-11-18"].hers, m.days["2026-11-21"].hers]));
  check(`${where}: a multi-day all-day event is still one bar (Montreal trip, Thu 12 to Sat 14)`, m.chips.filter((c) => c.text === "Montreal trip").length === 1 && m.chips.find((c) => c.text === "Montreal trip").bar && near(m.chips.find((c) => c.text === "Montreal trip").l, m.days["2026-11-12"].l, 8) && near(m.chips.find((c) => c.text === "Montreal trip").r, m.days["2026-11-14"].r, 8));
  check(`${where}: no timed line or "more" sits under an all-day chip`, !m.overlaps.length, m.overlaps.join("; "));
  /* Sat Nov 28: "Conference" (Wed, Thu) holds the week's first row, so "Mom visits" (Thu to Sat) is on the second and Sat keeps an empty
     line above it. The empty line is not one of the four written lines: the bar and all three timed things are written */
  check(`${where}: an empty line above a bar does not use up one of the four written lines (Sat Nov 28: the bar and three timed, no "more")`, same(m.days["2026-11-28"].timed, ["Farmers market with Mom", "AGO with Mom", "Book club"]) && !m.days["2026-11-28"].more && m.chips.some((c) => c.text === "Mom visits" && c.bar && near(c.r, m.days["2026-11-28"].r, 8)), `${JSON.stringify(m.days["2026-11-28"].timed)} ${m.days["2026-11-28"].more}`);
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
  check(`${where}: a title takes at most two lines`, m.titles.length > 10 && m.titles.every((t) => t.rows >= 1 && t.rows <= 2), m.titles.filter((t) => t.rows > 2).map((t) => `${t.text}: ${t.rows}`).join(", "));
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
    const long = m.titles.find((t) => t.text === "Recital rehearsal at the studio"), short = m.titles.find((t) => t.text === "Dentist");
    check("phone: a long title runs onto a second line and is cut there; a short one stays on one", !!long && long.rows === 2 && long.cutOff && !!short && short.rows === 1 && !short.cutOff, JSON.stringify([long, short]));
    const fest = m.days["2026-11-20"], plain = m.days["2026-11-04"];
    check("phone: the festival day's line is about four times as long as a plain day's", fest.share > plain.share * 3.5, `${r1(fest.share * 100)}% and ${r1(plain.share * 100)}%`);

    /* the three faces: the line is the look's own grey, his dot the look's blue, hers grey */
    for (const [face, name, blue, grey] of [["ink", "Ink", "#60a5fa", "#6e7686"], ["studio-day", "Studio by day", "#2563c8", "#736a5e"], ["studio-night", "Studio at night", "#60a5fa", "#8c8c8c"]]) {
      await page.evaluate((f) => { const r = document.documentElement; if (f === "ink") delete r.dataset.look; else r.dataset.look = f; }, face);
      const c = await read(page);
      check(`phone, ${name}: the line is the look's grey (${grey}), his dot the look's blue (${blue}), her dot not blue`, c.fill === rgb(grey) && c.dot === rgb(blue) && !!c.herDot && c.herDot !== rgb(blue), `line ${c.fill}, dot ${c.dot}, hers ${c.herDot}`);
      if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `month-phone-${face}.png`), scale: "css" }); }
    }
    await page.evaluate(() => { delete document.documentElement.dataset.look; });

    /* a tap on a day sets that day and opens 3 days, as before */
    const cell = m.days["2026-11-10"];
    await page.touchscreen.tap((cell.l + cell.r) / 2, (cell.t + cell.b) / 2);
    await page.waitForFunction(() => S.n === 3, null, { timeout: 5000 }).catch(() => {});
    const after = await page.evaluate(() => ({ n: S.n, cur: S.cur }));
    check("phone: a tap on Tue Nov 10 opens 3 days from that day", after.n === 3 && after.cur === "2026-11-10", JSON.stringify(after));

    /* back to Month from the day view, which is scrolled well down the day: Month starts at its top, week one in full under the weekday names
       (a week row is as tall as its tallest day now, so Month can be taller than the screen and must not keep the day view's place;
       this sample month is taller than the 812 screen, which both checks need) */
    const dayTop = await page.evaluate(() => { const v = document.querySelector("#view"); v.scrollTop = 600; return v.scrollTop; });
    await page.locator('button[data-n="m"]').tap();
    await page.waitForFunction(() => document.querySelector('.mday[data-k="2026-11-10"]'));
    const back = await page.evaluate(() => { const v = document.querySelector("#view"), b = (el) => el.getBoundingClientRect();
      return { top: v.scrollTop, taller: v.scrollHeight - v.clientHeight, names: b(document.querySelector("div.month .mh")).bottom, first: b(document.querySelector(".mday")).top }; });
    check("phone: Month opened from a scrolled day view starts at its top, week one in full under the weekday names", dayTop >= 300 && back.taller > 9 && back.top === 0 && back.first >= back.names - 0.5, JSON.stringify({ dayTop, ...back }));
    /* the same month drawn again (a refresh while he reads) keeps his place */
    const kept = await page.evaluate(() => { const v = document.querySelector("#view"); v.scrollTop = 9; const at = v.scrollTop; render(); return { at, top: v.scrollTop }; });
    check("phone: the same month drawn again keeps his place", back.taller > 9 && kept.at === 9 && kept.top === 9, JSON.stringify(kept));

    /* December: the grid redraws for another month, the bill on the 1st and the class on Tuesdays still there */
    await page.evaluate(() => { S.cur = "2026-12-10"; setN("m"); });
    await page.waitForFunction(() => document.querySelector('.mday[data-k="2026-12-29"]') && [...document.querySelectorAll(".mday .p")].some((p) => p.textContent.includes("Flight to Montreal")));
    const dec = await read(page);
    check("phone, December: Tue Dec 1 writes the bill then the class; Wed Dec 2 the flight then the training; no everyday thing", same(dec.days["2026-12-01"].lines, ["Pay the Visa bill", "Zouk class with Bruno"]) && same(dec.days["2026-12-02"].lines, ["Flight to Montreal (AC 412)", "Zouk Training"]) && !dec.text.some((t) => EVERYDAY.includes(t)), JSON.stringify([dec.days["2026-12-01"].lines, dec.days["2026-12-02"].lines]));
    check("phone, December: one line of help, a week row is one height, nothing scrolls sideways", dec.help.length === 1 && dec.help[0].text === HELP && rowsOf(dec).every((r) => r.length === 7 && r.every((d) => near(d.h, r[0].h, 0.5))) && dec.view.sw <= dec.view.cw);
    check("phone: no page errors", errors.length === 0, errors.join(" | "));
    await ctx.close();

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
    const two = m.titles.find((t) => t.text === "Zouk class with Bruno"), long = m.titles.find((t) => t.text === "Recital rehearsal at the studio");
    check("computer: a title that fits on two lines is written in full; a longer one is cut after two", !!two && two.rows === 2 && !two.cutOff && !!long && long.rows === 2 && long.cutOff, JSON.stringify([two, long]));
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
