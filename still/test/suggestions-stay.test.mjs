// node --test still/test/suggestions-stay.test.mjs
// ct4 (Junyan, 2026-12-11: "yeah i don't want the suggestions to disappear when the time passes actually"; pop-up "All, until day ends"; reverses e6):
// every suggestion (Commute to and home, meals, Domestic, Wind Down, Sleep, Morning Routine) stays drawn after its start and after its end, until the
// day is over; ct5 widens that to the end of the following day, so yesterday's still show. Runs the page's own autoGhosts (read out of calendar.html) with a fixed clock; no test reads the real clock.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import "../calendar-core.js";
import "../calendar-commute.js";
const C = globalThis.CalCore, K = globalThis.CalCommute;
const TZ = "America/Toronto", DAY = "2026-11-26", NEXT = "2026-11-27", AFTER = "2026-11-28", BEFORE = "2026-11-24";
const html = fs.readFileSync(new URL("../calendar.html", import.meta.url), "utf8");
const src = html.slice(html.indexOf("function autoGhosts("), html.indexOf("/** Studio shifts"));
const HOME = { id: "home1", name: "Home", category: "home", address: "100 Queen St W, Toronto", lat: 43.65, lng: -79.38 };
const at = (day, h, m = 0) => C.instant(day, h * 60 + m, TZ);
const plan = { id: "p1", calId: "own", title: "DM Advanced Training", s: at(DAY, 10), e: at(DAY, 11), allDay: false, k: "other", location: "388 Carlaw Ave, Toronto" };
const draw = (now, { tripMin = () => null, days = [DAY, NEXT], events = [plan] } = {}) => {
  const S = { routine: true, cmSuggest: true, tz: TZ, sugg: [], bedtime: null, cals: [] };
  const CM = { places: [], placesTried: true };
  const calOf = () => ({ writable: true, name: "Junyan" }), cal = { id: "own", writable: true, name: "Junyan" };
  const make = new Function("authed", "CM", "S", "homeCal", "ownCal", "calOf", "C", "today", "routineSkips", "SGCUT", "ACCEPTING", "cmHome", "cmTripMin", "cmPickOf", "CalCommute", "Date_now",
    "const Date = class extends globalThis.Date { static now() { return Date_now; } };\nreturn " + src);
  const fn = make(() => true, CM, S, () => cal, () => cal, calOf, C, () => C.wall(now, TZ).day, () => ({}), new Set(), new Set(), () => HOME, tripMin, () => null, K, now);
  return fn(days, events);   // the days the view shows, as the page passes them (a past day included)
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

// ct5 (Junyan, 2026-12-11: "How about we keep the day before as well so it vanishes midnight of th day after"): a day's suggestions stay drawn through
// the following day (a Sleep in progress and the coming 7 am Morning Routine belong to the day they start) and vanish at the midnight that ends that day.
test("ct5: yesterday's suggestions (night blocks and every other kind) are still drawn at 00:05 and 23:55 on the next day", () => {
  const base = draw(at(DAY, 12)).filter((g) => g.id.endsWith(":" + DAY));
  const kinds = new Set(base.map((g) => g.kind));
  for (const k of ["commute", "cook"]) assert.ok(kinds.has(k), "the day has a " + k + " suggestion to watch");
  assert.ok(base.some((g) => g.title === "Sleep" || /sleep/i.test(g.title)), "and a Sleep");
  assert.ok(base.length >= 6);
  for (const now of [at(NEXT, 0, 5), at(NEXT, 7), at(NEXT, 23, 55)]) {
    const next = draw(now, { days: [DAY, NEXT] });
    assert.deepEqual(shape(next.filter((g) => g.id.endsWith(":" + DAY))), shape(base), "yesterday's suggestions are all still there, same times, at " + new Date(now).toISOString());
  }
});

test("ct5: they are gone at 00:05 on the day after that; the day before yesterday never draws", () => {
  assert.equal(draw(at(AFTER, 0, 5), { days: [DAY, NEXT, AFTER] }).filter((g) => g.id.endsWith(":" + DAY)).length, 0, "the midnight that ends the next day clears them");
  assert.ok(draw(at(AFTER, 0, 5), { days: [DAY, NEXT, AFTER] }).some((g) => g.id.endsWith(":" + NEXT)), "yesterday's own are drawn");
  assert.ok(draw(at(AFTER, 0, 5), { days: [DAY, NEXT, AFTER] }).some((g) => g.id.endsWith(":" + AFTER)), "today's are drawn");
  assert.equal(draw(at(NEXT, 12), { days: [BEFORE, DAY, NEXT] }).filter((g) => g.id.endsWith(":" + BEFORE)).length, 0, "two days back never draws");
  assert.ok(draw(at(DAY, 23, 55)).some((g) => g.id.endsWith(":" + NEXT)), "tomorrow's are drawn");
});

test("ct5: yesterday's Commute shows from the plan, asks Google for nothing", () => {
  const trip = (leg) => (leg.kind === "to" ? 45 : 20);
  const next = draw(at(NEXT, 0, 5), { tripMin: trip }).filter((g) => g.kind === "commute" && g.id.includes(DAY));
  assert.equal(next.length, 2, "Commute to and home on yesterday's column");
  const bare = K.commuteSuggestions({ day: DAY, events: [plan], remembered: [], home: HOME, tz: TZ, now: at(NEXT, 0, 5), tripMin: trip });
  assert.equal(bare.length, 2);
  assert.equal(K.commuteSuggestions({ day: DAY, events: [plan], remembered: [], home: HOME, tz: TZ, now: at(AFTER, 0, 5), tripMin: trip }).length, 0, "two days on: none");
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

test("ct5: a trip older than yesterday is never asked, even with its arrive-by time still ahead (yesterday's is, ct6)", () => {
  const leg = { kind: "home", from: { address: "A" }, to: { address: "B" }, mode: "drive", at: at(DAY, 23, 50) };   // arrive-by 00:20 the next day
  const ask = (now) => K.legsToAsk({ legs: [leg], now, tz: TZ, saved: {}, busy: new Set(), failed: {}, max: 5 });
  assert.equal(ask(at(DAY, 23, 40)).length, 1, "same day: asked");
  assert.equal(ask(at(NEXT, 0, 5)).length, 1, "yesterday's suggestion still shows through today (ct5), so its real trip is asked (ct6)");
  assert.equal(ask(at(AFTER, 0, 5)).length, 0, "two days on it is gone: not asked");
});
