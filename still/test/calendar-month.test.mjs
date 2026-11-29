// node --test still/test/calendar-month.test.mjs
// Junyan, 2026-11-29 (wf25): "all of it looks good but th emonth view is kind of useless. Maybe we can come up with a better
// fucntionality for month view". He picked idea B, "Only what stands out" (wf27: "27 B"), with the rule "hide what repeats on
// 3 or more days a week; weekly and monthly things show; an all-day event always shows" (wf28: "28 yes") and a title on up to
// two lines (wf29: "29 two").
// CalCore.standOut says which events Month writes; CalCore.dayFull says how full a day is (the thin line in each day's box).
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
/** One series: the same title and series id on each of the days given. */
const series = (title, id, days, h1 = 9, h2 = 10, more = {}) => days.map((d) => T(title, d, h1, h2, { recurringEventId: id, ...more }));
const every = (step, from = 0) => DAYS.filter((_, i) => i >= from && (i - from) % step === 0);
const weekdays = DAYS.filter((_, i) => i % 7 < 5);
const titles = (evs) => [...new Set(C.standOut(DAYS, evs, TZ).map((e) => e.title))];

test("an all-day event always stands out, even one that repeats every day", () => {
  const evs = [A("Montreal trip", "2026-11-29", "2026-12-02"), ...DAYS.map((d) => A("Take vitamins", d, C.addDays(d, 1), { recurringEventId: "vit" }))];
  assert.deepEqual(titles(evs), ["Montreal trip", "Take vitamins"]);
  assert.equal(C.standOut(DAYS, evs, TZ).length, 43, "every copy is kept");
});

test("a one-off timed event always stands out", () => {
  assert.deepEqual(titles([T("Dentist", "2026-11-03", 14, 15)]), ["Dentist"]);
});

test("what repeats on 3 or more days a week is hidden: every night and five days a week go, weekly and monthly stay", () => {
  const evs = [
    ...series("Sleep", "sleep", DAYS, 23, 31),
    ...series("Morning Routine", "morning", weekdays, 7, 8),
    ...series("Zouk class", "zouk", every(7, 1), 19, 20),              // every Tuesday
    ...series("Pay hydro", "hydro", ["2026-11-01", "2026-12-01"], 9, 9.5),   // the 1st of each month
    T("Dentist", "2026-11-03", 14, 15),
  ];
  assert.deepEqual(titles(evs), ["Zouk class", "Pay hydro", "Dentist"]);
});

test("the count is days in one Monday to Sunday week: 2 days a week shows, 3 days in any one week on screen hides the whole series", () => {
  const two = series("Gym", "gym", DAYS.filter((_, i) => i % 7 === 0 || i % 7 === 3));   // Mondays and Thursdays
  assert.deepEqual(titles(two), ["Gym"]);
  /* weekly, but one week it also lands on Wednesday and Friday: three days in that week */
  const burst = [...series("Rehearsal", "reh", every(7, 0)), ...series("Rehearsal", "reh", ["2026-11-18", "2026-11-20"])];
  assert.deepEqual(titles(burst), []);
  /* Saturday, Sunday, Monday, Tuesday: four days in a row, but two in each week */
  const across = series("Festival shift", "fest", ["2026-11-14", "2026-11-15", "2026-11-16", "2026-11-17"]);
  assert.deepEqual(titles(across), ["Festival shift"]);
});

test("the count is days, not events: twice a day on two days of a week still shows", () => {
  const evs = [...series("Feed the cat", "cat", ["2026-11-10", "2026-11-12"], 8, 8.25), ...series("Feed the cat", "cat", ["2026-11-10", "2026-11-12"], 18, 18.25)];
  assert.deepEqual(titles(evs), ["Feed the cat"]);
  assert.equal(C.standOut(DAYS, evs, TZ).length, 4);
});

test("only the days on screen are counted: three days in the week before the first day on screen do not hide a series", () => {
  const evs = [...series("Course", "course", ["2026-10-21", "2026-10-22", "2026-10-23"]), ...series("Course", "course", ["2026-11-04"])];
  assert.deepEqual(C.standOut(DAYS, evs, TZ).filter((e) => e.s >= C.instant(DAYS[0], 0, TZ)).map((e) => e.title), ["Course"]);
});

test("nothing is hidden by what a title says: a one-off called Sleep shows, a three-days-a-week series called Dentist is hidden", () => {
  const evs = [T("Sleep", "2026-11-05", 23, 31), T("Morning Routine", "2026-11-06", 7, 8, { kind: "wind", k: "wind" }), ...series("Dentist", "dent", ["2026-11-09", "2026-11-10", "2026-11-11"], 14, 15, { kind: "errand", k: "errand" })];
  assert.deepEqual(titles(evs), ["Sleep", "Morning Routine"]);
});

test("a suggested (dashed) block is not written; a suggested all-day event is, as it was before", () => {
  const evs = [T("Pack for FICTION stay", "2026-11-12", 19, 20, { ghost: true }), A("Hold for recital", "2026-12-05", "2026-12-07", { ghost: true }), T("Dentist", "2026-11-03", 14, 15)];
  assert.deepEqual(titles(evs), ["Hold for recital", "Dentist"]);
});

test("a suggested block does not count as a day of a series", () => {
  const evs = [...series("Gym", "gym", ["2026-11-09", "2026-11-11"]), T("Gym", "2026-11-13", 9, 10, { recurringEventId: "gym", ghost: true })];
  assert.deepEqual(titles(evs), ["Gym"]);
});

test("Caney's events follow the same rule: her daily series is hidden, her one-off shows", () => {
  const evs = [...series("Her work", "herwork", weekdays, 9, 17, { calId: "caney" }), T("Caney errand", "2026-11-12", 15, 16, { calId: "caney" })];
  assert.deepEqual(titles(evs), ["Caney errand"]);
});

