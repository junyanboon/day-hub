// node --test still/test/calendar-routines-rename.test.mjs  (calendar routines slice 05b: rename a row in place on the Yoga page)
// Junyan 2026-12-03, yl2: "yl2 yes rename row". Tap a row's name on the Yoga page, type the new name, save. The row keeps its place in the
// list and its ticks (ticks are kept by row id), and the new name syncs through the same calLists storage as every other list edit.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import "../calendar-core.js";
const C = globalThis.CalCore;
const J = (x) => JSON.parse(JSON.stringify(x));
const texts = (rows) => rows.map((r) => r.t);
const ids = (rows) => rows.map((r) => r.id);
const T = 1_764_800_000_000;

test("rename: the row gets the new name, trimmed, in the same place with the same id; the other list is untouched", () => {
  const before = C.routineRows({}, "wind");
  const s = C.editRoutine({}, "wind", { rename: "drellie", t: "  Dr Ellie   mouth care " }, T);
  const after = C.routineRows(s, "wind");
  assert.deepEqual(J(ids(after)), J(ids(before)), "same rows, same order");
  assert.equal(after[1].id, "drellie");
  assert.equal(after[1].t, "Dr Ellie mouth care");
  assert.deepEqual(J(texts(after).filter((_, i) => i !== 1)), J(texts(before).filter((_, i) => i !== 1)));
  assert.equal(s.wind.at, T);
  assert.deepEqual(J(C.routineRows(s, "morning")), J(C.routineRows({}, "morning")));
});

test("rename is refused (null): empty text, an unknown row, a bad list; the same name again is a no-op (null)", () => {
  assert.equal(C.editRoutine({}, "wind", { rename: "drellie", t: "   " }, T), null);
  assert.equal(C.editRoutine({}, "wind", { rename: "drellie" }, T), null);
  assert.equal(C.editRoutine({}, "wind", { rename: "nope", t: "x" }, T), null);
  assert.equal(C.editRoutine({}, "nope", { rename: "drellie", t: "x" }, T), null);
  assert.equal(C.editRoutine({}, "wind", { rename: "drellie", t: " Dr Ellie PM " }, T), null, "same name: nothing to save");
});

test("rename caps the text at the list's limit, as an add does", () => {
  const s = C.editRoutine({}, "morning", { rename: "smile", t: "x".repeat(500) }, T);
  assert.equal(C.routineRows(s, "morning")[0].t.length, C.ROUTINE_TEXT_MAX);
});

test("the deathbed row can be renamed and still opens the guided minute; it is not put back under its old name", () => {
  const s = C.editRoutine({}, "wind", { rename: "deathbed", t: "Deathbed minute" }, T);
  const rows = C.routineRows(s, "wind");
  assert.deepEqual(J(rows.filter((r) => r.bed).map((r) => r.t)), ["Deathbed minute"]);
  assert.equal(rows.filter((r) => r.id === "deathbed").length, 1);
  assert.equal(rows.some((r) => r.t === "Sit as if on your deathbed"), false);
  assert.equal(rows.findIndex((r) => r.id === "deathbed"), C.WIND_DOWN.findIndex((r) => r.id === "deathbed"), "same place");
});

test("ticks stay with a renamed row (kept by id)", () => {
  const ticks = C.tickRoutine({}, "2026-12-02", "wind", "lamp", true, T);
  const s = C.editRoutine({}, "wind", { rename: "lamp", t: "Light the ghee lamp" }, T + 1);
  const on = C.routineTicks(ticks, "2026-12-02", "wind");
  assert.deepEqual(C.routineRows(s, "wind").filter((r) => on[r.id]).map((r) => r.t), ["Light the ghee lamp"]);
});

test("a rename on a row added earlier works, and after moves it keeps the row's new place", () => {
  let s = C.editRoutine({}, "morning", { add: "Ten minutes of sun", id: "sun" }, T);
  s = C.editRoutine(s, "morning", { move: "sun", after: null }, T + 1);
  s = C.editRoutine(s, "morning", { rename: "sun", t: "Twenty minutes of sun" }, T + 2);
  const rows = C.routineRows(s, "morning");
  assert.deepEqual(J({ id: rows[0].id, t: rows[0].t }), { id: "sun", t: "Twenty minutes of sun" });
  assert.equal(rows.length, C.MORNING.length + 1);
});

test("sync: a waiting rename is replayed onto the server's list; a replay of one the server already has changes nothing", () => {
  const srv = C.editRoutine({}, "wind", { add: "Brush teeth", id: "bt" }, T + 50);   // the other device's edit
  const out = C.replayRoutine(srv, [{ list: "wind", op: { rename: "drellie", t: "Dr Ellie mouth care" }, at: T + 10 }]);
  const rows = C.routineRows(out, "wind");
  assert.equal(rows.find((r) => r.id === "drellie").t, "Dr Ellie mouth care");
  assert.ok(rows.some((r) => r.id === "bt"), "the other device's add is kept");
  assert.ok(out.wind.at > srv.wind.at, "the replayed list wins the next merge");
  // the server already has it (its reply was lost): the replay leaves the list as it is
  const again = C.replayRoutine(out, [{ list: "wind", op: { rename: "drellie", t: "Dr Ellie mouth care" }, at: T + 10 }]);
  assert.deepEqual(J(C.routineRows(again, "wind")), J(rows));
  // the row was removed on the other device: the rename is skipped, nothing else changes
  const gone = C.editRoutine(srv, "wind", { remove: "drellie" }, T + 60);
  const skip = C.replayRoutine(gone, [{ list: "wind", op: { rename: "drellie", t: "x" }, at: T + 10 }]);
  assert.deepEqual(J(C.routineRows(skip, "wind")), J(C.routineRows(gone, "wind")));
});

test("the input store is never changed by a rename", () => {
  const s = C.editRoutine({}, "wind", { add: "Brush teeth", id: "bt" }, T), before = J(s);
  C.editRoutine(s, "wind", { rename: "bt", t: "Brush and floss" }, T + 1);
  assert.deepEqual(J(s), before);
});

/* ---- the Yoga page (calendar.html): each row's name is a button that opens an edit box; Save and Cancel ---- */
const html = fs.readFileSync(fileURLToPath(new URL("../calendar.html", import.meta.url)), "utf8");
test("the Yoga page: the row's name is a button that says Rename; the edit box has Save and Cancel and 16px text", () => {
  assert.match(html, /class="yl-t"[^>]*data-ylren/, "the name is a tap target");
  assert.match(html, /"Rename: " \+ r\.t/, "it says what it does to a screen reader");
  assert.match(html, />Save<\/button>/);
  assert.match(html, />Cancel<\/button>/);
  assert.match(html, /\.yl-rin\{[^}]*font-size:16px/, "the iPhone does not zoom on the edit box");
  assert.match(html, /\{ rename: /, "Save sends a rename edit");
});
