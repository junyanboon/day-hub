// node --test still/test/suggestions-stay.test.mjs
// ct4 (Junyan, 2026-12-11: "yeah i don't want the suggestions to disappear when the time passes actually"; pop-up "All, until day ends"; reverses e6):
// every suggestion (Commute to and home, meals, Domestic, Wind Down, Sleep, Morning Routine) stays drawn after its start and after its end, until the
// day is over. A past day shows none. Runs the page's own autoGhosts (read out of calendar.html) with a fixed clock; no test reads the real clock.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import "../calendar-core.js";
import "../calendar-commute.js";
const C = globalThis.CalCore, K = globalThis.CalCommute;
const TZ = "America/Toronto", DAY = "2026-11-26", NEXT = "2026-11-27";
const html = fs.readFileSync(new URL("../calendar.html", import.meta.url), "utf8");
const src = html.slice(html.indexOf("function autoGhosts("), html.indexOf("/** Studio shifts"));
const HOME = { id: "home1", name: "Home", category: "home", address: "100 Queen St W, Toronto", lat: 43.65, lng: -79.38 };
const at = (day, h, m = 0) => C.instant(day, h * 60 + m, TZ);
const plan = { id: "p1", calId: "own", title: "DM Advanced Training", s: at(DAY, 10), e: at(DAY, 11), allDay: false, k: "other", location: "388 Carlaw Ave, Toronto" };
const draw = (now, { tripMin = () => null, day = DAY, events = [plan] } = {}) => {
  const S = { routine: true, cmSuggest: true, tz: TZ, sugg: [], bedtime: null, cals: [] };
  const CM = { places: [], placesTried: true };
  const calOf = () => ({ writable: true, name: "Junyan" }), cal = { id: "own", writable: true, name: "Junyan" };
  const make = new Function("authed", "CM", "S", "homeCal", "ownCal", "calOf", "C", "today", "routineSkips", "SGCUT", "ACCEPTING", "cmHome", "cmTripMin", "CalCommute", "Date_now",
    "const Date = class extends globalThis.Date { static now() { return Date_now; } };\nreturn " + src);
  const fn = make(() => true, CM, S, () => cal, () => cal, calOf, C, () => C.wall(now, TZ).day, () => ({}), new Set(), new Set(), () => HOME, tripMin, K, now);
  return fn([day, C.addDays(day, 1)].filter((d) => d >= C.wall(now, TZ).day), events);
};
const shape = (list) => list.map((g) => [g.id, g.kind, g.s, g.e]);

test("ct4: every kind of suggestion is still drawn after its start and after its end, until the day is over", () => {
  const early = draw(at(DAY, 0, 5)), kinds = new Set(early.filter((g) => g.id.includes(DAY)).map((g) => g.kind));
  for (const k of ["commute", "cook"]) assert.ok(kinds.has(k), "the day has a " + k + " suggestion to watch");
  assert.ok(early.some((g) => g.why === "Home"), "and the trip home");
  assert.ok(early.some((g) => /^auto:morning:/.test(g.id)) || early.some((g) => g.title === "Morning Routine"), "and the Morning Routine");
  assert.ok(early.length >= 6, "Commute to and home, three meals and the routine blocks");
  for (const [label, now] of [["just after the Commute start", at(DAY, 9, 40)], ["after the plan ended", at(DAY, 12)], ["late evening, after the meals", at(DAY, 21)], ["23:55", at(DAY, 23, 55)]]) {
    const late = draw(now).filter((g) => g.id.includes(DAY));
    assert.deepEqual(shape(late), shape(early.filter((g) => g.id.includes(DAY))), "nothing drawn for today goes away " + label);
  }
});

test("ct4: a past day shows none, the next day shows its own", () => {
  assert.equal(draw(at(NEXT, 0, 5), { day: DAY }).filter((g) => g.id.endsWith(":" + DAY)).length, 0, "once the day is over, its suggestions are gone");
  assert.ok(draw(at(DAY, 23, 55)).some((g) => g.id.endsWith(":" + NEXT)), "tomorrow's are drawn");
});

test("ct4: a Commute at its real length stays after its start too", () => {
  const trip = (leg) => (leg.kind === "to" ? 45 : 20);
  const early = draw(at(DAY, 0, 5), { tripMin: trip }).filter((g) => g.kind === "commute" && g.id.includes(DAY));
  assert.deepEqual(early.map((g) => g.e - g.s).sort(), [20 * 60000, 45 * 60000].sort());
  const late = draw(at(DAY, 23, 55), { tripMin: trip }).filter((g) => g.kind === "commute" && g.id.includes(DAY));
  assert.deepEqual(shape(late), shape(early));
});

test("ct4: the page no longer hides anything by the clock", () => {
  assert.doesNotMatch(src, /g\.ends|ends &&/, "no `ends` flag drops a block once its end has passed");
  assert.doesNotMatch(src, /kind === "commute" && g\.s < now/, "no Commute filter on its start");
  assert.doesNotMatch(src, /g\.e <= now/, "no end filter");
});

test("ct5: an odd trip time over 180 minutes keeps the old 30 minute block; 180 is fine", () => {
  const base = { day: DAY, events: [plan], remembered: [], home: HOME, tz: TZ, now: at(DAY, 7) };
  const to = (min) => K.commuteSuggestions({ ...base, tripMin: () => min }).find((s) => s.why !== "Home");
  assert.equal(to(181).e - to(181).s, 30 * 60000, "181 minutes: back to the 30 minute block");
  assert.equal(to(181).exact, undefined);
  assert.equal(to(400).e - to(400).s, 30 * 60000);
  assert.equal(to(180).e - to(180).s, 180 * 60000);
  const home = (min) => K.commuteSuggestions({ ...base, tripMin: () => min }).find((s) => s.why === "Home");
  assert.equal(home(500).e - home(500).s, 30 * 60000, "the trip home too");
});

test("ct5: a trip whose day has passed is never asked, even with its arrive-by time still ahead", () => {
  const leg = { kind: "home", from: { address: "A" }, to: { address: "B" }, mode: "drive", at: at(DAY, 23, 50) };   // arrive-by 00:20 the next day
  const ask = (now) => K.legsToAsk({ legs: [leg], now, tz: TZ, saved: {}, busy: new Set(), failed: {}, max: 5 });
  assert.equal(ask(at(DAY, 23, 40)).length, 1, "same day: asked");
  assert.equal(ask(at(NEXT, 0, 5)).length, 0, "the leg's day (Thursday) has passed: not asked");
});
