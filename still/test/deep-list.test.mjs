// The list's rules (deep-list.js): node --test still/test/deep-list.test.mjs
// Spec: fleet/wayfinder/mini-apps/project-list/SPEC.md (§ Slice 1, § The store). Every rule takes today as an argument.
import test from "node:test";
import assert from "node:assert/strict";
import "../deep-list.js";
const L = globalThis.DeepList;

const T = "2026-11-28";
const task = (o) => ({ id: "t1", title: "Call the bank", note: "", project: "", due: "", order: 1, done: null, added: "2026-11-20T15:00:00.000Z", by: "junyan", link: "", ...o });
const proj = (o) => ({ id: "p1", name: "Taxes", what: "", why: "", goal: "", order: 1, closed: null, added: "2026-11-20T15:00:00.000Z", ...o });
const GOALS = [{ id: "g1", name: "Goal one", sentence: "First test goal." }, { id: "g2", name: "Goal two", sentence: "Second test goal." }];
const list = (o) => ({ goals: GOALS, projects: [], tasks: [], at: "2026-11-28T20:00:00.000Z", ...o });

test("Today holds what is due today, with overdue tasks in their own group, oldest first", () => {
  const v = L.todayView(list({ projects: [proj()], tasks: [
    task({ id: "a", title: "Due today", due: T, project: "p1" }),
    task({ id: "b", title: "Two days late", due: "2026-11-26" }),
    task({ id: "c", title: "A week late", due: "2026-11-21" }),
    task({ id: "d", title: "Tomorrow", due: "2026-11-29" }),
    task({ id: "e", title: "No day" }),
  ] }), T);
  assert.deepEqual(v.overdue.map((r) => r.id), ["c", "b"]);
  assert.deepEqual(v.today.map((r) => r.id), ["a"]);
  assert.deepEqual(v.overdue.map((r) => [r.day, r.late]), [["Sat Nov 21", true], ["Thu Nov 26", true]]);
  assert.equal(v.today[0].where, "Taxes");
  assert.equal(v.overdue[0].where, "Inbox");
});

test("a task ticked in the last 14 days is still in a read, and is on no open view and in no count", () => {
  const l = list({ projects: [proj()], tasks: [
    task({ id: "a", due: T, done: "2026-11-28T15:00:00.000Z" }),
    task({ id: "b", done: "2026-11-27T15:00:00.000Z" }),
    task({ id: "c", project: "p1", done: "2026-11-27T15:00:00.000Z" }),
    task({ id: "d", project: "p1" }),
  ] });
  assert.deepEqual(L.todayView(l, T), { overdue: [], today: [] });
  assert.deepEqual(L.inboxView(l, T), []);
  assert.deepEqual(L.counts(l, T), { today: 0, inbox: 0, projects: 1 });
  assert.equal(L.projectsView(l).groups[0].projects[0].open, 1);
});

test("the Inbox is every open task with no project, and a task whose project is not in the read", () => {
  const l = list({ projects: [proj()], tasks: [
    task({ id: "a", order: 2 }), task({ id: "b", order: 1, due: "2026-11-29" }),
    task({ id: "c", project: "p1" }), task({ id: "d", project: "gone", order: 3 }),
  ] });
  const v = L.inboxView(l, T);
  assert.deepEqual(v.map((r) => r.id), ["b", "a", "d"]);
  assert.deepEqual(v.map((r) => r.day), ["Tomorrow", "", ""]);
  assert.equal(v[0].where, "");
  assert.deepEqual(L.counts(l, T), { today: 0, inbox: 3, projects: 1 });
});

test("the day reads Today, Tomorrow, Yesterday, else the weekday and date, with the year when it is not this year", () => {
  assert.equal(L.dayLabel("", T), "");
  assert.equal(L.dayLabel(T, T), "Today");
  assert.equal(L.dayLabel("2026-11-29", T), "Tomorrow");
  assert.equal(L.dayLabel("2026-11-27", T), "Yesterday");
  assert.equal(L.dayLabel("2026-12-03", T), "Thu Dec 3");
  assert.equal(L.dayLabel("2027-01-04", T), "Mon Jan 4, 2027");
});

