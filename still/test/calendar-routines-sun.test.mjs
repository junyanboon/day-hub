// node --test still/test/calendar-routines-sun.test.mjs  (calendar routines slice 04: the Sun and soil suggestion)
// Junyan, 2026-12-02: "32 and 31 have to be made it's own joined block (suggested) in the day"; wd11: "wherever possible"; wd12: "yes".
// Spec: a dashed "Sun and soil" suggestion, 15 min, daylight only (between that day's sunrise and sunset), mid-morning first, else any
// free daylight gap that day, every day it fits; never overlaps; hidden when no 15 min fits. Its checklist: "Sit in the sun", "Feet in the soil".
import test from "node:test";
import assert from "node:assert/strict";
import "../calendar-core.js";
const C = globalThis.CalCore;
const TO = "America/Toronto", DAY = "2026-12-04";   // Fri Dec 4: sunrise 7:34 am, sunset 4:41 pm in Toronto (the calendar's own sunrise code)
const at = (iso) => Date.parse(iso);   // Toronto is UTC-5 in December
const ev = (title, s, e, x = {}) => ({ title, s: at(s), e: at(e), ...x });
const hhmm = (ms, tz = TO) => { const m = C.wall(ms, tz).min; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };

test("a free mid-morning gives Sun and soil at 10:00 to 10:15 am, a 15 minute block", () => {
  const b = C.sunSoilSlot(DAY, [], TO);
  assert.equal(b.title, "Sun and soil");
  assert.equal(b.key, "sun");
  assert.equal(hhmm(b.s), "10:00");
  assert.equal(hhmm(b.e), "10:15");
});

test("mid-morning taken by a suggested block (not only his own) gives the nearest free daylight time", () => {
  const veggie = ev("Super Veggie", "2026-12-04T14:30:00Z", "2026-12-04T15:30:00Z", { ghost: true });   // 9:30 to 10:30 am
  const b = C.sunSoilSlot(DAY, [veggie], TO);
  assert.equal(hhmm(b.s), "10:30");   // right after it: 30 min from 10, nearer than 9:15 (45 min)
});

test("only an afternoon gap fits: it goes there", () => {
  const busy = [ev("Workshop", "2026-12-04T12:00:00Z", "2026-12-04T20:00:00Z")];   // 7 am to 3 pm
  const b = C.sunSoilSlot(DAY, busy, TO);
  assert.equal(hhmm(b.s), "15:00");
  assert.equal(hhmm(b.e), "15:15");
});

test("never before sunrise: a free 7 to 7:45 am before a full day is not used", () => {
  const busy = [ev("Retreat", "2026-12-04T12:45:00Z", "2026-12-04T23:00:00Z")];   // 7:45 am to 6 pm
  const b = C.sunSoilSlot(DAY, busy, TO);
  assert.equal(b, null);   // 7:34 to 7:45 is only 11 minutes of daylight
});

test("never after sunset: a gap that straddles sunset only counts up to it", () => {
  const busy = [ev("Retreat", "2026-12-04T12:00:00Z", "2026-12-04T21:30:00Z")];   // 7 am to 4:30 pm, then free past the 4:41 sunset
  assert.equal(C.sunSoilSlot(DAY, busy, TO), null);   // 4:30 to 4:41 is 11 minutes
  const busy2 = [ev("Retreat", "2026-12-04T12:00:00Z", "2026-12-04T21:20:00Z")];   // ends 4:20 pm
  const b = C.sunSoilSlot(DAY, busy2, TO);
  assert.equal(hhmm(b.s), "16:20");
  assert.ok(b.e <= C.sunTimes(DAY, C.placeOf(TO)).set);
});

test("a 15 minute gap between two blocks off the quarter hour is used", () => {
  const busy = [ev("A", "2026-12-04T12:00:00Z", "2026-12-04T15:10:00Z"), ev("B", "2026-12-04T15:25:00Z", "2026-12-04T22:00:00Z")];   // 7 to 10:10 am, 10:25 am to 5 pm
  const b = C.sunSoilSlot(DAY, busy, TO);
  assert.equal(hhmm(b.s), "10:10");
  assert.equal(hhmm(b.e), "10:25");
});

