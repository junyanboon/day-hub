// node --test still/test/commute-trip-ask-passed.test.mjs
// ct6 (Junyan, 2026-12-11: "it's not needing 30 minutes for me to get there"): a suggested Commute whose arrive-by time has passed (his live look at
// 11:02 pm, Street Dance at 5 pm, Home to 250 Davisville Ave, Drive) must still be sized from the real trip. still-api refuses an arrive-by more than
// an hour old (src/directions.mjs: "arriveBy is outside the days directions cover"), so the page asks for the same weekday and clock time a week on,
// and saves the answer under the real trip. This runs the page's own cmTripAsk (read out of calendar.html) against a fake server that refuses like the real one.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import "../calendar-core.js";
import "../calendar-commute.js";
const C = globalThis.CalCore, K = globalThis.CalCommute;
const TZ = "America/Toronto", DAY = "2026-12-11";
const html = fs.readFileSync(new URL("../calendar.html", import.meta.url), "utf8");
const src = html.slice(html.indexOf('const CMTRIP = "cal-commute-trip";'), html.indexOf("const cmHome = "));
const at = (day, h, m = 0) => C.instant(day, h * 60 + m, TZ);
const HOME = { id: "home1", name: "Home", category: "home", address: "100 Queen St W, Toronto", lat: 43.6535, lng: -79.3839 };
const plan = { id: "sd", calId: "own", title: "Street Dance", s: at(DAY, 17), e: at(DAY, 18), allDay: false, k: "dance", location: "250 Davisville Ave, Toronto" };
const PLACES = [K.rememberLocation({ text: "250 Davisville Ave, Toronto", address: "250 Davisville Ave, Toronto", lat: 43.6985, lng: -79.3873 })];

function run(now, { events = [plan], day = DAY, places = PLACES } = {}) {
  const calls = [], mem = {};
  const store = { get: (k) => mem[k] || null, set: (k, v) => { mem[k] = v; } };
  const sug = K.commuteSuggestions({ day, events, remembered: places, home: HOME, tz: TZ, now, tripMin: () => null })
    .filter((x) => x.leg);
  const S = { page: "cal", n: 1, cur: day, tz: TZ };
  const CM = { tripLegs: sug.map((x) => x.leg), tripBusy: new Set(), tripFailed: {}, tripSaved: null };
  const send = async (url, method, body) => {
    calls.push(body);
    if (Date.parse(body.arriveBy) < now - 3600000) throw new Error("arriveBy is outside the days directions cover");   // the real server answers 400
    return { state: "ok", ways: { drive: { minutes: 8, km: 2.1 }, walk: { minutes: 30 }, transit: { minutes: 20 } } };
  };
  const rendered = [];
  const make = new Function("authed", "S", "CM", "C", "CalCommute", "send", "store", "cmGet", "cmEnd", "render", "Date_now",
    "const Date = class extends globalThis.Date { static now() { return Date_now; } };\n" + src + "\nreturn { cmTripAsk, cmTripMin };");
  const cmGet = (k) => { try { return JSON.parse(store.get(k) || "{}"); } catch { return {}; } };
  const cmEnd = (o) => ({ name: o.name || "", address: o.address || "", lat: o.lat == null ? null : o.lat, lng: o.lng == null ? null : o.lng });
  const page = make(() => true, S, CM, C, K, send, store, cmGet, cmEnd, () => rendered.push(1), now);
  return { page, sug, calls, rendered, redraw: () => K.commuteSuggestions({ day, events, remembered: places, home: HOME, tz: TZ, now, tripMin: page.cmTripMin }) };
}
const settle = () => new Promise((r) => setTimeout(r, 20));

test("ct6: after 5 pm the Street Dance Commute (Drive) is still asked, with an arrive-by the server accepts, and draws the real 8 minutes", async () => {
  const now = at(DAY, 23, 2), r = run(now);
  assert.equal(r.sug[0].leg.mode, "drive", "Home to 250 Davisville is a drive by the page's own rule");
  r.page.cmTripAsk(); await settle();
  assert.equal(r.calls.length, 2, "the passed trip and the trip home after it are each asked once");
  assert.ok(r.calls.every((c) => Date.parse(c.arriveBy) >= now), "no arrive-by sent is in the past");
  const g = r.redraw().find((x) => x.why === "To Street Dance");
  assert.equal(g.e - g.s, 10 * 60000, "the block is the real 8 minutes padded to 10 (ct21), not 30");
  assert.equal(g.e, plan.s, "and still ends when the plan starts");
  r.page.cmTripAsk(); await settle();
  assert.equal(r.calls.length, 2, "saved: never asked again");
});

