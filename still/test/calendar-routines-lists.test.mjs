// node --test still/test/calendar-routines-lists.test.mjs  (calendar routines slice 05: both lists on the Yoga page, add, remove, reorder)
// Junyan 2026-12-02, wd1: "can it be inside the calendar when i click on the actual block? I'm decommisioning the day quest so it probably
// makes more sense to make it part of the Yoga Page"; wd2: "I want to choose the items..". The blocks read their rows from the edited list.
// The lists are kept in the same synced server storage as the ticks (rt1, /quest/state), at calLists, so phone and computer agree.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import "../calendar-core.js";
const C = globalThis.CalCore;
const J = (x) => JSON.parse(JSON.stringify(x));

// the real state merge, as the server runs it (still-api/src/quest-merge.js is the same file)
const mctx = {}; mctx.globalThis = mctx;
vm.runInNewContext(fs.readFileSync(fileURLToPath(new URL("../quest-merge.js", import.meta.url)), "utf8"), mctx);
const M = mctx.QuestMerge;
const post = (srv, body) => { const m = M.mergeQuest(srv, body); if (!M.same(m, body)) m.ts = Math.max(+srv.ts || 0, body.ts) + 1; return m; };

const WIND = ["Shower before sleep", "Dr Ellie PM", "Light the oil lamp", "Remind yourself you are mortal", "Sit as if on your deathbed",
  "Lay out what you need for Bhuta Shuddhi and the Guru Pooja chant", "Quiet until bed: reading or stretching, no screens", "Fall asleep in awareness"];
const MORN = ["Wake up with a smile", "Rub your hands on waking", "Get up on your right side", "Drink the copper water", "Honey in warm water",
  "Neem and turmeric", "Read Sadhguru's daily quote"];
const texts = (rows) => rows.map((r) => r.t);
const ids = (rows) => rows.map((r) => r.id);
const T = 1_764_800_000_000;

test("no edits yet: each list is the spec's rows, wording and order, with the built-in ids; junk reads as no edits", () => {
  for (const store of [undefined, null, {}, "x", [], { wind: "x", morning: 7 }, { wind: { rows: "no" } }, { wind: { at: 5 } }]) {
    assert.deepEqual(J(texts(C.routineRows(store, "wind"))), WIND, JSON.stringify(store));
    assert.deepEqual(J(texts(C.routineRows(store, "morning"))), MORN, JSON.stringify(store));
  }
  assert.deepEqual(J(ids(C.routineRows({}, "wind"))), J(ids(C.WIND_DOWN)));
  assert.deepEqual(J(ids(C.routineRows({}, "morning"))), J(ids(C.MORNING)));
  assert.equal(C.routineRows({}, "nope").length, 0);
  // the result is a copy: changing it never changes the built-in lists
  C.routineRows({}, "wind")[0].t = "changed"; assert.equal(C.WIND_DOWN[0].t, "Shower before sleep");
});

test("only the deathbed row on Wind Down opens the guided minute (bed), whatever the stored data says", () => {
  const rows = C.routineRows({}, "wind");
  assert.deepEqual(J(rows.filter((r) => r.bed).map((r) => r.id)), ["deathbed"]);
  const forged = { wind: { at: T, rows: [{ id: "shower", t: "Shower", bed: true }, { id: "deathbed", t: "Sit as if on your deathbed" }] },
    morning: { at: T, rows: [{ id: "deathbed", t: "Sit as if on your deathbed", bed: true }, { id: "smile", t: "Smile", bed: true }] } };
  assert.deepEqual(J(C.routineRows(forged, "wind").filter((r) => r.bed).map((r) => r.id)), ["deathbed"]);
  assert.equal(C.routineRows(forged, "morning").some((r) => r.bed), false, "no guided minute on the Morning list");
  assert.equal(C.routineRows(forged, "morning").some((r) => r.id === "deathbed"), false, "the deathbed row belongs to Wind Down only");
});

