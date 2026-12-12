// node --test still/test/commute-full-length.test.mjs
// ct19 (Junyan, 2026-12-12: "the drive is 24 min for example after lula lounge but it's only showing a 15 minute window"): the panel of a suggested
// Commute got Google's minutes, but the block stayed the old 30 minute block squeezed into the 15 minute gap. Cause: when no way is picked for the trip
// (no coordinates for the place, so the rule picks none: leg.auto, way "commute"), the panel saves drive and transit but no walk (too far), and
// cmGhostTrips redrew the day only when the walk's minutes changed, so the block never got the drive's length. ct2: a trip longer than the gap keeps
// its full length. ct20, ct21 ("+25%, round up to 5 (Recommended)"): the block is Google's minutes x 1.25, rounded up to the next 5 minutes.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import "../calendar-core.js";
import "../calendar-commute.js";
const C = globalThis.CalCore, K = globalThis.CalCommute;
const TZ = "America/Toronto", DAY = "2026-12-13";
const at = (h, m = 0) => C.instant(DAY, h * 60 + m, TZ);
const HOME = { id: "home1", name: "Home", category: "home", address: "100 Queen St W, Toronto", lat: 43.6535, lng: -79.3839 };
const LULA = { id: "l", calId: "own", title: "Meet @ Lula Lounge", s: at(18), e: at(19), allDay: false, k: "other", location: "1585 Dundas St W, Toronto" };
const DINNER = { id: "d", calId: "own", title: "Dinner", s: at(19, 15), e: at(20), allDay: false, k: "other", location: "" };
const STRETCH = { id: "st", calId: "own", title: "Stretch", s: at(17, 30), e: at(17, 45), allDay: false, k: "other", location: "" };
const EVENTS = [STRETCH, LULA, DINNER];
const sugg = (tripMin) => K.commuteSuggestions({ day: DAY, events: EVENTS, remembered: [], home: HOME, tz: TZ, now: at(9), tripMin });
const len = (g) => (g.e - g.s) / 60000;

test("ct21: Google's minutes x 1.25, rounded up to the next 5 (24 -> 30, 40 -> 50, 8 -> 10), at most 180", () => {
  assert.equal(K.padTrip(24), 30);
  assert.equal(K.padTrip(40), 50);
  assert.equal(K.padTrip(8), 10);
  assert.equal(K.padTrip(20), 25);
  assert.equal(K.padTrip(16), 20);
  assert.equal(K.padTrip(150), 180, "the 3 hour cap comes after the padding");
});

test("ct19, ct2: a 24 minute drive in a 15 minute gap before the event draws its full padded 30 minutes, ending at the event start", () => {
  const g = sugg((leg) => (leg.mode === "drive" ? 24 : null)).find((x) => x.why === "To Meet @ Lula Lounge");
  assert.equal(g.mode, "drive");
  assert.equal(len(g), 30);
  assert.equal(g.e, LULA.s);
  assert.equal(g.exact, true);
});

test("ct19, ct2: a 24 minute drive home in a 15 minute gap after the event draws 30 minutes, starting at the event end", () => {
  const g = sugg((leg) => (leg.mode === "drive" ? 24 : null)).find((x) => x.why === "Home");
  assert.equal(len(g), 30);
  assert.equal(g.s, LULA.e);
  assert.equal(g.exact, true);
});

test("ct21: the walk rule (a walk of 20 minutes or less stays a walk) reads Google's own minutes, not the padded ones", () => {
  const g = sugg((leg) => ({ commute: 17, drive: 10, transit: 12 })[leg.mode]).find((x) => x.why === "To Meet @ Lula Lounge");
  assert.equal(g.title, "Commute", "17 minutes on foot is still a walk");
  assert.equal(len(g), 25, "and draws 17 x 1.25 = 21.25, up to 25");
});