test("ct6: the passed arrive-by keeps the same weekday and clock time (Toronto), a week on", () => {
  const leg = { kind: "to", at: at(DAY, 17), from: { address: "a" }, to: { address: "b" }, mode: "drive" };
  const now = at(DAY, 23, 2), w = C.wall(K.legArriveBy(leg, now, TZ), TZ);
  assert.deepEqual([w.day, w.min], ["2026-12-18", 17 * 60]);
  assert.equal(K.legArriveBy(leg, at(DAY, 9), TZ), leg.at, "a trip still ahead keeps its own time");
});

test("ct5 with ct6: yesterday's suggestion that stays through today is sized too; older days are not asked", () => {
  const now = at("2026-12-12", 9);
  assert.equal(K.legsToAsk({ legs: [{ kind: "to", at: at(DAY, 17), from: { address: "a" }, to: { address: "b" }, mode: "drive" }], now, tz: TZ, saved: {}, busy: new Set(), failed: {} }).length, 1);
  assert.equal(K.legsToAsk({ legs: [{ kind: "to", at: at("2026-12-10", 17), from: { address: "a" }, to: { address: "b" }, mode: "drive" }], now, tz: TZ, saved: {}, busy: new Set(), failed: {} }).length, 0);
});

// ct8 (Junyan, 2026-12-11 23:11: "Commute for this one is super long but doesn't show the toehr info"): Tue Dec 15, DM RedHot Holiday Showcase at 7 pm, a suggested
// Commute 2 h 14 min long with the walk icon. The place has no coordinates, so the page's rule picked no way (defaultMode null) and the trip was asked as a walk.
// With no way picked, all three ways are asked and the sensible one is used: a walk only when it is 20 minutes or less, else the quicker of drive and transit.
const SHOW = { id: "rh", calId: "own", title: "DM RedHot Holiday Showcase", s: at("2026-12-15", 19), e: at("2026-12-15", 21), allDay: false, k: "dance", location: "Lula Lounge, 1585 Dundas St W, Toronto" };
const ways = (w, d, t) => ({ commute: w, drive: d, transit: t });
const sized = (m, events = [SHOW]) => K.commuteSuggestions({ day: "2026-12-15", events, remembered: [], home: HOME, tz: TZ, now: at("2026-12-11", 23, 11), tripMin: (leg) => m[leg.mode] ?? null }).find((x) => x.why === "To DM RedHot Holiday Showcase");

test("ct8: no way picked and a 134 minute walk: the quicker drive is used, 25 minutes, titled Drive", () => {
  const g = sized(ways(134, 25, 40));
  assert.equal(sized(ways(null, null, null)).leg.auto, true, "before any answer the trip is marked as one with no way picked");
  assert.equal(g.leg.mode, "drive");
  assert.equal(g.mode, "drive"); assert.equal(g.title, "Drive");
  assert.equal(g.e - g.s, 35 * 60000); assert.equal(g.e, SHOW.s);
  assert.equal(sized(ways(134, 50, 40)).mode, "transit", "transit when it is the quicker");
});
test("ct8: a walk of 20 minutes or less stays a walk; nothing known keeps the 30 minute block", () => {
  const g = sized(ways(15, 8, 12)); assert.equal(g.mode, undefined); assert.equal(g.e - g.s, 20 * 60000);
  const none = sized(ways(null, null, null)); assert.equal(none.e - none.s, 30 * 60000);
  assert.equal(sized(ways(134, null, null)).e - sized(ways(134, null, null)).s, 170 * 60000, "only a walk is known: it is all there is");
});
test("ct8: the page asks all three ways for such a trip and the day draws the quicker one", async () => {
  const now = at("2026-12-11", 23, 11), r = run(now, { events: [SHOW], day: "2026-12-15", places: [] });
  assert.equal(r.sug.find((x) => x.why === "To DM RedHot Holiday Showcase").leg.auto, true);
  r.page.cmTripAsk(); await settle();
  const to = r.calls.find((c) => c.to.address.includes("Lula"));
  assert.deepEqual([...to.modes].sort(), ["drive", "transit", "walk"]);
  const g = r.redraw().find((x) => x.why === "To DM RedHot Holiday Showcase");
  assert.equal(g.mode, "drive"); assert.equal(g.e - g.s, 10 * 60000);
  const n = r.calls.length; r.page.cmTripAsk(); await settle(); assert.equal(r.calls.length, n, "saved: not asked again");
});
