// node --test still/test/calendar-all-day-rows.test.mjs
// Junyan, 2026-11-29 (wf22): "for the all day thigns taht are multiple day they should be merged across the dates".
// An all-day event that covers two or more days draws as one bar across those days. CalCore.allDayRows lays a run of
// days' all-day events into rows: which row each one sits in (the same row on every day it covers), which column it
// starts in, how many columns it runs, and whether it is cut off at the left or right edge. The page draws from that.
import test from "node:test";
import assert from "node:assert/strict";
import "../calendar-core.js";
const C = globalThis.CalCore;

const WEEK = ["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"];
/** An all-day event: start is its first day, end the day after its last (as Google sends it). */
const ev = (title, start, end, more = {}) => ({ title, start, end, allDay: true, ...more });
/** A bar as a short line: "title row col span" plus "<" when cut at the left and ">" when cut at the right. */
const line = (b) => `${b.ev.title} r${b.row} c${b.col} x${b.span}${b.cutL ? " <" : ""}${b.cutR ? " >" : ""}`;
const lines = (out) => out.bars.map(line);

test("a one-day event is one bar, one column wide, in the top row of its day", () => {
  const out = C.allDayRows(WEEK, [ev("Pay rent", "2026-11-25", "2026-11-26")], 2);
  assert.deepEqual(lines(out), ["Pay rent r0 c2 x1"]);
  assert.deepEqual(out.rows, [0, 0, 1, 0, 0, 0, 0], "only its own day needs a row");
  assert.deepEqual(out.more, [0, 0, 0, 0, 0, 0, 0]);
  assert.equal(out.bars[0].ev.title, "Pay rent", "the bar carries the event itself, so the page can draw and open it");
});

test("a three-day event is one bar three columns wide, not three pills", () => {
  const out = C.allDayRows(WEEK, [ev("Stay at FICTION", "2026-11-24", "2026-11-27")], 2);
  assert.deepEqual(lines(out), ["Stay at FICTION r0 c1 x3"]);
  assert.deepEqual(out.rows, [0, 1, 1, 1, 0, 0, 0]);
});

test("a three-day event that started before the first day: the bar starts in the first column and is marked cut at the left", () => {
  const out = C.allDayRows(WEEK, [ev("Stay at FICTION", "2026-11-21", "2026-11-24")], 2);
  assert.deepEqual(lines(out), ["Stay at FICTION r0 c0 x1 <"]);
  const over = C.allDayRows(WEEK, [ev("Trip", "2026-11-28", "2026-12-02")], 2);
  assert.deepEqual(lines(over), ["Trip r0 c5 x2 >"], "and one that runs past the last day is cut at the right");
  const through = C.allDayRows(WEEK, [ev("Away", "2026-11-01", "2026-12-31")], 2);
  assert.deepEqual(lines(through), ["Away r0 c0 x7 < >"]);
  assert.deepEqual(lines(C.allDayRows(WEEK, [ev("Gone", "2026-11-01", "2026-11-23"), ev("Later", "2026-11-30", "2026-12-02")], 2)), [], "an event wholly outside the days draws nothing");
});

test("two events that share a day sit in two rows, and each keeps its row on every day it covers", () => {
  const stay = ev("Stay at FICTION", "2026-11-24", "2026-11-27"), hers = ev("Caney at her mom's", "2026-11-25", "2026-11-27", { calId: "caney" });
  const out = C.allDayRows(WEEK, [stay, hers], 2);
  assert.deepEqual(lines(out), ["Stay at FICTION r0 c1 x3", "Caney at her mom's r1 c2 x2"]);
  assert.deepEqual(out.rows, [0, 1, 2, 2, 0, 0, 0], "a day's header is as tall as that day needs");
  assert.equal(out.bars[1].ev, hers, "Caney's event lays out like any other; the bar hands her event back so the page draws it in her look");
});

test("the one that starts first takes the top row; on the same start the longer one; then the order given", () => {
  const out = C.allDayRows(WEEK, [ev("One day", "2026-11-25", "2026-11-26"), ev("Long", "2026-11-25", "2026-11-28"), ev("Early", "2026-11-24", "2026-11-26")], 3);
  assert.deepEqual(lines(out), ["Early r0 c1 x2", "Long r1 c2 x3", "One day r2 c2 x1"]);
  const same = C.allDayRows(WEEK, [ev("A", "2026-11-25", "2026-11-26"), ev("B", "2026-11-25", "2026-11-26")], 2);
  assert.deepEqual(lines(same), ["A r0 c2 x1", "B r1 c2 x1"], "two one-day events keep the order the page lists them in");
});

test("a row freed by an event that ended is used again, so a later event does not sit lower than it must", () => {
  const out = C.allDayRows(WEEK, [ev("Mon to Tue", "2026-11-23", "2026-11-25"), ev("Tue to Thu", "2026-11-24", "2026-11-27"), ev("Wed", "2026-11-25", "2026-11-26")], 3);
  assert.deepEqual(lines(out), ["Mon to Tue r0 c0 x2", "Tue to Thu r1 c1 x3", "Wed r0 c2 x1"]);
  assert.deepEqual(out.rows, [1, 2, 2, 2, 0, 0, 0], "Thursday holds only the bar in the second row, and still needs two rows");
});