test("add: a row goes at the end, trimmed, with a new id; empty text, too long a list or a bad list is refused (null)", () => {
  const s = C.editRoutine({}, "morning", { add: "  Ten minutes of sun  ", id: "r1" }, T);
  assert.deepEqual(J(texts(C.routineRows(s, "morning"))), [...MORN, "Ten minutes of sun"]);
  assert.equal(C.routineRows(s, "morning").at(-1).id, "r1");
  assert.deepEqual(J(texts(C.routineRows(s, "wind"))), WIND, "the other list is untouched");
  assert.equal(s.morning.at, T);
  assert.equal(C.editRoutine({}, "morning", { add: "   " }, T), null);
  assert.equal(C.editRoutine({}, "nope", { add: "x" }, T), null);
  // an id already in the list gets a fresh one, so two rows never share ticks
  const s2 = C.editRoutine(s, "morning", { add: "Another", id: "r1" }, T + 1);
  const all = ids(C.routineRows(s2, "morning"));
  assert.equal(new Set(all).size, all.length);
  // no id given: one is made from the time
  const s3 = C.editRoutine({}, "wind", { add: "Brush teeth" }, T);
  assert.ok(C.routineRows(s3, "wind").at(-1).id);
  // text is capped
  const long = C.editRoutine({}, "wind", { add: "x".repeat(500), id: "lg" }, T);
  assert.equal(C.routineRows(long, "wind").at(-1).t.length, C.ROUTINE_TEXT_MAX);
  // the list is capped
  let full = {};
  for (let i = 0; C.routineRows(full, "morning").length < C.ROUTINE_ROWS_MAX; i++) full = C.editRoutine(full, "morning", { add: "row " + i, id: "x" + i }, T + i);
  assert.equal(C.editRoutine(full, "morning", { add: "one more", id: "y" }, T + 99), null);
  // the input is never changed
  const before = J(s); C.editRoutine(s, "morning", { add: "z", id: "z" }, T + 5); assert.deepEqual(J(s), before);
});

test("remove: the row goes; the deathbed row cannot be removed (null); an unknown row is refused", () => {
  const s = C.editRoutine({}, "wind", { remove: "drellie" }, T);
  assert.deepEqual(J(texts(C.routineRows(s, "wind"))), WIND.filter((t) => t !== "Dr Ellie PM"));
  assert.equal(C.editRoutine({}, "wind", { remove: "deathbed" }, T), null);
  assert.equal(C.editRoutine({}, "wind", { remove: "nope" }, T), null);
  // every Morning row can go; an empty list stays empty (it does not come back as the built-in one)
  let m = {};
  for (const id of ids(C.MORNING)) m = C.editRoutine(m, "morning", { remove: id }, T);
  assert.deepEqual(J(C.routineRows(m, "morning")), []);
});

test("move: up or down one place; off either end is refused; the deathbed row moves and keeps its guided minute", () => {
  const up = C.editRoutine({}, "wind", { move: "deathbed", by: -1 }, T);
  const rows = C.routineRows(up, "wind");
  assert.deepEqual(J(texts(rows)), [WIND[0], WIND[1], WIND[2], WIND[4], WIND[3], WIND[5], WIND[6], WIND[7]]);
  assert.equal(rows[3].id, "deathbed"); assert.equal(rows[3].bed, true);
  let top = up; for (let i = 0; i < 3; i++) top = C.editRoutine(top, "wind", { move: "deathbed", by: -1 }, T + i + 1);
  assert.equal(C.routineRows(top, "wind")[0].id, "deathbed");
  assert.equal(C.routineRows(top, "wind")[0].bed, true);
  assert.equal(C.editRoutine(top, "wind", { move: "deathbed", by: -1 }, T + 9), null, "the top row cannot go up");
  assert.equal(C.editRoutine({}, "morning", { move: "quote", by: 1 }, T), null, "the last row cannot go down");
  const down = C.editRoutine({}, "morning", { move: "smile", by: 1 }, T);
  assert.deepEqual(J(ids(C.routineRows(down, "morning")).slice(0, 2)), ["hands", "smile"]);
});

test("a stored Wind Down list that lost the deathbed row (an old or forged copy) gets it back, in its usual place", () => {
  const s = { wind: { at: T, rows: C.WIND_DOWN.filter((r) => r.id !== "deathbed").map(({ id, t }) => ({ id, t })) } };
  const rows = C.routineRows(s, "wind");
  assert.deepEqual(J(texts(rows)), WIND);
  assert.equal(rows[4].bed, true);
  // a short list: it goes at the end
  const short = C.routineRows({ wind: { at: T, rows: [{ id: "a", t: "A" }] } }, "wind");
  assert.deepEqual(J(ids(short)), ["a", "deathbed"]);
});

test("stored rows are cleaned: junk rows dropped, text trimmed and capped, ids unique", () => {
  const s = { morning: { at: T, rows: [null, 5, { id: "a", t: "  A  " }, { id: "a", t: "dupe" }, { id: "", t: "no id" }, { id: "b", t: "   " },
    { id: "c", t: "y".repeat(400) }, { t: "no id key" }, { id: 7, t: "number id" }] } };
  const rows = C.routineRows(s, "morning");
  assert.deepEqual(J(ids(rows)), ["a", "c"]);
  assert.equal(rows[0].t, "A");
  assert.equal(rows[1].t.length, C.ROUTINE_TEXT_MAX);
});

