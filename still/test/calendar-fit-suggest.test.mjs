// node --test still/test/calendar-fit-suggest.test.mjs
// Junyan, 2026-11-30 (cal4, cal5: "4 yes 5 merge and deploy"; PR B waits for his own merge answer, cal6):
//  - "if you click on the page it proposes a new event that overlaps the existing event. it should shrink to fit into what's there"
//  - "super veggie should be porposed for 10:30 - 11:30am (that's our usual time) domestic after that nutty pudding is 3:00 - 3:30pm.
//     If it's not available then just choose the closest time to it"
//  - "Commute should change to drive when drive is clicked (and transit when transit selected). Also you should select the appropriate
//     one.. so don't ask me to walk when it's far away."
// Fixed instants only: no test reads the real clock.
import test from "node:test";
import assert from "node:assert/strict";
import "../calendar-core.js";
import "../calendar-commute.js";
const C = globalThis.CalCore, K = globalThis.CalCommute;
const TO = "America/Toronto", FRI = "2026-11-27";
const at = (day, h, m = 0) => C.instant(day, h * 60 + m, TO);
const ev = (title, h1, m1, h2, m2) => ({ title, s: at(FRI, h1, m1), e: at(FRI, h2, m2) });
const hm = (ms) => { const w = C.wall(ms, TO), h = Math.floor(w.min / 60), m = w.min % 60; return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };
const span = (b) => b && [hm(b.s), hm(b.e)];
const by = (list) => Object.fromEntries(list.map((b) => [b.key, b]));

/* ---- a new event from a click shrinks to fit (minutes from midnight) ---- */
test("a click in a clear spot makes the usual hour", () => {
  assert.deepEqual(C.fitNewEvent(9 * 60 + 30, []), { s: 570, e: 630 });
});
test("it ends where the next block starts, and the next block can be a dashed suggestion (the caller passes both)", () => {
  assert.deepEqual(C.fitNewEvent(21 * 60 + 30, [{ s: 22 * 60, e: 23 * 60 }]), { s: 1290, e: 1320 }, "9:30 pm into Wind Down at 10 pm: 30 minutes");
});
test("it never starts inside a block: the start moves to that block's end", () => {
  assert.deepEqual(C.fitNewEvent(9 * 60 + 30, [{ s: 9 * 60, e: 9 * 60 + 40 }]), { s: 580, e: 640 });
  assert.deepEqual(C.fitNewEvent(9 * 60, [{ s: 9 * 60, e: 10 * 60 }, { s: 10 * 60, e: 10 * 60 + 15 }, { s: 11 * 60, e: 12 * 60 }]), { s: 615, e: 660 }, "chained blocks, then 45 minutes to the next");
});
test("under 15 minutes of room: no event (null), so the page can say so", () => {
  assert.equal(C.fitNewEvent(9 * 60 + 30, [{ s: 9 * 60, e: 9 * 60 + 40 }, { s: 9 * 60 + 50, e: 11 * 60 }]), null);
  assert.deepEqual(C.fitNewEvent(9 * 60 + 30, [{ s: 9 * 60 + 45, e: 11 * 60 }]), { s: 570, e: 585 }, "exactly 15 minutes is allowed");
  assert.equal(C.fitNewEvent(24 * 60, []), null, "no start at or after midnight");
});

/* ---- suggestion times ---- */
test("a clear day: Super Veggie 10:30 to 11:30 am, Domestic right after it, Nutty Pudding 3:00 to 3:30 pm", () => {
  const m = by(C.mealBlocks(FRI, [], TO)), r = by(C.routineBlocks(FRI, [], TO));
  assert.deepEqual(span(m.veggie), ["10:30 am", "11:30 am"]);
  assert.deepEqual(span(r.domestic), ["11:30 am", "12:30 pm"]);
  assert.deepEqual(span(m.pudding), ["3:00 pm", "3:30 pm"]);
});
test("a taken slot: the closest free time", () => {
  assert.deepEqual(span(by(C.mealBlocks(FRI, [ev("Call", 10, 0, 12, 0)], TO)).veggie), ["9:00 am", "10:00 am"], "9:00 is 90 min before 10:30, 12:00 is 90 min after: the free hour 9 to 10 starts 90 min early, 12 to 1 starts 90 late; earlier wins the tie");
});
test("Super Veggie never overlaps a plan and keeps to the closest free hour", () => {
  assert.deepEqual(span(by(C.mealBlocks(FRI, [ev("Class", 10, 30, 11, 0)], TO)).veggie), ["11:00 am", "12:00 pm"], "10:30 is taken: 11:00 (30 min later) beats 9:30 (60 min earlier)");
  assert.deepEqual(span(by(C.mealBlocks(FRI, [ev("Pudding spot", 15, 0, 15, 30)], TO)).pudding), ["2:30 pm", "3:00 pm"], "3:00 is taken: 2:30 (earlier) beats 3:30 on a tie");
});
test("Domestic takes the free hour closest to 11:30 am (not Super Veggie's own hour, 10:30 to 11:30, 2026-12-01)", () => {
  assert.deepEqual(span(by(C.routineBlocks(FRI, [ev("Lunch", 11, 30, 13, 0)], TO)).domestic), ["1:00 pm", "2:00 pm"]);
});