test("no 15 minutes of free daylight: no Sun and soil that day", () => {
  assert.equal(C.sunSoilSlot(DAY, [ev("Retreat", "2026-12-04T11:00:00Z", "2026-12-04T23:00:00Z")], TO), null);
});

test("his own Sun and soil that day means no suggestion (so Accept never makes a second one)", () => {
  assert.equal(C.sunSoilSlot(DAY, [ev("Sun and soil", "2026-12-04T19:00:00Z", "2026-12-04T19:15:00Z")], TO), null);
  // one on another day does not count
  assert.ok(C.sunSoilSlot(DAY, [ev("Sun and soil", "2026-12-03T19:00:00Z", "2026-12-03T19:15:00Z")], TO));
});

test("where the sun never rises that day, no suggestion; where it never sets, mid-morning", () => {
  assert.equal(C.sunSoilSlot("2026-12-21", [], TO, { place: [78.2, 15.6] }), null);   // Svalbard in December
  const b = C.sunSoilSlot("2026-06-21", [], TO, { place: [78.2, 15.6] });
  assert.equal(hhmm(b.s), "10:00");
});

test("in another time zone, sunrise and sunset are that city's own day", () => {
  const TK = "Asia/Tokyo";   // Dec 4: sunrise 6:34 am, sunset 4:27 pm
  const busy = [ev("Day", "2026-12-03T21:00:00Z", "2026-12-04T07:10:00Z")];   // 6 am to 4:10 pm Tokyo
  const b = C.sunSoilSlot(DAY, busy, TK);
  assert.equal(hhmm(b.s, TK), "16:10");
  assert.equal(C.wall(b.s, TK).day, DAY);
});

test("placed last: every other suggestion keeps its shown time with Sun and soil beside it", () => {
  const veggie = { id: "auto:veggie", kind: "cook", s: at("2026-12-04T15:30:00Z"), e: at("2026-12-04T16:30:00Z") };   // 10:30 to 11:30
  const dom = { id: "auto:domestic", kind: "home", s: at("2026-12-04T16:30:00Z"), e: at("2026-12-04T17:30:00Z") };
  const b = C.sunSoilSlot(DAY, [veggie, dom], TO);
  const sun = { id: "auto:sun", kind: b.kind, rank: b.rank, s: b.s, e: b.e };
  const without = C.placeSuggestions([], [veggie, dom]), withSun = C.placeSuggestions([], [veggie, dom, sun]);
  assert.deepEqual(withSun.slice(0, 2).map((x) => [x.s, x.e, !!x.hidden]), without.map((x) => [x.s, x.e, !!x.hidden]));
  assert.ok(!withSun[2].hidden);
  // and with a kind that ranks ahead, Sun and soil still gives way: its rank puts it last
  const greedy = { id: "auto:sun", kind: b.kind, rank: b.rank, s: at("2026-12-04T15:15:00Z"), e: at("2026-12-04T15:45:00Z") };
  const r = C.placeSuggestions([], [veggie, greedy]);
  assert.equal(r[0].s, veggie.s);
  assert.equal(r[0].e, veggie.e);
});

test("the checklist: Sun and soil, then Sit in the sun and Feet in the soil", () => {
  assert.equal(C.routineOf("Sun and soil"), "sun");
  assert.equal(C.routineOf("sun AND soil"), "sun");
  assert.equal(C.routineOf("Sunday brunch"), null);
  assert.deepEqual(C.ROUTINE_LISTS.sun.map((r) => r.t), ["Sit in the sun", "Feet in the soil"]);
  assert.deepEqual(C.routineHead({ title: "Sun and soil", s: at("2026-12-04T15:00:00Z") }, TO), { title: "Sun and soil", lines: [] });
  assert.equal(C.routineOf("Wind Down"), "wind");
  assert.equal(C.routineOf("Morning Routine"), "morning");
});

test("ticks for Sun and soil are kept per day beside the other lists", () => {
  let all = C.tickRoutine({}, DAY, "morning", "copper", true, 5);
  all = C.tickRoutine(all, DAY, "sun", "soil", true, 6);
  assert.deepEqual(C.routineTicks(all, DAY, "sun"), { soil: true });
  assert.deepEqual(C.routineTicks(all, DAY, "morning"), { copper: true });
  assert.deepEqual(C.routineTicks(all, "2026-12-05", "sun"), {});
});