test("Projects groups open projects under the goal each is part of, goals in the server's order, No goal yet last", () => {
  const v = L.projectsView(list({ projects: [
    proj({ id: "p1", name: "Taxes", what: "File the 2026 return", goal: "g2", order: 3 }),
    proj({ id: "p2", name: "New floor", goal: "g1", order: 2 }),
    proj({ id: "p3", name: "Loose one", order: 1 }),
    proj({ id: "p4", name: "Old goal", goal: "g9", order: 4 }),
    proj({ id: "p5", name: "Finished", goal: "g1", closed: "2026-11-25T15:00:00.000Z" }),
    proj({ id: "p6", name: "Second floor job", goal: "g1", order: 1 }),
  ], tasks: [task({ id: "a", project: "p1" }), task({ id: "b", project: "p1" }), task({ id: "c", project: "p2", done: "2026-11-27T15:00:00.000Z" })] }));
  assert.deepEqual(v.groups.map((g) => [g.name, g.projects.map((p) => p.name)]),
    [["Goal one", ["Second floor job", "New floor"]], ["Goal two", ["Taxes"]], ["No goal yet", ["Loose one", "Old goal"]]]);
  assert.deepEqual(v.groups[1].projects[0], { id: "p1", name: "Taxes", what: "File the 2026 return", open: 2 });
  assert.equal(v.groups[0].projects[1].open, 0);
  assert.deepEqual(v.closed.map((p) => p.name), ["Finished"]);
  assert.equal(v.empty, false);
  assert.equal(L.projectsView(list()).empty, true);
});

test("a project's screen says what it is, why and what it is part of, and never makes one up", () => {
  const bare = L.projectView(list({ projects: [proj()] }), "p1", T);
  assert.deepEqual([bare.name, bare.what, bare.why, bare.partOf], ["Taxes", "What it is: not written yet", "Why: not written yet", "Part of: no goal yet"]);
  const full = L.projectView(list({ projects: [proj({ what: "File the 2026 return", why: "So April is calm", goal: "g2" })] }), "p1", T);
  assert.deepEqual([full.what, full.why, full.partOf], ["File the 2026 return", "Why: So April is calm", "Part of: Goal two"]);
  assert.equal(L.projectView(list({ projects: [proj({ goal: "g9" })] }), "p1", T).partOf, "Part of: no goal yet");
  assert.equal(L.projectView(list(), "p1", T), null);
});

test("a project's screen lists its open tasks in order and its finished ones newest first, with the count in words", () => {
  const v = L.projectView(list({ projects: [proj()], tasks: [
    task({ id: "a", project: "p1", order: 2, due: "2026-11-26" }), task({ id: "b", project: "p1", order: 1 }),
    task({ id: "c", project: "p1", done: "2026-11-26T15:00:00.000Z" }), task({ id: "d", project: "p1", done: "2026-11-27T15:00:00.000Z" }),
    task({ id: "e" }),
  ] }), "p1", T);
  assert.deepEqual(v.open.map((r) => r.id), ["b", "a"]);
  assert.deepEqual([v.open[1].day, v.open[1].late, v.open[1].where], ["Thu Nov 26", true, ""]);
  assert.deepEqual(v.done.map((r) => r.id), ["d", "c"]);
  assert.equal(v.doneLabel, "2 done");
  assert.equal(L.projectView(list({ projects: [proj()] }), "p1", T).doneLabel, "");
});

test("a new task starts in the project he is in and due today when he is on Today, else with neither", () => {
  assert.deepEqual(L.draft("today", "", T), { title: "", note: "", project: "", due: T });
  assert.deepEqual(L.draft("inbox", "", T), { title: "", note: "", project: "", due: "" });
  assert.deepEqual(L.draft("projects", "", T), { title: "", note: "", project: "", due: "" });
  assert.deepEqual(L.draft("project", "p1", T), { title: "", note: "", project: "p1", due: "" });
});

