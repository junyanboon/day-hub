// node --test still/test/calendar-routines.test.mjs  (calendar routines slice 01: the Wind Down checklist on the block, Junyan 2026-12-02)
// "can it be inside the calendar when i click on the actual block?"; "I also want the end of day deathbed question to be on the block (move it over)".
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import "../calendar-core.js";
const C = globalThis.CalCore;
const TO = "America/Toronto";
const J = (x) => JSON.parse(JSON.stringify(x));

// the real state merge, as the server runs it (still-api/src/quest-merge.js is the same file)
const mctx = {}; mctx.globalThis = mctx;
vm.runInNewContext(fs.readFileSync(fileURLToPath(new URL("../quest-merge.js", import.meta.url)), "utf8"), mctx);
const M = mctx.QuestMerge;

test("the Wind Down list: the spec's eight rows, exact wording, in order", () => {
  assert.deepEqual(J(C.WIND_DOWN.map((r) => r.t)), [
    "Shower before sleep",
    "Dr Ellie PM",
    "Light the oil lamp",
    "Remind yourself you are mortal",
    "Sit as if on your deathbed",
    "Lay out what you need for Bhuta Shuddhi and the Guru Pooja chant",
    "Quiet until bed: reading or stretching, no screens",
    "Fall asleep in awareness",
  ]);
  // every row has its own stable id (ticks are kept by id, so a reorder on the Yoga page later keeps them)
  const ids = C.WIND_DOWN.map((r) => r.id);
  assert.equal(new Set(ids).size, 8);
  assert.ok(ids.every((x) => /^[a-z]+$/.test(x)));
  // only row 5 opens the deathbed sitting
  assert.deepEqual(J(C.WIND_DOWN.filter((r) => r.bed).map((r) => r.t)), ["Sit as if on your deathbed"]);
  // no prana, no points (wd3)
  assert.ok(!JSON.stringify(C.WIND_DOWN).match(/prana|xp|points/i));
});

test("which block gets the list: Wind Down by its title, never Sleep (Sleep is the same kind)", () => {
  for (const t of ["Wind Down", "Wind down", "Wind-down", "Winddown", "Bedtime"]) assert.equal(C.routineOf(t), "wind", t);
  for (const t of ["Sleep", "Morning Routine", "Morning Yoga", "Dinner", "", null, undefined]) assert.equal(C.routineOf(t), null, String(t));
});

test("a block's night: the day it starts, and a start after midnight still belongs to the night before (Day Quest's game day)", () => {
  assert.equal(C.nightOf(Date.parse("2026-12-03T02:45:00Z"), TO), "2026-12-02");   // 9:45 pm Toronto
  assert.equal(C.nightOf(Date.parse("2026-12-03T05:30:00Z"), TO), "2026-12-02");   // 12:30 am Toronto, the next day
  assert.equal(C.nightOf(Date.parse("2026-12-03T09:30:00Z"), TO), "2026-12-03");   // 4:30 am: a new day
});

test("ticks: on and off, kept per night, a new night starts empty", () => {
  let all = {};
  all = C.tickRoutine(all, "2026-12-02", "wind", "shower", true);
  all = C.tickRoutine(all, "2026-12-02", "wind", "lamp", true);
  assert.deepEqual(J(C.routineTicks(all, "2026-12-02", "wind")), { shower: true, lamp: true });
  all = C.tickRoutine(all, "2026-12-02", "wind", "shower", false);
  assert.deepEqual(J(C.routineTicks(all, "2026-12-02", "wind")), { lamp: true });
  assert.deepEqual(J(C.routineTicks(all, "2026-12-03", "wind")), {});
  // the input is never changed in place
  const before = J(all); C.tickRoutine(all, "2026-12-02", "wind", "mortal", true); assert.deepEqual(J(all), before);
  // junk in storage reads as empty
  for (const bad of [null, undefined, "x", [], { "2026-12-02": "x" }]) assert.deepEqual(J(C.routineTicks(bad, "2026-12-02", "wind")), {});
});

test("ticks: only the newest 14 nights are kept", () => {
  let all = {};
  for (let d = 1; d <= 20; d++) all = C.tickRoutine(all, `2026-11-${String(d).padStart(2, "0")}`, "wind", "lamp", true);
  const nights = Object.keys(all).sort();
  assert.equal(nights.length, 14);
  assert.equal(nights[0], "2026-11-07");
  assert.equal(nights[13], "2026-11-20");
});

