// node --test still/test/calendar-now-hers.test.mjs
// Junyan, 2026-11-28, about Caney's "Prep focaccia" block: "I'm working while she's doing this", and wf2 "Should her events stop
// counting as what you are doing right now?": "2 yes". So an event on the Caney calendar is never his "Right now": not the Now
// panel's ring and "N min left in ...", not the rail's live dot. His "Up next" is his own event too. Her events still draw on the
// grid and still list (hollow) wherever events are listed. The rule is CalCore.pickNow, found by calendar name like isHers/isCaneyCal.
// 2026-11-29 (li10): the Now tab lost its "Then" and "Rest of today" lists, so the last-but-one test reads the grid and the row
// builder instead of the list.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import "../calendar-core.js";
const C = globalThis.CalCore;
const html = fs.readFileSync(fileURLToPath(new URL("../calendar.html", import.meta.url)), "utf8");

const cals = { joint: { name: "Joint Plans" }, caney: { name: "Caney" }, staff: { name: "Staff Scheduling" } };
const calOf = (id) => cals[id] || {};
const at = (h, m = 0) => Date.UTC(2026, 10, 28, h, m);   // a plain clock on Sat Nov 28; pickNow compares instants, so no time zone matters here
const ev = (title, calId, s, e, extra = {}) => ({ title, calId, s: at(...s), e: at(...e), allDay: false, ...extra });
const mine = [ev("Close Scotia account", "joint", [12], [12, 30]), ev("Packing & Errands", "joint", [13], [15]), ev("Prep focaccia", "caney", [15, 30], [16, 30]), ev("Dinner", "joint", [18], [19])];

test("a Caney event covering now is not what he is doing: no current event, and his next is his own", () => {
  const p = C.pickNow(mine, at(15, 45), calOf);
  assert.equal(p.cur, undefined, "Prep focaccia must not be 'Right now'");
  assert.equal(p.next.title, "Dinner");
});

test("one of his own events covering now still is", () => {
  const p = C.pickNow(mine, at(12, 10), calOf);
  assert.equal(p.cur.title, "Close Scotia account");
  assert.equal(p.next.title, "Packing & Errands");
});

test("his event running at the same time as hers wins: hers is skipped, his is current", () => {
  const both = [ev("Prep focaccia", "caney", [15, 30], [16, 30]), ev("Work block", "joint", [15], [17])];
  assert.equal(C.pickNow(both, at(15, 45), calOf).cur.title, "Work block");
});

test("a Caney event starting soon is not his next either (he is free until his own)", () => {
  const p = C.pickNow(mine, at(15, 5), calOf);
  assert.equal(p.cur, undefined);
  assert.equal(p.next.title, "Dinner");
});

test("an all-day Caney event is hers too (oc2, 2026-11-29); a Suggested ghost and the staff rail are left to their own rules", () => {
  const allDay = { title: "Caney away", calId: "caney", allDay: true, s: at(0), e: at(24) };
  assert.equal(C.pickNow([allDay], at(12), calOf).cur, undefined, "hers by CalCore.isHers, so never his Right now (the page filters all-day out before this anyway)");
  const ghost = { title: "Run", calId: "caney", ghost: true, s: at(12), e: at(13), allDay: false };
  assert.equal(C.pickNow([ghost], at(12, 30), calOf).cur, ghost);
});

test("nothing on: both empty", () => {
  assert.deepEqual(C.pickNow([], at(12), calOf), { cur: undefined, next: undefined });
});

test("the page's Now panel and the rail's live dot both use pickNow, not their own find over everything", () => {
  const pNow = html.slice(html.indexOf("function pNow()"), html.indexOf("function timesPaint()"));
  assert.match(pNow, /C\.pickNow\(/);
  assert.doesNotMatch(pNow, /mine\.find\(\(e\) => e\.s <= now/, "the old 'first event covering now' line is gone");
  const cur = html.slice(html.indexOf("function curEvent()"), html.indexOf("function renderRail()"));
  assert.match(cur, /C\.pickNow\(/);
});

test("her events are still drawn and listed (hollow), so the change is only about right now", () => {
  const pNow = html.slice(html.indexOf("function pNow()"), html.indexOf("function timesPaint()"));
  assert.match(pNow, /const mine = eventsFor\(t, C\.addDays\(t, 7\)\)\.filter\(\(e\) => !e\.allDay && !isStaff\(e\)\)/, "the Now card starts from the full list, hers included: only pickNow sets hers aside");
  assert.match(html, /her = C\.isHers\(e, cal\)/, "the grid still draws her blocks, marked as hers");
  assert.match(html, /const rowHTML = \(e, withDay\) => `<button class="row k-\$\{e\.k\}\$\{C\.isHers\(e, calOf\(e\.calId\)\) \? " her" : ""\}"/, "and a listed row of hers is still hollow");
});

test("curEvent has exactly one caller, the rail (it feeds no commute suggestion, quest or readout)", () => {
  const uses = [...html.matchAll(/curEvent\(\)/g)].length;
  assert.equal(uses, 2, "the definition and renderRail");
});
