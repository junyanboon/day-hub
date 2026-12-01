// The Projects tab and a project's screen on the Deep Work list, on a phone 375 wide, against the dev server's fake
// GET and POST /planner/list. Two pieces of work are checked here:
// 2026-11-29, Parked. Junyan, d44 "44 yes": "The Projects tab gets a Parked state and a 'Pick up:' line of its own."
// 2026-11-30, the project manager's first piece. Junyan, pm3 and the change of 10:29 PM.
// A row is the name, one line of what is happening and "Updated <day>". The Parked group starts open and remembers a
// fold. A project's screen is four blocks, always open: Goal, Purpose, Plan, Progress, then his to-dos.
// It measures: no sideways scroll (long unbroken words in the Now line, a piece and the longer answer), buttons 44
// high, and a tap on "Parked N", "Pick up in a chat", "Copy" or "The longer answer" never changing a row's height.
// Not part of `node --test`: PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-deep-parked.e2e.mjs
//   SHOTS=<folder> also saves pictures (375 wide).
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
const PORT = +(process.env.PORT || 8832), BASE = `http://localhost:${PORT}`;
const URL_ = `${BASE}/still/calendar.html?api=${encodeURIComponent(BASE)}`;
const SHOTS = process.env.SHOTS || "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const flat = (s) => String(s || "").replace(/\s+/g, " ").trim();
const LONG = "Supercalifragilisticexpialidocious".repeat(4);

const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };

/* the server's clock is pinned: 1:30 AM on Nov 14 in London is still Nov 13 for him in Toronto, so the day must read Nov 13 */
const NOW = "2026-11-14T01:30:00Z";
const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_NOW: NOW, DEV_LIST_SEED: "" } });
await serverReady(server);
const browser = await launchTestBrowser(chromium);
const dev = (q = "") => fetch(`${BASE}/__dev/list${q}`).then((r) => r.json());
const post = (op) => fetch(`${BASE}/planner/list`, { method: "POST", headers: { "content-type": "application/json", "x-quest-key": "test" }, body: JSON.stringify(op) }).then((r) => r.json());
const PHONE = { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: "America/Toronto" };

const text = (page, sel = "#page") => page.evaluate((s) => document.querySelector(s)?.innerText || "", sel).then(flat);
const tab = (page, v) => page.locator(`#page .dl-tabs [data-v="${v}"]`).tap().then(() => sleep(150));
const heights = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((r) => Math.round(r.getBoundingClientRect().height * 10) / 10), sel);
/** What he can tap, under 44 high. A link inside running text (the longer answer, Lives in) is a line of text, so it is left out. */
const small = (page) => page.evaluate(() => [...document.querySelectorAll("#page button,#page input,#page select,#page textarea,#page a,#dlLayer button,#dlLayer input:not(#dlPick),#dlLayer select,#dlLayer textarea")]
  .filter((el) => el.getClientRects().length && !el.closest(".dl-ptext,.dl-ctx,.dl-where"))
  .map((el) => ({ what: (el.id ? "#" + el.id : el.className || el.tagName) + " " + (el.textContent || "").trim().slice(0, 18), h: Math.round(el.getBoundingClientRect().height * 10) / 10 })).filter((x) => x.h < 44));
