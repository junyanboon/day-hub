// node --test still/test/calendar-month.test.mjs
// Junyan, 2026-11-29 (wf25): "all of it looks good but th emonth view is kind of useless. Maybe we can come up with a better
// fucntionality for month view". After his iPhone look at the first build he ruled (wf38, 7:49 pm): "let's drop all but allday
// activities actually". So a day's box in Month writes only all-day things (the bars across days and the all-day chips); no timed
// thing is written, and the rule that picked timed things (3 or more days of a week, same name) is gone from the core.
// CalCore.dayFull says how full a day is (the thin line in each day's box); it still counts timed things.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import "../calendar-core.js";
const C = globalThis.CalCore;

const TZ = "America/Toronto";
/* The six weeks on screen for November 2026, Monday first: Mon Oct 26 to Sun Dec 6. */
const DAYS = Array.from({ length: 42 }, (_, i) => C.addDays("2026-10-26", i));
let n = 0;
/** A timed event on a day, from h1:m1 to h2:m2 (h2 may pass 24 for the next morning). */
const T = (title, day, h1, h2, more = {}) => ({ id: "e" + (++n), calId: "junyan", title, allDay: false, s: C.instant(day, h1 * 60, TZ), e: C.instant(day, h2 * 60, TZ), recurringEventId: null, ...more });
/** An all-day event: end is the day after its last day, as Google sends it. */
const A = (title, start, end, more = {}) => ({ id: "e" + (++n), calId: "junyan", title, allDay: true, start, end, recurringEventId: null, ...more });

/* ---- wf38: the rule that picked which timed things Month writes is gone, not left unused ---- */
const core = fs.readFileSync(new URL("../calendar-core.js", import.meta.url), "utf8");

test("the core has no rule left for picking timed things in Month: no standOut, no 3-days-a-week count, no same-name rule", () => {
  assert.equal(C.standOut, undefined);
  assert.doesNotMatch(core, /standOut|EVERYDAY_DAYS|sameName/);
});

/* ---- how full a day is: the share of the day window (6 am to 10 pm, the day strip's own) covered by timed events ---- */
const DAY = "2026-11-10";
const full = (evs) => C.dayFull(DAY, evs, TZ);

test("a day with no timed event is empty", () => {
  assert.equal(full([]), 0);
  assert.equal(full([A("Montreal trip", "2026-11-09", "2026-11-12")]), 0, "an all-day event does not fill the day");
});

test("the day is measured on the window the day strip draws: 6 am to 10 pm, 16 hours", () => {
  assert.equal(full([T("Work", DAY, 9, 17)]), 0.5);
  assert.equal(full([T("Everything", DAY, 6, 22)]), 1);
  assert.equal(full([T("Early", DAY, 5, 7)]), 1 / 16, "only the part after 6 am counts");
  assert.equal(full([T("Late", DAY, 21, 24)]), 1 / 16, "only the part before 10 pm counts");
  assert.equal(full([T("Night", DAY, 22, 23)]), 0);
});

test("sleep counts only for the part inside the window: until 7 am is one hour, until 6 am is nothing", () => {
  assert.equal(full([T("Sleep", "2026-11-09", 23, 31), T("Sleep", DAY, 23, 31)]), 1 / 16);
  assert.equal(full([T("Sleep", "2026-11-09", 22, 30), T("Sleep", DAY, 22, 30)]), 0);
});

test("overlapping events are counted once, and a full day is never more than full", () => {
  assert.equal(full([T("A", DAY, 9, 11), T("B", DAY, 10, 12)]), 3 / 16);
  assert.equal(full([T("A", DAY, 9, 11), T("B", DAY, 9, 11), T("C", DAY, 13, 14)]), 3 / 16);
  assert.equal(full([T("A", DAY, 0, 24), T("B", DAY, 6, 30)]), 1);
});

test("everyday events and suggested blocks count; an event from the day before counts for its part of this day", () => {
  assert.equal(full([T("Morning Routine", DAY, 7, 8, { recurringEventId: "morning" }), T("Pack", DAY, 19, 20, { ghost: true })]), 2 / 16);
  assert.equal(full([T("Night drive", "2026-11-09", 22, 33)]), 3 / 16, "6 am to 9 am of this day");
});

test("the day the clocks change is still measured on its own 16 hours", () => {
  /* Sun Nov 1 2026: clocks go back at 2 am in Toronto. 6 am to 10 pm is still 16 hours. */
  assert.equal(C.dayFull("2026-11-01", [{ allDay: false, s: C.instant("2026-11-01", 6 * 60, TZ), e: C.instant("2026-11-01", 14 * 60, TZ) }], TZ), 0.5);
  /* Sun Mar 8 2026: clocks go forward at 2 am. */
  assert.equal(C.dayFull("2026-03-08", [{ allDay: false, s: C.instant("2026-03-08", 6 * 60, TZ), e: C.instant("2026-03-08", 14 * 60, TZ) }], TZ), 0.5);
});

