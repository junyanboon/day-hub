// node --test still/test/calendar-routines-morning.test.mjs  (calendar routines slice 02: the Morning Routine checklist and its sunrise line,
// plus rt1, Junyan 2026-12-03: "1 yes, let the calendar use the same server storage": the ticks of both lists sync through Day Quest's state)
// "wd4 (morning list too): yes"; "17 maybe make a recommendation on the morning routine to show the sunrise time"; "19, 20 , 21, 22, 23, 24, 33".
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

test("the Morning Routine list: the spec's seven rows, exact wording, in order, no prana", () => {
  assert.deepEqual(J(C.MORNING.map((r) => r.t)), [
    "Wake up with a smile",
    "Rub your hands on waking",
    "Get up on your right side",
    "Drink the copper water",
    "Honey in warm water",
    "Neem and turmeric",
    "Read Sadhguru's daily quote",
  ]);
  const ids = C.MORNING.map((r) => r.id);
  assert.equal(new Set(ids).size, 7);
  assert.ok(ids.every((x) => /^[a-z]+$/.test(x)));
  assert.ok(!C.MORNING.some((r) => r.bed));
  assert.ok(!JSON.stringify(C.MORNING).match(/prana|xp|points/i));
  assert.deepEqual(J(C.ROUTINE_LISTS.morning), J(C.MORNING));
  assert.deepEqual(J(C.ROUTINE_LISTS.wind), J(C.WIND_DOWN));
});

test("which block gets the morning list: Morning Routine by its title (his own or suggested), not Morning Yoga", () => {
  for (const t of ["Morning Routine", "morning routine", "My Morning Routine"]) assert.equal(C.routineOf(t), "morning", t);
  for (const t of ["Morning Yoga", "Morning", "Sleep", "Dinner"]) assert.equal(C.routineOf(t), null, t);
  assert.equal(C.routineOf("Wind Down"), "wind");
});

/* The sunrise line (Junyan: "17 maybe make a recommendation on the morning routine to show the sunrise time"). A recommendation only: the top
   line names that block's day's sunrise from the calendar's own sunrise code; "Starts after sunrise" is added only when the block starts later. */
const at = (iso) => Date.parse(iso);
test("sunrise: the Morning Routine's top line is its own day's sunrise in Toronto (about 7:30 AM in early December)", () => {
  const h = C.routineHead({ title: "Morning Routine", s: at("2026-12-03T13:00:00Z") }, TO);   // 8:00 am Thu Dec 3
  assert.equal(h.title, "Morning Routine");
  assert.match(h.lines[0], /^Sunrise 7:(2\d|3\d) AM$/, h.lines[0]);
  // the same time the calendar's sunrise code gives for that day
  const rise = C.sunTimes("2026-12-03", C.placeOf(TO)).rise, w = C.wall(rise, TO);
  assert.equal(h.lines[0], "Sunrise " + C.clock(w.min));
  // a June block shows June's sunrise (about 5:36 AM), so it is that block's day, not today
  assert.match(C.routineHead({ title: "Morning Routine", s: at("2027-06-21T10:00:00Z") }, TO).lines[0], /^Sunrise 5:(3\d|4\d) AM$/);
});

test("sunrise: 'Starts after sunrise' only when the block starts after the sunrise minute shown", () => {
  const rise = C.sunTimes("2026-12-03", C.placeOf(TO)).rise, riseMin = Math.floor(rise / 60000) * 60000;
  assert.deepEqual(C.routineHead({ title: "Morning Routine", s: at("2026-12-03T13:00:00Z") }, TO).lines.slice(1), ["Starts after sunrise"]);   // 8:00 am
  assert.deepEqual(C.routineHead({ title: "Morning Routine", s: at("2026-12-03T11:30:00Z") }, TO).lines.slice(1), []);   // 6:30 am
  assert.deepEqual(C.routineHead({ title: "Morning Routine", s: riseMin }, TO).lines.slice(1), [], "starting the minute shown is not after");
  assert.deepEqual(C.routineHead({ title: "Morning Routine", s: riseMin + 60000 }, TO).lines.slice(1), ["Starts after sunrise"]);
});

