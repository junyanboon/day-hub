/* The list (2026-11-28): a to do list shaped like Todoist's, inside the calendar's Deep Work page.
   Junyan: "Let's try by starting to reverse engineer an app like Todoist ... and combine it directly into my app
   calendar app". Structure only: tasks first with a round circle, three places to look (Today, Inbox, Projects), a round
   add button, a project as a plain row that opens its own screen. What Todoist lacks and he asked for ("I need context.
   What project is it connected to? What is the purpose behind it."): a project's screen opens with what it is, why,
   and the goal it is part of. A why is only ever his own words; with none on file it reads "not written yet".

   The list lives on the server (still-api GET and POST /planner/list):
     goal     {id, name, sentence}                       his goals, from the read only
     project  {id, name, what, why, goal, order, closed, added, parked, pickup, where, purpose}
     task     {id, title, note, project, due, order, done, added, by, link}
   done and closed come back as a time or null; a read also holds tasks ticked and projects closed in the last 14 days.

   Parked (2026-11-29, d44 "44 yes"; d50 "collapsed so I can read it later"): a parked project is still open but leaves
   its goal group for one folded "Parked N" group; its screen shows "Pick up:" and "Lives in:" when written, and a
   folded Purpose. Old rows without these fields read as unparked and empty.

   These are the rules as plain functions, so still/test/deep-list.test.mjs can check them in node; calendar.html draws
   them. Every rule takes today ("YYYY-MM-DD", the calendar's own day) as an argument: none reads the clock. */