test("the day chips are Today, Tomorrow, a picked day and No day, and the picked day shows its date", () => {
  const chips = (due) => L.dayChips(due, T).map((c) => [c.label, c.on]);
  assert.deepEqual(chips(""), [["Today", false], ["Tomorrow", false], ["Pick a day", false], ["No day", true]]);
  assert.deepEqual(chips(T), [["Today", true], ["Tomorrow", false], ["Pick a day", false], ["No day", false]]);
  assert.deepEqual(chips("2026-12-03"), [["Today", false], ["Tomorrow", false], ["Thu Dec 3", true], ["No day", false]]);
  assert.deepEqual(L.dayChips("", T).map((c) => c.v), [T, "2026-11-29", "pick", ""]);
});

test("what the page sends: a new task carries by junyan, an empty title sends nothing", () => {
  assert.deepEqual(L.taskOp(null, { title: "  Call the bank ", note: " ask about the fee ", project: "p1", due: T }),
    { op: "task.add", title: "Call the bank", note: "ask about the fee", project: "p1", due: T, by: "junyan" });
  assert.equal(L.taskOp(null, { title: "   ", note: "x", project: "", due: "" }), null);
  assert.deepEqual(L.taskOp("t1", { title: "Call", note: "", project: "", due: "" }), { op: "task.set", id: "t1", title: "Call", note: "", project: "", due: "" });
  assert.equal(L.taskOp("t1", { title: "", note: "", project: "", due: "" }), null);
});

test("editing a project that has no what, why or goal and saving sends empty text, never the words shown in their place", () => {
  const l = list({ projects: [proj()] });
  const f = L.projectForm(l, "p1");
  assert.deepEqual(f, { name: "Taxes", what: "", why: "", goal: "", pickup: "", where: "", purpose: "" });
  assert.deepEqual(L.projectOp("p1", f), { op: "project.set", id: "p1", name: "Taxes", what: "", why: "", goal: "", pickup: "", where: "", purpose: "" });
  assert.deepEqual(L.projectOp(null, { name: " New floor ", what: "", why: " So the room is safe ", goal: "g1" }), { op: "project.add", name: "New floor", what: "", why: "So the room is safe", goal: "g1", pickup: "", where: "", purpose: "" });
  assert.equal(L.projectOp(null, { name: " ", what: "x", why: "", goal: "" }), null);
  assert.deepEqual(L.taskForm(list({ tasks: [task({ note: "ask", due: T })] }), "t1"), { title: "Call the bank", note: "ask", project: "", due: T });
});

test("the choices: Inbox then open projects for a task, No goal yet then the goals for a project", () => {
  const l = list({ projects: [proj({ id: "p2", name: "B", order: 2 }), proj({ id: "p1", name: "A", order: 1 }), proj({ id: "p3", name: "Shut", closed: "2026-11-25T15:00:00.000Z" })] });
  assert.deepEqual(L.projectChoices(l, ""), [{ id: "", name: "Inbox" }, { id: "p1", name: "A" }, { id: "p2", name: "B" }]);
  assert.deepEqual(L.projectChoices(l, "p3").map((c) => c.name), ["Inbox", "A", "B", "Shut"]);
  assert.deepEqual(L.goalChoices(l), [{ id: "", name: "No goal yet" }, { id: "g1", name: "Goal one" }, { id: "g2", name: "Goal two" }]);
  assert.deepEqual(L.goalChoices(list({ goals: [] })), [{ id: "", name: "No goal yet" }]);
});