/* At most two rows in a day header (as before the bars): a day with three or more events shows the top one and "N more". */
test("a third event on a day goes behind \"more\": the top row draws, the second row of that day reads \"2 more\"", () => {
  const out = C.allDayRows(WEEK, [ev("Stay at FICTION", "2026-11-25", "2026-11-26"), ev("Caney away", "2026-11-25", "2026-11-26"), ev("Pay rent", "2026-11-25", "2026-11-26")], 2);
  assert.deepEqual(lines(out), ["Stay at FICTION r0 c2 x1"], "the same as today: the first pill, then 2 more");
  assert.deepEqual(out.more, [0, 0, 2, 0, 0, 0, 0]);
  assert.deepEqual(out.rows, [0, 0, 2, 0, 0, 0, 0], "the day still needs two rows: the bar and the \"2 more\" line");
});

test("a bar in the second row steps aside on a day that shows \"more\", and draws on its other days", () => {
  const stay = ev("Stay at FICTION", "2026-11-23", "2026-11-28"), hers = ev("Caney at her mom's", "2026-11-24", "2026-11-28"), rent = ev("Pay rent", "2026-11-25", "2026-11-26");
  const out = C.allDayRows(WEEK, [stay, hers, rent], 2);
  assert.deepEqual(lines(out), ["Stay at FICTION r0 c0 x5", "Caney at her mom's r1 c1 x1 >", "Caney at her mom's r1 c3 x2 <"],
    "the top bar is whole; hers is cut around Wednesday, each piece marked as carrying on");
  assert.deepEqual(out.more, [0, 0, 2, 0, 0, 0, 0], "Wednesday hides hers and Pay rent");
  assert.deepEqual(out.rows, [1, 2, 2, 2, 2, 0, 0]);
});

test("an event below the second row is hidden on every day it covers, and counted in each of those days' \"more\"", () => {
  const out = C.allDayRows(WEEK, [ev("A", "2026-11-23", "2026-11-28"), ev("B", "2026-11-23", "2026-11-28"), ev("C", "2026-11-25", "2026-11-27")], 2);
  assert.deepEqual(lines(out), ["A r0 c0 x5", "B r1 c0 x2 >", "B r1 c4 x1 <"]);
  assert.deepEqual(out.more, [0, 0, 2, 2, 0, 0, 0]);
});

test("a staircase of three: the one pushed below the second row stays behind \"more\" on each of its days, also on a day with only two events", () => {
  /* A known edge, kept on purpose: a bar keeps one row on every day, so B (third row) cannot step up on Wednesday, where only C and B
     fall. Wednesday reads "C, 1 more" and the list behind "1 more" names B. Google Calendar lays this case out the same way. */
  const out = C.allDayRows(WEEK, [ev("A", "2026-11-23", "2026-11-25"), ev("B", "2026-11-24", "2026-11-26"), ev("C", "2026-11-23", "2026-11-26")], 2);
  assert.deepEqual(lines(out), ["C r0 c0 x3", "A r1 c0 x1 >"]);
  assert.deepEqual(out.more, [0, 2, 1, 0, 0, 0, 0], "Tuesday hides A and B, Wednesday hides B");
  assert.deepEqual(out.rows, [2, 2, 2, 0, 0, 0, 0]);
});

test("the slice's own picture: his three days, Caney's two days over them, and a one-day pill on his first day all show, in two rows", () => {
  const stay = ev("Stay at FICTION", "2026-11-24", "2026-11-27"), hers = ev("Caney at her mom's", "2026-11-25", "2026-11-27", { calId: "caney" }), pill = ev("Pay rent", "2026-11-24", "2026-11-25");
  const out = C.allDayRows(WEEK, [stay, pill, hers], 2);
  assert.deepEqual(lines(out), ["Stay at FICTION r0 c1 x3", "Pay rent r1 c1 x1", "Caney at her mom's r1 c2 x2"]);
  assert.deepEqual(out.more, [0, 0, 0, 0, 0, 0, 0]);
});

test("with no row limit (Month view lays a week this way) nothing is hidden or cut", () => {
  const out = C.allDayRows(WEEK, [ev("A", "2026-11-23", "2026-11-28"), ev("B", "2026-11-23", "2026-11-28"), ev("C", "2026-11-25", "2026-11-27")]);
  assert.deepEqual(lines(out), ["A r0 c0 x5", "B r1 c0 x5", "C r2 c2 x2"]);
  assert.deepEqual(out.more, [0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(out.rows, [2, 2, 3, 3, 2, 0, 0]);
});

test("the days and the events handed in are left as they were", () => {
  const evs = [ev("B", "2026-11-25", "2026-11-26"), ev("A", "2026-11-23", "2026-11-28")], copy = JSON.stringify(evs);
  C.allDayRows(WEEK, evs, 2);
  assert.equal(JSON.stringify(evs), copy);
  assert.deepEqual(C.allDayRows([], evs, 2), { bars: [], rows: [], more: [] });
});

test("manyDays: an all-day event that covers two or more days is the kind drawn as a bar; a one-day event is not", () => {
  assert.equal(C.manyDays(ev("Stay at FICTION", "2026-11-24", "2026-11-27")), true);
  assert.equal(C.manyDays(ev("Two days", "2026-11-24", "2026-11-26")), true);
  assert.equal(C.manyDays(ev("Pay rent", "2026-11-24", "2026-11-25")), false);
  assert.equal(C.manyDays(ev("Month end", "2026-11-30", "2026-12-01")), false, "one day, over a month's end");
  assert.equal(C.manyDays(ev("New Year", "2026-12-31", "2027-01-02")), true, "two days, over a year's end");
});
