// node --test still/test/calendar-check-in.test.mjs
// ct14, ct15, ct17 (Junyan, 2026-12-12): a "check in" is a travel thing only when a hotel stay or a flight shown on the calendar backs it,
// and then the block says which kind. Dates are fixed; nothing reads the real clock.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import "../calendar-core.js";
const C = globalThis.CalCore;
const TO = "America/Toronto";
const at = (day, h, m = 0) => C.instant(day, h * 60 + m, TO);
const E = (id, day, h1, h2, title, x = {}) => ({ id, calId: "joint", title, allDay: false, s: at(day, h1), e: at(day, h2), ...x });
const A = (id, start, end, title, x = {}) => ({ id, calId: "joint", title, allDay: true, start, end, ...x });

test("a check-in on a day with no hotel and no flight shown is not travel and keeps its own name", () => {
  const ci = E("c", "2026-12-18", 11, 12, "Check-in");
  const day = [E("d", "2026-12-18", 9, 10, "Drive"), ci, A("r", "2026-12-18", "2026-12-19", "Pay rent")];
  assert.deepEqual(C.checkInOf(ci, day, TO), { k: "other", label: "" });
  assert.deepEqual(C.checkInOf(E("w", "2026-12-18", 11, 12, "Weekly check-in", { calId: "staff" }), day, TO, "Staff Scheduling"), { k: "studio", label: "" }, "what is left of the title, and the calendar, pick the type");
});

test("a check-in on the first day of a Stay at X bar is a hotel check-in and says so (ct17)", () => {
  const ci = E("c", "2026-12-15", 17, 18, "Check-in"), stay = A("s", "2026-12-15", "2026-12-18", "Stay at FICTION");
  assert.deepEqual(C.checkInOf(ci, [stay, ci], TO), { k: "travel", label: "Hotel check-in: FICTION" });
  const spaced = E("c2", "2026-12-15", 17, 18, "Check in");
  assert.deepEqual(C.checkInOf(spaced, [stay, spaced], TO), { k: "travel", label: "Hotel check-in: FICTION" }, "written with a space");
  const hotel = A("h", "2026-12-15", "2026-12-17", "ibis Styles Hotel");
  assert.equal(C.checkInOf(ci, [hotel, ci], TO).label, "Hotel check-in: ibis Styles Hotel");
});

test("a stay only backs the check-in on its first day and the check-out on its last", () => {
  const stay = A("s", "2026-12-15", "2026-12-18", "Stay at FICTION");
  const mid = E("m", "2026-12-16", 10, 11, "Check-in");
  assert.deepEqual(C.checkInOf(mid, [stay, mid], TO), { k: "other", label: "" }, "the middle of a stay is not a hotel check-in");
  const out = E("o", "2026-12-18", 11, 12, "Check-out");
  assert.deepEqual(C.checkInOf(out, [stay, out], TO), { k: "travel", label: "Hotel check-out: FICTION" }, "the morning after the last night");
  const early = E("o2", "2026-12-15", 11, 12, "Check-out");
  assert.deepEqual(C.checkInOf(early, [stay, early], TO), { k: "other", label: "" });
});

test("a check-in on a day with a flight shown is a flight check-in and names the flight", () => {
  const ci = E("c", "2026-12-20", 6, 7, "Check-in");
  assert.deepEqual(C.checkInOf(ci, [ci, E("f", "2026-12-20", 9, 12, "Flight AC123 to Montreal")], TO), { k: "travel", label: "Flight check-in: AC123" });
  assert.deepEqual(C.checkInOf(ci, [ci, E("f", "2026-12-20", 9, 12, "Flight to Madrid")], TO), { k: "travel", label: "Flight check-in: Madrid" });
  assert.deepEqual(C.checkInOf(ci, [ci, E("f", "2026-12-21", 9, 12, "Flight to Madrid")], TO), { k: "other", label: "" }, "a flight on another day does not count");
  const both = [ci, E("f", "2026-12-20", 9, 12, "Flight to Madrid"), A("s", "2026-12-20", "2026-12-22", "Stay at Hostal Sol")];
  assert.equal(C.checkInOf(ci, both, TO).label, "Hotel check-in: Hostal Sol", "a stay that starts that day wins over a flight");
});

