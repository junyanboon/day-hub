// node --test still/test/calendar-domestic-follows.test.mjs
// Junyan, 2026-12-01: "yes adjust domestic's suggestion as well. super veggie suggestion shows up even without morning routine"
// Earlier (2026-11-30, cal5): "super veggie should be porposed for 10:30 - 11:30am (that's our usual time) domestic after that ... If it's not
// availabl ethen just choose the closest time to it". Domestic is aimed at the end of Super Veggie's own placed slot, not a fixed 11:30.
// Fixed instants only: no test reads the real clock.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../calendar-core.js";
const C = globalThis.CalCore;
const TO = "America/Toronto", FRI = "2026-11-27";
const at = (h, m = 0) => C.instant(FRI, h * 60 + m, TO);
const ev = (title, h1, m1, h2, m2) => ({ title, s: at(h1, m1), e: at(h2, m2) });
const hm = (ms) => { const w = C.wall(ms, TO), h = Math.floor(w.min / 60), m = w.min % 60; return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };
const span = (b) => b && [hm(b.s), hm(b.e)];
const by = (list) => Object.fromEntries(list.map((b) => [b.key, b]));
const dom = (events, opts) => by(C.routineBlocks(FRI, events, TO, opts)).domestic;
const veg = (events, opts) => by(C.mealBlocks(FRI, events, TO, opts)).veggie;

test("a clear day: Super Veggie at its usual 10:30, Domestic right after it at 11:30", () => {
  assert.deepEqual(span(veg([])), ["10:30 am", "11:30 am"]);
  const d = dom([]);
  assert.deepEqual([...span(d), d.why], ["11:30 am", "12:30 pm", "Right after Super Veggie"]);
});

test("Super Veggie moved to the closest free time: Domestic follows it", () => {
  const events = [ev("Call", 10, 0, 11, 0)];
  assert.deepEqual(span(veg(events)), ["11:00 am", "12:00 pm"], "the veggie is pushed 30 minutes later");
  const d = dom(events);
  assert.deepEqual([...span(d), d.why], ["12:00 pm", "1:00 pm", "Right after Super Veggie"]);
  const early = [ev("Call", 10, 0, 12, 0)];
  assert.deepEqual(span(veg(early)), ["9:00 am", "10:00 am"], "the veggie moves earlier");
  assert.deepEqual(span(dom(early)), ["12:00 pm", "1:00 pm"], "it wants 10:00 (the veggie's end); the veggie holds 9 to 10, so the closest free start is the Call's end");
});

test("a late Morning Routine pushes the veggie, and Domestic goes after it", () => {
  const events = [ev("Morning Routine", 11, 0, 12, 0)];
  assert.deepEqual(span(veg(events)), ["12:00 pm", "1:00 pm"]);
  assert.deepEqual(span(dom(events)), ["1:00 pm", "2:00 pm"]);
});

test("the slot right after Super Veggie is taken: the closest free time to it, and the text says so without claiming 'right after'", () => {
  const events = [ev("Call", 10, 0, 11, 0), ev("Lunch", 12, 0, 13, 0)];   // veggie 11 to 12, so Domestic wants noon, which Lunch holds
  const d = dom(events);
  assert.deepEqual(span(d), ["1:00 pm", "2:00 pm"], "the veggie's own hour is not Domestic's to take: 1:00 is 60 minutes from noon, 10:00 is 120");
  assert.equal(d.why, "Nearest free hour to 12 pm");
});

test("no Super Veggie to follow: Domestic aims at its usual 11:30 and never says 'Right after Super Veggie'", () => {
  const skipped = dom([], { skipVeggie: true });
  assert.deepEqual([...span(skipped), skipped.why], ["11:30 am", "12:30 pm", "Your usual time, 11:30 am"]);
  const none = dom([ev("Call", 7, 30, 15, 0)]);   // no free hour for the veggie before its 2 pm latest start
  assert.equal(veg([ev("Call", 7, 30, 15, 0)]), undefined);
  assert.doesNotMatch(none.why, /Super Veggie/);
});

test("with no veggie, a taken 11:30 still gets the closest free time, worded for 11:30", () => {
  const d = dom([ev("Lunch", 11, 30, 12, 30)], { skipVeggie: true });
  assert.deepEqual(span(d), ["10:30 am", "11:30 am"]);
  assert.equal(d.why, "Nearest free hour to 11:30 am");
});

test("Super Veggie and Domestic do not depend on a Morning Routine event of his own", () => {
  assert.deepEqual(span(veg([])), ["10:30 am", "11:30 am"], "no Morning Routine in the calendar: the suggested one is used");
  assert.ok(dom([]), "Domestic still comes");
});

test("the page tells Domestic when the Super Veggie suggestion was skipped for that day, and gives both the same events", () => {
  const html = readFileSync(new URL("../calendar.html", import.meta.url), "utf8");
  assert.match(html, /skipVeggie: !!skip\[`auto:veggie:\$\{d\}`\]/);
  assert.match(html, /C\.routineBlocks\(d, mine\.filter\(\(e\) => e\.e > ma && e\.s < z\)/);
});

test("cal14: a Super Veggie he accepted (his own event) at a moved time: Domestic stays right after it", () => {
  const moved = [ev("Super Veggie", 12, 0, 13, 0)];
  assert.equal(veg(moved), undefined, "no suggestion left once it is his own event");
  const d = dom(moved);
  assert.deepEqual([...span(d), d.why], ["1:00 pm", "2:00 pm", "Right after Super Veggie"]);
  const early = dom([ev("Super Veggie", 9, 0, 10, 0)]);
  assert.deepEqual([...span(early), early.why], ["10:00 am", "11:00 am", "Right after Super Veggie"]);
  const usual = dom([ev("Super Veggie", 10, 30, 11, 30)]);
  assert.deepEqual(span(usual), ["11:30 am", "12:30 pm"]);
  const taken = dom([ev("Super Veggie", 12, 0, 13, 0), ev("Call", 13, 0, 14, 0)]);
  assert.equal(hm(taken.s), "2:00 pm", "the closest free time after it when the slot right after is taken");
  assert.doesNotMatch(dom([ev("Super Veggie", 12, 0, 13, 0)], { skipVeggie: true }).why, /Nearest/, "a skipped suggestion does not hide his own event");
});