test("two devices: per list, the later edit wins (b on a tie); the other list keeps its own later edit", () => {
  const phone = C.editRoutine({}, "morning", { add: "Phone row", id: "p" }, T + 10);
  const mac = C.editRoutine(C.editRoutine({}, "morning", { add: "Mac row", id: "m" }, T + 5), "wind", { remove: "drellie" }, T + 20);
  const both = C.mergeLists(phone, mac);
  assert.deepEqual(J(texts(C.routineRows(both, "morning"))), [...MORN, "Phone row"]);
  assert.deepEqual(J(texts(C.routineRows(both, "wind"))), WIND.filter((t) => t !== "Dr Ellie PM"));
  assert.deepEqual(J(C.mergeLists(mac, phone)), J(both), "the order of the two does not matter");
  assert.deepEqual(J(C.mergeLists({}, null)), {});
  assert.deepEqual(J(C.mergeLists("junk", phone)), J(C.mergeLists({}, phone)));
});

const SRV = () => ({ ts: 5000, xp: 420, day: { date: "2026-12-03", log: [] }, calTicks: { "2026-12-03": { morning: { smile: { on: true, at: T } } } },
  night: { "2026-12-02": { bed: { answer: "yes", line: "kept", at: "2026-12-03T04:00:00.000Z" } } } });

test("sync: listPatch sends only ts, xp and calLists; the server keeps everything else, ticks included", () => {
  const local = C.editRoutine({}, "wind", { add: "Brush teeth", id: "bt" }, T + 100);
  const p = C.listPatch(SRV(), local, T + 200);
  assert.deepEqual(Object.keys(p.body).sort(), ["calLists", "ts", "xp"]);
  assert.ok(p.body.ts > 5000);
  const out = post(SRV(), p.body);
  assert.deepEqual(J(texts(C.routineRows(out.calLists, "wind"))), [...WIND, "Brush teeth"]);
  assert.deepEqual(J(out.calTicks), J(SRV().calTicks));
  assert.deepEqual(J(out.night), J(SRV().night));
  assert.equal(out.xp, 420);
  // the server has it all: nothing to send
  assert.equal(C.listPatch(out, local, T + 300), null);
  assert.equal(C.listPatch(SRV(), {}, T + 300), null, "no edits on either side: nothing to send");
});

test("sync: an older whole-state save (Day Quest's open page) takes the lists back; the next sync from the calendar puts the edit back", () => {
  const local = C.editRoutine({}, "morning", { remove: "neem" }, T + 100);
  let srv = post(SRV(), C.listPatch(SRV(), local, T + 200).body);
  const stale = { ...SRV(), ts: srv.ts + 50, calLists: { morning: { at: T, rows: C.MORNING.map(({ id, t }) => ({ id, t })) } } };
  srv = post(srv, stale);
  assert.ok(C.routineRows(srv.calLists, "morning").some((r) => r.id === "neem"), "the stale save won on the server");
  const p = C.listPatch(srv, local, T + 400);
  assert.ok(p, "the calendar sees the server is behind and sends again");
  srv = post(srv, p.body);
  assert.equal(C.routineRows(srv.calLists, "morning").some((r) => r.id === "neem"), false);
  assert.deepEqual(J(p.lists), J(C.mergeLists(stale.calLists, local)));
});

test("sync: a later edit from the other device, read from the server, wins over this device's older one", () => {
  const mine = C.editRoutine({}, "morning", { add: "Mine", id: "a" }, T + 10);
  const theirs = C.editRoutine({}, "morning", { add: "Theirs", id: "b" }, T + 20);
  const srv = post(SRV(), C.listPatch(SRV(), theirs, T + 30).body);
  const p = C.listPatch(srv, mine, T + 40);
  assert.equal(p, null, "the server already has the later edit");
  assert.deepEqual(J(texts(C.routineRows(C.mergeLists(mine, srv.calLists), "morning"))), [...MORN, "Theirs"]);
});

test("a deathbed answer save never carries the lists back (it would undo a newer edit from the other device)", () => {
  const srv = { ...SRV(), calLists: C.editRoutine({}, "wind", { add: "X", id: "x" }, T) };
  const out = C.bedState(srv, "2026-12-02", { answer: "partly", line: "" }, T + 500);
  assert.equal(out.calLists, undefined);
  assert.equal(out.calTicks, undefined);
  // and on the server the lists are still there afterwards
  assert.deepEqual(J(post(srv, out).calLists), J(srv.calLists));
});

test("ticks stay with their row through a move (they are kept by id), and a removed row's tick no longer counts", () => {
  const ticks = C.tickRoutine({}, "2026-12-02", "wind", "lamp", true, T);
  const moved = C.editRoutine({}, "wind", { move: "lamp", by: -1 }, T);
  const rows = C.routineRows(moved, "wind"), on = C.routineTicks(ticks, "2026-12-02", "wind");
  assert.deepEqual(rows.filter((r) => on[r.id]).map((r) => r.t), ["Light the oil lamp"]);
  const gone = C.editRoutine({}, "wind", { remove: "lamp" }, T);
  assert.equal(C.routineRows(gone, "wind").filter((r) => on[r.id]).length, 0);
});