(function (root) {
  "use strict";
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  /** Every fixed wording of the page, in one place (real wording, no dashes, fewest words). */
  const WORDS = {
    tabs: { today: "Today", inbox: "Inbox", projects: "Projects" },
    overdue: "Overdue", today: "Today", inbox: "Inbox", inboxSub: "Not in a project yet",
    noToday: "Nothing due today. Tap + to add a task.", noInbox: "Inbox is empty. Tap + to add a task.",
    noProjects: "No projects yet. Add your first one.", noTasks: "No tasks yet. Add the first one.",
    addProject: "+ Add project", addTask: "+ Add task", noGoalGroup: "No goal yet",
    noWhat: "not written yet", noWhy: "not written yet", noGoal: "no goal yet",
    what: "What it is", why: "Why", partOf: "Part of", name: "Name", project: "Project", day: "Day",
    titleHint: "Task", noteHint: "Note", newTask: "New task", task: "Task", newProject: "New project", edit: "Edit",
    add: "Add", save: "Save", del: "Delete", close: "Close project", reopen: "Reopen project", closedTag: "Closed",
    pick: "Pick a day", noDay: "No day", tomorrow: "Tomorrow", yesterday: "Yesterday",
    done: "Done", notDone: "Not done", deleted: "Deleted", closed: "Closed", added: "Added", undo: "Undo",
    loading: "Loading the list…", loadFail: "Could not load the list", savedCopy: "Showing the saved copy.", retry: "Try again", notSaved: "Not saved. Try again.",
    parked: "Parked", park: "Park", unpark: "Unpark", unparked: "Unparked", pickup: "Pick up", where: "Lives in", purpose: "Purpose",
    back: "Calendar", backProjects: "Projects", addAria: "Add a task", closeAria: "Close", blocks: "Next Deep Work blocks", noBlocks: "None planned. Add one on the calendar.",
  };

  const arr = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
  /** A read, a reply or a saved copy as a list that is safe to draw. Anything else is an empty list. */
  function normalize(d) {
    const x = d && typeof d === "object" ? d : {};
    return { goals: arr(x.goals), projects: arr(x.projects), tasks: arr(x.tasks), at: typeof x.at === "string" ? x.at : "" };
  }
  /** Is this reply the list? Only then may it replace what he has: a page of something else answered with a 200 is not. */
  const isList = (d) => !!d && typeof d === "object" && Array.isArray(d.tasks) && Array.isArray(d.projects);
  const byOrder = (a, b) => (+a.order || 0) - (+b.order || 0) || String(a.added || "").localeCompare(String(b.added || ""));
  const addDays = (d, n) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "");

  /** A day as he reads it: Today, Tomorrow, Yesterday, else "Thu Dec 3", with the year when it is not this year. */
  function dayLabel(due, today) {
    if (!isDay(due)) return "";
    if (due === today) return WORDS.today;
    if (due === addDays(today, 1)) return WORDS.tomorrow;
    if (due === addDays(today, -1)) return WORDS.yesterday;
    const [y, m, d] = due.split("-").map(Number);
    return `${DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${MON[m - 1]} ${d}${String(y) !== String(today).slice(0, 4) ? ", " + y : ""}`;
  }
  /** A date with no Today or Tomorrow, for the Overdue group and the picked day chip. */
  function dateLabel(due, today) {
    if (!isDay(due)) return "";
    const [y, m, d] = due.split("-").map(Number);
    return `${DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${MON[m - 1]} ${d}${String(y) !== String(today).slice(0, 4) ? ", " + y : ""}`;
  }

  /** One task as a row: where is its project's name (Inbox when it has none), "" inside a project's own screen. */
  function row(l, t, today, o = {}) {
    const p = l.projects.find((x) => x.id === t.project);
    const late = isDay(t.due) && t.due < today;
    return { id: t.id, title: String(t.title || ""), note: String(t.note || ""), day: o.date ? dateLabel(t.due, today) : dayLabel(t.due, today), late,
      where: o.where === false ? "" : p ? String(p.name || "") : WORDS.inbox, done: !!t.done, wait: !!t.wait };
  }
  const openTasks = (l) => l.tasks.filter((t) => !t.done);
  const inInbox = (l, t) => !t.project || !l.projects.some((p) => p.id === t.project);

  /** Today: what is due today, and above it what is overdue, oldest day first. */
  function todayView(d, today) {
    const l = normalize(d), open = openTasks(l).filter((t) => isDay(t.due));
    return {
      overdue: open.filter((t) => t.due < today).sort((a, b) => a.due.localeCompare(b.due) || byOrder(a, b)).map((t) => row(l, t, today, { date: true })),
      today: open.filter((t) => t.due === today).sort(byOrder).map((t) => row(l, t, today)),
    };
  }
  /** Inbox: open tasks not in a project yet (a task whose project is not in the read counts as not placed). */
  function inboxView(d, today) {
    const l = normalize(d);
    return openTasks(l).filter((t) => inInbox(l, t)).sort(byOrder).map((t) => row(l, t, today, { where: false }));
  }
  /** Projects: open ones grouped under the goal each is part of, goals in the server's order, "No goal yet" last. */
  function projectsView(d) {
    const l = normalize(d), live = l.projects.filter((p) => !p.closed).sort(byOrder), open = live.filter((p) => !p.parked);
    const line = (p) => ({ id: p.id, name: String(p.name || ""), what: String(p.what || ""), open: l.tasks.filter((t) => !t.done && t.project === p.id).length });
    const known = new Set(l.goals.map((g) => g.id));
    const groups = l.goals.map((g) => ({ goal: g.id, name: String(g.name || ""), projects: open.filter((p) => p.goal === g.id).map(line) })).filter((g) => g.projects.length);
    const loose = open.filter((p) => !known.has(p.goal)).map(line);
    if (loose.length) groups.push({ goal: "", name: WORDS.noGoalGroup, projects: loose });
    const closed = l.projects.filter((p) => p.closed).sort((a, b) => String(b.closed).localeCompare(String(a.closed))).map(line);
    const parked = live.filter((p) => p.parked).map(line);
    return { groups, parked, parkedLabel: parked.length ? `${WORDS.parked} ${parked.length}` : "", closed, closedLabel: closed.length ? `${closed.length} closed` : "", empty: !live.length };
  }
  /** One project's screen: its three lines, its open tasks in order, its finished ones newest first. Null when it is gone. */
  function projectView(d, id, today) {
    const l = normalize(d), p = l.projects.find((x) => x.id === id);
    if (!p) return null;
    const g = l.goals.find((x) => x.id === p.goal), mine = l.tasks.filter((t) => t.project === id);
    const done = mine.filter((t) => t.done).sort((a, b) => String(b.done).localeCompare(String(a.done)));
    return { id, name: String(p.name || ""), closed: !!p.closed, parked: !p.closed && !!p.parked, wait: !!p.wait,
      pickup: p.pickup ? `${WORDS.pickup}: ${p.pickup}` : "", where: p.where ? `${WORDS.where}: ${p.where}` : "", purpose: String(p.purpose || ""), has: { what: !!p.what, why: !!p.why, goal: !!g },
      what: p.what ? String(p.what) : `${WORDS.what}: ${WORDS.noWhat}`,
      why: `${WORDS.why}: ${p.why ? p.why : WORDS.noWhy}`,
      partOf: `${WORDS.partOf}: ${g ? g.name : WORDS.noGoal}`,
      open: mine.filter((t) => !t.done).sort(byOrder).map((t) => row(l, t, today, { where: false })),
      done: done.map((t) => row(l, t, today, { where: false })),
      doneLabel: done.length ? `${done.length} done` : "" };
  }
  /** The numbers on the three tabs. */
  function counts(d, today) {
    const l = normalize(d), open = openTasks(l);
    return { today: open.filter((t) => isDay(t.due) && t.due <= today).length, inbox: open.filter((t) => inInbox(l, t)).length, projects: l.projects.filter((p) => !p.closed).length };
  }

  /** A new task's sheet: the project he is in, else none; due today when he is on Today, else no day. */
  const draft = (view, pid, today) => ({ title: "", note: "", project: view === "project" ? pid || "" : "", due: view === "today" ? today : "" });
  function taskForm(d, id) {
    const l = normalize(d), t = l.tasks.find((x) => x.id === id);
    /* a project that is no longer in the list is shown as none, so the sheet opens the way its pick box reads */
    const has = t && l.projects.some((p) => p && p.id === t.project);
    return t ? { title: String(t.title || ""), note: String(t.note || ""), project: has ? String(t.project) : "", due: isDay(t.due) ? t.due : "" } : null;
  }
  /** A project's own text for the Edit sheet: empty stays empty (the "not written yet" words are for showing only). */
  function projectForm(d, id) {
    const l = normalize(d), p = l.projects.find((x) => x.id === id);
    const has = p && l.goals.some((g) => g && g.id === p.goal);
    const s = (k) => String((p && p[k]) || "");
    return { name: s("name"), what: s("what"), why: s("why"), goal: has ? String(p.goal) : "", pickup: s("pickup"), where: s("where"), purpose: s("purpose") };
  }
  /** The day chips of the task sheet. The third opens the phone's own day picker and shows the day once one is picked. */
  function dayChips(due, today) {
    const tom = addDays(today, 1), other = isDay(due) && due !== today && due !== tom;
    return [{ v: today, label: WORDS.today, on: due === today }, { v: tom, label: WORDS.tomorrow, on: due === tom },
      { v: "pick", label: other ? dateLabel(due, today) : WORDS.pick, on: other }, { v: "", label: WORDS.noDay, on: !isDay(due) }];
  }
  /** The project box of the task sheet: Inbox, then the open projects, and the task's own project even when closed. */
  function projectChoices(d, current) {
    const l = normalize(d);
    const open = l.projects.filter((p) => !p.closed).sort(byOrder), cur = l.projects.find((p) => p.id === current && p.closed);
    return [{ id: "", name: WORDS.inbox }, ...open.concat(cur ? [cur] : []).map((p) => ({ id: p.id, name: String(p.name || "") }))];
  }
  const goalChoices = (d) => [{ id: "", name: WORDS.noGoalGroup }, ...normalize(d).goals.map((g) => ({ id: g.id, name: String(g.name || "") }))];

  const text = (v) => String(v == null ? "" : v).trim();
  const taskBody = (f) => ({ title: text(f.title), note: text(f.note), project: f.project || "", due: isDay(f.due) ? f.due : "" });
  const projectBody = (f) => ({ name: text(f.name), what: text(f.what), why: text(f.why), goal: f.goal || "", pickup: text(f.pickup), where: text(f.where), purpose: text(f.purpose) });
  /** Only the boxes he changed since the sheet opened (was), so a save never writes over a change made somewhere else. */
  const changed = (b, was) => Object.fromEntries(Object.entries(b).filter(([k, v]) => v !== was[k]));
  /** What a task sheet sends: task.add (by junyan) for a new one; for an old one task.set with what changed since the
      sheet opened (was), or every box when was is not given. Null when the title is empty. */
  function taskOp(id, f, was) {
    const b = taskBody(f);
    if (!b.title) return null;
    return id ? { op: "task.set", id, ...(was ? changed(b, taskBody(was)) : b) } : { op: "task.add", ...b, by: "junyan" };
  }
  /** What a project sheet sends, the same way. Null when the name is empty. */
  function projectOp(id, f, was) {
    const b = projectBody(f);
    if (!b.name) return null;
    return id ? { op: "project.set", id, ...(was ? changed(b, projectBody(was)) : b) } : { op: "project.add", ...b };
  }
  /** A save that changes nothing: there is nothing to send. */
  const idle = (op) => !!op && Object.keys(op).every((k) => k === "op" || k === "id");

  /** The list with one change applied, so the page shows it before the server answers. The read itself is left alone.
      o.tmp is the stand-in id of a row just added (wait: true until the server's reply names it); o.now is the time. */
  function apply(d, op, o = {}) {
    const l = normalize(d), tasks = l.tasks.map((t) => ({ ...t })), projects = l.projects.map((p) => ({ ...p }));
    const { op: kind, id, ...f } = op || {}, now = o.now || "";
    const last = (list) => list.reduce((m, x) => Math.max(m, +x.order || 0), 0) + 1;
    const flag = (x, key) => { if (key in f) { x[key] = f[key] ? now || x[key] || "now" : null; } };
    if (kind === "task.add") tasks.push({ id: o.tmp, title: f.title || "", note: f.note || "", project: f.project || "", due: f.due || "", order: last(tasks), done: null, added: now, by: f.by || "", link: f.link || "", wait: true });
    else if (kind === "task.set") { const t = tasks.find((x) => x.id === id); if (t) { const { done, ...rest } = f; Object.assign(t, rest); flag(t, "done"); } }
    else if (kind === "task.del") return { ...l, tasks: tasks.filter((t) => t.id !== id), projects };
    else if (kind === "project.add") projects.push({ id: o.tmp, name: f.name || "", what: f.what || "", why: f.why || "", goal: f.goal || "", order: last(projects), closed: null, added: now,
      parked: null, pickup: f.pickup || "", where: f.where || "", purpose: f.purpose || "", wait: true });
    else if (kind === "project.set") { const p = projects.find((x) => x.id === id); if (p) { const { closed, parked, ...rest } = f; Object.assign(p, rest); flag(p, "closed"); flag(p, "parked"); } }
    else if (kind === "project.del") return { ...l, projects: projects.filter((p) => p.id !== id), tasks: tasks.map((t) => (t.project === id ? { ...t, project: "" } : t)) };
    return { ...l, tasks, projects };
  }
  /** The id the server gave the row an add made: the one in its reply that was not there before. When more than one
      is new (something else added a row meanwhile), the one that carries his words (op); else the last. "" when none. */
  function newId(before, after, kind, op) {
    const proj = kind === "project.add", key = proj ? "projects" : "tasks", had = new Set(normalize(before)[key].map((x) => x.id));
    const fresh = normalize(after)[key].filter((x) => !had.has(x.id));
    const same = (x) => (proj ? x.name === op.name : x.title === op.title && (x.project || "") === (op.project || "") && (x.due || "") === (op.due || ""));
    const mine = op && fresh.length > 1 ? fresh.filter(same) : [];
    const pick = mine.length ? mine : fresh;
    return pick.length ? pick[pick.length - 1].id : "";
  }
  /** Does a change waiting to be sent name this stand-in id (as its own id, or as a task's project)? */
  const uses = (op, tmp) => !!op && (op.id === tmp || op.project === tmp);
  /** The same change with a stand-in id swapped for the real one. */
  function remap(op, tmp, real) {
    const x = { ...op };
    if (x.id === tmp) x.id = real;
    if (x.project === tmp) x.project = real;
    return x;
  }

  /** A purpose or lives in line as plain text and http(s) links, so the page can draw links he can tap and escape the
      rest. A link stops at a space, quote or bracket, and never takes the full stop or bracket written after it. */
  function linkParts(v) {
    const s = String(v == null ? "" : v), out = [], re = /https?:\/\/[^\s"'<>`\\]+/gi;
    let at = 0, m;
    const push = (x) => { if (x.text && out.length && out[out.length - 1].text != null) out[out.length - 1].text += x.text; else if (x.text || x.url) out.push(x); };
    while ((m = re.exec(s))) {
      const url = m[0].replace(/[.,;:!?)\]]+$/, ""), end = m.index + url.length;
      if (!/^https?:\/\/[^/]/i.test(url)) continue;
      push({ text: s.slice(at, m.index) }); push({ url }); at = end; re.lastIndex = end;
    }
    push({ text: s.slice(at) });
    return out;
  }

  root.DeepList = { linkParts, WORDS, normalize, dayLabel, todayView, inboxView, projectsView, projectView, counts, draft, taskForm, projectForm,
    dayChips, projectChoices, goalChoices, taskOp, projectOp, idle, isList, apply, newId, uses, remap };
})(typeof window !== "undefined" ? window : globalThis);