/* The calendar's own daily blocks (Sleep, Morning Routine, Wind Down, Domestic, meals) are saved one day at a time when he taps
   Accept (calendar.html acceptGhost and acceptNight: one POST /planner/event per block, no repeat rule), so they reach the page
   with no series id. Same title on the same calendar counts as one series, so they are hidden like a real repeat (wf40). */
test("events with no series id but the same title on the same calendar count as one series", () => {
  const noId = (title, days, h1, h2, more = {}) => days.map((d) => T(title, d, h1, h2, more));
  const evs = [...noId("Sleep", DAYS, 23, 31), ...noId("Morning Routine", weekdays, 7, 8), ...noId("Zouk Training", every(7, 2), 13, 14.5), T("Dentist", "2026-11-03", 14, 15)];
  assert.deepEqual(titles(evs), ["Zouk Training", "Dentist"]);
});

test("same title: capitals and spaces do not matter, another calendar is another series, and the goal tracker's count is not part of the name", () => {
  const mix = [T("Wind down", "2026-11-09", 22, 23), T("Wind Down", "2026-11-10", 22, 23), T(" wind  down ", "2026-11-11", 22, 23)];
  assert.deepEqual(titles(mix), []);
  const twoCals = [T("Work", "2026-11-09", 9, 17), T("Work", "2026-11-10", 9, 17), T("Work", "2026-11-11", 9, 17, { calId: "caney" })];
  assert.deepEqual(titles(twoCals), ["Work"]);
  const tracker = [T("Work block · 🎯 0/2", "2026-11-09", 9, 10), T("Work block · 🎯 1/3", "2026-11-10", 9, 10), T("Work block", "2026-11-11", 9, 10)];
  assert.deepEqual(titles(tracker), []);
});

test("three weekly series with one name, on three days of the week, are one everyday thing; with sameTitle off each is weekly", () => {
  const evs = [...series("Class", "a", every(7, 0)), ...series("Class", "b", every(7, 2)), ...series("Class", "c", every(7, 4))];
  assert.deepEqual(titles(evs), []);
  assert.equal(C.standOut(DAYS, evs, TZ, { sameTitle: false }).length, 18);
});

test("a series whose copies were renamed is still one series", () => {
  const evs = series("Stretch", "stretch", ["2026-11-09", "2026-11-10", "2026-11-11"]);
  evs[1].title = "Stretch (long)"; evs[2].title = "Stretch at the gym";
  assert.deepEqual(titles(evs), []);
});

test("sameTitle: false keeps the series id as the only sign of a repeat", () => {
  const evs = [T("Sleep", "2026-11-09", 23, 31), T("Sleep", "2026-11-10", 23, 31), T("Sleep", "2026-11-11", 23, 31), ...series("Dinner", "dinner", DAYS, 18, 19)];
  assert.deepEqual([...new Set(C.standOut(DAYS, evs, TZ, { sameTitle: false }).map((e) => e.title))], ["Sleep"]);
});

test("events with no title are not one series: three untitled one-offs in a week are all written", () => {
  const evs = [T("", "2026-11-09", 9, 10), T("", "2026-11-11", 9, 10), T("  ", "2026-11-13", 9, 10), T(undefined, "2026-11-14", 9, 10)];
  assert.equal(C.standOut(DAYS, evs, TZ).length, 4);
  const untitledSeries = series("", "blank", ["2026-11-09", "2026-11-10", "2026-11-11"]);
  assert.equal(C.standOut(DAYS, untitledSeries, TZ).length, 0, "an untitled series is still hidden by its series id");
});

test("the events come back in the order given, the same objects", () => {
  const a = T("B", "2026-11-05", 14, 15), b = A("A", "2026-11-03", "2026-11-04"), c = T("C", "2026-11-01", 9, 10);
  const out = C.standOut(DAYS, [a, b, c], TZ);
  assert.ok(out[0] === a && out[1] === b && out[2] === c);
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

test("Month writes what C.standOut returns and measures the day with C.dayFull, on the window the day strip draws", () => {
  assert.match(monthSrc, /shown = C\.standOut\(days, evs, S\.tz\)/);
  assert.match(monthSrc, /C\.dayFull\(k, mine, S\.tz\)/);
  assert.doesNotMatch(monthSrc, /Math\.min\(1, C\.dayFull/, "C.dayFull never passes 1, so the page does not clamp it again");
  assert.match(html, /const stripAt = \(min\) => Math\.max\(0, Math\.min\(1, \(min - 360\) \/ 960\)\);/, "the day strip's window is 6 am to 10 pm: C.dayFull's DAY_FROM and DAY_TO must match it");
  assert.deepEqual([C.DAY_FROM, C.DAY_TO], [360, 1320]);
  assert.doesNotMatch(monthSrc, /C\.hm\(|class="meta"/, "no clock time is written in a day's box");
  assert.doesNotMatch(monthSrc, /kindOf|\.kind\b/, "nothing is hidden by a kind guessed from the title (oc1)");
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

test("a title in a day's box takes at most two lines; an all-day chip and the empty line under a bar stay one line", () => {
  assert.match(css, /\.mday \.p \.t\{[^}]*-webkit-line-clamp:2[^}]*overflow:hidden/);
  assert.match(css, /\.mday \.p\.ad\{[^}]*white-space:nowrap/);
  assert.match(css, /\.mday \.msp\{[^}]*white-space:nowrap/);
});

test("the build label and the cache tag are bumped for this piece", () => {
  assert.match(html, /const BUILD = "2026-11-29h month stands out";/);
  assert.match(html, /<script src="calendar-core\.js\?v=43"><\/script>/);
});
