// The list on the calendar's Deep Work page (slice 02, 2026-11-28), on a phone 375 wide, against the dev server's fake
// GET and POST /planner/list (the route contract in fleet/wayfinder/mini-apps/project-list/SPEC.md § The store).
// Junyan: "Let's try by starting to reverse engineer an app like Todoist ... and combine it directly into my app
// calendar app" and "I need context. What project is it connected to? What is the purpose behind it."
// It walks the page the way he will: tap the triple bar (☰), tap "🎯 Deep Work", then
//   the three views and their one plain line when empty; the round + and its sheet (Enter saves and keeps it open);
//   tick, "Done" with Undo; a task's own sheet (day chips, Delete); a project (its screen always shows what it is,
//   "Why:" and "Part of:", with "not written yet" and "no goal yet" when empty), Edit, Close project;
//   Overdue above Today with the day in red; the server slow, down, and refusing a change.
// It measures what the slice asks for: no sideways scroll (with one long unbroken title, note and why), every button
// and box at least 44 high, and a tap never changing a row's, a tab's or a day chip's height. The numbers are printed.
// The browser clock is pinned to a Toronto evening (20:30 on Fri 2026-11-13, when it is already the 14th in UTC), so
// "today" can only come out right if it is read on the Toronto clock.
// Not part of `node --test`: it needs playwright-core and the test browser (`sh scripts/install-test-browser.sh`).
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-deep-list.e2e.mjs
//   SHOTS=<folder> also saves pictures (375 wide) of a small tidy list: Today, Projects, a project's screen, the add
//   sheet, and Today on the light look.
import { spawn } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { mkdirSync } from "node:fs";

const require = createRequire(path.join(process.env.PW_DIR || process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
import { launchTestBrowser } from "../helpers/test-browser.mjs";
import { serverReady } from "../helpers/dev-server.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = +(process.env.PORT || 8831), BASE = `http://localhost:${PORT}`;
const URL_ = `${BASE}/still/calendar.html?api=${encodeURIComponent(BASE)}`;
const SHOTS = process.env.SHOTS || "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const flat = (s) => String(s || "").replace(/\s+/g, " ").trim();
const LONG = "Supercalifragilisticexpialidocious".repeat(4);   // one unbroken word, far wider than the phone

const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };

const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"] });
await serverReady(server);
const browser = await launchTestBrowser(chromium);

/* the fake list, from outside the page: its mode, what it holds and every change it was sent */
const dev = (q = "") => fetch(`${BASE}/__dev/list${q}`).then((r) => r.json());
const post = (op) => fetch(`${BASE}/planner/list`, { method: "POST", headers: { "content-type": "application/json", "x-quest-key": "test" }, body: JSON.stringify(op) }).then((r) => r.json());

const PHONE = { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: "America/Toronto" };
async function open(ctx, { at = "2026-11-14T01:30:00Z" } = {}) {
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date(at) });
  page.errors = []; page.on("pageerror", (e) => page.errors.push(e.message));
  await page.addInitScript(() => { localStorage.setItem("quest-key", "test"); });
  await page.goto(URL_); await page.waitForSelector("#title", { state: "attached" }); await sleep(500);
  return page;
}
/** The way in on a phone (pl50): the triple bar opens the menu sheet, "🎯 Deep Work" is in it. */
async function enter(page) {
  await page.locator("#panelBtn").tap();
  await page.waitForFunction(() => document.body.classList.contains("popen"), null, { timeout: 4000 }); await sleep(350);
  await page.locator('#pbody [data-page="deep"]').tap();
  await page.waitForSelector("#page .dl-in", { timeout: 4000 }); await sleep(250);
}
const text = (page, sel = "#page") => page.evaluate((s) => document.querySelector(s)?.innerText || "", sel).then(flat);
const tab = (page, v) => page.locator(`#page .dl-tabs [data-v="${v}"]`).tap().then(() => sleep(150));
/** Every task and project row on screen: its title and its height. */
const rows = (page) => page.evaluate(() => [...document.querySelectorAll("#page .dl-list .dl-row:not(.dl-addrow)")].map((r) => ({ t: r.querySelector(".dl-t")?.textContent || r.textContent.trim(), h: Math.round(r.getBoundingClientRect().height * 10) / 10 })));
const heights = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((r) => Math.round(r.getBoundingClientRect().height * 10) / 10), sel);
/** What he can tap or type in, in the list's own parts, that is under 44 high (the empty list is a pass). */
const small = (page) => page.evaluate(() => [...document.querySelectorAll("#page button,#page input,#page select,#page textarea,#page a,#dlLayer button,#dlLayer input:not(#dlPick),#dlLayer select,#dlLayer textarea,#dlLayer label[data-on]")]
  .filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== "hidden")
  .map((el) => ({ what: (el.id ? "#" + el.id : el.className || el.tagName) + " " + (el.textContent || "").trim().slice(0, 18), h: Math.round(el.getBoundingClientRect().height * 10) / 10 })).filter((x) => x.h < 44));
/** Sideways room: how far the page, the list's column and each fixed piece reach past the 375 wide screen (0 = none). */
const wide = (page) => page.evaluate(() => {
  const w = innerWidth, over = (el) => (el && el.getClientRects().length ? Math.max(0, Math.round(el.getBoundingClientRect().right - w), Math.round(-el.getBoundingClientRect().left)) : 0);
  const pg = document.querySelector("#page"), sh = document.querySelector(".dl-sheet");
  return { doc: document.documentElement.scrollWidth - w, page: pg.scrollWidth - pg.clientWidth, sheet: sh ? Math.max(over(sh), sh.scrollWidth - sh.clientWidth) : 0, plus: over(document.querySelector("#dlFab")), toast: over(document.querySelector(".dl-toast")),
    inside: [...document.querySelectorAll("#page .dl-in *, .dl-sheet *")].filter((el) => el.getClientRects().length && el.getBoundingClientRect().right > w + 0.5 && !el.closest(".dl-t,.dl-n,.dl-s")).length };
});
const fits = (o) => Object.values(o).every((n) => n <= 0);
/** A long or doubled dash in the list's own words (the blocks card is the calendar's and shows times its own way). */
const dashes = (page) => page.evaluate(() => { const c = document.querySelector("#page .dl-in").cloneNode(true); c.querySelectorAll(".dl-blocks").forEach((b) => b.remove());
  const t = c.textContent + " " + document.querySelector("#dlLayer").textContent + " " + [...document.querySelectorAll("#dlLayer [placeholder],#dlLayer [aria-label],#page .dl-in [aria-label]")].map((e) => (e.placeholder || "") + " " + (e.getAttribute("aria-label") || "")).join(" ");
  return (t.match(/[‒-―]|--/g) || []).length; });