/* The deathbed answer goes where Day Quest kept it: G.night[<night>].bed = {answer, line, at} in the synced state
   (quest.html openNight onBed), so whatever reads it there keeps working. */
const SRV = () => ({ ts: 1000, xp: 420, day: { date: "2026-12-02", log: [{ at: "2026-12-02T12:00:00Z", msg: "x" }], checks: { a: "in" } },
  night: { "2026-12-01": { feel: 3, note: "old" }, "2026-12-02": { feel: 4 } }, days: { "2026-12-01": { xp: 30 } } });
const BED = { answer: "partly", line: "Kinder to Caney" };
const AT = Date.parse("2026-12-03T04:10:00Z");

test("deathbed: the answer and line land on that night, nothing else in the state changes", () => {
  const srv = SRV(), out = C.bedState(srv, "2026-12-02", BED, AT);
  assert.deepEqual(J(out.night["2026-12-02"]), { feel: 4, bed: { answer: "partly", line: "Kinder to Caney", at: new Date(AT).toISOString() } });
  assert.deepEqual(J(out.night["2026-12-01"]), { feel: 3, note: "old" });
  assert.deepEqual(J(out.days), J(srv.days));
  assert.equal(out.xp, 420);
  assert.deepEqual(J(srv), J(SRV()), "the server copy is not changed in place");
  // through the server's merge: the bed is kept, the rest is the server's
  const merged = M.mergeQuest(srv, out);
  assert.deepEqual(J(merged.night["2026-12-02"].bed), J(out.night["2026-12-02"].bed));
  assert.deepEqual(J(merged.days), J(srv.days));
  assert.deepEqual(J(merged.day.checks), J(srv.day.checks));
});

test("deathbed: a server clock ahead of this one still takes the answer (ts moves past the server's)", () => {
  const srv = { ...SRV(), ts: AT + 3_600_000 };
  const out = C.bedState(srv, "2026-12-02", BED, AT);
  assert.ok(out.ts > srv.ts);
  assert.equal(M.mergeQuest(srv, out).night["2026-12-02"].bed.answer, "partly");
});

test("deathbed: the day is marked sat only when Day Quest's day is that night", () => {
  assert.equal(C.bedState(SRV(), "2026-12-02", BED, AT).day.deathbed, new Date(AT).toISOString());
  const other = C.bedState(SRV(), "2026-12-01", BED, AT);
  assert.equal(other.day.deathbed, undefined);
  assert.deepEqual(J(other.day), J(SRV().day));
  // an earlier sitting the same night keeps its time
  const srv = SRV(); srv.day.deathbed = "2026-12-03T03:00:00.000Z";
  assert.equal(C.bedState(srv, "2026-12-02", BED, AT).day.deathbed, "2026-12-03T03:00:00.000Z");
});

test("deathbed: an empty server state still saves (the server needs a number xp)", () => {
  for (const srv of [{}, null, undefined]) {
    const out = C.bedState(srv, "2026-12-02", { answer: "yes" }, AT);
    assert.equal(typeof out.ts, "number"); assert.equal(typeof out.xp, "number");
    assert.equal(out.night["2026-12-02"].bed.answer, "yes");
    assert.equal(out.night["2026-12-02"].bed.line, "");
  }
});

test("deathbed: only the three answers are taken, and the line is kept short", () => {
  assert.throws(() => C.bedState(SRV(), "2026-12-02", { answer: "maybe" }, AT));
  assert.equal(C.bedState(SRV(), "2026-12-02", { answer: "no", line: "  x  " }, AT).night["2026-12-02"].bed.line, "x");
  assert.equal(C.bedState(SRV(), "2026-12-02", { answer: "no", line: "y".repeat(2000) }, AT).night["2026-12-02"].bed.line.length, 500);
});

test("ticks: ticking an older night never drops the tick just made (review fix)", () => {
  let all = {};
  for (let d = 1; d <= 20; d++) all = C.tickRoutine(all, `2026-11-${String(d).padStart(2, "0")}`, "wind", "lamp", true);
  all = C.tickRoutine(all, "2026-10-01", "wind", "shower", true);
  assert.deepEqual(J(C.routineTicks(all, "2026-10-01", "wind")), { shower: true });
  assert.equal(Object.keys(all).length, 14);
});