test("sunrise: never moves anything, and Wind Down has no sunrise line", () => {
  const ev = { title: "Morning Routine", s: at("2026-12-03T13:00:00Z"), e: at("2026-12-03T14:00:00Z") }, before = J(ev);
  C.routineHead(ev, TO);
  assert.deepEqual(J(ev), before);
  assert.deepEqual(J(C.routineHead({ title: "Wind Down", s: at("2026-12-03T02:45:00Z") }, TO)), { title: "Wind Down", lines: [] });
  assert.equal(C.routineHead({ title: "Dinner", s: at("2026-12-03T23:00:00Z") }, TO), null);
});

/* rt1 (Junyan, 2026-12-03: "1 yes, let the calendar use the same server storage"): the ticks of both lists live in Day Quest's synced state
   (GET then POST /quest/state, where the deathbed answer already goes), so a tick on the iPhone shows on the computer. One store for both
   lists, per day; every row keeps when it last changed, so two devices merge row by row and the later change wins. */
const T0 = at("2026-12-03T13:05:00Z");
const SRV = () => ({ ts: 5000, xp: 420, day: { date: "2026-12-03", log: [{ at: "2026-12-03T12:00:00Z", msg: "x" }], checks: { a: "in" } },
  night: { "2026-12-02": { feel: 4, bed: { answer: "yes", line: "kept", at: "2026-12-03T04:00:00.000Z" } } }, days: { "2026-12-01": { xp: 30 } } });
/** What the server holds after a device sends this patch (the server's own merge, and its ts rule) */
const post = (srv, body) => { const m = M.mergeQuest(srv, body); if (!M.same(m, body)) m.ts = Math.max(+srv.ts || 0, body.ts) + 1; return m; };
/** One device's sync: read the server, merge its own copy in, send only when the server lacks something (as the page does) */
const sync = (srv, local, now) => { const p = C.tickPatch(srv, local, now); return { srv: p ? post(srv, p.body) : srv, local: p ? p.ticks : C.mergeTicks(local, srv.calTicks) }; };

test("ticks sync: one store holds both lists per day; a tick on one device shows on the other after its read", () => {
  let phone = C.tickRoutine({}, "2026-12-03", "morning", "smile", true, T0);
  phone = C.tickRoutine(phone, "2026-12-02", "wind", "lamp", true, T0);
  let srv = SRV();
  ({ srv, local: phone } = sync(srv, phone, T0 + 1000));
  // the computer had nothing; its read brings both ticks
  const mac = sync(srv, {}, T0 + 2000).local;
  assert.deepEqual(J(C.routineTicks(mac, "2026-12-03", "morning")), { smile: true });
  assert.deepEqual(J(C.routineTicks(mac, "2026-12-02", "wind")), { lamp: true });
  assert.deepEqual(J(C.routineTicks(mac, "2026-12-03", "wind")), {}, "the lists do not mix");
  // nothing else on the server moved
  assert.deepEqual(J(srv.night), J(SRV().night)); assert.deepEqual(J(srv.days), J(SRV().days)); assert.deepEqual(J(srv.day.checks), J(SRV().day.checks));
  assert.equal(srv.xp, 420);
});

test("ticks sync: a tick save never overwrites a newer deathbed answer (it sends only the ticks)", () => {
  const read = SRV();   // the phone read the server before the answer came in
  const p = C.tickPatch(read, C.tickRoutine({}, "2026-12-02", "wind", "shower", true, T0), T0);
  assert.deepEqual(Object.keys(p.body).sort(), ["calTicks", "ts", "xp"]);
  const now = SRV(); now.night["2026-12-02"].bed = { answer: "partly", line: "newer", at: "2026-12-03T05:00:00.000Z" }; now.ts = 9000;
  const out = post(now, p.body);
  assert.equal(out.night["2026-12-02"].bed.line, "newer");
  assert.deepEqual(J(C.routineTicks(out.calTicks, "2026-12-02", "wind")), { shower: true });
});