test("ct19: the panel's trip for a suggestion is the block: padded minutes, Leave by the block start, Arrive the block end, Google's minutes beside", () => {
  const tm = (leg) => (leg.mode === "drive" ? 24 : null);
  for (const g of sugg(tm)) {
    const t = K.suggTrip({ leg: g.leg, mode: g.mode, tripMin: tm });
    assert.equal(t.minutes, len(g), g.why + ": the panel minutes equal the block length");
    assert.equal(t.raw, 24);
    assert.equal(t.leave, g.s);
    assert.equal(t.arrive, g.e);
  }
  assert.equal(K.suggTrip({ leg: sugg(() => null)[0].leg, mode: "drive", tripMin: () => null }), null, "no saved minutes: no trip from the saved answers");
});

/* The page itself: the panel's answer must redraw the block even when the way the block is on (the walk of an auto leg) got no minutes. */
const html = fs.readFileSync(new URL("../calendar.html", import.meta.url), "utf8");
const slice = (a, b) => html.slice(html.indexOf(a), html.indexOf(b));
const src = slice('const CMTRIP = "cal-commute-trip";', "function cmTripAsk()") + slice("function cmGhostTrips(", "/** The way for the chip the block is set to");
test("ct19: the panel's answer for a suggestion with no way picked redraws the day, and the block is then the full drive", () => {
  const mem = {}, store = { get: (k) => mem[k] || null, set: (k, v) => { mem[k] = v; } }, rendered = [];
  const S = { page: "cal", tz: TZ };
  const cmGet = (k) => { try { return JSON.parse(store.get(k) || "{}"); } catch { return {}; } };
  const page = new Function("S", "CM", "C", "CalCommute", "store", "cmGet", "render", src + "\nreturn { cmGhostTrips, cmTripMin };")(S, { tripSaved: null }, C, K, store, cmGet, () => rendered.push(1));
  const before = sugg(page.cmTripMin).find((x) => x.why === "To Meet @ Lula Lounge");
  assert.equal(len(before), 15, "no answer yet: the old block squeezed into the gap");
  assert.equal(before.leg.auto, true, "no coordinates for Lula Lounge: no way picked");
  page.cmGhostTrips({ ghost: true, leg: before.leg }, { state: "ok", ways: { walk: { minutes: 95, tooFar: true }, transit: { minutes: 34 }, drive: { minutes: 24 } } });
  assert.equal(rendered.length, 1, "the day is drawn again");
  const after = sugg(page.cmTripMin).find((x) => x.why === "To Meet @ Lula Lounge");
  assert.equal(after.mode, "drive");
  assert.equal(len(after), 30);
});

test("ct19: an answer the panel got for another From or To is never saved under the block's trip", () => {
  const mem = {}, store = { get: (k) => mem[k] || null, set: (k, v) => { mem[k] = v; } }, rendered = [];
  const cmGet = (k) => { try { return JSON.parse(store.get(k) || "{}"); } catch { return {}; } };
  const page = new Function("S", "CM", "C", "CalCommute", "store", "cmGet", "render", src + "\nreturn { cmGhostTrips, cmTripMin };")({ page: "cal", tz: TZ }, { tripSaved: null }, C, K, store, cmGet, () => rendered.push(1));
  const g = sugg(page.cmTripMin).find((x) => x.why === "To Meet @ Lula Lounge"), res = { state: "ok", ways: { transit: { minutes: 34 }, drive: { minutes: 24 } } };
  page.cmGhostTrips({ ghost: true, leg: g.leg }, res, { from: { address: "527 Bloor St W, Toronto" }, t: { address: "100 Queen St W, Toronto" } });
  assert.equal(rendered.length, 0); assert.equal(len(sugg(page.cmTripMin).find((x) => x.why === "To Meet @ Lula Lounge")), 15, "still the old block");
  page.cmGhostTrips({ ghost: true, leg: g.leg }, res, { from: { address: " 100 queen st w, toronto" }, t: { address: "1585 Dundas St W, Toronto" } });
  assert.equal(rendered.length, 1); assert.equal(len(sugg(page.cmTripMin).find((x) => x.why === "To Meet @ Lula Lounge")), 30);
});