const wide = (page) => page.evaluate(() => {
  const w = innerWidth, pg = document.querySelector("#page"), sh = document.querySelector(".dl-sheet");
  return { doc: document.documentElement.scrollWidth - w, page: pg.scrollWidth - pg.clientWidth, sheet: sh ? sh.scrollWidth - sh.clientWidth : 0,
    inside: [...document.querySelectorAll("#page .dl-in *, .dl-sheet *")].filter((el) => el.getClientRects().length && el.getBoundingClientRect().right > w + 0.5 && !el.closest(".dl-t,.dl-n,.dl-s")).length };
});
const fits = (o) => Object.values(o).every((n) => n <= 0);
const dashes = (page) => page.evaluate(() => ((document.querySelector("#page .dl-in").textContent + " " + document.querySelector("#dlLayer").textContent).match(/[‒-―]|--/g) || []).length);
const shot = async (page, name) => { if (!SHOTS) return; mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + ".png"), scale: "css" }); };
const projRows = (page) => page.evaluate(() => [...document.querySelectorAll("#page .dl-g, #page .dl-list > *, #page .dl-more")].map((el) =>
  el.classList.contains("dl-g") ? "# " + el.textContent : el.classList.contains("dl-more") ? "> " + el.textContent + " " + el.getAttribute("aria-expanded") : (el.querySelector(".dl-t")?.textContent ?? el.textContent.trim()) + (el.querySelector(".dl-c") ? " / " + el.querySelector(".dl-c").textContent : "")));
const settle = async (n) => { for (let i = 0; i < 40; i++) { if ((await dev()).calls.length >= n) return; await sleep(50); } };

const PURPOSE = "Work as an offering, not a burden.\nA teacher: https://example.org/en/wisdom/article/work. Read it again.\n\n" + LONG;
const PIECES = [{ title: "Dig the base", state: "done" }, { title: "Lay the floor", state: "done" }, { title: "Raise the walls", state: "built" }, { title: "Fit the roof", state: "doing" },
  { title: "Hang the door " + LONG, state: "todo" }, { title: "Paint it in the colour the garden gate already has, two coats", state: "todo" }, { title: "Move the tools in", state: "todo" }];