test("ticks sync: a deathbed save never overwrites a newer tick from the other device", () => {
  const read = SRV();   // read before the other device's tick
  const bed = C.bedState(read, "2026-12-02", { answer: "no", line: "x" }, T0 + 5000);
  assert.equal(bed.calTicks, undefined);
  let srv = SRV();
  ({ srv } = sync(srv, C.tickRoutine({}, "2026-12-02", "wind", "lamp", true, T0), T0 + 1000));
  const out = post(srv, bed);
  assert.equal(out.night["2026-12-02"].bed.answer, "no");
  assert.deepEqual(J(C.routineTicks(out.calTicks, "2026-12-02", "wind")), { lamp: true });
});

test("ticks sync: a device with an old copy keeps the other device's newer tick and adds its own", () => {
  let srv = SRV(), phone = {}, mac = {};
  ({ srv, local: mac } = sync(srv, mac, T0));            // the computer read early: nothing ticked
  phone = C.tickRoutine(phone, "2026-12-03", "morning", "copper", true, T0 + 1000);
  ({ srv, local: phone } = sync(srv, phone, T0 + 1100));
  mac = C.tickRoutine(mac, "2026-12-03", "morning", "honey", true, T0 + 2000);   // ticked from its old copy
  ({ srv, local: mac } = sync(srv, mac, T0 + 2100));
  assert.deepEqual(J(C.routineTicks(srv.calTicks, "2026-12-03", "morning")), { copper: true, honey: true });
  assert.deepEqual(J(C.routineTicks(mac, "2026-12-03", "morning")), { copper: true, honey: true });
});

test("ticks sync: an untick later than the other device's tick wins, and an older one loses", () => {
  const a = C.tickRoutine({}, "2026-12-03", "morning", "neem", true, T0 + 1000);
  const b = C.tickRoutine({}, "2026-12-03", "morning", "neem", false, T0 + 2000);
  assert.deepEqual(J(C.routineTicks(C.mergeTicks(a, b), "2026-12-03", "morning")), {});
  assert.deepEqual(J(C.routineTicks(C.mergeTicks(b, a), "2026-12-03", "morning")), {});
  const old = C.tickRoutine({}, "2026-12-03", "morning", "neem", false, T0);
  assert.deepEqual(J(C.routineTicks(C.mergeTicks(a, old), "2026-12-03", "morning")), { neem: true });
  assert.deepEqual(J(C.routineTicks(C.mergeTicks(old, a), "2026-12-03", "morning")), { neem: true });
});

test("ticks sync: nothing is sent when the server already has it all", () => {
  let srv = SRV(), local = C.tickRoutine({}, "2026-12-03", "morning", "smile", true, T0);
  ({ srv, local } = sync(srv, local, T0 + 100));
  assert.equal(C.tickPatch(srv, local, T0 + 200), null);
  assert.equal(C.tickPatch(SRV(), {}, T0), null);
});

test("ticks sync: an old Day Quest page that sends stale ticks loses nothing for good (the next calendar sync puts them back)", () => {
  let srv = SRV(), local = C.tickRoutine({}, "2026-12-03", "morning", "quote", true, T0);
  const stale = { ...J(srv), ts: 0 };   // Day Quest read before the tick
  ({ srv, local } = sync(srv, local, T0 + 100));
  srv = post(srv, { ...stale, ts: T0 + 500 });   // it saves its whole old copy, newer ts
  ({ srv, local } = sync(srv, local, T0 + 900));
  assert.deepEqual(J(C.routineTicks(srv.calTicks, "2026-12-03", "morning")), { quote: true });
});

test("ticks sync: the server's clock ahead of this one still takes the ticks; an empty server state still saves", () => {
  const srv = { ...SRV(), ts: T0 + 3_600_000 };
  const p = C.tickPatch(srv, C.tickRoutine({}, "2026-12-03", "morning", "hands", true, T0), T0);
  assert.ok(p.body.ts > srv.ts);
  assert.deepEqual(J(C.routineTicks(post(srv, p.body).calTicks, "2026-12-03", "morning")), { hands: true });
  for (const e of [{}, null, undefined]) {
    const q = C.tickPatch(e, C.tickRoutine({}, "2026-12-03", "morning", "hands", true, T0), T0);
    assert.equal(typeof q.body.xp, "number"); assert.equal(typeof q.body.ts, "number");
  }
});