/* ---- commute: the default way follows the distance ---- */
const HOME = { id: "home1", name: "Home", category: "home", address: "100 Queen St W, Toronto", lat: 43.6535, lng: -79.3839 };
const row = (address, lat, lng, title) => ({ id: "r" + address, category: "commute-for", list: title.toLowerCase(), address, name: title, lat, lng });
const cev = (id, title, loc) => ({ id, calId: "joint", title, s: Date.parse("2026-11-26T15:00:00Z"), e: Date.parse("2026-11-26T16:00:00Z"), allDay: false, k: C.kindOf({ title }), location: loc });
const sugg = (loc, lat, lng) => K.commuteSuggestions({ day: "2026-11-26", events: [cev("e1", "Rehearsal", loc)], remembered: [{ id: "loc1", category: "loc", address: loc, name: loc, lat, lng, list: loc.toLowerCase() }], home: HOME, tz: TO, now: Date.parse("2026-11-26T12:00:00Z") }).find((x) => x.why !== "Home");
test("a short trip (walk of 20 minutes or less) is proposed as a walk: title Commute, mode walk", () => {
  const s = sugg("1 Near St, Toronto", 43.6580, -79.3830);   // about 0.5 km
  assert.deepEqual([s.title, s.mode], ["Commute", "commute"]);
});
test("a far trip is never a walk: it is a drive or transit, titled to match", () => {
  const s = sugg("2 Far Rd, Scarborough", 43.7731, -79.2577);   // about 17 km
  assert.ok(["drive", "transit"].includes(s.mode), s.mode);
  assert.equal(s.title, s.mode === "drive" ? "Drive" : "Transit");
  assert.equal(C.kindOf({ title: s.title }), "commute");
  assert.equal(C.modeOf({ title: s.title }), s.mode);
});
test("no coordinates for the trip: the rule does not pick, main's behaviour (title Commute, no mode written)", () => {
  const s = K.commuteSuggestions({ day: "2026-11-26", events: [cev("e1", "Rehearsal", "9 Nowhere Ln")], remembered: [], home: HOME, tz: TO, now: Date.parse("2026-11-26T12:00:00Z") }).find((x) => x.why !== "Home");
  assert.equal(s.title, "Commute");
  assert.equal("mode" in s, false, "no mode key: Accept writes none");
});
test("a trip outside Toronto: the rule does not pick (Hamilton is far, but no Drive or Transit is proposed)", () => {
  const s = sugg("1 James St N, Hamilton", 43.2557, -79.8711);   // about 60 km from Home, destination outside the Toronto box
  assert.equal(s.title, "Commute");
  assert.equal("mode" in s, false);
});
test("a trip from outside Toronto to a Toronto place: the rule does not pick either (both ends must be in Toronto)", () => {
  const away = { ...HOME, address: "1 Away St, Hamilton", lat: 43.2557, lng: -79.8711 };
  const s = K.commuteSuggestions({ day: "2026-11-26", events: [cev("e1", "Rehearsal", "1 Near St, Toronto")], remembered: [{ id: "loc1", category: "loc", address: "1 Near St, Toronto", name: "1 Near St, Toronto", lat: 43.6580, lng: -79.3830, list: "1 near st, toronto" }], home: away, tz: TO, now: Date.parse("2026-11-26T12:00:00Z") }).find((x) => x.why !== "Home");
  assert.equal(s.title, "Commute");
  assert.equal("mode" in s, false);
});
test("the Toronto box: downtown and Scarborough are in; Mississauga, Hamilton, Montreal and a missing point are out", () => {
  assert.equal(K.inToronto({ lat: 43.6535, lng: -79.3839 }), true);
  assert.equal(K.inToronto({ lat: 43.7731, lng: -79.2577 }), true);
  assert.equal(K.inToronto({ lat: 43.5890, lng: -79.6441 }), false);
  assert.equal(K.inToronto({ lat: 43.2557, lng: -79.8711 }), false);
  assert.equal(K.inToronto({ lat: 45.5017, lng: -73.5673 }), false);
  assert.equal(K.inToronto(null), false);
  assert.equal(K.inToronto({ lat: 43.65 }), false);
});
test("pickMode: a pick renames a generic block, and leaves a title he wrote alone", () => {
  assert.deepEqual(K.pickMode("Commute", "drive"), { mode: "drive", title: "Drive" });
  assert.deepEqual(K.pickMode("Drive", "transit"), { mode: "transit", title: "Transit" });
  assert.deepEqual(K.pickMode("Transit", "commute"), { mode: "commute", title: "Commute" });
  assert.deepEqual(K.pickMode("Drive Caney to school", "transit"), { mode: "transit" });
});

test("a click near midnight never runs the event past midnight", () => {
  assert.deepEqual(C.fitNewEvent(23 * 60 + 30, []), { s: 1410, e: 1440 });
});