const shot = async (page, name) => { if (!SHOTS) return; mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + ".png"), scale: "css" }); };
const sheetOpen = (page) => page.evaluate(() => !!document.querySelector(".dl-sheet"));
const closeSheet = async (page) => { await page.locator(".dl-grab").tap(); await sleep(120); };
const settle = async (n) => { for (let i = 0; i < 40; i++) { if ((await dev()).calls.length >= n) return; await sleep(50); } };

try {
  /* ---------- 1. the empty list ---------- */
  await dev("?reset=1");
  const ctx = await browser.newContext(PHONE);
  const page = await open(ctx);
  const way = await page.evaluate(async () => { document.querySelector("#panelBtn").click(); await new Promise((r) => setTimeout(r, 400)); const b = document.querySelector('#pbody [data-page="deep"]'), r = b.getBoundingClientRect(), pr = document.querySelector("#panel").getBoundingClientRect();
    const out = { text: b.textContent, h: Math.round(r.height), inView: r.bottom <= innerHeight && r.top >= pr.top, wide: document.documentElement.scrollWidth - innerWidth, pbodyWide: document.querySelector("#pbody").scrollWidth - document.querySelector("#pbody").clientWidth };
    document.body.classList.remove("popen"); return out; });
  check("the triple bar menu has a \"🎯 Deep Work\" button, 44 high or more, in view, no sideways scroll", way.text === "🎯 Deep Work" && way.h >= 44 && way.inView && way.wide <= 0 && way.pbodyWide <= 0, JSON.stringify(way));
  const menuH = () => page.evaluate(() => [...document.querySelectorAll('#pbody [data-page="deep"], #pbody .row, #pbody .nowcard')].map((r) => Math.round(r.getBoundingClientRect().height * 10) / 10));
  await page.evaluate(() => document.querySelector("#panelBtn").click()); await sleep(400);
  const mh0 = await menuH(); await page.locator('#pbody [data-page="deep"]').hover(); await sleep(150); const mh1 = await menuH();
  check("pressing the menu's Deep Work button changes no row's height", mh0.length > 1 && JSON.stringify(mh0) === JSON.stringify(mh1), `before ${mh0} after ${mh1}`);
  await page.evaluate(() => document.body.classList.remove("popen"));
  const drop = await page.evaluate(() => { document.body.classList.add("month"); const o = { deep: document.querySelectorAll('.left [data-page="deep"]').length, cards: document.querySelectorAll('.left [data-page="cards"]').length }; document.body.classList.remove("month"); return o; });
  check("the month drop-down no longer has \"Deep Work\" and still has Cards", drop.deep === 0 && drop.cards === 1, JSON.stringify(drop));
  await enter(page);
  const tabs0 = await page.evaluate(() => [...document.querySelectorAll("#page .dl-tabs button")].map((b) => [b.textContent, b.getAttribute("aria-pressed")]));
  check("it opens on Today, with the tabs Today, Inbox and Projects", JSON.stringify(tabs0) === JSON.stringify([["Today", "true"], ["Inbox", "false"], ["Projects", "false"]]), JSON.stringify(tabs0));
  check("an empty Today says what to do", /Nothing due today\. Tap \+ to add a task\./.test(await text(page)), await text(page));
  check("the next Deep Work blocks stay below the list", /^Next Deep Work blocks/i.test(await text(page, "#page .dl-blocks")));
  check("the round + is on screen, bottom right", await page.evaluate(() => { const b = document.querySelector("#dlFab"), r = b.getBoundingClientRect(); return !b.hidden && r.width >= 44 && r.height >= 44 && r.right <= innerWidth && r.left > innerWidth / 2 && r.bottom <= innerHeight && r.top > innerHeight / 2; }));
  const tabH0 = await heights(page, "#page .dl-tabs button");
  await tab(page, "inbox");
  check("an empty Inbox says what it is and what to do", /Not in a project yet/.test(await text(page)) && /Inbox is empty\. Tap \+ to add a task\./.test(await text(page)), await text(page));
  await tab(page, "projects");
  check("empty Projects says \"No projects yet. Add your first one.\" above \"+ Add project\"", /No projects yet\. Add your first one\. \+ Add project/.test(await text(page)), await text(page));
  check("nothing under 44 high on the empty views", !(await small(page)).length, JSON.stringify(await small(page)));
  const tabH1 = await heights(page, "#page .dl-tabs button");
  check("tapping a tab changes no tab's height", JSON.stringify(tabH0) === JSON.stringify(tabH1) && tabH0.every((h) => h >= 44), `before ${tabH0} after ${tabH1}`);
  await tab(page, "today");

  /* ---------- 2. the + sheet ---------- */
  await page.locator("#dlFab").tap(); await sleep(200);
  const add0 = await page.evaluate(() => ({ head: document.querySelector("#dlShT")?.textContent, focus: document.activeElement?.id, project: document.querySelector("#dlProject")?.selectedOptions[0]?.textContent,
    days: [...document.querySelectorAll("#dlDays > *")].map((c) => [c.textContent, c.dataset.on]), save: document.querySelector(".dl-save")?.textContent, del: !!document.querySelector(".dl-del") }));
  check("+ on Today opens \"New task\": the title box ready, no project, the day Today", add0.head === "New task" && add0.focus === "dlTitle" && add0.project === "Inbox" && add0.save === "Add" && !add0.del &&
    JSON.stringify(add0.days) === JSON.stringify([["Today", "true"], ["Tomorrow", "false"], ["Pick a day", "false"], ["No day", "false"]]), JSON.stringify(add0));
  check("nothing under 44 high on the add sheet", !(await small(page)).length, JSON.stringify(await small(page)));
  const chipH0 = await heights(page, "#dlDays > *");
  await page.keyboard.type("Write the plan");
  await page.keyboard.press("Enter"); await settle(1);
  const add1 = await page.evaluate(() => ({ open: !!document.querySelector(".dl-sheet"), title: document.querySelector("#dlTitle")?.value, focus: document.activeElement?.id, head: document.querySelector("#dlShT")?.textContent }));
  check("Enter saves and keeps the sheet open for the next one", add1.open && add1.title === "" && add1.focus === "dlTitle" && add1.head === "Added", JSON.stringify(add1));
  let d = await dev();
  check("the task went to the server as task.add, due today on the Toronto clock, by junyan", d.calls.length === 1 && d.calls[0].op === "task.add" && d.calls[0].title === "Write the plan" && d.calls[0].due === "2026-11-13" && d.calls[0].by === "junyan" && !d.calls[0].id, JSON.stringify(d.calls));
  await page.locator('#dlDays [data-v="2026-11-14"]').tap();
  const chipH1 = await heights(page, "#dlDays > *");
  check("tapping a day chip leaves the cursor in the title, so the keyboard stays up", await page.evaluate(() => document.activeElement.id === "dlTitle" && document.querySelector("#dlDays [data-on=true]").textContent === "Tomorrow"));
  await page.keyboard.type("Call the printer"); await page.locator(".dl-save").tap(); await settle(2);
  check("the Add button saves too, and the cursor stays in the title", (await dev()).calls.length === 2 && await page.evaluate(() => document.activeElement.id === "dlTitle" && document.querySelector("#dlTitle").value === ""));
  await page.fill("#dlPick", "2026-11-20"); await sleep(80);
  const pick = await page.evaluate(() => [...document.querySelectorAll("#dlDays > *")].map((c) => [c.textContent, c.dataset.on]));
  const chipH2 = await heights(page, "#dlDays > *");
  check("picking a day shows that day on the third chip", JSON.stringify(pick) === JSON.stringify([["Today", "false"], ["Tomorrow", "false"], ["Fri Nov 20", "true"], ["No day", "false"]]), JSON.stringify(pick));
  check("tapping a day chip changes no chip's height", JSON.stringify(chipH0) === JSON.stringify(chipH1) && JSON.stringify(chipH0) === JSON.stringify(chipH2) && chipH0.every((h) => h >= 44), `before ${chipH0} after ${chipH1} picked ${chipH2}`);
  await page.locator('#dlDays [data-v="2026-11-13"]').tap();
  await page.locator("#dlTitle").fill(LONG); await page.locator("#dlNote").fill(LONG + " " + LONG);
  let w = await wide(page);
  check("no sideways scroll with the sheet open and one long unbroken title and note", fits(w), JSON.stringify(w));
  await page.locator(".dl-save").tap(); await settle(3);
  await page.locator("#dlTitle").fill("   "); await page.locator(".dl-save").tap(); await sleep(150);
  check("an empty title saves nothing", (await dev()).calls.length === 3 && await sheetOpen(page));
  await closeSheet(page);
  check("the dash at the top closes the sheet", !(await sheetOpen(page)));

  /* ---------- 3. Today, tick and Undo ---------- */
  let r0 = await rows(page);
  check("Today lists the two tasks due today, not tomorrow's", r0.length === 2 && r0[0].t === "Write the plan" && r0[1].t === LONG, JSON.stringify(r0.map((r) => r.t.slice(0, 20))));
  check("Today's tab shows 2 and Inbox's shows 3", JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("#page .dl-tabs button small")].map((s) => s.textContent))) === JSON.stringify(["2", "3"]));
  check("a task not in a project says Inbox on its small line", (await page.evaluate(() => [...document.querySelectorAll("#page .dl-list .dl-s")].map((s) => s.textContent))).every((s) => s === "Inbox"));
  w = await wide(page);
  check("no sideways scroll on Today with the long task (it is cut with …)", fits(w) && await page.evaluate(() => { const t = document.querySelectorAll("#page .dl-list .dl-t")[1]; return t.scrollWidth > t.clientWidth && getComputedStyle(t).textOverflow === "ellipsis"; }), JSON.stringify(w));
  check("a row with a note and a row without are both 44 high or more", r0.every((r) => r.h >= 44), JSON.stringify(r0.map((r) => r.h)));
  check("nothing under 44 high on Today", !(await small(page)).length, JSON.stringify(await small(page)));
  await page.locator("#page .dl-list .dl-row .dl-ck").first().tap();
  const mid = await rows(page);   // straight after the tap: the circle is filled, the row has not left yet
  await page.waitForFunction(() => document.querySelectorAll("#page .dl-list .dl-row").length === 1, null, { timeout: 3000 }).catch(() => {});
  await settle(4);
  const r1 = await rows(page), toast1 = await text(page, "#dlToast");
  check("tapping the circle makes the row leave and says \"Done\" with Undo", r1.length === 1 && r1[0].t === LONG && toast1 === "Done Undo", `${r1.length} rows, toast "${toast1}"`);
  d = await dev();
  check("the tick went to the server with the row's real id", d.calls[3].op === "task.set" && d.calls[3].id === d.list.tasks[0].id && d.calls[3].done === true && !!d.list.tasks[0].done, JSON.stringify(d.calls[3]));
  check("the Undo bar fits and its button is 44 high", fits(await wide(page)) && !(await small(page)).length, JSON.stringify(await small(page)));
  await page.locator("#dlToast [data-dl=undo]").tap(); await settle(5); await sleep(150);
  const r2 = await rows(page);
  check("Undo brings the row back, and the bar goes", r2.length === 2 && r2[0].t === "Write the plan" && (await text(page, "#dlToast")) === "" && (await dev()).list.tasks[0].done === null, JSON.stringify(r2.map((r) => r.t.slice(0, 20))));
  check("no row's height changes on a tap: before, on the tap, after the tick, after Undo", JSON.stringify(mid.map((r) => r.h)) === JSON.stringify(r0.map((r) => r.h)) && r1[0].h === r0[1].h && JSON.stringify(r2.map((r) => r.h)) === JSON.stringify(r0.map((r) => r.h)),
    `before ${r0.map((r) => r.h)} on the tap ${mid.map((r) => r.h)} after the tick ${r1.map((r) => r.h)} after Undo ${r2.map((r) => r.h)}`);

  /* ---------- 4. a task's own sheet ---------- */
  await page.locator("#page .dl-list .dl-row .dl-main").first().tap(); await sleep(200);
  const ed = await page.evaluate(() => ({ head: document.querySelector("#dlShT")?.textContent, title: document.querySelector("#dlTitle")?.value, save: document.querySelector(".dl-save")?.textContent, del: document.querySelector(".dl-del")?.textContent,
    on: document.querySelector("#dlDays [data-on=true]")?.textContent, focus: document.activeElement?.id || "" }));
  check("tapping a row opens its sheet: title, day, Save and Delete, and no keyboard until he taps a box", ed.head === "Task" && ed.title === "Write the plan" && ed.save === "Save" && ed.del === "Delete" && ed.on === "Today" && ed.focus !== "dlTitle", JSON.stringify(ed));
  check("the row behind kept its height while the sheet is open", JSON.stringify((await rows(page)).map((r) => r.h)) === JSON.stringify(r0.map((r) => r.h)));
  await page.locator('#dlDays [data-v=""]').tap(); await page.locator("#dlNote").fill("Two pages at most"); await page.locator(".dl-save").tap(); await settle(6); await sleep(150);
  d = await dev();
  check("Save sends only the boxes he changed and closes the sheet", !(await sheetOpen(page)) && JSON.stringify(Object.keys(d.calls[5]).sort()) === '["due","id","note","op"]' && d.calls[5].op === "task.set" && d.calls[5].due === "" && d.calls[5].note === "Two pages at most" && d.list.tasks[0].due === "", JSON.stringify(d.calls[5]));
  check("with no day it leaves Today", (await rows(page)).length === 1);
  await tab(page, "inbox");
  await page.locator("#page .dl-list .dl-row .dl-main").first().tap(); await sleep(200);
  await page.locator(".dl-save").tap(); await sleep(300);
  check("Save with nothing changed closes the sheet and sends nothing", !(await sheetOpen(page)) && (await dev()).calls.length === 6, String((await dev()).calls.length));
  const inbox = await page.evaluate(() => [...document.querySelectorAll("#page .dl-list .dl-row")].map((r) => [r.querySelector(".dl-t").textContent.slice(0, 16), r.querySelector(".dl-n")?.textContent || "", r.querySelector(".dl-s")?.textContent || ""]));
  check("Inbox shows each task's note and day, and no project name", inbox.length === 3 && JSON.stringify(inbox[0]) === JSON.stringify(["Write the plan", "Two pages at most", ""]) && inbox[1][2] === "Tomorrow" && inbox[2][2] === "Today", JSON.stringify(inbox));
  await page.locator("#page .dl-list .dl-row .dl-main").nth(1).tap(); await sleep(150);
  await page.locator(".dl-del").tap(); await settle(7); await sleep(150);
  check("Delete takes the task away and says \"Deleted\" with Undo", (await rows(page)).length === 2 && (await text(page, "#dlToast")) === "Deleted Undo" && (await dev()).list.tasks.length === 2);
  await page.locator("#dlToast [data-dl=undo]").tap(); await settle(8); await sleep(150);
  check("Undo puts the deleted task back", (await rows(page)).some((r) => r.t === "Call the printer") && (await dev()).list.tasks.some((t) => t.title === "Call the printer" && t.due === "2026-11-14"));
  await page.keyboard.press("Tab");

  /* ---------- 5. a project ---------- */
  await tab(page, "projects");
  await page.locator("#page [data-dl=newproject]").tap(); await sleep(200);
  check("\"+ Add project\" opens \"New project\": name, what it is, purpose, goal", /^New project Add Name What it is Purpose Goal/i.test(await text(page, ".dl-sheet")) && await page.evaluate(() => document.activeElement.id === "dlName" && [...document.querySelectorAll("#dlGoal option")].map((o) => o.textContent).join("|") === "No goal yet|Goal one|Goal two"), await text(page, ".dl-sheet"));
  check("nothing under 44 high on the project sheet", !(await small(page)).length, JSON.stringify(await small(page)));
  await page.keyboard.type("Website refresh"); await page.keyboard.press("Enter"); await settle(9); await sleep(200);
  const p0 = await page.evaluate(() => ({ name: document.querySelector("#page .dl-pname")?.textContent, ctx: [...document.querySelectorAll("#page .dl-ctx p")].map((p) => [p.textContent, p.className]), top: [...document.querySelectorAll("#page .dl-top button")].map((b) => b.textContent), tabs: !!document.querySelector("#page .dl-tabs") }));
  check("a new project opens its own screen, and each empty block says so in plain words", p0.name === "Website refresh" && !p0.tabs && JSON.stringify(p0.top) === JSON.stringify(["‹ Projects", "Edit"]) &&
    JSON.stringify(p0.ctx) === JSON.stringify([["No goal picked yet.", "no"], ["Not written yet.", "no"], ["No plan yet.", "no"], ["Nothing done yet.", "no"]]), JSON.stringify(p0));
  check("an empty project has \"To do\" with only \"+ Add a to-do\" under it", /Nothing done yet\. To do \+ Add a to-do$/.test(await text(page)), await text(page));
  await page.locator("#page [data-dl=editproject]").tap(); await sleep(200);
  await page.locator("#dlWhat").fill("New pages for the studio site"); await page.locator("#dlWhy").fill("So renters " + LONG); await page.selectOption("#dlGoal", "g1");
  w = await wide(page);
  check("no sideways scroll on the project sheet with a long unbroken why", fits(w), JSON.stringify(w));
  await page.locator(".dl-save").tap(); await settle(10); await sleep(200);
  d = await dev();
  const pid = d.list.projects[0].id;
  check("Edit saves what it is, why and the goal, to the server's own id for the project", d.calls[9].op === "project.set" && d.calls[9].id === pid && !/^new/.test(d.calls[9].id) && d.list.projects[0].goal === "g1" && d.list.projects[0].what === "New pages for the studio site", JSON.stringify(d.calls[9]).slice(0, 160));
  const p1 = await page.evaluate(() => [...document.querySelectorAll("#page .dl-ctx p")].map((p) => [p.textContent.slice(0, 30), p.className]));
  check("the project's screen then shows what it is, its goal with the goal's own sentence, and his purpose", (await page.evaluate(() => document.querySelector("#page .dl-what")?.textContent)) === "New pages for the studio site" &&
    JSON.stringify(p1) === JSON.stringify([["Goal one", "dl-limb"], ["“First test goal.”", "dl-quote"], ["How this helps: not written ye", ""], ["“So renters Supercalifragilist", "dl-pre"], ["No plan yet.", "no"], ["Nothing done yet.", "no"]]), JSON.stringify(p1));
  w = await wide(page);
  check("no sideways scroll on the project's screen: the long why wraps", fits(w), JSON.stringify(w));
  await page.locator("#page [data-dl=newtask]").tap(); await sleep(200);
  const add2 = await page.evaluate(() => ({ project: document.querySelector("#dlProject").selectedOptions[0].textContent, on: document.querySelector("#dlDays [data-on=true]")?.textContent }));
  check("\"+ Add task\" in a project presets that project and no day", add2.project === "Website refresh" && add2.on === "No day", JSON.stringify(add2));
  await page.keyboard.type("Draft the home page"); await page.keyboard.press("Enter"); await settle(11);
  await page.locator('#dlDays [data-v="2026-11-13"]').tap(); await page.keyboard.type("Pick three photos"); await page.keyboard.press("Enter"); await settle(12);
  await closeSheet(page);
  d = await dev();
  check("both tasks were saved into the project", d.calls[10].project === pid && d.calls[11].project === pid && d.calls[11].due === "2026-11-13" && d.list.tasks.filter((t) => t.project === pid).length === 2, JSON.stringify(d.calls.slice(10)));
  const pr0 = await rows(page);
  const sub = await page.evaluate(() => [...document.querySelectorAll("#page .dl-list .dl-row:not(.dl-addrow)")].map((r) => r.querySelector(".dl-s")?.textContent || ""));
  check("inside a project a row shows its day and not the project's name", pr0.length === 2 && JSON.stringify(sub) === JSON.stringify(["", "Today"]), JSON.stringify(sub));
  check("nothing under 44 high on a project's screen", !(await small(page)).length, JSON.stringify(await small(page)));
  check("the list's words hold no long or doubled dash", (await dashes(page)) === 0);
  await page.locator("#page .dl-list .dl-row .dl-ck").first().tap();
  await page.waitForFunction(() => !!document.querySelector("#page [data-dl=done]"), null, { timeout: 3000 }).catch(() => {});
  await settle(13);
  check("a finished task leaves and \"1 done\" shows below", (await text(page, "#page [data-dl=done]")) === "▸ 1 done" && (await rows(page)).length === 1);
  await page.locator("#page [data-dl=done]").tap(); await sleep(150);
  const pr1 = await rows(page);
  check("\"1 done\" opens the finished ones, and no open row's height changed", pr1.length === 2 && pr1[1].t === "Draft the home page" && pr1[0].h === pr0[1].h, JSON.stringify(pr1.map((r) => [r.t.slice(0, 12), r.h])));
  await page.locator("#page .dl-row.done .dl-ck").tap(); await settle(14); await sleep(200);
  check("tapping a finished task's circle puts it back", (await dev()).list.tasks.find((t) => t.title === "Draft the home page").done === null && !(await page.evaluate(() => !!document.querySelector("#page [data-dl=done]"))));

  /* ---------- 6. Projects, Today with a project, Overdue ---------- */
  await page.locator('#page .dl-top [data-v="projects"]').tap(); await sleep(150);
  await page.locator("#page [data-dl=newproject]").tap(); await sleep(150); await page.keyboard.type("Tax papers"); await page.keyboard.press("Enter"); await settle(15); await sleep(150);
  await page.locator('#page .dl-top [data-v="projects"]').tap(); await sleep(150);
  const pv = await page.evaluate(() => [...document.querySelectorAll("#page .dl-in > .lbl, #page .dl-in > .dl-list > .dl-row")].map((el) => el.matches(".lbl") ? "# " + el.textContent : [el.querySelector(".dl-t")?.textContent || el.textContent, el.querySelector(".dl-n")?.textContent || "", el.querySelector(".dl-c")?.textContent || ""].join(" / ")));
  check("Projects groups each project under its goal: name, what it is, open tasks; then \"+ Add project\"", JSON.stringify(pv) === JSON.stringify(["# Goal one", "Website refresh / New pages for the studio site / 2", "# No goal yet", "Tax papers /  / ", "+ Add project /  / "]), JSON.stringify(pv));
  check("nothing under 44 high on Projects, and no sideways scroll", !(await small(page)).length && fits(await wide(page)), JSON.stringify(await small(page)));
  await post({ op: "task.add", title: "Send the old invoice", project: pid, due: "2026-11-10", by: "junyan" });   // an overdue one, as if added from another device
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));   // coming back to the app reads the list again
  await page.waitForFunction(() => /3/.test(document.querySelector('#page .dl-tabs [data-v="today"] small')?.textContent || ""), null, { timeout: 4000 }).catch(() => {});
  await tab(page, "today");
  const tv = await page.evaluate(() => { const probe = document.createElement("i"); probe.style.color = "var(--red)"; document.body.append(probe); const red = getComputedStyle(probe).color; probe.remove();
    return { order: [...document.querySelectorAll("#page .dl-in > .lbl, #page .dl-in > .dl-list > .dl-row")].map((el) => el.matches(".lbl") ? "# " + el.textContent : [el.querySelector(".dl-t").textContent.slice(0, 20), el.querySelector(".dl-s")?.textContent || "", el.querySelector(".dl-day")?.textContent || ""].join(" / ")),
      red: getComputedStyle(document.querySelector("#page .dl-day")).color === red, right: document.querySelector("#page .dl-day").getBoundingClientRect().right > innerWidth - 60 }; });
  check("Overdue sits above Today, with the day in red on the right and each row's project", JSON.stringify(tv.order) === JSON.stringify(["# Overdue", "Send the old invoice / Website refresh / Tue Nov 10", "# Today", LONG.slice(0, 20) + " / Inbox / ", "Pick three photos / Website refresh / "]) && tv.red && tv.right, JSON.stringify(tv));
  check("nothing under 44 high and no sideways scroll with the Overdue group", !(await small(page)).length && fits(await wide(page)), JSON.stringify(await small(page)));
  check("Today's words hold no long or doubled dash", (await dashes(page)) === 0);

  /* ---------- 7. close a project ---------- */
  await tab(page, "projects");
  await page.locator('#page [data-dl=open]').nth(1).tap(); await sleep(150);
  await page.locator("#page [data-dl=editproject]").tap(); await sleep(150);
  await page.locator(".dl-acts [data-dl=closeproject]").tap(); await sleep(250);
  const cl = await page.evaluate(() => ({ rows: [...document.querySelectorAll("#page .dl-prow .dl-t")].map((t) => t.textContent), more: document.querySelector("#page [data-dl=closed]")?.textContent, toast: document.querySelector("#dlToast").textContent }));
  check("Close project takes it off Projects, shows \"1 closed\" and offers Undo", JSON.stringify(cl.rows) === JSON.stringify(["Website refresh"]) && cl.more === "▸ 1 closed" && cl.toast === "ClosedUndo", JSON.stringify(cl));
  await page.locator("#dlToast [data-dl=undo]").tap(); await sleep(300);
  check("Undo reopens it", (await page.evaluate(() => [...document.querySelectorAll("#page .dl-prow .dl-t")].map((t) => t.textContent))).length === 2 && (await dev()).list.projects.every((p) => !p.closed));

  /* ---------- 8. the server refuses, is down, is slow ---------- */
  await tab(page, "today");
  const before = (await rows(page)).length;
  await dev("?mode=down");
  await page.locator("#dlFab").tap(); await sleep(150); await page.keyboard.type("This one will not save"); await page.keyboard.press("Enter");
  await page.waitForFunction(() => /Not saved/.test(document.querySelector("#toast")?.textContent || ""), null, { timeout: 4000 }).catch(() => {});
  await closeSheet(page);
  check("a change the server does not take is dropped and says \"Not saved\"", (await text(page, "#toast")) === "Not saved. Try again." && (await rows(page)).length === before, await text(page, "#toast"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.waitForSelector("#page .dl-warn", { timeout: 4000 }).catch(() => {});
  check("with the server down the saved copy stays, under \"Could not load the list. Showing the saved copy.\"", (await text(page, "#page .dl-warn")) === "Could not load the list. Showing the saved copy. Try again" && (await rows(page)).length === before, await text(page, "#page .dl-warn"));
  check("nothing under 44 high and no sideways scroll with that line showing", !(await small(page)).length && fits(await wide(page)), JSON.stringify(await small(page)));
  await dev("?mode=ok");
  await page.locator("#page [data-dl=retry]").tap();
  await page.waitForFunction(() => !document.querySelector("#page .dl-warn"), null, { timeout: 4000 }).catch(() => {});
  check("\"Try again\" clears the line once the server answers", !(await page.evaluate(() => !!document.querySelector("#page .dl-warn"))));
  await page.keyboard.press("Tab");
  await page.locator('#page .dl-head [data-page="cal"]').tap(); await sleep(200);
  check("\"‹ Calendar\" goes back, and the + and the sheet go with the page", await page.evaluate(() => document.querySelector("#page").hidden && document.querySelector("#dlLayer").hidden));
  check("no script error on the phone walk", !page.errors.length, page.errors.join(" | "));

  await dev("?mode=slow");
  const page2 = await open(ctx);   // the same phone later: the copy is in this browser, the server takes 1.5 s
  await enter(page2);
  check("with a slow server the saved copy shows at once", (await rows(page2)).length === before && !(await page2.evaluate(() => !!document.querySelector("#page .dl-warn"))));
  await page2.close(); await dev("?mode=ok");

  /* ---------- 8b. a reply that is not the list, fast taps on a slow server, a save that never answers ---------- */
  const pageQ = await open(ctx);
  await enter(pageQ);
  const kept = JSON.stringify((await rows(pageQ)).map((r) => r.t));
  await dev("?mode=junk");
  await pageQ.evaluate(() => window.dispatchEvent(new Event("focus")));
  await pageQ.waitForSelector("#page .dl-warn", { timeout: 4000 }).catch(() => {});
  const junk = await pageQ.evaluate(() => ({ warn: document.querySelector("#page .dl-warn")?.innerText.replace(/\s+/g, " ").trim(), copy: (JSON.parse(localStorage.getItem("deep-list-v1") || "{}").tasks || []).length }));
  check("a 200 reply that is not the list keeps his rows and the saved copy, under the same line", junk.warn === "Could not load the list. Showing the saved copy. Try again" && JSON.stringify((await rows(pageQ)).map((r) => r.t)) === kept && junk.copy > 0, JSON.stringify(junk));
  await dev("?mode=ok");
  await pageQ.locator("#page [data-dl=retry]").tap();
  await pageQ.waitForFunction(() => !document.querySelector("#page .dl-warn"), null, { timeout: 4000 }).catch(() => {});

  /* he adds a project, a task inside it and ticks that task, all before the slow server has answered the first */
  const n0 = (await dev()).calls.length;
  await dev("?mode=slow");
  await tab(pageQ, "projects");
  await pageQ.locator("#page [data-dl=newproject]").tap(); await sleep(150);
  await pageQ.keyboard.type("Fast one"); await pageQ.keyboard.press("Enter"); await sleep(200);
  await pageQ.locator("#dlFab").tap(); await sleep(150);
  await pageQ.keyboard.type("Inside it"); await pageQ.keyboard.press("Enter"); await sleep(150);
  await closeSheet(pageQ);
  await pageQ.locator("#page .dl-list .dl-row [data-dl=tick]").first().tap(); await sleep(400);
  const quick = await pageQ.evaluate(() => ({ head: document.querySelector("#page .dl-ph h2, #page .dl-ptitle, #page h2")?.textContent, open: [...document.querySelectorAll("#page .dl-list .dl-row:not(.dl-addrow) .dl-t")].map((x) => x.textContent) }));
  await settle(n0 + 3); for (let i = 0; i < 60 && (await dev()).calls.length < n0 + 3; i++) await sleep(100);
  await sleep(1800);
  d = await dev();
  const fast = d.calls.slice(n0), fp = d.list.projects.find((p) => p.name === "Fast one"), ft = d.list.tasks.find((t) => t.title === "Inside it");
  check("fast taps on a slow server: the project, the task in it and its tick all reach the server with the server's own ids",
    fast.length === 3 && fast[0].op === "project.add" && fast[1].op === "task.add" && fast[1].project === fp?.id && fast[2].op === "task.set" && fast[2].id === ft?.id && fast[2].done === true
    && !fast.some((c) => /^new/.test(c.id || "") || /^new/.test(c.project || "")) && !!ft?.done && ft?.project === fp?.id, JSON.stringify(fast).slice(0, 300));
  check("and the page shows it done, with no \"Not saved\"", !quick.open.includes("Inside it") && !/Not saved/.test(await text(pageQ, "#toast")) && !(await rows(pageQ)).some((r) => r.t === "Inside it"), JSON.stringify(quick));
  await dev("?mode=ok");

  /* a save the server takes but never answers: after 15 seconds the page stops waiting, says so, and reads the list again */
  await pageQ.locator('#page .dl-top [data-v="projects"]').tap(); await sleep(150);
  await tab(pageQ, "inbox");
  const inbox0 = (await rows(pageQ)).length, n1 = (await dev()).calls.length;
  await dev("?mode=hang");
  await pageQ.locator("#dlFab").tap(); await sleep(150);
  await pageQ.keyboard.type("The answer never comes"); await pageQ.keyboard.press("Enter"); await sleep(150);
  await closeSheet(pageQ); await settle(n1 + 1); await sleep(200);
  check("while a save is on its way the row shows", (await rows(pageQ)).length === inbox0 + 1);
  await dev("?mode=ok");
  await pageQ.clock.fastForward(16000);
  await pageQ.waitForFunction(() => /Not saved/.test(document.querySelector("#toast")?.textContent || ""), null, { timeout: 4000 }).catch(() => {});
  check("a save with no answer in 15 seconds says \"Not saved. Try again.\"", (await text(pageQ, "#toast")) === "Not saved. Try again.", await text(pageQ, "#toast"));
  await pageQ.waitForFunction((n) => document.querySelectorAll("#page .dl-list .dl-row:not(.dl-addrow)").length === n, inbox0 + 1, { timeout: 4000 }).catch(() => {});
  const after = await rows(pageQ);
  check("then the page reads the list again, so it shows what the server really holds", after.length === inbox0 + 1 && after.some((r) => r.t === "The answer never comes"), JSON.stringify(after.map((r) => r.t)));
  await pageQ.locator("#dlFab").tap(); await sleep(150);
  await pageQ.keyboard.type("Saving works again"); await pageQ.keyboard.press("Enter"); await sleep(400);
  await closeSheet(pageQ);
  check("and the next save goes through", (await dev()).list.tasks.some((t) => t.title === "Saving works again"));
  check("no script error on that walk", !pageQ.errors.length, pageQ.errors.join(" | "));
  await pageQ.close(); await ctx.close();

  /* ---------- 9. a phone that has no copy, and a server without the list yet ---------- */
  await dev("?mode=down");
  const ctx3 = await browser.newContext(PHONE), page3 = await open(ctx3, { at: "2026-11-13T17:00:00Z" });   // midday: the light Studio look
  await enter(page3);
  await page3.waitForSelector("#page .dl-warn", { timeout: 4000 }).catch(() => {});
  const down = await page3.evaluate(() => ({ warn: document.querySelector("#page .dl-warn")?.innerText.replace(/\s+/g, " ").trim(), plus: document.querySelector("#dlFab").hidden, blocks: !!document.querySelector("#page .dl-blocks"), tabs: document.querySelectorAll("#page .dl-tabs button").length }));
  check("no list and no copy: \"Could not load the list\" with Try again, no +, and the blocks card still there", down.warn === "Could not load the list Try again" && down.plus && down.blocks && down.tabs === 3, JSON.stringify(down));
  await page3.locator('#page .dl-head [data-page="cal"]').tap(); await sleep(200);
  check("the calendar itself still works with the list down", await page3.evaluate(() => document.querySelector("#page").hidden && !!document.querySelector("#view") && !document.body.classList.contains("onpage")));
  await page3.evaluate(() => document.querySelector('#rail [data-page="gym"]').click()); await sleep(200);
  check("another type's page still shows its own placeholder", await page3.evaluate(() => !!document.querySelector("#page .phead") && !document.querySelector("#page .dl-in") && document.querySelector("#dlLayer").hidden && document.querySelector("#page h2").textContent === "Gym"), await text(page3, "#page h2"));
  await page3.evaluate(() => document.querySelector('#page [data-page="cal"]').click()); await sleep(150);
  await dev("?reset=1");
  await post({ op: "task.add", title: "Read it on the light look", due: "2026-11-13", by: "junyan" });
  await enter(page3);
  await page3.waitForFunction(() => document.querySelectorAll("#page .dl-list .dl-row").length === 1, null, { timeout: 4000 }).catch(() => {});
  /* On the light look the + and a filled circle must still read: their mark against the Deep Work colour, at least 3 to 1. */
  const light = await page3.evaluate(async () => {
    const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return Math.round(((x + 0.05) / (y + 0.05)) * 10) / 10; };
    const rgb = (el, prop) => { const c = document.createElement("canvas").getContext("2d"); c.fillStyle = getComputedStyle(el)[prop]; c.fillRect(0, 0, 1, 1); const d = c.getImageData(0, 0, 1, 1).data; return `rgb(${d[0]},${d[1]},${d[2]})`; };
    const fab = document.querySelector("#dlFab"), row = document.querySelector("#page .dl-list .dl-row"); row.classList.add("going"); await new Promise((r) => setTimeout(r, 400));
    const dot = row.querySelector(".dl-ck i"), out = { look: document.documentElement.dataset.look, plus: ratio(rgb(fab, "backgroundColor"), rgb(fab, "color")), tick: ratio(rgb(dot, "backgroundColor"), rgb(dot, "color")), circle: ratio(rgb(dot, "backgroundColor"), rgb(document.querySelector("#page"), "backgroundColor")) };
    row.classList.remove("going"); return out;
  });
  check("on the light Studio look the + and the filled circle still read (3 to 1 or better)", light.look === "studio-day" && light.plus >= 3 && light.tick >= 3, JSON.stringify(light));
  check("no script error with the list down", !page3.errors.length, page3.errors.join(" | "));
  await ctx3.close();

  /* ---------- 10. a computer: the rail's target opens the same list ---------- */
  const ctx4 = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: "America/Toronto" }), page4 = await open(ctx4);
  await page4.evaluate(() => document.querySelector('#rail [data-page="deep"]').click());
  await page4.waitForFunction(() => document.querySelectorAll("#page .dl-list .dl-row").length === 1, null, { timeout: 4000 }).catch(() => {});
  await page4.locator("#dlFab").click(); await sleep(150);
  await page4.keyboard.press("Escape"); await sleep(120);
  const esc1 = await page4.evaluate(() => ({ sheet: !!document.querySelector(".dl-sheet"), page: !document.querySelector("#page").hidden }));
  await page4.keyboard.press("Escape"); await sleep(150);
  check("on a computer the rail opens the list; Escape closes the sheet first, then the page", !esc1.sheet && esc1.page && await page4.evaluate(() => document.querySelector("#page").hidden), JSON.stringify(esc1));
  check("no script error on the computer", !page4.errors.length, page4.errors.join(" | "));
  await ctx4.close();

  /* ---------- the pictures: a small tidy list, 375 wide (only with SHOTS) ---------- */
  if (SHOTS) {
    await dev("?reset=1");
    const web = (await post({ op: "project.add", name: "Website refresh", what: "New pages for the studio site", why: "So people can book a room without calling", goal: "g1" })).list.projects[0].id;
    const tax = (await post({ op: "project.add", name: "Tax papers", what: "Everything the accountant needs for the year" })).list.projects.find((p) => p.name === "Tax papers").id;
    for (const t of [{ title: "Send the old invoice", project: tax, due: "2026-11-10" }, { title: "Draft the home page", note: "Start from the photo of the big room", project: web, due: "2026-11-13" },
      { title: "Pick three photos", project: web, due: "2026-11-13" }, { title: "Call the printer", due: "2026-11-13" }, { title: "Write the prices page", project: web }, { title: "Find last year's return", project: tax, due: "2026-11-14" }]) await post({ op: "task.add", by: "junyan", ...t });
    const ctx5 = await browser.newContext(PHONE), page5 = await open(ctx5);
    await enter(page5); await page5.waitForSelector("#page .dl-list .dl-row", { timeout: 4000 }); await shot(page5, "1-today");
    await tab(page5, "projects"); await shot(page5, "2-projects");
    await page5.locator("#page [data-dl=open]").first().tap(); await sleep(200); await shot(page5, "3-project");
    await page5.locator("#dlFab").tap(); await sleep(200); await page5.keyboard.type("Ask for two quotes"); await shot(page5, "4-add-sheet");
    await ctx5.close();
    const ctx6 = await browser.newContext(PHONE), page6 = await open(ctx6, { at: "2026-11-13T17:00:00Z" });
    await enter(page6); await page6.waitForSelector("#page .dl-list .dl-row", { timeout: 4000 }); await shot(page6, "5-today-light");
    await ctx6.close();
  }
} finally {
  await browser.close(); server.kill();
}
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length} of ${results.length} passed`);
process.exit(bad.length ? 1 : 0);
