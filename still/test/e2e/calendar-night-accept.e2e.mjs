// Night blocks: a second Accept never posts them twice, and Sleep follows Wind Down and Morning Routine (Junyan, 2026-12-02, "2 yes", d1/d2).
// Friday's suggested Wind Down, Sleep and Morning Routine: Accept on one hides all three ghosts at once (while the save is slow), a second Accept of the
// same night posts nothing more, a failed save brings the ghosts back, and once real, dragging Wind Down down 30 minutes moves Sleep's start to
// Wind Down's end. The clock is fixed (page.clock). Not part of `node --test`: it needs playwright-core.
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-night-accept.e2e.mjs
import { spawn } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(path.join(process.env.PW_DIR || process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
import { launchTestBrowser } from "../helpers/test-browser.mjs";
import { serverReady } from "../helpers/dev-server.mjs";
import { stubOpenMeteo } from "../helpers/open-meteo-stub.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = +(process.env.PORT || 8871), BASE = `http://localhost:${PORT}`;
const URL_ = `${BASE}/still/calendar.html?api=${encodeURIComponent(BASE)}`;
const NOW = "2026-11-25T15:00:00Z";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };
const KEY = { "X-Quest-Key": "test", "content-type": "application/json" };


const EV = (id, title, s, e, x = {}) => ({ id, calId: "joint", title, start: s, end: e, allDay: false, htmlLink: "https://calendar.google.com", ...x });
const browser = await launchTestBrowser(chromium);
const serverEvents = async () => (await (await fetch(BASE + "/planner/events?from=2026-11-20T00:00:00Z&to=2026-12-05T00:00:00Z", { headers: KEY })).json()).events;
const FRI = "2026-11-27";
try {
  const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_NOW: NOW, TZ: "America/Toronto" } });
  await serverReady(server);
  try {
    const baseIds = new Set((await (await fetch(BASE + "/planner/events?from=2020-01-01T00:00:00Z&to=2031-01-01T00:00:00Z", { headers: KEY })).json()).events.map((e) => e.id));
    for (const e of [EV("n1", "Samba", "2026-11-27T23:00:00Z", "2026-11-28T00:00:00Z"), EV("n2", "Brunch", "2026-11-28T16:00:00Z", "2026-11-28T17:00:00Z")]) await fetch(BASE + "/planner/event", { method: "POST", headers: KEY, body: JSON.stringify(e) });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, timezoneId: "America/Toronto" });
    const page = await ctx.newPage();
    await page.clock.install({ time: new Date(NOW) });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/planner/events*", async (route) => {
      const res = await route.fetch(); const j = await res.json();
      await route.fulfill({ response: res, json: { ...j, events: (j.events || []).filter((e) => !baseIds.has(e.id)) } });
    });
    stubOpenMeteo(page);
    await page.addInitScript(() => { localStorage.setItem("quest-key", "test"); });
    // every POST of an event waits 800 ms (a slow save), or fails when `failPosts` is set; the posts are counted
    let posts = [], failPosts = false;
    await page.route("**/planner/event", async (route) => {
      const req = route.request();
      if (req.method() !== "POST") return route.continue();
      posts.push(req.postDataJSON().title);
      await sleep(800);
      if (failPosts) return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Google said no" }) });
      return route.continue();
    });
    await page.goto(URL_); await page.waitForSelector(".ev", { state: "attached" }); await sleep(900);
    await page.evaluate(() => setN(1)); await sleep(300); await page.evaluate((x) => goTo(x, false), FRI); await sleep(600);
    const ghosts = () => page.evaluate(() => [...document.querySelectorAll(".ev.ghost")].map((x) => x.dataset.key).filter((k) => /auto:(wind|sleep|morning):2026-11-27$/.test(k)).length);
    const accept = async () => { await page.locator('.ev.ghost[data-key$="auto:wind:2026-11-27"]').first().click(); await sleep(400); await page.locator("#pAcc").click(); };
    check("the night's three ghosts are drawn to begin with", (await ghosts()) === 3, String(await ghosts()));

    // a save that fails: the ghosts come back
    failPosts = true; posts = [];
    await accept(); await sleep(150);
    check("Accept hides the night's ghosts at once, before the save finishes", (await ghosts()) === 0, String(await ghosts()));
    await sleep(3200);
    check("a save that fails brings the ghosts back", (await ghosts()) === 3, String(await ghosts()));

    // a slow save, accepted twice: each block is posted once
    failPosts = false; posts = [];
    // the ghosts are looked up BEFORE the first Accept: once it re-renders they leave S.autoG, and a second press on the same ghost must still be ignored
    await page.evaluate(() => { window.__gs = Object.fromEntries(["wind", "sleep"].map((k) => [k, (S.autoG || []).find((x) => x.id === `auto:${k}:2026-11-27`)])); });
    check("the ghosts to press twice were found before the first Accept", await page.evaluate(() => !!window.__gs.sleep && !!window.__gs.wind));
    await accept(); await sleep(150);
    await page.evaluate(() => { acceptSugg(window.__gs.sleep); acceptSugg(window.__gs.sleep); acceptSugg(window.__gs.wind); });
    await sleep(3500);
    check("two quick Accepts post each block once", JSON.stringify([...posts].sort()) === JSON.stringify(["Morning Routine", "Sleep", "Wind Down"]), posts.join(", "));
    const evs = await serverEvents();
    const mine = (t) => evs.filter((e) => e.title === t && Date.parse(e.start) >= Date.parse("2026-11-28T00:00:00Z") && Date.parse(e.start) < Date.parse("2026-11-29T00:00:00Z"));
    check("the calendar holds one Wind Down, one Sleep and one Morning Routine for the night", ["Wind Down", "Sleep", "Morning Routine"].every((t) => mine(t).length === 1), JSON.stringify(["Wind Down", "Sleep", "Morning Routine"].map((t) => mine(t).length)));
    await page.evaluate(() => goTo("2026-11-27", false)); await sleep(600);

    // dragging Wind Down 30 minutes later: Sleep starts where it ends
    const wind0 = mine("Wind Down")[0], sleep0 = mine("Sleep")[0];
    const box = await page.evaluate(() => { const el = document.querySelector('.col[data-day="2026-11-27"] .ev:not(.ghost) .t') && [...document.querySelectorAll('.col[data-day="2026-11-27"] .ev:not(.ghost)')].find((x) => x.querySelector(".t")?.textContent === "Wind Down"); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 10, dy: S.h / 2 }; });
    await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x, box.y + box.dy / 2, { steps: 4 }); await page.mouse.move(box.x, box.y + box.dy, { steps: 4 }); await page.mouse.up();
    await sleep(2500);
    const after = await serverEvents();
    const w1 = after.find((e) => e.id === wind0.id), s1 = after.find((e) => e.id === sleep0.id);
    check("Wind Down dragged 30 minutes later: it moved by 30 minutes", !!w1 && Date.parse(w1.start) - Date.parse(wind0.start) === 30 * 60000, w1 && w1.start);
    check("... and Sleep now starts when Wind Down ends and still ends when Morning Routine starts", !!s1 && s1.start === w1.end && s1.end === sleep0.end, JSON.stringify(s1));
    check("no page errors", errors.length === 0, errors.join(" | "));
    await ctx.close();
  } finally { server.kill(); }
} finally { await browser.close(); }
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length} passed, ${bad.length} failed`);
process.exit(bad.length ? 1 : 0);