test("a change shows at once: add, tick, untick, edit, delete, on a copy that leaves the read alone", () => {
  const l = list({ projects: [proj()], tasks: [task({ order: 4 })] });
  const now = "2026-11-28T21:00:00.000Z";
  const added = L.apply(l, { op: "task.add", title: "New one", note: "", project: "p1", due: T, by: "junyan" }, { tmp: "new1", now });
  assert.deepEqual(added.tasks[1], { id: "new1", title: "New one", note: "", project: "p1", due: T, order: 5, done: null, added: now, by: "junyan", link: "", wait: true });
  assert.equal(l.tasks.length, 1);
  const ticked = L.apply(l, { op: "task.set", id: "t1", done: true }, { now });
  assert.equal(ticked.tasks[0].done, now); assert.equal(l.tasks[0].done, null);
  assert.equal(L.apply(ticked, { op: "task.set", id: "t1", done: false }, { now }).tasks[0].done, null);
  assert.equal(L.apply(l, { op: "task.set", id: "t1", title: "Call the credit union", due: T }, { now }).tasks[0].title, "Call the credit union");
  assert.deepEqual(L.apply(l, { op: "task.del", id: "t1" }, { now }).tasks, []);
});

test("a project change shows at once: add, edit, close, reopen; deleting one moves its tasks to the Inbox", () => {
  const l = list({ projects: [proj({ order: 2 })], tasks: [task({ project: "p1" })] });
  const now = "2026-11-28T21:00:00.000Z";
  const added = L.apply(l, { op: "project.add", name: "New floor", what: "", why: "", goal: "g1" }, { tmp: "new1", now });
  assert.deepEqual(added.projects[1], { id: "new1", name: "New floor", what: "", why: "", goal: "g1", order: 3, closed: null, added: now, parked: null, pickup: "", where: "", purpose: "", wait: true });
  assert.equal(L.apply(l, { op: "project.set", id: "p1", why: "So April is calm" }, { now }).projects[0].why, "So April is calm");
  const shut = L.apply(l, { op: "project.set", id: "p1", closed: true }, { now });
  assert.equal(shut.projects[0].closed, now);
  assert.equal(L.apply(shut, { op: "project.set", id: "p1", closed: false }, { now }).projects[0].closed, null);
  const gone = L.apply(l, { op: "project.del", id: "p1" }, { now });
  assert.deepEqual([gone.projects.length, gone.tasks[0].project], [0, ""]);
});

test("a row he just added gets its real id from the server's reply, and later changes to it follow", () => {
  const before = list({ tasks: [task({ id: "t1" })] });
  const after = list({ tasks: [task({ id: "t1" }), task({ id: "t9", title: "New one" })] });
  assert.equal(L.newId(before, after, "task.add"), "t9");
  assert.equal(L.newId(list(), list({ projects: [proj({ id: "p7" })] }), "project.add"), "p7");
  assert.equal(L.newId(before, before, "task.add"), "");
  assert.deepEqual(L.remap({ op: "task.set", id: "new1", done: true }, "new1", "t9"), { op: "task.set", id: "t9", done: true });
  assert.deepEqual(L.remap({ op: "task.add", title: "x", project: "new2" }, "new2", "p7"), { op: "task.add", title: "x", project: "p7" });
  assert.deepEqual(L.remap({ op: "task.set", id: "t1", done: true }, "new1", "t9"), { op: "task.set", id: "t1", done: true });
  assert.equal(L.uses({ op: "task.set", id: "new1", done: true }, "new1"), true);
  assert.equal(L.uses({ op: "task.add", title: "x", project: "new2" }, "new2"), true);
  assert.equal(L.uses({ op: "task.set", id: "t1" }, "new1"), false);
});

test("a saved copy or a reply that is not a list reads as an empty list, never a crash", () => {
  for (const bad of [null, undefined, "x", 4, {}, { tasks: "no", projects: null, goals: 3 }, { tasks: [null, 3, task()], projects: [null] }]) {
    const n = L.normalize(bad);
    assert.ok(Array.isArray(n.goals) && Array.isArray(n.projects) && Array.isArray(n.tasks));
    assert.doesNotThrow(() => { L.todayView(bad, T); L.inboxView(bad, T); L.projectsView(bad); L.counts(bad, T); L.projectView(bad, "p1", T); });
  }
  assert.equal(L.normalize({ tasks: [null, 3, task()] }).tasks.length, 1);
});

