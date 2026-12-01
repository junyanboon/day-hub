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
  assert.deepEqual(v.groups[1].projects[0], { id: "p1", name: "Taxes", line: "File the 2026 return", day: "", open: 2 });
  assert.equal(v.groups[0].projects[1].open, 0);
  assert.deepEqual(v.closed.map((p) => p.name), ["Finished"]);
  assert.equal(v.empty, false);
  assert.equal(L.projectsView(list()).empty, true);
});

test("a project's screen says what it is, and never makes up a why or a goal", () => {
  const bare = L.projectView(list({ projects: [proj()] }), "p1", T);
  assert.deepEqual([bare.name, bare.what, bare.has.what, bare.goal.empty, bare.purpose.empty], ["Taxes", "What it is: not written yet", false, "No goal picked yet.", "Not written yet."]);
  const full = L.projectView(list({ projects: [proj({ what: "File the 2026 return", why: "So April is calm", goal: "g2" })] }), "p1", T);
  assert.deepEqual([full.what, full.has.what, full.goal.name, full.purpose.words], ["File the 2026 return", true, "Goal two", "So April is calm"]);
  assert.equal(L.projectView(list({ projects: [proj({ goal: "g9" })] }), "p1", T).goal.empty, "No goal picked yet.", "a goal that is gone is no goal");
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
// 'Pick up:' line of its own". d50: "what you found goes into the project (collapsed so I can read it later)".
test("a parked project leaves its goal group and sits in the Parked group, which says how many", () => {
  const v = L.projectsView(list({ projects: [
    proj({ id: "a", name: "Live one", goal: "g1" }),
    proj({ id: "b", name: "Paper forms app", goal: "g1", parked: "2026-11-29T01:00:00.000Z" }),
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

test("a parked project's screen says so, and keeps its pick up words, lives in line and longer answer as written", () => {
  const full = L.projectView(list({ projects: [proj({ parked: "2026-11-29T01:00:00.000Z", pickup: "pick up the agreements redesign",
    where: "fleet/wayfinder/mini-apps/agreements", purpose: "Line one.\nLine two." })] }), "p1", T);
  assert.equal(full.parked, true);
  assert.equal(full.pickup, "pick up the agreements redesign");
  assert.equal(full.plan.where, "Lives in: fleet/wayfinder/mini-apps/agreements");
  assert.equal(full.purpose.longer, "Line one.\nLine two.");
  const bare = L.projectView(list({ projects: [proj()] }), "p1", T);
  assert.deepEqual([bare.parked, bare.pickup, bare.plan.where, bare.purpose.longer], [false, "", "", ""]);
});

test("the purpose and lives in lines split into text and links, a link never takes the full stop after it", () => {
  assert.deepEqual(L.linkParts("See https://example.org/a?b=1. And (https://x.org/y)\nhttp://z.ca"), [
    { text: "See " }, { url: "https://example.org/a?b=1" }, { text: ". And (" }, { url: "https://x.org/y" }, { text: ")\n" }, { url: "http://z.ca" },
  ]);
  assert.deepEqual(L.linkParts("fleet/wayfinder/x"), [{ text: "fleet/wayfinder/x" }]);
  assert.deepEqual(L.linkParts("“See https://x.org/a”"), [{ text: "“See " }, { url: "https://x.org/a" }, { text: "”" }], "a closing quote mark after a link is not part of the link");
  assert.deepEqual(L.linkParts(view({ why: "See https://x.org/a" }).purpose.quote)[1], { url: "https://x.org/a" });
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
  assert.deepEqual([L.projectView(e, "p1", T).pickup, L.projectView(e, "p1", T).purpose.longer], ["x", "y"]);
  assert.equal(l.projects[0].parked, undefined, "the read is left alone");
});

test("the new wording has no dash", () => {
  for (const k of ["parked", "park", "unpark", "pickup", "where", "purpose", "unparked"]) {
    assert.ok(L.WORDS[k], k);
    assert.ok(!/[–—]|--/.test(L.WORDS[k]), k);
  }
});

// ── See what is happening (2026-11-30, project manager slice 01). Junyan, pm3: every row says
// what is happening to its project. Spec: fleet/wayfinder/mini-apps/project-list/manager/SPEC.md.
// The store adds now (the line a chat writes) and nowAt (when the line or the pieces last changed).
test("a project's row says what is happening and the day it was written; with no Now line it says what the project is, and no day", () => {
  const v = L.projectsView(list({ projects: [
    proj({ id: "a", name: "Garden shed", what: "A shed for the tools", now: "The floor is in. Walls are next.", nowAt: "2026-11-27T15:00:00.000Z", order: 1 }),
    proj({ id: "b", name: "Recipe box", what: "Sort the recipe cards", order: 2 }),
    proj({ id: "c", name: "Bare", order: 3 }),
  ] }), { today: T });
  assert.deepEqual(v.groups[0].projects, [
    { id: "a", name: "Garden shed", line: "The floor is in. Walls are next.", day: "Updated Nov 27", open: 0 },
    { id: "b", name: "Recipe box", line: "Sort the recipe cards", day: "", open: 0 },
    { id: "c", name: "Bare", line: "", day: "", open: 0 },
  ]);
});

test("the day is his own day in Toronto, shows only beside a Now line, and is never a broken date", () => {
  const day = (o, opt = { today: T }) => L.projectsView(list({ projects: [proj({ what: "What it is", ...o })] }), opt).groups[0].projects[0].day;
  assert.equal(day({ now: "Late evening line", nowAt: "2026-12-01T03:30:00.000Z" }), "Updated Nov 30", "10:30 PM on Nov 30 in Toronto");
  assert.equal(day({ now: "Line", nowAt: "2025-12-31T17:00:00.000Z" }), "Updated Dec 31, 2025", "another year says so");
  assert.equal(day({ now: "Line" }), "", "a line with no time shows no day");
  assert.equal(day({ now: "Line", nowAt: null }), "");
  assert.equal(day({ now: "Line", nowAt: "not a time" }), "");
  assert.equal(day({ now: "", nowAt: "2026-11-27T15:00:00.000Z" }), "", "no line, no day");
  assert.equal(day({ now: "   ", nowAt: "2026-11-27T15:00:00.000Z" }), "");
  assert.equal(day({ now: "Line", nowAt: "2026-11-27T15:00:00.000Z" }, { today: T, tz: "No/Such_Zone" }), "Updated Nov 27", "a zone the phone does not know falls back to Toronto");
  assert.equal(day({ now: "Line", nowAt: "2026-11-27T02:00:00.000Z" }, { today: T, tz: "Asia/Tokyo" }), "Updated Nov 27", "the page's own zone when it has one");
  assert.equal(day({ now: "Line", nowAt: "2026-11-27T15:00:00.000Z" }, {}), "Updated Nov 27", "with no today given, no year");
  const row = L.projectsView(list({ projects: [proj({ what: "What it is", now: "  ", nowAt: "2026-11-27T15:00:00.000Z" })] }), { today: T }).groups[0].projects[0];
  assert.equal(row.line, "What it is", "a Now line of only spaces is no line");
});

test("a parked project's row carries its line and day too", () => {
  const v = L.projectsView(list({ projects: [proj({ parked: "2026-11-29T01:00:00.000Z", what: "Old plan", now: "Waiting on the paint.", nowAt: "2026-11-26T20:00:00.000Z" })] }), { today: T });
  assert.deepEqual(v.parked, [{ id: "p1", name: "Taxes", line: "Waiting on the paint.", day: "Updated Nov 26", open: 0 }]);
});

// Changed 10:29 PM the same day. A project's screen is his four parts in his order: how it furthers
// his goal, its purpose, the plan to get there, the progress. Four blocks, always open.
const view = (o, opt) => L.projectView(list({ projects: [proj(o)] }), "p1", T, opt);
const PIECES = [{ title: "Dig the base", state: "done" }, { title: "Lay the floor", state: "done" }, { title: "Raise the walls", state: "built" },
  { title: "Fit the roof", state: "doing" }, { title: "Hang the door", state: "todo" }, { title: "Paint it", state: "todo" }, { title: "Move the tools in", state: "todo" }];

test("Goal: the goal's name, its sentence word for word and how this project helps it; each empty part says so", () => {
  assert.deepEqual(view({ goal: "g2", serves: "  A dry place for the tools means less to replace.  " }).goal,
    { name: "Goal two", sentence: "Second test goal.", quote: "“Second test goal.”", helps: "How this helps: A dry place for the tools means less to replace.", empty: "" });
  const bare = L.projectView(list({ goals: [{ id: "g7", name: "Bare goal" }], projects: [proj({ goal: "g7" })] }), "p1", T).goal;
  assert.deepEqual([bare.name, bare.sentence, bare.quote], ["Bare goal", "", ""], "a goal with no sentence draws no empty pair of quotes");
  assert.equal(view({ goal: "g2" }).goal.helps, "How this helps: not written yet.");
  assert.equal(view({ goal: "g2", serves: "Not written yet." }).goal.helps, "How this helps: not written yet.");
  assert.deepEqual(view({ serves: "A line with no goal" }).goal, { name: "", sentence: "", quote: "", helps: "", empty: "No goal picked yet." });
  assert.deepEqual(view({ goal: "g9" }).goal, { name: "", sentence: "", quote: "", helps: "", empty: "No goal picked yet." }, "a goal that is gone is no goal");
});

test("Purpose: his own words in quotes; the longer answer shows only when it is filled", () => {
  assert.deepEqual(view({ why: " So the tools stay dry. " }).purpose, { words: "So the tools stay dry.", quote: "“So the tools stay dry.”", empty: "", longer: "" });
  assert.deepEqual(view({ why: "w", purpose: "Para one.\n\nPara two." }).purpose, { words: "w", quote: "“w”", empty: "", longer: "Para one.\n\nPara two." });
  assert.deepEqual(view({}).purpose, { words: "", quote: "", empty: "Not written yet.", longer: "" });
  assert.deepEqual(view({ why: "  ", purpose: " \n " }).purpose, { words: "", quote: "", empty: "Not written yet.", longer: "" });
  for (const w of ['"So the tools stay dry." (You, Nov 30)', "“Dry tools.”", "'Dry tools'"])
    assert.equal(view({ why: w }).purpose.quote, w, "words saved with their own quote marks are not quoted twice");
  assert.deepEqual([view({ now: { a: 1 } }).progress.now, view({ serves: ["x"], goal: "g1" }).goal.helps, view({ pieces: [{ title: {}, state: "todo" }] }).plan.pieces.length],
    ["", "How this helps: not written yet.", 0], "an odd shape from the store reads as empty, never as [object Object]");
  for (const w of ["not written yet", "Not written yet.", "  NOT WRITTEN YET  ", "Why: not written yet"])
    assert.equal(view({ why: w }).purpose.empty, "Not written yet.", `"${w}" on a live row counts as empty`);
  assert.equal(view({ why: "Not written yet, but soon" }).purpose.words, "Not written yet, but soon", "real words that start that way stay");
});

test("Plan: the pieces in the order given, each with its mark and one state word, then where it lives", () => {
  const p = view({ pieces: PIECES, where: "notes/shed" }).plan;
  assert.equal(p.head, "Plan · 7 pieces");
  assert.deepEqual(p.pieces.map((x) => [x.mark, x.title, x.word, x.state]), [
    ["✓", "Dig the base", "Done", "done"], ["✓", "Lay the floor", "Done", "done"], ["●", "Raise the walls", "Built, not live", "built"],
    ["◐", "Fit the roof", "In progress", "doing"], ["○", "Hang the door", "Not started", "todo"], ["○", "Paint it", "Not started", "todo"], ["○", "Move the tools in", "Not started", "todo"]]);
  assert.deepEqual([p.empty, p.where], ["", "Lives in: notes/shed"]);
  assert.equal(view({ pieces: [{ title: "Only one", state: "todo" }] }).plan.head, "Plan · 1 piece");
  assert.deepEqual(view({}).plan, { head: "Plan", pieces: [], empty: "No plan yet.", where: "" });
  assert.deepEqual(view({ where: "notes/shed" }).plan, { head: "Plan", pieces: [], empty: "No plan yet.", where: "Lives in: notes/shed" });
  const odd = view({ pieces: [{ title: " Kept ", state: "later" }, { title: "  ", state: "done" }, null, "words", { state: "done" }, { title: "No state" }] }).plan;
  assert.deepEqual(odd.pieces.map((x) => [x.title, x.state, x.word]), [["Kept", "todo", "Not started"], ["No state", "todo", "Not started"]], "a state the page does not know reads Not started; a piece with no title is dropped");
  assert.deepEqual(view({ pieces: "no" }).plan.pieces, []);
});

test("Progress: only done counts, so 1 built and 2 done of 7 reads 2 of 7 done; the Now line and its day sit under it", () => {
  const g = view({ pieces: PIECES, now: "The floor is in. Walls are next.", nowAt: "2026-11-27T15:00:00.000Z" }).progress;
  assert.deepEqual(g, { tally: "2 of 7 done", pct: 29, now: "Now: The floor is in. Walls are next.", day: "Updated Nov 27", empty: "" });
  assert.deepEqual(view({ pieces: PIECES.map((x) => ({ ...x, state: "todo" })) }).progress, { tally: "0 of 7 done", pct: 0, now: "", day: "", empty: "" });
  assert.deepEqual(view({ pieces: [{ title: "a", state: "done" }] }).progress, { tally: "1 of 1 done", pct: 100, now: "", day: "", empty: "" });
  assert.deepEqual(view({ now: "Only a line", nowAt: "2026-11-27T15:00:00.000Z" }).progress, { tally: "", pct: 0, now: "Now: Only a line", day: "Updated Nov 27", empty: "" });
  assert.deepEqual(view({ nowAt: "2026-11-27T15:00:00.000Z" }).progress, { tally: "", pct: 0, now: "", day: "", empty: "Nothing done yet." }, "an old row: no line, so no day");
  assert.equal(view({ now: "Line", nowAt: "2026-11-27T02:00:00.000Z" }, { tz: "Asia/Tokyo" }).progress.day, "Updated Nov 27");
});

test("a project's screen holds the words that start a chat, as written", () => {
  assert.equal(view({ pickup: "  pick up the shed project  " }).pickup, "pick up the shed project", "the words to paste, with no label in front");
  assert.equal(view({}).pickup, "");
});

test("the labels of piece 1 are the spec's own wording, with no dash", () => {
  const W = L.WORDS;
  assert.deepEqual([W.pickupChat, W.copy, W.copied, W.todo, W.addTodo, W.goalHead, W.purpose, W.planHead, W.progressHead, W.longer, W.now, W.updated, W.parked, W.addProject, W.backProjects],
    ["Pick up in a chat", "Copy", "Copied", "To do", "+ Add a to-do", "Goal", "Purpose", "Plan", "Progress", "The longer answer", "Now", "Updated", "Parked", "+ Add project", "Projects"]);
  assert.equal(W.copyHint, "Paste these words into a new chat.");
  assert.equal(W.copyFail, "Press and hold the words to copy them.");
  const l = list({ projects: [proj({ now: "Line", nowAt: "2025-11-27T15:00:00.000Z", pieces: PIECES, serves: "s", why: "w", goal: "g1", where: "x", purpose: "y", pickup: "z", parked: "2026-11-27T15:00:00.000Z" }), proj({ id: "p2" })] });
  assert.doesNotMatch(JSON.stringify([L.projectsView(l, { today: T }), L.projectView(l, "p1", T), L.projectView(l, "p2", T), W]), /[‒-―]| - |--/);
});

test("the Parked group starts open and remembers if he folds it", () => {
  assert.equal(L.parkedOpen(null), true, "nothing saved yet: open, so parked projects are not hidden");
  assert.equal(L.parkedOpen(L.parkedSaved(false)), false, "folded stays folded");
  assert.equal(L.parkedOpen(L.parkedSaved(true)), true);
  assert.equal(L.parkedOpen("junk"), true);
  assert.equal(L.parkedSaved(false), "folded");
  assert.equal(L.parkedSaved(true), null, "open is the start, so nothing is kept for it");
  assert.equal(L.foldLabel(true, "Parked 7"), "▾ Parked 7");
  assert.equal(L.foldLabel(false, "The longer answer"), "▸ The longer answer");
});