test("what is left alone: a type set by hand, a title that names its own kind, other titles, suggestions as backers", () => {
  const stay = A("s", "2026-12-15", "2026-12-18", "Stay at FICTION");
  assert.equal(C.checkInOf(E("c", "2026-12-18", 11, 12, "Check-in", { kind: "travel" }), [], TO), null, "a hand-set type wins");
  assert.equal(C.checkInOf(E("c", "2026-12-15", 17, 18, "Check-in", { kind: "social" }), [stay], TO), null, "a hand-set type wins when backed too");
  assert.equal(C.checkInOf(E("h", "2026-12-18", 11, 12, "Hotel check-in"), [], TO), null, "it already says hotel");
  assert.equal(C.checkInOf(E("z", "2026-12-18", 11, 12, "Zouk Training"), [stay], TO), null);
  const ela = E("e", "2026-12-15", 17, 18, "Check in with Ela");
  assert.deepEqual(C.checkInOf(ela, [stay, ela], TO), { k: "other", label: "" }, "a check in with a person is never a hotel check-in");
  const ci = E("c", "2026-12-15", 17, 18, "Check-in");
  assert.deepEqual(C.checkInOf(ci, [{ ...stay, ghost: true }, ci], TO), { k: "other", label: "" }, "a suggestion not yet accepted is not shown as a stay");
  assert.deepEqual(C.checkInOf(ci, [ci, E("c2", "2026-12-15", 9, 10, "Hotel check-in")], TO), { k: "other", label: "" }, "another check-in is not a hotel or a flight");
});

test("review fixes: a title another type already claims, a flight day check-out, loose stay words", () => {
  const stay = A("s", "2026-12-15", "2026-12-18", "Stay at FICTION");
  assert.equal(C.checkInOf(E("t", "2026-12-15", 10, 11, "Team check-in"), [stay], TO), null, "Team check-in is Studio by its own rule, stay or no stay");
  assert.equal(C.checkInOf(E("z", "2026-12-15", 10, 11, "Zouk festival check-in"), [], TO), null, "Dance by its own rule");
  const out = E("o", "2026-12-20", 8, 9, "Check-out");
  assert.deepEqual(C.checkInOf(out, [out, E("f", "2026-12-20", 12, 15, "Flight to Madrid")], TO), { k: "other", label: "" }, "no hotel shown: a flight does not back a check-out");
  const ci = E("c", "2026-12-20", 17, 18, "Check-in");
  assert.deepEqual(C.checkInOf(ci, [ci, A("h", "2026-12-20", "2026-12-21", "Stay at home")], TO), { k: "other", label: "" }, "a day at home is not a hotel");
  assert.deepEqual(C.checkInOf(ci, [ci, E("d", "2026-12-20", 19, 20, "Dinner at hotel restaurant")], TO), { k: "other", label: "" }, "a hotel is the all-day bar, not a timed plan that names one");
  for (const t of ["Stay in touch with Sam", "Dinner at the inn", "Lodge meeting"]) assert.deepEqual(C.checkInOf(ci, [ci, E("x", "2026-12-20", 9, 10, t)], TO), { k: "other", label: "" }, t);
  assert.equal(C.isCheckIn("Check in"), true); assert.equal(C.isCheckIn("Hotel check-out"), true); assert.equal(C.isCheckIn("Checking the mail"), false);
});

test("the page shows the label wherever it shows the block's name, and suggestions and new events follow the rule too", () => {
  const html = fs.readFileSync(new URL("../calendar.html", import.meta.url), "utf8");
  const bare = html.split("\n").filter((l) => /esc\((e|b\.ev)\.title\)|"in " \+ cur\.title|"free until " \+ next\.title/.test(l) && !/const kicon/.test(l));
  assert.deepEqual(bare.map((l) => l.trim().slice(0, 80)), [], "no draw of a block's name skips the label");
  assert.match(html, /\.map\(checkInMark\)\s*\.concat\(S\.autoG\)/, "a suggestion follows the rule, type and label");
  assert.match(html, /isDisplayOnly\(e, calOf\(e\.calId\)\) \? null : checkInMark\(norm\(e\)\)/, "the event a tap opens follows the rule too, so its sheet agrees with the grid");
});

test("the day grid uses the rule: the type comes from checkInOf and the block shows its label", () => {
  const html = fs.readFileSync(new URL("../calendar.html", import.meta.url), "utf8");
  assert.match(html, /C\.checkInOf\(/, "the page asks the rule");
  assert.match(html, /<span class="t">\$\{esc\(shownOf\(e\)\)\}<\/span>/, "the block shows the label when there is one");
});

test("the sample has a check-in with no stay shown, beside the one on the first day of Stay at FICTION", () => {
  const dev = fs.readFileSync(new URL("./e2e/calendar-dev.mjs", import.meta.url), "utf8");
  assert.match(dev, /A\(3, 3, "Stay at FICTION"\)[^\n]*E\(3, 17, 0, 17, 30, "Check-in"\)/);
  assert.match(dev, /E\(6, 11, 0, 11, 30, "Check-in"\)/);
});