test("pending edits are replayed onto the server's list: a device that never read the server's edits keeps them and adds its own", () => {
  // the server has the computer's edits; the phone, offline and fresh, adds a row and removes one on the built-in list
  const srvLists = C.editRoutine(C.editRoutine({}, "wind", { add: "Brush teeth", id: "bt" }, T + 50), "wind", { remove: "drellie" }, T + 60);
  const ops = [{ list: "wind", op: { add: "Feet in warm water", id: "fw" }, at: T + 10 }, { list: "wind", op: { remove: "quiet" }, at: T + 20 }];
  const out = C.replayRoutine(srvLists, ops);
  assert.deepEqual(J(texts(C.routineRows(out, "wind"))), ["Shower before sleep", "Light the oil lamp", "Remind yourself you are mortal", "Sit as if on your deathbed",
    "Lay out what you need for Bhuta Shuddhi and the Guru Pooja chant", "Fall asleep in awareness", "Brush teeth", "Feet in warm water"]);
  assert.ok(out.wind.at > srvLists.wind.at, "the replayed list is later than the server's, so it wins the next merge");
  // an op that no longer applies (its row was removed on the other device) is skipped, the rest still apply
  const out2 = C.replayRoutine(srvLists, [{ list: "wind", op: { remove: "drellie" }, at: T }, { list: "wind", op: { move: "bt", by: -1 }, at: T + 1 }]);
  assert.deepEqual(J(ids(C.routineRows(out2, "wind")).slice(-2)), ["bt", "asleep"]);
  // no ops: the base as it was; junk ops are skipped
  assert.deepEqual(J(C.replayRoutine(srvLists, [])), J(C.mergeLists({}, srvLists)));
  assert.deepEqual(J(C.replayRoutine(srvLists, [null, 5, { list: "nope", op: {} }])), J(C.mergeLists({}, srvLists)));
  // the base is never changed
  const before = J(srvLists); C.replayRoutine(srvLists, ops); assert.deepEqual(J(srvLists), before);
});

test("an edit the server already has (its reply was lost) is not applied twice when replayed (review, 2026-12-03)", () => {
  // add: the same id again is skipped, never a second row
  const added = C.editRoutine({}, "wind", { add: "Brush teeth", id: "bt" }, T);
  assert.equal(C.editRoutine(added, "wind", { add: "Brush teeth", id: "bt" }, T + 1), null);
  const re = C.replayRoutine(added, [{ list: "wind", op: { add: "Brush teeth", id: "bt" }, at: T }]);
  assert.equal(C.routineRows(re, "wind").filter((r) => r.t === "Brush teeth").length, 1);
  // a move says where the row ends up (after which row; null is the top), so a replay leaves it there
  const up = C.editRoutine({}, "wind", { move: "deathbed", after: "lamp" }, T);
  assert.deepEqual(J(ids(C.routineRows(up, "wind")).slice(2, 5)), ["lamp", "deathbed", "mortal"]);
  assert.equal(C.editRoutine(up, "wind", { move: "deathbed", after: "lamp" }, T + 1), null, "already there");
  const again = C.replayRoutine(up, [{ list: "wind", op: { move: "deathbed", after: "lamp" }, at: T }]);
  assert.deepEqual(J(ids(C.routineRows(again, "wind"))), J(ids(C.routineRows(up, "wind"))));
  const top = C.editRoutine({}, "morning", { move: "quote", after: null }, T);
  assert.equal(C.routineRows(top, "morning")[0].id, "quote");
  assert.equal(C.editRoutine({}, "morning", { move: "quote", after: "gone" }, T), null, "the row it follows was removed");
  assert.equal(C.editRoutine({}, "morning", { move: "quote", after: "quote" }, T), null);
});

test("a stored list whose rows are all junk falls back to the built-in list; a truly empty list stays empty (review, 2026-12-03)", () => {
  assert.deepEqual(J(texts(C.routineRows({ wind: { rows: [1, {}, { id: "x" }], at: 5 } }, "wind"))), WIND);
  assert.deepEqual(J(texts(C.routineRows({ morning: { rows: [null, { t: "no id" }], at: 5 } }, "morning"))), MORN);
  assert.deepEqual(J(C.routineRows({ morning: { rows: [], at: 5 } }, "morning")), []);
});

test("the block escapes a row id from the synced lists (review, 2026-12-03)", () => {
  const html = fs.readFileSync(fileURLToPath(new URL("../calendar.html", import.meta.url)), "utf8");
  assert.ok(!/data-rt="\$\{r\.id\}"/.test(html), "data-rt must go through esc()");
});