test("no wording the rules make has a dash in it", () => {
  const l = list({ projects: [proj()], tasks: [task({ project: "p1", due: "2026-11-21" })] });
  const words = JSON.stringify([L.todayView(l, T), L.projectsView(l), L.projectView(l, "p1", T), L.dayChips("2027-01-04", T), L.goalChoices(l), L.projectChoices(l, ""), L.WORDS]);
  assert.doesNotMatch(words, /[–—]| - |--/);
});

test("a reply counts as the list only when it holds tasks and projects, so a junk answer never replaces what he has", () => {
  assert.equal(L.isList({ goals: [], projects: [], tasks: [], at: null }), true);
  assert.equal(L.isList({ projects: [], tasks: [] }), true);
  for (const junk of [{}, null, undefined, "<html>", [], { tasks: [] }, { projects: [] }, { tasks: "x", projects: [] }, { ok: true }]) assert.equal(L.isList(junk), false, JSON.stringify(junk));
});

test("saving an old task sends only what he changed, so another change made elsewhere is not written over", () => {
  const was = { title: "Call the bank", note: "ask", project: "p1", due: T };
  assert.deepEqual(L.taskOp("t1", { ...was, title: " Call the bank today " }, was), { op: "task.set", id: "t1", title: "Call the bank today" });
  assert.deepEqual(L.taskOp("t1", { ...was, note: "", due: "" }, was), { op: "task.set", id: "t1", note: "", due: "" });
  assert.deepEqual(L.taskOp("t1", { ...was, project: "" }, was), { op: "task.set", id: "t1", project: "" });
  const same = L.taskOp("t1", { ...was, title: "Call the bank  " }, was);
  assert.deepEqual(same, { op: "task.set", id: "t1" });
  assert.equal(L.idle(same), true);
  assert.equal(L.idle(L.taskOp("t1", { ...was, note: "new" }, was)), false);
  assert.equal(L.idle(null), false);
  assert.equal(L.taskOp("t1", { ...was, title: " " }, was), null);
  // a new task never looks at "was"
  assert.deepEqual(L.taskOp(null, was, was), { op: "task.add", ...was, by: "junyan" });
});

test("saving an old project sends only what he changed", () => {
  const was = { name: "Taxes", what: "The 2026 return", why: "", goal: "g1" };
  assert.deepEqual(L.projectOp("p1", { ...was, why: " So April is calm " }, was), { op: "project.set", id: "p1", why: "So April is calm" });
  assert.deepEqual(L.projectOp("p1", { ...was, goal: "", name: "Tax return" }, was), { op: "project.set", id: "p1", name: "Tax return", goal: "" });
  assert.equal(L.idle(L.projectOp("p1", { ...was }, was)), true);
  assert.equal(L.projectOp("p1", { ...was, name: "" }, was), null);
});

test("when the reply holds more than one new row, the one he added is the one with his words", () => {
  const before = list({ tasks: [task({ id: "t1" })] });
  const after = list({ tasks: [task({ id: "t1" }), task({ id: "t8", title: "Mine", project: "p1" }), task({ id: "t9", title: "From elsewhere" })] });
  assert.equal(L.newId(before, after, "task.add", { op: "task.add", title: "Mine", project: "p1", due: "" }), "t8");
  assert.equal(L.newId(before, after, "task.add", { op: "task.add", title: "No such words" }), "t9");
  const two = list({ projects: [proj({ id: "p7", name: "Mine" }), proj({ id: "p8", name: "Other" })] });
  assert.equal(L.newId(list(), two, "project.add", { op: "project.add", name: "Mine" }), "p7");
  // two rows with the same words: the later one
  const twins = list({ tasks: [task({ id: "t1" }), task({ id: "t8", title: "Mine" }), task({ id: "t9", title: "Mine" })] });
  assert.equal(L.newId(before, twins, "task.add", { op: "task.add", title: "Mine" }), "t9");
});

