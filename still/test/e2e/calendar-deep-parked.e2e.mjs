// Parked projects, pick up, lives in and a folded purpose on the Deep Work list (2026-11-29), on a phone 375 wide,
// against the dev server's fake GET and POST /planner/list.
// Junyan, d44 "44 yes": "The Projects tab gets a Parked state and a 'Pick up:' line of its own. For example, HelloSign App
// design would sit in a folded Parked group, and opening it would show 'Pick up: pick up the agreements redesign'."
// d50: "what you found goes into the project (collapsed so I can read it later)".
// It measures: no sideways scroll (one long unbroken word in the purpose), buttons 44 high, and a tap on "Parked N" or
// "Purpose" never changing another row's height.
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

const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"] });
await serverReady(server);
const browser = await launchTestBrowser(chromium);
const dev = (q = "") => fetch(`${BASE}/__dev/list${q}`).then((r) => r.json());
const post = (op) => fetch(`${BASE}/planner/list`, { method: "POST", headers: { "content-type": "application/json", "x-quest-key": "test" }, body: JSON.stringify(op) }).then((r) => r.json());
const PHONE = { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: "America/Toronto" };

const text = (page, sel = "#page") => page.evaluate((s) => document.querySelector(s)?.innerText || "", sel).then(flat);
const tab = (page, v) => page.locator(`#page .dl-tabs [data-v="${v}"]`).tap().then(() => sleep(150));
const heights = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((r) => Math.round(r.getBoundingClientRect().height * 10) / 10), sel);
/** What he can tap, under 44 high. A link inside the purpose's running text is a line of text, so it is left out. */
const small = (page) => page.evaluate(() => [...document.querySelectorAll("#page button,#page input,#page select,#page textarea,#page a,#dlLayer button,#dlLayer input:not(#dlPick),#dlLayer select,#dlLayer textarea")]
  .filter((el) => el.getClientRects().length && !el.closest(".dl-ptext,.dl-ctx"))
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

const PURPOSE = "Work as an offering, not a burden.\nSadhguru: https://isha.sadhguru.org/en/wisdom/article/work. Read it again.\n\n" + LONG;
try {
  await dev("?reset=1");
  const live = (await post({ op: "project.add", name: "Live one", what: "A project still being worked on", goal: "g1" })).list.projects[0].id;
  const hs = (await post({ op: "project.add", name: "HelloSign App design", what: "The agreements redesign", goal: "g1" })).list.projects.find((p) => p.name === "HelloSign App design").id;
  const bare = (await post({ op: "project.add", name: "Bare" })).list.projects.find((p) => p.name === "Bare").id;
  await post({ op: "project.set", id: hs, parked: true, pickup: "pick up the agreements redesign", where: "fleet/wayfinder/mini-apps/agreements", purpose: PURPOSE });
  await post({ op: "task.add", title: "Write the spec", project: live, by: "junyan" });
  await post({ op: "task.add", title: "Read the old mockups", project: hs, by: "junyan" });
  const calls0 = (await dev()).calls.length;

  const ctx = await browser.newContext(PHONE);
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date("2026-11-14T01:30:00Z") });
  page.errors = []; page.on("pageerror", (e) => page.errors.push(e.message));
  await page.addInitScript(() => { localStorage.setItem("quest-key", "test"); });
  await page.goto(URL_); await page.waitForSelector("#title", { state: "attached" }); await sleep(500);
  await page.locator("#panelBtn").tap();
  await page.waitForFunction(() => document.body.classList.contains("popen"), null, { timeout: 4000 }); await sleep(350);
  await page.locator('#pbody [data-page="deep"]').tap();
  await page.waitForSelector("#page .dl-in", { timeout: 4000 }); await sleep(300);

  check("the Projects tab count stays as it was: a parked project still counts", (await page.evaluate(() => document.querySelector('#page .dl-tabs [data-v="projects"] small')?.textContent)) === "3");
  await tab(page, "projects");
  const v0 = await projRows(page);
  check("a parked project leaves its goal group; one folded \"Parked 1\" sits above \"+ Add project\"",
    JSON.stringify(v0) === JSON.stringify(["# Goal one", "Live one / 1", "# No goal yet", "Bare", "> Parked 1 false", "+ Add project"]), JSON.stringify(v0));
  const h0 = await heights(page, "#page .dl-list > *");
  await page.locator("#page [data-dl=parked]").tap(); await sleep(200);
  const v1 = await projRows(page), h1 = await heights(page, "#page .dl-list > *");
  check("a tap on \"Parked 1\" opens it: the project with its open tasks counted", JSON.stringify(v1) === JSON.stringify(["# Goal one", "Live one / 1", "# No goal yet", "Bare", "> Parked 1 true", "HelloSign App design / 1", "+ Add project"]), JSON.stringify(v1));
  check("opening Parked changes no other row's height", JSON.stringify([h1[0], h1[1], h1[h1.length - 1]]) === JSON.stringify([h0[0], h0[1], h0[h0.length - 1]]), `before ${h0} after ${h1}`);
  check("nothing under 44 high on Projects, and no sideways scroll", !(await small(page)).length && fits(await wide(page)), JSON.stringify(await small(page)));
  await shot(page, "1-projects-parked");

  await page.locator(`#page [data-dl=open][data-id="${hs}"]`).tap(); await sleep(200);
  const p0 = await page.evaluate(() => ({ name: document.querySelector(".dl-pname")?.firstChild.textContent + " " + document.querySelector(".dl-pname small")?.textContent, ctx: [...document.querySelectorAll("#page .dl-ctx p")].map((p) => p.innerText),
    purpose: document.querySelector("#page [data-dl=purpose]")?.textContent, exp: document.querySelector("#page [data-dl=purpose]")?.getAttribute("aria-expanded"), open: !!document.querySelector("#page .dl-ptext") }));
  check("its screen shows \"Parked\", then under \"Part of:\" the pick up and lives in lines",
    flat(p0.name) === "HelloSign App design Parked" && JSON.stringify(p0.ctx) === JSON.stringify(["The agreements redesign", "Why: not written yet", "Part of: Goal one", "Pick up: pick up the agreements redesign", "Lives in: fleet/wayfinder/mini-apps/agreements"]), JSON.stringify(p0));
  check("then a folded \"Purpose\" row, its text not shown", /Purpose/.test(p0.purpose || "") && p0.exp === "false" && !p0.open, JSON.stringify(p0));
  const ph0 = await heights(page, "#page .dl-ctx, #page [data-dl=purpose], #page .dl-row:not(.dl-addrow), #page .dl-addrow");
  await page.locator("#page [data-dl=purpose]").tap(); await sleep(200);
  const pt = await page.evaluate(() => { const t = document.querySelector("#page .dl-ptext"), a = t && t.querySelector("a");
    return { text: t?.innerText, exp: document.querySelector("#page [data-dl=purpose]").getAttribute("aria-expanded"), href: a?.getAttribute("href"), target: a?.target, rel: a?.rel, links: t ? t.querySelectorAll("a").length : 0 }; });
  const ph1 = await heights(page, "#page .dl-ctx, #page [data-dl=purpose], #page .dl-row:not(.dl-addrow), #page .dl-addrow");
  check("a tap opens the purpose: line breaks kept, the link tappable and opening in a new tab",
    pt.exp === "true" && /^Work as an offering, not a burden\.\nSadhguru: https:\/\/isha/.test(pt.text || "") && /\n\n/.test(pt.text || "") && pt.href === "https://isha.sadhguru.org/en/wisdom/article/work" && pt.target === "_blank" && /noopener/.test(pt.rel || "") && pt.links === 1, JSON.stringify(pt));
  check("opening the purpose changes no other row's height", ph0.length >= 4 && JSON.stringify(ph1) === JSON.stringify(ph0), `before ${ph0} after ${ph1}`);
  check("no sideways scroll with a long unbroken word in the purpose", fits(await wide(page)), JSON.stringify(await wide(page)));
  check("nothing under 44 high on the project's screen", !(await small(page)).length, JSON.stringify(await small(page)));
  await shot(page, "2-parked-project-purpose");
  await page.locator("#page [data-dl=purpose]").tap(); await sleep(150);
  check("a second tap folds it again", !(await page.evaluate(() => !!document.querySelector("#page .dl-ptext"))) && JSON.stringify(await heights(page, "#page .dl-ctx, #page [data-dl=purpose], #page .dl-row:not(.dl-addrow), #page .dl-addrow")) === JSON.stringify(ph0));

  await page.locator("#page [data-dl=editproject]").tap(); await sleep(200);
  const sh = await page.evaluate(() => ({ text: document.querySelector(".dl-sheet").innerText, pickup: document.querySelector("#dlPickup")?.value, where: document.querySelector("#dlWhere")?.value, purpose: document.querySelector("#dlPurpose")?.value,
    acts: [...document.querySelectorAll(".dl-acts button")].map((b) => b.textContent) }));
  check("the Edit sheet holds Pick up, Lives in and Purpose, and \"Unpark\" beside \"Close project\"",
    /Pick up/.test(sh.text) && /Lives in/.test(sh.text) && /Purpose/.test(sh.text) && sh.pickup === "pick up the agreements redesign" && sh.where === "fleet/wayfinder/mini-apps/agreements" && sh.purpose === PURPOSE.trim() && JSON.stringify(sh.acts) === JSON.stringify(["Close project", "Unpark"]), JSON.stringify({ ...sh, purpose: (sh.purpose || "").slice(0, 30) }));
  check("nothing under 44 high on the sheet, and no sideways scroll", !(await small(page)).length && fits(await wide(page)), JSON.stringify(await small(page)));
  await page.locator(".dl-acts [data-dl=unpark]").tap(); await settle(calls0 + 1);
  let d = await dev();
  check("Unpark sends parked false and the project is open again", d.calls[calls0].op === "project.set" && d.calls[calls0].id === hs && d.calls[calls0].parked === false && Object.keys(d.calls[calls0]).length === 3 && d.list.projects.find((p) => p.id === hs).parked === null, JSON.stringify(d.calls[calls0]));
  check("it says \"Unparked\" with Undo, and the screen no longer says Parked", (await text(page, "#dlToast")) === "Unparked Undo" && (await page.evaluate(() => !document.querySelector(".dl-pname small") && document.querySelector(".dl-pname").textContent)) === "HelloSign App design", await text(page, "#dlToast"));
  await page.locator("#page [data-dl=view][data-v=projects]").tap(); await sleep(200);
  const v2 = await projRows(page);
  check("back on Projects it sits under its goal again and the Parked group is gone", JSON.stringify(v2) === JSON.stringify(["# Goal one", "Live one / 1", "HelloSign App design / 1", "# No goal yet", "Bare", "+ Add project"]), JSON.stringify(v2));

  await page.locator(`#page [data-dl=open][data-id="${bare}"]`).tap(); await sleep(200);
  const b0 = await page.evaluate(() => ({ ctx: [...document.querySelectorAll("#page .dl-ctx p")].map((p) => p.innerText), purpose: !!document.querySelector("#page [data-dl=purpose]") }));
  check("a project with none written shows no Pick up, no Lives in and no Purpose row", b0.ctx.length === 3 && !b0.purpose && !/Pick up|Lives in/.test(b0.ctx.join(" ")), JSON.stringify(b0));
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
  check("Save sends only pick up, lives in and purpose", c.op === "project.set" && c.id === bare && JSON.stringify(Object.keys(c).sort()) === '["id","op","pickup","purpose","where"]' && c.purpose === "Line one\nLine two", JSON.stringify(c));
  const b1 = await page.evaluate(() => ({ ctx: [...document.querySelectorAll("#page .dl-ctx p")].map((p) => p.innerText), href: document.querySelector("#page .dl-ctx a")?.getAttribute("href"), purpose: !!document.querySelector("#page [data-dl=purpose]") }));
  check("the screen shows them, a lives in link is tappable, and Purpose is there folded",
    b1.ctx[3] === "Pick up: start with the list" && b1.ctx[4] === "Lives in: https://github.com/junyanboon/day-hub" && b1.href === "https://github.com/junyanboon/day-hub" && b1.purpose, JSON.stringify(b1));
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
