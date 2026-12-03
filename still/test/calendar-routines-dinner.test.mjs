// node --test still/test/calendar-routines-dinner.test.mjs  (calendar routines slice 03: dinner too close to bed)
// Junyan, 2026-12-02: "#2 should be set up so that dinner has a warning if it's too close to bed"; "wd12 yes".
// Spec: his Dinner block (own or accepted) that ends under 3 hours before that night's Sleep starts shows "Under 3 hours before bed".
// A warning only, never moves anything. Plus the slice 01 review gap: "Wind down before sleep" gets the Wind Down list, "Sleep" alone none.
import test from "node:test";
import assert from "node:assert/strict";
import "../calendar-core.js";
const C = globalThis.CalCore;
const TO = "America/Toronto";
const at = (iso) => Date.parse(iso);   // Toronto is UTC-5 in December
const ev = (title, s, e, x = {}) => ({ id: title + s, calId: "me", title, s: at(s), e: at(e), ...x });
const WARN = "Under 3 hours before bed";
const sleep = ev("Sleep", "2026-12-04T04:00:00Z", "2026-12-04T12:00:00Z");   // 11:00 pm Thu Dec 3 to 7:00 am

test("dinner ending 2h59m before that night's Sleep warns", () => {
  const d = ev("Dinner", "2026-12-04T00:01:00Z", "2026-12-04T01:01:00Z");    // 7:01 to 8:01 pm
  assert.equal(C.dinnerWarning(d, [d, sleep], TO), WARN);
});

test("dinner ending exactly 3h00m before Sleep does not warn", () => {
  const d = ev("Dinner", "2026-12-04T00:00:00Z", "2026-12-04T01:00:00Z");    // 7:00 to 8:00 pm
  assert.equal(C.dinnerWarning(d, [d, sleep], TO), null);
});

test("no Sleep that night means no warning (another night's Sleep does not count)", () => {
  const d = ev("Dinner", "2026-12-04T02:00:00Z", "2026-12-04T03:00:00Z");    // 9 to 10 pm Thu
  assert.equal(C.dinnerWarning(d, [d], TO), null);
  const lastNight = ev("Sleep", "2026-12-03T04:00:00Z", "2026-12-03T12:00:00Z");   // Wed night into Thu morning
  const tomorrow = ev("Sleep", "2026-12-05T04:00:00Z", "2026-12-05T12:00:00Z");    // Fri night
  assert.equal(C.dinnerWarning(d, [lastNight, d, tomorrow], TO), null);
});

test("a Sleep after midnight is still that night's", () => {
  const d = ev("Dinner", "2026-12-04T03:00:00Z", "2026-12-04T04:00:00Z");    // 10 to 11 pm Thu
  const late = ev("Sleep", "2026-12-04T05:30:00Z", "2026-12-04T12:00:00Z");   // 12:30 am Fri
  assert.equal(C.dinnerWarning(d, [d, late], TO), WARN);
});

test("a suggested Sleep counts as that night's Sleep", () => {
  const d = ev("Dinner", "2026-12-04T02:00:00Z", "2026-12-04T03:00:00Z");
  const sug = { ...sleep, ghost: true, auto: true };
  assert.equal(C.dinnerWarning(d, [d, sug], TO), WARN);
});

test("only his own or accepted Dinner: a suggested dinner, another block or an all-day event never warns", () => {
  const d = ev("Dinner", "2026-12-04T02:00:00Z", "2026-12-04T03:00:00Z");
  assert.equal(C.dinnerWarning({ ...d, ghost: true }, [sleep], TO), null);
  assert.equal(C.dinnerWarning({ ...d, title: "Nutty Pudding" }, [sleep], TO), null);
  assert.equal(C.dinnerWarning({ ...d, allDay: true }, [sleep], TO), null);
  assert.equal(C.dinnerWarning({ ...d, title: "Dinner with Caney" }, [sleep], TO), WARN);
  assert.equal(C.dinnerWarning(null, [sleep], TO), null);
});

test("a Wind Down titled with sleep is not taken as Sleep", () => {
  const d = ev("Dinner", "2026-12-04T01:00:00Z", "2026-12-04T02:00:00Z");    // 8 to 9 pm
  const wind = ev("Wind down before sleep", "2026-12-04T03:00:00Z", "2026-12-04T04:00:00Z");   // 10 pm
  assert.equal(C.dinnerWarning(d, [d, wind], TO), null);
  assert.equal(C.dinnerWarning(d, [d, wind, sleep], TO), WARN);
});

test("a warning only: nothing passed in is changed", () => {
  const d = ev("Dinner", "2026-12-04T02:00:00Z", "2026-12-04T03:00:00Z"), list = [d, sleep], before = JSON.stringify(list);
  C.dinnerWarning(d, list, TO);
  assert.equal(JSON.stringify(list), before);
});

test("title fix: an own block titled with both wind down and sleep gets the Wind Down list; Sleep alone gets none", () => {
  for (const t of ["Wind down before sleep", "Wind Down and sleep", "Bedtime, then sleep"]) assert.equal(C.routineOf(t), "wind", t);
  for (const t of ["Sleep", "sleep", "Sleep in"]) assert.equal(C.routineOf(t), null, t);
  assert.equal(C.routineHead({ title: "Wind down before sleep", s: at("2026-12-04T03:00:00Z") }, TO).title, "Wind Down");
});

test("a Sleep that already started before the dinner (same night) still warns", () => {
  const d = ev("Dinner", "2026-12-04T04:00:00Z", "2026-12-04T04:45:00Z");    // 11 to 11:45 pm
  const early = ev("Sleep", "2026-12-04T03:30:00Z", "2026-12-04T11:30:00Z");  // 10:30 pm
  assert.equal(C.dinnerWarning(d, [d, early], TO), WARN);
});

test("several Sleeps that night: the earliest one still running after the dinner starts is used", () => {
  const d = ev("Dinner", "2026-12-04T00:00:00Z", "2026-12-04T01:00:00Z");    // 7 to 8 pm: 3h before 11 pm
  const nap = ev("Sleep", "2026-12-03T20:00:00Z", "2026-12-03T21:00:00Z");    // 3 pm nap, over before dinner
  const late = ev("Sleep", "2026-12-04T05:00:00Z", "2026-12-04T12:00:00Z");   // midnight
  assert.equal(C.dinnerWarning(d, [nap, d, sleep, late], TO), null);
  assert.equal(C.dinnerWarning(d, [nap, d, late], TO), null);
  const d2 = ev("Dinner", "2026-12-04T01:00:00Z", "2026-12-04T02:00:00Z");   // 8 to 9 pm
  assert.equal(C.dinnerWarning(d2, [nap, d2, sleep, late], TO), WARN);
});

test("a repeating Dinner warns on each night it is too late", () => {
  const d = ev("Dinner", "2026-12-04T02:00:00Z", "2026-12-04T03:00:00Z", { recurringEventId: "dinner" });
  assert.equal(C.dinnerWarning(d, [d, sleep], TO), WARN);
});

test("isSleep: a Sleep block, not one also named Wind Down or Morning Routine", () => {
  for (const t of ["Sleep", "sleep", "Sleep in"]) assert.equal(C.isSleep(t), true, t);
  for (const t of ["Wind down before sleep", "Morning Routine after sleep", "Dinner", "", null]) assert.equal(C.isSleep(t), false, String(t));
});