test("a save that fails says so in plain words, with no dash and no error text", () => {
  assert.equal(L.WORDS.notSaved, "Not saved. Try again.");
});

test("a task whose project is gone, or a project whose goal is gone, opens with none picked, so Save does not send a move he never made", () => {
  const l = list({ projects: [proj({ id: "p1", goal: "g9" })], tasks: [task({ id: "t1", project: "p9" }), task({ id: "t2", project: "p1" })] });
  const was = L.taskForm(l, "t1");
  assert.equal(was.project, "");
  assert.deepEqual(L.taskOp("t1", { ...was, note: "new note" }, was), { op: "task.set", id: "t1", note: "new note" });
  assert.equal(L.taskForm(l, "t2").project, "p1");
  const pwas = L.projectForm(l, "p1");
  assert.equal(pwas.goal, "");
  assert.deepEqual(L.projectOp("p1", { ...pwas, why: "So it is done" }, pwas), { op: "project.set", id: "p1", why: "So it is done" });
  assert.equal(L.projectForm(list({ projects: [proj({ id: "p1", goal: "g1" })] }), "p1").goal, "g1");
});

// ── Parked, pick up, lives in, purpose (2026-11-29). Junyan, d44 "44 yes": "The Projects tab gets a Parked state and a
// 'Pick up:' line of its own ... HelloSign App design would sit in a folded Parked group, and opening it would show
// 'Pick up: pick up the agreements redesign'." d50: "what you found goes into the project (collapsed so I can read it later)".
test("a parked project leaves its goal group and sits in the Parked group, which says how many", () => {
  const v = L.projectsView(list({ projects: [
    proj({ id: "a", name: "Live one", goal: "g1" }),
    proj({ id: "b", name: "HelloSign App design", goal: "g1", parked: "2026-11-29T01:00:00.000Z" }),
    proj({ id: "c", name: "Parked, no goal", parked: "2026-11-28T01:00:00.000Z", order: 2 }),
    proj({ id: "d", name: "Closed and parked", parked: "2026-11-20T01:00:00.000Z", closed: "2026-11-27T01:00:00.000Z" }),
  ], tasks: [task({ id: "t", project: "b" }), task({ id: "u", project: "b" })] }));
  assert.deepEqual(v.groups.map((g) => [g.name, g.projects.map((p) => p.id)]), [["Goal one", ["a"]]]);
  assert.deepEqual(v.parked.map((p) => p.id), ["b", "c"]);
  assert.equal(v.parkedLabel, "Parked 2");
  assert.equal(v.parked[0].open, 2, "a parked project's tasks still count on its row");
  assert.deepEqual(v.closed.map((p) => p.id), ["d"], "closed wins over parked");
  assert.equal(v.empty, false);
});

test("with only parked projects the list is not empty, and with none the Parked group is not there", () => {
  const only = L.projectsView(list({ projects: [proj({ parked: "2026-11-29T01:00:00.000Z" })] }));
  assert.equal(only.empty, false);
  assert.deepEqual(only.groups, []);
  assert.equal(only.parkedLabel, "Parked 1");
  const none = L.projectsView(list({ projects: [proj()] }));
  assert.deepEqual(none.parked, []);
  assert.equal(none.parkedLabel, "");
});

test("the tab counts stay as they were: a parked project counts, its tasks count", () => {
  const l = list({ projects: [proj({ parked: "2026-11-29T01:00:00.000Z" })], tasks: [task({ project: "p1", due: T })] });
  assert.deepEqual(L.counts(l, T), { today: 1, inbox: 0, projects: 1 });
  assert.equal(L.todayView(l, T).today[0].where, "Taxes");
});