const NOWLINE = "The floor is in and the walls are up. " + LONG + " The roof is next.";
const rowH = (page) => heights(page, "#page .dl-row");
const same = (a, b) => a.length > 0 && JSON.stringify(a) === JSON.stringify(b);
/** Open the page and go to Deep Work, Projects: the way he gets there, so a reload starts from what the phone kept. */
async function openProjects(page) {
  await page.goto(URL_); await page.waitForSelector("#title", { state: "attached" }); await sleep(500);
  await page.locator("#panelBtn").tap();
  await page.waitForFunction(() => document.body.classList.contains("popen"), null, { timeout: 4000 }); await sleep(350);
  await page.locator('#pbody [data-page="deep"]').tap();
  await page.waitForSelector("#page .dl-in", { timeout: 4000 }); await sleep(300);
}
const lines = (page) => page.evaluate(() => document.querySelector("#page .dl-in").innerText.split("\n").map((x) => x.trim()).filter(Boolean));
try {
  await dev("?reset=1");
  const live = (await post({ op: "project.add", name: "Garden shed", what: "A shed for the tools", why: "So the tools stay dry.", goal: "g1", pickup: "pick up the garden shed" })).list.projects[0].id;
  const hs = (await post({ op: "project.add", name: "Paper forms app", what: "The agreements redesign", goal: "g1" })).list.projects.find((p) => p.name === "Paper forms app").id;
  const bare = (await post({ op: "project.add", name: "Bare" })).list.projects.find((p) => p.name === "Bare").id;
  await post({ op: "project.set", id: live, serves: "A dry place for the tools means less to replace.", where: "notes/shed" });
  const wr = await post({ op: "project.now", id: live, now: NOWLINE, pieces: PIECES });
  check("a chat's one write sets the Now line and the pieces (a title clipped to 120), stamped with the time", wr.list.projects[0].now === NOWLINE && wr.list.projects[0].pieces.length === 7 && wr.list.projects[0].pieces[4].title.length === 120 && wr.list.projects[0].nowAt === "2026-11-14T01:30:00.000Z", JSON.stringify(wr.list?.projects?.[0]).slice(0, 200));
  const refused = await fetch(`${BASE}/planner/list`, { method: "POST", headers: { "content-type": "application/json", "x-quest-key": "test" }, body: JSON.stringify({ op: "project.now", id: live, pieces: [{ title: "x", state: "later" }] }) });
  check("a state that is not one of the four is refused", refused.status === 400, String(refused.status));
  await post({ op: "project.set", id: hs, parked: true, pickup: "pick up the agreements redesign", where: "fleet/wayfinder/mini-apps/agreements and https://example.org/agreements.", purpose: PURPOSE, why: "not written yet" });
  await post({ op: "task.add", title: "Buy the roof felt", project: live, by: "junyan" });
  await post({ op: "task.add", title: "Read the old mockups", project: hs, by: "junyan" });
  const calls0 = (await dev()).calls.length;

  const ctx = await browser.newContext({ ...PHONE, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date(NOW) });
  page.errors = []; page.on("pageerror", (e) => page.errors.push(e.message));
  await page.addInitScript(() => { localStorage.setItem("quest-key", "test"); });
  await openProjects(page);

  check("the Projects tab count stays as it was: a parked project still counts", (await page.evaluate(() => document.querySelector('#page .dl-tabs [data-v="projects"] small')?.textContent)) === "3");
  await tab(page, "projects");
  const v0 = await projRows(page);
  check("the Parked group starts open, above \"+ Add project\", so a parked project is not hidden",
    JSON.stringify(v0) === JSON.stringify(["# Goal one", "Garden shed / 1", "# No goal yet", "Bare", "> ▾ Parked 1 true", "Paper forms app / 1", "+ Add project"]), JSON.stringify(v0));
  const parts = await page.evaluate(() => [...document.querySelectorAll("#page [data-dl=open]")].map((r) => [r.querySelector(".dl-t")?.textContent, r.querySelector(".dl-n")?.textContent ?? null, r.querySelector(".dl-s")?.textContent ?? null]));
  check("a row is the name, the line of what is happening and the day it was written, his own day in Toronto",
    JSON.stringify(parts[0]) === JSON.stringify(["Garden shed", NOWLINE, "Updated Nov 13"]), JSON.stringify(parts[0]).slice(0, 160));
  check("a project with no Now line shows what it is in that place, and no day; one with neither shows only its name",
    JSON.stringify(parts.slice(1)) === JSON.stringify([["Bare", null, null], ["Paper forms app", "The agreements redesign", null]]), JSON.stringify(parts.slice(1)));
  check("the long Now line stays on one line: nothing under 44 high, no sideways scroll", !(await small(page)).length && fits(await wide(page)), JSON.stringify([await small(page), await wide(page)]));
  await shot(page, "1-projects");

  const h0 = await rowH(page);
  await page.locator("#page [data-dl=parked]").tap(); await sleep(200);
  const v1 = await projRows(page), h1 = await rowH(page);
  check("a tap on \"Parked 1\" folds it", JSON.stringify(v1) === JSON.stringify(["# Goal one", "Garden shed / 1", "# No goal yet", "Bare", "> ▸ Parked 1 false", "+ Add project"]), JSON.stringify(v1));
  check("folding Parked changes no other row's height", same([h1[0], h1[1], h1[2]], [h0[0], h0[1], h0[3]]), `before ${h0} after ${h1}`);
  await openProjects(page); await tab(page, "projects");
  check("it remembers the fold: after the page is opened again Parked is still folded", (await projRows(page)).includes("> ▸ Parked 1 false"), JSON.stringify(await projRows(page)));
  await page.locator("#page [data-dl=parked]").tap(); await sleep(200);
  check("opening it again changes no row's height", same(await rowH(page), h0), `before ${h0} after ${await rowH(page)}`);
  await openProjects(page); await tab(page, "projects");
  check("and it remembers open: after the page is opened again Parked is open", (await projRows(page)).includes("> ▾ Parked 1 true"), JSON.stringify(await projRows(page)));

  /* ── a full project: the four blocks, in his order, nothing folded away ── */
  await page.locator(`#page [data-dl=open][data-id="${live}"]`).tap(); await sleep(200);
  const L0 = await lines(page);
  const want = ["‹ Projects", "Edit", "Garden shed", "Pick up in a chat", "A shed for the tools",
    "Goal", "Goal one", "“First test goal.”", "How this helps: A dry place for the tools means less to replace.",
    "Purpose", "“So the tools stay dry.”",
    "Plan · 7 pieces", "✓", "Dig the base", "Done", "✓", "Lay the floor", "Done", "●", "Raise the walls", "Built, not live", "◐", "Fit the roof", "In progress",
    "○", PIECES[4].title.slice(0, 120), "Not started", "○", PIECES[5].title, "Not started", "○", "Move the tools in", "Not started", "Lives in: notes/shed",
    "Progress", "2 of 7 done", "Now: " + NOWLINE, "Updated Nov 13", "To do", "✓", "Buy the roof felt", "+ Add a to-do"];
  check("a project's screen reads: name, what it is, then Goal, Purpose, Plan and Progress in that order, then To do", JSON.stringify(L0) === JSON.stringify(want), JSON.stringify(L0.filter((x, i) => x !== want[i]).slice(0, 4)) + " vs " + JSON.stringify(want.filter((x, i) => x !== L0[i]).slice(0, 4)));
  const bar = await page.evaluate(() => { const b = document.querySelector("#page .dl-bar"), i = b.querySelector("i"); return [Math.round(100 * i.getBoundingClientRect().width / b.getBoundingClientRect().width), b.getAttribute("aria-label")]; });
  check("the bar is as full as the count: 2 of 7 done, a built piece not counted", bar[0] === 29 && bar[1] === "2 of 7 done", JSON.stringify(bar));
  check("nothing is folded away on it", (await page.evaluate(() => document.querySelectorAll("#page .dl-in [aria-expanded]:not([data-dl=pick])").length)) === 0);
  const ph = await heights(page, "#page .dl-piece");
  const cut = await page.evaluate(() => [...document.querySelectorAll("#page .dl-piece .dl-t")].filter((t) => t.scrollWidth > t.clientWidth + 1 || getComputedStyle(t).whiteSpace === "nowrap").length);
  const struck = await page.evaluate(() => [...document.querySelectorAll("#page .dl-piece .dl-t")].filter((t) => /line-through/.test(getComputedStyle(t).textDecorationLine)).length);
  check("a done piece is not struck through like a done to-do: its mark and the word Done say it", struck === 0, String(struck));
  check("a long piece title wraps onto more lines so all of it can be read (pm21); a short one keeps a 44 high row", ph.length === 7 && cut === 0 && ph[0] >= 44 && ph[0] < 50 && ph[4] > ph[0] + 15 && ph.every((h) => h >= 44), JSON.stringify([ph, cut]));
  check("no sideways scroll with long unbroken words in the Now line and a piece; nothing under 44 high", fits(await wide(page)) && !(await small(page)).length, JSON.stringify([await wide(page), await small(page)]));
  await shot(page, "2-project-four-blocks");

  const r0 = await rowH(page);
  await page.locator("#page [data-dl=pick]").tap(); await sleep(150);
  const pk = await page.evaluate(() => ({ words: document.querySelector("#dlPickWords")?.textContent, btn: document.querySelector("#page [data-dl=copy]")?.textContent, hint: document.querySelector("#page .dl-pick + .dl-sub")?.textContent, exp: document.querySelector("#page [data-dl=pick]").getAttribute("aria-expanded") }));
  check("\"Pick up in a chat\" opens the words to paste, with Copy", JSON.stringify(pk) === JSON.stringify({ words: "pick up the garden shed", btn: "Copy", hint: "Paste these words into a new chat.", exp: "true" }), JSON.stringify(pk));
  check("opening it changes no row's height", same(await rowH(page), r0), `before ${r0} after ${await rowH(page)}`);
  await page.locator("#page [data-dl=copy]").tap(); await sleep(200);
  check("Copy puts the words on the clipboard and says \"Copied\"", (await page.evaluate(() => navigator.clipboard.readText())) === "pick up the garden shed" && (await page.evaluate(() => document.querySelector("#page [data-dl=copy]").textContent)) === "Copied");
  check("and changes no row's height", same(await rowH(page), r0));
  await shot(page, "3-pick-up-copied");
  /* his phone opens the test link over plain http, where the browser gives a page no clipboard: the older way is used */
  await page.locator("#page [data-dl=pick]").tap(); await page.locator("#page [data-dl=pick]").tap(); await sleep(150);
  await page.evaluate(() => { Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }); window.__old = []; document.execCommand = (c) => { window.__old.push([c, document.activeElement.value]); return true; }; });
  await page.locator("#page [data-dl=copy]").tap(); await sleep(200);
  check("with no clipboard (a plain http page) Copy still copies, the older way", JSON.stringify(await page.evaluate(() => window.__old)) === JSON.stringify([["copy", "pick up the garden shed"]]) && (await page.evaluate(() => document.querySelector("#page [data-dl=copy]").textContent)) === "Copied", JSON.stringify(await page.evaluate(() => window.__old)));
  await page.locator("#page [data-dl=pick]").tap(); await page.locator("#page [data-dl=pick]").tap(); await sleep(150);
  await page.evaluate(() => { document.execCommand = () => false; });
  await page.locator("#page [data-dl=copy]").tap(); await sleep(200);
  const cf = await page.evaluate(() => ({ btn: document.querySelector("#page [data-dl=copy]").textContent, hint: document.querySelector("#page .dl-pick + .dl-sub").textContent, sel: String(getSelection()) }));
  check("when nothing can copy it says so in plain words and selects the words for him", JSON.stringify(cf) === JSON.stringify({ btn: "Copy", hint: "Press and hold the words to copy them.", sel: "pick up the garden shed" }), JSON.stringify(cf));
  check("no row's height changed through any of it, and no sideways scroll", same(await rowH(page), r0) && fits(await wide(page)));
  await page.locator("#page [data-dl=pick]").tap(); await sleep(150);
  check("a second tap on \"Pick up in a chat\" closes the words", !(await page.evaluate(() => !!document.querySelector("#dlPickWords"))) && same(await rowH(page), r0));

  /* ── a parked, part-filled project ── */
  await page.locator("#page [data-dl=view][data-v=projects]").tap(); await sleep(200);
  await page.locator(`#page [data-dl=open][data-id="${hs}"]`).tap(); await sleep(200);
  const L1 = await lines(page);
  const want1 = ["‹ Projects", "Edit", "Parked", "Paper forms app", "Pick up in a chat", "The agreements redesign", "Goal", "Goal one", "“First test goal.”", "How this helps: not written yet.",
    "Purpose", "Not written yet.", "▸ The longer answer", "Plan", "No plan yet.", "Lives in: fleet/wayfinder/mini-apps/agreements and https://example.org/agreements.", "Progress", "Nothing done yet.", "To do", "✓", "Read the old mockups", "+ Add a to-do"];
  check("a parked project says \"Parked\" above its name, and each empty block says so in its own words (a why that reads \"not written yet\" counts as empty)", JSON.stringify(L1) === JSON.stringify(want1), JSON.stringify(L1));
  const lk = await page.evaluate(() => { const a = document.querySelector("#page .dl-where a"); return [a?.getAttribute("href"), a?.target, a?.rel, document.querySelectorAll("#page .dl-where a").length]; });
  check("a link in \"Lives in\" is tappable, opens in a new tab and never takes the full stop after it", lk[0] === "https://example.org/agreements" && lk[1] === "_blank" && /noopener/.test(lk[2] || "") && lk[3] === 1, JSON.stringify(lk));
  const q0 = await heights(page, "#page .dl-row, #page .dl-ctx:not(:has([data-dl=longer]))");
  await page.locator("#page [data-dl=longer]").tap(); await sleep(200);
  const pt = await page.evaluate(() => { const t = document.querySelector("#page .dl-ptext"), a = t && t.querySelector("a");
    return { text: t?.innerText, exp: document.querySelector("#page [data-dl=longer]").getAttribute("aria-expanded"), label: document.querySelector("#page [data-dl=longer]").textContent, href: a?.getAttribute("href"), target: a?.target, rel: a?.rel, links: t ? t.querySelectorAll("a").length : 0 }; });
  check("a tap opens the longer answer: line breaks kept, the link tappable and opening in a new tab",
    pt.exp === "true" && pt.label === "▾ The longer answer" && /^Work as an offering, not a burden\.\nA teacher: https:\/\/example/.test(pt.text || "") && /\n\n/.test(pt.text || "") && pt.href === "https://example.org/en/wisdom/article/work" && pt.target === "_blank" && /noopener/.test(pt.rel || "") && pt.links === 1, JSON.stringify(pt));
  check("opening it changes no row's height and no other block's", q0.length >= 5 && same(await heights(page, "#page .dl-row, #page .dl-ctx:not(:has([data-dl=longer]))"), q0), `before ${q0}`);
  check("no sideways scroll with a long unbroken word in the longer answer; nothing under 44 high", fits(await wide(page)) && !(await small(page)).length, JSON.stringify([await wide(page), await small(page)]));
  await shot(page, "4-parked-project-longer-answer");
  await page.locator("#page [data-dl=longer]").tap(); await sleep(150);
  check("a second tap folds it again", !(await page.evaluate(() => !!document.querySelector("#page .dl-ptext"))) && same(await heights(page, "#page .dl-row, #page .dl-ctx:not(:has([data-dl=longer]))"), q0));

  await page.locator("#page [data-dl=editproject]").tap(); await sleep(200);
  const sh = await page.evaluate(() => ({ labels: [...document.querySelectorAll(".dl-sheet .lbl")].map((x) => x.textContent), pickup: document.querySelector("#dlPickup")?.value, where: document.querySelector("#dlWhere")?.value, purpose: document.querySelector("#dlPurpose")?.value,
    acts: [...document.querySelectorAll(".dl-acts button")].map((b) => b.textContent) }));
  check("the Edit sheet names its boxes the way the screen does, and has \"Unpark\" beside \"Close project\"",
    JSON.stringify(sh.labels) === JSON.stringify(["Name", "What it is", "Purpose", "Goal", "Pick up", "Lives in", "The longer answer"]) && sh.pickup === "pick up the agreements redesign" && sh.where === "fleet/wayfinder/mini-apps/agreements and https://example.org/agreements." && sh.purpose === PURPOSE.trim() && JSON.stringify(sh.acts) === JSON.stringify(["Close project", "Unpark"]), JSON.stringify({ ...sh, purpose: (sh.purpose || "").slice(0, 30) }));
  check("nothing under 44 high on the sheet, and no sideways scroll", !(await small(page)).length && fits(await wide(page)), JSON.stringify(await small(page)));
  await page.locator(".dl-acts [data-dl=unpark]").tap(); await settle(calls0 + 1);
  let d = await dev();
  check("Unpark sends parked false and the project is open again", d.calls[calls0].op === "project.set" && d.calls[calls0].id === hs && d.calls[calls0].parked === false && Object.keys(d.calls[calls0]).length === 3 && d.list.projects.find((p) => p.id === hs).parked === null, JSON.stringify(d.calls[calls0]));
  check("it says \"Unparked\" with Undo, and the screen no longer says Parked", (await text(page, "#dlToast")) === "Unparked Undo" && !(await page.evaluate(() => !!document.querySelector("#page .dl-kick"))) && (await page.evaluate(() => document.querySelector(".dl-pname").textContent)) === "Paper forms app", await text(page, "#dlToast"));
  await page.locator("#page [data-dl=view][data-v=projects]").tap(); await sleep(200);
  const v2 = await projRows(page);
  check("back on Projects it sits under its goal again and the Parked group is gone", JSON.stringify(v2) === JSON.stringify(["# Goal one", "Garden shed / 1", "Paper forms app / 1", "# No goal yet", "Bare", "+ Add project"]), JSON.stringify(v2));

  /* ── a project with nothing written yet ── */
  await page.locator(`#page [data-dl=open][data-id="${bare}"]`).tap(); await sleep(200);
  const L2 = await lines(page);
  check("a project with nothing written reads, word for word: No goal picked yet. Not written yet. No plan yet. Nothing done yet.",
    JSON.stringify(L2) === JSON.stringify(["‹ Projects", "Edit", "Bare", "Goal", "No goal picked yet.", "Purpose", "Not written yet.", "Plan", "No plan yet.", "Progress", "Nothing done yet.", "To do", "+ Add a to-do"]), JSON.stringify(L2));
  check("and has no \"Pick up in a chat\", no longer answer and no bar", (await page.evaluate(() => document.querySelectorAll("#page [data-dl=pick], #page [data-dl=longer], #page .dl-bar").length)) === 0);
  await shot(page, "5-empty-project");
  await page.locator("#page [data-dl=editproject]").tap(); await sleep(200);
  const acts = await page.evaluate(() => [...document.querySelectorAll(".dl-acts button")].map((b) => b.textContent));
  check("an unparked project's sheet says \"Park\"", JSON.stringify(acts) === JSON.stringify(["Close project", "Park"]), JSON.stringify(acts));
  await page.fill("#dlPickup", "start with the list");
  await page.fill("#dlWhere", "https://github.com/junyanboon/day-hub");
  await page.fill("#dlPurpose", "Line one\nLine two");
  const n1 = (await dev()).calls.length;
  await page.locator(".dl-save").tap(); await settle(n1 + 1);
  d = await dev();
  const c = d.calls[n1];
  check("Save sends only pick up, lives in and the longer answer", c.op === "project.set" && c.id === bare && JSON.stringify(Object.keys(c).sort()) === '["id","op","pickup","purpose","where"]' && c.purpose === "Line one\nLine two", JSON.stringify(c));
  const b1 = await page.evaluate(() => ({ where: document.querySelector("#page .dl-where")?.innerText, href: document.querySelector("#page .dl-where a")?.getAttribute("href"), longer: document.querySelector("#page [data-dl=longer]")?.textContent, pick: document.querySelector("#page [data-dl=pick]")?.textContent }));
  check("the screen shows them: a tappable lives in link, the longer answer folded, and \"Pick up in a chat\"",
    JSON.stringify(b1) === JSON.stringify({ where: "Lives in: https://github.com/junyanboon/day-hub", href: "https://github.com/junyanboon/day-hub", longer: "▸ The longer answer", pick: "Pick up in a chat" }), JSON.stringify(b1));
  await page.locator("#page [data-dl=editproject]").tap(); await sleep(200);
  await page.locator(".dl-acts [data-dl=park]").tap(); await settle(n1 + 2);
  d = await dev();
  check("Park sends parked true, goes back to Projects and says \"Parked\" with Undo",
    d.calls[n1 + 1].parked === true && !!d.list.projects.find((p) => p.id === bare).parked && (await text(page, "#dlToast")) === "Parked Undo" && /Parked 1/.test(await text(page)), JSON.stringify(d.calls[n1 + 1]));
  await page.locator("#dlToast [data-dl=undo]").tap(); await settle(n1 + 3);
  check("Undo unparks it", (await dev()).list.projects.find((p) => p.id === bare).parked === null && !/Parked 1/.test(await text(page)));
  check("the words hold no long or doubled dash", (await dashes(page)) === 0);
  check("no script error", !page.errors.length, page.errors.join(" | "));
  await ctx.close();
} finally {
  await browser.close(); server.kill();
}
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length} of ${results.length} passed`);
process.exit(bad.length ? 1 : 0);