/* ---------- the page: Month uses the rule, and adds no colour of its own ---------- */
const html = fs.readFileSync(new URL("../calendar.html", import.meta.url), "utf8");
const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>")).replace(/\/\*[\s\S]*?\*\//g, "");
const monthSrc = html.slice(html.indexOf("function monthView(v)"), html.indexOf("function placeMonthBars()"));

test("Month writes only all-day things (wf38): no timed line is built for a day's box, and \"N more\" counts all-day rows only", () => {
  assert.match(monthSrc, /allDay = evs\.filter\(\(e\) => e\.allDay\)/, "the bars and chips come from every all-day event, his and Caney's");
  assert.doesNotMatch(monthSrc, /C\.standOut|class="t"|class="p \$\{cls\(e\)\}"|C\.wall\(e\.s/, "no timed line");
  assert.match(monthSrc, /hidden = rows\[i\]\.slice\(4\)\.filter\(Boolean\)\.length/, "\"N more\" is the all-day rows past the fourth");
  assert.doesNotMatch(monthSrc, /C\.hm\(|class="meta"/, "no clock time is written in a day's box");
  assert.doesNotMatch(monthSrc, /kindOf|\.kind\b/, "nothing is hidden by a kind guessed from the title (oc1)");
});

test("Month measures the day with C.dayFull, his timed things and the suggested ones, on the window the day strip draws", () => {
  assert.match(monthSrc, /mine = \[\.\.\.evs, \.\.\.autoGhosts\(days, real\)\]\.filter\(\(e\) => !e\.allDay && !C\.isHers\(e, calOf\(e\.calId\)\)\)/, "the line still counts timed things (wf38 boss pick; wf41 as built)");
  assert.match(monthSrc, /C\.dayFull\(k, mine, S\.tz\)/);
  assert.doesNotMatch(monthSrc, /Math\.min\(1, C\.dayFull/, "C.dayFull never passes 1, so the page does not clamp it again");
  assert.match(html, /const stripAt = \(min\) => Math\.max\(0, Math\.min\(1, \(min - 360\) \/ 960\)\);/, "the day strip's window is 6 am to 10 pm: C.dayFull's DAY_FROM and DAY_TO must match it");
  assert.deepEqual([C.DAY_FROM, C.DAY_TO], [360, 1320]);
});

test("the help line under the grid is his wording, word for word, once", () => {
  assert.equal(html.split("The line shows how full the day is").length - 1, 1);
  assert.match(monthSrc, /<div class="mhelp"><span class="mkey" aria-hidden="true"><i><\/i><\/span>The line shows how full the day is<\/div>/);
});

test("the line takes the look's own grey: --faint is set in all three faces and the line names no other colour", () => {
  const faces = [...css.matchAll(/:root(\[data-look="[\w-]+"\])?\{([^}]*)\}/g)].filter((m) => /--bg:/.test(m[2]));
  assert.equal(faces.length, 3, "Ink, Studio by day and Studio at night");
  for (const m of faces) assert.match(m[2], /--faint:#[0-9a-f]{6}/i, `${m[1] || "Ink"} sets --faint`);
  const mine = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /\.mfull|\.mkey|\.mhelp/.test(m[1]));
  assert.ok(mine.length >= 3);
  for (const m of mine) for (const v of m[2].match(/var\(--[\w-]+\)/g) || []) assert.equal(v, "var(--faint)", `${m[1].trim()} uses ${v}`);
  for (const m of mine) assert.doesNotMatch(m[2], /#[0-9a-f]{3,8}\b|rgb\(/i, `${m[1].trim()} has no colour written out`);
});

test("an all-day chip and the empty line under a bar stay one line; no style is left for a timed line's dot or title", () => {
  assert.match(css, /\.mday \.p\.ad\{[^}]*white-space:nowrap/);
  assert.match(css, /\.mday \.msp\{[^}]*white-space:nowrap/);
  assert.doesNotMatch(css, /\.mday \.p \.t\{|\.mday \.p i\{|\.mday \.p\.her i\{/);
});

test("the build label and the cache tag are bumped for this piece", () => {
  assert.match(html, /const BUILD = "2026-11-29k suggestion sheet only title and calendar";/);
  assert.match(html, /<script src="calendar-core\.js\?v=46"><\/script>/);
});