test("a project's screen shows Pick up and Lives in only when written, and the purpose as its own text", () => {
  const full = L.projectView(list({ projects: [proj({ parked: "2026-11-29T01:00:00.000Z", pickup: "pick up the agreements redesign",
    where: "fleet/wayfinder/mini-apps/agreements", purpose: "Line one.\nLine two." })] }), "p1", T);
  assert.equal(full.parked, true);
  assert.equal(full.pickup, "Pick up: pick up the agreements redesign");
  assert.equal(full.where, "Lives in: fleet/wayfinder/mini-apps/agreements");
  assert.equal(full.purpose, "Line one.\nLine two.");
  const bare = L.projectView(list({ projects: [proj()] }), "p1", T);
  assert.equal(bare.parked, false);
  assert.equal(bare.pickup, "");
  assert.equal(bare.where, "");
  assert.equal(bare.purpose, "");
});

test("the purpose and lives in lines split into text and links, a link never takes the full stop after it", () => {
  assert.deepEqual(L.linkParts("See https://isha.sadhguru.org/a?b=1. And (https://x.org/y)\nhttp://z.ca"), [
    { text: "See " }, { url: "https://isha.sadhguru.org/a?b=1" }, { text: ". And (" }, { url: "https://x.org/y" }, { text: ")\n" }, { url: "http://z.ca" },
  ]);
  assert.deepEqual(L.linkParts("fleet/wayfinder/x"), [{ text: "fleet/wayfinder/x" }]);
  assert.deepEqual(L.linkParts(""), []);
  assert.deepEqual(L.linkParts("javascript:alert(1) and https://ok.ca\"onmouseover=x"), [{ text: "javascript:alert(1) and " }, { url: "https://ok.ca" }, { text: "\"onmouseover=x" }]);
});

test("the Edit sheet holds pick up, lives in and purpose, and Save sends only what changed", () => {
  const l = list({ projects: [proj({ pickup: "start", where: "", purpose: "old" })] });
  const f = L.projectForm(l, "p1");
  assert.deepEqual([f.pickup, f.where, f.purpose], ["start", "", "old"]);
  assert.deepEqual(L.projectForm(list({ projects: [proj()] }), "p1").purpose, "", "an old row reads empty");
  const op = L.projectOp("p1", { ...f, where: " ~/repo ", purpose: "Para one.\n\nPara two.  " }, f);
  assert.deepEqual(op, { op: "project.set", id: "p1", where: "~/repo", purpose: "Para one.\n\nPara two." });
  const add = L.projectOp("", { name: "New", what: "", why: "", goal: "", pickup: "here", where: "", purpose: "" });
  assert.deepEqual(add, { op: "project.add", name: "New", what: "", why: "", goal: "", pickup: "here", where: "", purpose: "" });
});

test("park and unpark show at once, and the new fields show at once on an edit", () => {
  const l = list({ projects: [proj()] });
  const p = L.apply(l, { op: "project.set", id: "p1", parked: true }, { now: "2026-11-29T02:00:00.000Z" });
  assert.equal(p.projects[0].parked, "2026-11-29T02:00:00.000Z");
  assert.equal(L.projectsView(p).parked.length, 1);
  assert.equal(L.apply(p, { op: "project.set", id: "p1", parked: false }).projects[0].parked, null);
  const e = L.apply(l, { op: "project.set", id: "p1", pickup: "x", purpose: "y" });
  assert.equal(L.projectView(e, "p1", T).pickup, "Pick up: x");
  assert.equal(l.projects[0].parked, undefined, "the read is left alone");
});

test("the new wording has no dash", () => {
  for (const k of ["parked", "park", "unpark", "pickup", "where", "purpose", "unparked"]) {
    assert.ok(L.WORDS[k], k);
    assert.ok(!/[–—]|--/.test(L.WORDS[k]), k);
  }
});