test("ticks sync: slice 01's ticks kept on this device (true, no time) carry over and lose to any timed change", () => {
  const old = { "2026-12-02": { wind: { shower: true, lamp: true } } };
  assert.deepEqual(J(C.routineTicks(old, "2026-12-02", "wind")), { shower: true, lamp: true });
  const p = C.tickPatch(SRV(), old, T0);
  assert.deepEqual(J(C.routineTicks(post(SRV(), p.body).calTicks, "2026-12-02", "wind")), { shower: true, lamp: true });
  const off = C.tickRoutine({}, "2026-12-02", "wind", "shower", false, T0);
  assert.deepEqual(J(C.routineTicks(C.mergeTicks(old, off), "2026-12-02", "wind")), { lamp: true });
});

test("ticks sync: only the newest 14 days are kept, and junk reads as nothing", () => {
  let all = {};
  for (let d = 1; d <= 20; d++) all = C.tickRoutine(all, `2026-11-${String(d).padStart(2, "0")}`, "morning", "smile", true, T0);
  const merged = C.mergeTicks(all, { "2026-10-01": { morning: { smile: { on: true, at: T0 } } } });
  assert.equal(Object.keys(merged).length, 14);
  assert.equal(Object.keys(merged).sort()[0], "2026-11-07");
  for (const bad of [null, "x", [], { "2026-12-03": "x" }, { "2026-12-03": { morning: { smile: "yes" } } }])
    assert.deepEqual(J(C.routineTicks(C.mergeTicks(bad, {}), "2026-12-03", "morning")), {});
});

test("ticks sync: two devices read before either saves; the save that loses is found by the check after it and sent again", () => {
  const D = "2026-12-03";
  let srv = SRV();
  const mac = C.tickRoutine({}, D, "morning", "smile", true, T0), phone = C.tickRoutine({}, D, "morning", "copper", true, T0 + 10);
  const pMac = C.tickPatch(srv, mac, T0 + 1000), pPhone = C.tickPatch(srv, phone, T0 + 900);   // both read the same old copy
  srv = post(srv, pPhone.body);
  srv = post(srv, pMac.body);   // the computer's newer ts takes calTicks whole: the phone's tick is gone from the server
  assert.deepEqual(J(C.routineTicks(srv.calTicks, D, "morning")), { smile: true });
  // the phone's check after its save sees the server lacks its tick and sends again
  const again = C.tickPatch(srv, C.mergeTicks(phone, pPhone.ticks), T0 + 2000);
  assert.ok(again, "the check after the save finds the lost tick");
  srv = post(srv, again.body);
  assert.deepEqual(J(C.routineTicks(srv.calTicks, D, "morning")), { smile: true, copper: true });
  assert.equal(C.tickPatch(srv, again.ticks, T0 + 3000), null, "and then nothing is left to send");
});

test("ticks sync: the open block's day is kept through a merge, even when the server holds 14 newer days", () => {
  let srvTicks = {};
  for (let i = 0; i < 14; i++) srvTicks = C.tickRoutine(srvTicks, `2026-12-${String(i + 10).padStart(2, "0")}`, "wind", "lamp", true, T0);
  const all = C.tickRoutine({}, "2026-11-20", "morning", "smile", true, T0);   // an old block he opened and ticked on this device
  assert.deepEqual(J(C.routineTicks(C.mergeTicks(all, srvTicks, "2026-11-20"), "2026-11-20", "morning")), { smile: true });
  assert.equal(Object.keys(C.mergeTicks(all, srvTicks, "2026-11-20")).length, 14);
  const p = C.tickPatch({ ...SRV(), calTicks: srvTicks }, all, T0 + 1000, "2026-11-20");
  assert.deepEqual(J(C.routineTicks(p.ticks, "2026-11-20", "morning")), { smile: true });
  assert.deepEqual(J(C.routineTicks(p.body.calTicks, "2026-11-20", "morning")), { smile: true });
});
