// A click on the day shrinks the new event to fit (cal5, Junyan, 2026-11-30: "if you click on the page it proposes a new event that overlaps the
// existing event. it should shrink to fit into what's there"). Friday Nov 27 holds Samba 6 to 7 pm, and the calendar's own dashed suggestions
// (Nutty Pudding 3:00 to 3:30 pm, Wind Down 10 to 11 pm): a click at 1 pm gets the usual hour, a click at 2:30 pm ends at the pudding's 3:00,
// a click at 9:30 pm ends at Wind Down's 10:00, a click on a spot with under 15 minutes left says so and makes no event. A click on the dashed
// block itself still opens Skip / Accept. Clock fixed with page.clock; computer width.
// Not covered: WebKit and a real iPhone. Needs playwright-core.
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-click-fit.e2e.mjs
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
const PORT = +(process.env.PORT || 8911), BASE = `http://localhost:${PORT}`;
const URL_ = `${BASE}/still/calendar.html?api=${encodeURIComponent(BASE)}`;
const NOW = "2026-11-25T15:00:00Z";
const FRI = "2026-11-27";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };
const KEY = { "X-Quest-Key": "test", "content-type": "application/json" };
const SEED = [
  { id: "cf1", calId: "joint", title: "Samba", start: "2026-11-27T23:00:00Z", end: "2026-11-28T00:00:00Z", allDay: false, htmlLink: "https://calendar.google.com" },
  { id: "cf2", calId: "joint", title: "Call", start: "2026-11-27T20:45:00Z", end: "2026-11-27T21:50:00Z", allDay: false, htmlLink: "https://calendar.google.com" },   // 3:45 to 4:50 pm
];
const browser = await launchTestBrowser(chromium);
try {
  const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_NOW: NOW, TZ: "America/Toronto", DEV_NO_WIND: "1" } });
  await serverReady(server);
  try {
    const baseIds = new Set((await (await fetch(BASE + "/planner/events?from=2020-01-01T00:00:00Z&to=2031-01-01T00:00:00Z", { headers: KEY })).json()).events.map((e) => e.id));
    for (const e of SEED) await fetch(BASE + "/planner/event", { method: "POST", headers: KEY, body: JSON.stringify(e) });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, timezoneId: "America/Toronto" });
    const page = await ctx.newPage();
    await page.clock.install({ time: new Date(NOW) });
    const errors = []; page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/planner/events*", async (route) => {
      const res = await route.fetch(); const j = await res.json();
      await route.fulfill({ response: res, json: { ...j, events: (j.events || []).filter((e) => !baseIds.has(e.id)) } });
    });
    stubOpenMeteo(page);
    await page.addInitScript(() => { localStorage.setItem("quest-key", "test"); });
    await page.goto(URL_);  await page.waitForSelector(".ev", { state: "attached" }); await sleep(900);
    await page.evaluate(() => setN(1)); await sleep(300); await page.evaluate((d) => goTo(d, false), FRI); await sleep(700);
    const hm = (ms) => page.evaluate((x) => C.hm(C.wall(x, S.tz).min), ms);
    /* a bare click in Friday's column at a clock time (the bare column: no block under it, as a click between blocks is) */
    const clickAt = async (h, m) => {
      await page.evaluate(() => { const c = document.querySelector('.col[data-day="2026-11-27"]'); c.scrollIntoView({ block: "start" }); });
      await page.evaluate(([h, m]) => { const col = document.querySelector('.col[data-day="2026-11-27"]'), c = col.getBoundingClientRect(); col.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: c.left + 6, clientY: c.top + (h + m / 60) * S.h })); }, [h, m]);
      await sleep(350);
      return page.evaluate(() => ({ draft: document.querySelectorAll(".ev.draft").length, s: S.ev && S.ev.isNew ? S.ev.s : null, e: S.ev && S.ev.isNew ? S.ev.e : null, toast: document.querySelector("#toast.on")?.innerText || "" }));
    };
    const when = async (r) => [await hm(r.s), await hm(r.e)];
    let r = await clickAt(13, 0);
    check("a click at 1 pm in a clear spot makes the usual hour, 1:00 to 2:00 pm", r.draft === 1 && (await when(r)).join() === "1 pm,2 pm", JSON.stringify(await when(r)));
    r = await clickAt(14, 30);
    check("a click at 2:30 pm ends at Nutty Pudding's 3:00 (a dashed suggestion counts as taken): 30 minutes", r.draft === 1 && (await when(r)).map((x) => x.toLowerCase()).join() === "2:30 pm,3 pm", JSON.stringify(await when(r)));
    r = await clickAt(21, 30);
    check("a click at 9:30 pm ends at Wind Down's 10 pm", r.draft === 1 && (await when(r)).map((x) => x.toLowerCase()).join() === "9:30 pm,10 pm", JSON.stringify(await when(r)));
    r = await clickAt(15, 30);   // 3:30 pm: the pudding ends at 3:30, the Call starts at 3:45: 15 minutes, the least allowed
    check("a click with exactly 15 minutes of room still makes an event", r.draft === 1 && (await when(r)).map((x) => x.toLowerCase()).join() === "3:30 pm,3:45 pm", JSON.stringify(await when(r)));
    // a click whose half hour falls inside a block (6:15 pm snaps to 6:00, inside Samba 6 to 7, and the server's "Pack for FICTION stay" 7 to 8 follows it):
    // the start moves to the end of the last of them, 8 pm
    r = await clickAt(18, 15);
    check("a click inside a block's time starts at that block's end (chained), 8 pm", r.draft === 1 && (await when(r)).map((x) => x.toLowerCase())[0] === "8 pm", JSON.stringify(await when(r)));
    // 4:45 pm snaps to 4:30, inside the Call (to 4:50); Dinner's dashed block starts at 5:00: 10 minutes is too little, so no event and a note says so
    await page.evaluate(() => { document.querySelectorAll(".ev.draft").forEach((d) => d.remove()); });
    r = await clickAt(16, 45);
    check("a click with under 15 minutes of room makes no event and says so", r.draft === 0 && r.toast === "No room for an event here", JSON.stringify(r));
    // a real click on the dashed suggestion still opens Skip / Accept (cal4: keep it, Junyan 2026-11-28 "9 yes")
    await page.evaluate(() => document.querySelectorAll(".ev.draft").forEach((d) => d.remove()));
    const at = await page.evaluate(() => { const el = [...document.querySelectorAll('.col[data-day="2026-11-27"] .ev.ghost')].find((x) => x.querySelector(".t")?.textContent === "Nutty Pudding"); el.scrollIntoView({ block: "center" }); const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + 8 }; });
    await sleep(250); await page.evaluate(() => { const el = [...document.querySelectorAll('.col[data-day="2026-11-27"] .ev.ghost')].find((x) => x.querySelector(".t")?.textContent === "Nutty Pudding"); el.scrollIntoView({ block: "center" }); });
    const at2 = await page.evaluate(() => { const el = [...document.querySelectorAll('.col[data-day="2026-11-27"] .ev.ghost')].find((x) => x.querySelector(".t")?.textContent === "Nutty Pudding"); const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + 8 }; });
    await page.mouse.click(at2.x, at2.y); await sleep(600);
    check("a click on the dashed Nutty Pudding block opens Skip and Accept, and makes no new event", await page.evaluate(() => !!document.querySelector("#pSkip") && !!document.querySelector("#pAcc") && document.querySelectorAll(".ev.draft").length === 0));
    check("no page errors", errors.length === 0, errors.join(" | "));
    await ctx.close();
  } finally { server.kill(); }
} finally { await browser.close(); }
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length} passed, ${bad.length} failed`);
process.exit(bad.length ? 1 : 0);
