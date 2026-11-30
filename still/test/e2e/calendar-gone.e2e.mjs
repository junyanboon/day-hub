// A suggestion is gone once its start passes (suggestions slice 03; Junyan, 2026-11-28: "yes if it passes it will just disappear", e6,
// which reverses d70 and d68). On a computer and a phone width, with its own seed (the dev server's own plans are set aside), the page's
// clock starts at Friday 8:40 am in Toronto and is moved on with page.clock.runFor, the page never reloaded:
// - a late Thursday show and a Standup at 9:45 Friday put Friday's Morning Routine (from Thursday night) at 8:45 to 9:45, and Domestic (wanted 9:00 to 9:45) under it;
//   at 8:40 Morning Routine is drawn and Domestic is not;
// - at 8:50 Morning Routine is gone within the page's own tick, Domestic still does NOT appear at 9:00 (its room is kept, story 9), and
//   Super Veggie (10:30) and Nutty Pudding (12:30) have not moved;
// - a server suggestion (sg_) at 12:00 is gone at 12:01, and Nutty Pudding still has not moved.
// Not covered: WebKit and a real iPhone. Needs playwright-core.
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-gone.e2e.mjs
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
const PORT = +(process.env.PORT || 8893), BASE = `http://localhost:${PORT}`;
const URL_ = `${BASE}/still/calendar.html?api=${encodeURIComponent(BASE)}`;
const NOW = "2026-11-27T13:40:00Z";   // Friday 8:40 am in Toronto
const MIN = 60000;
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };
const KEY = { "X-Quest-Key": "test", "content-type": "application/json" };

const EV = (id, title, s, e, x = {}) => ({ id, calId: "joint", title, start: s, end: e, allDay: false, htmlLink: "https://calendar.google.com", ...x });
const SEED = [
  EV("p0", "Late show", "2026-11-27T04:00:00Z", "2026-11-27T05:45:00Z"),   // Thursday 11 pm to 12:45 am: sleep starts late
  EV("p1", "Standup", "2026-11-27T14:45:00Z", "2026-11-27T15:30:00Z"),     // Friday 9:45 to 10:30 am: he wakes by 8:45
];
const SG = { id: "sg_t", status: "open", title: "Call the bank", start: "2026-11-27T17:00:00Z", end: "2026-11-27T17:15:00Z", calId: "joint", by: "Desk Hand session", why: "Before it closes" };   // Friday 12 to 12:15
const FRI = "2026-11-27";
const browser = await launchTestBrowser(chromium);
try {
  const sizes = [
    ["computer", { viewport: { width: 1280, height: 860 } }],
    ["phone", { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
  ];
  for (const [label, opts] of sizes) {
    if (process.env.ONLY && process.env.ONLY !== label) continue;
    const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_NOW: NOW, TZ: "America/Toronto" } });
    await serverReady(server);
    try {
      const baseIds = new Set((await (await fetch(BASE + "/planner/events?from=2020-01-01T00:00:00Z&to=2031-01-01T00:00:00Z", { headers: KEY })).json()).events.map((e) => e.id));
      for (const e of SEED) await fetch(BASE + "/planner/event", { method: "POST", headers: KEY, body: JSON.stringify(e) });
      const ctx = await browser.newContext({ ...opts, timezoneId: "America/Toronto" });
      const page = await ctx.newPage();
      await page.clock.install({ time: new Date(NOW) });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/planner/events*", async (route) => {
        const res = await route.fetch(); const j = await res.json();
        await route.fulfill({ response: res, json: { ...j, events: (j.events || []).filter((e) => !baseIds.has(e.id)) } });
      });
      await page.route("**/planner/suggestions", (route) => route.request().method() === "GET" ? route.fulfill({ json: { suggestions: [SG] } }) : route.fallback());
      const accepts = [];   // the page's Accept call for a suggestion, recorded and never passed on
      await page.route("**/planner/suggestions/accept", (route) => { accepts.push(route.request().postData()); route.fulfill({ json: { suggestion: { eventCalId: "joint" } } }); });
      stubOpenMeteo(page);
      await page.addInitScript(() => { localStorage.setItem("quest-key", "test"); });
      await page.goto(URL_); await page.waitForSelector(".ev.ghost", { state: "attached" });
      await page.evaluate((x) => setN(x), 1); await page.waitForFunction(() => S.n === 1);
      await page.evaluate((x) => goTo(x, false), FRI); await page.waitForFunction((x) => !!document.querySelector(`.col[data-day="${x}"] .ev.ghost`), FRI);
      await page.evaluate(() => { window.__sameLoad = true; });
      /* where a dashed block is drawn in Friday's column, in hours from midnight; null when it is not drawn */
      const geo = (key) => page.evaluate(([d, k]) => {
        const col = document.querySelector(`.col[data-day="${d}"]`), el = col && [...col.querySelectorAll(".ev.ghost")].find((x) => x.dataset.key.endsWith(k));
        if (!el) return null;
        const c = col.getBoundingClientRect(), r = el.getBoundingClientRect();
        return { top: +((r.top - c.top) / S.h).toFixed(3), bottom: +((r.bottom - c.top) / S.h).toFixed(3) };
      }, [FRI, key]);
      const near = (a, b, t = 0.05) => Math.abs(a - b) < t;
      const MR = "auto:morning:2026-11-26", DOM = "auto:domestic:2026-11-27", VEG = "auto:veggie:2026-11-27", PUD = "auto:pudding:2026-11-27";

      // 8:40 am: Morning Routine (from Thursday night) is drawn 8:45 to 9:45; Domestic, wanted 9:00 to 9:45, has no room under it
      const mr0 = await geo(MR), veg0 = await geo(VEG), pud0 = await geo(PUD), sg0 = await geo("|sg_t");
      check(`${label}: at 8:40 Friday's Morning Routine is drawn from 8:45`, !!mr0 && near(mr0.top, 8.75), JSON.stringify(mr0));
      check(`${label}: at 8:40 Domestic is not drawn (Morning Routine holds 9:00)`, (await geo(DOM)) === null);
      check(`${label}: at 8:40 Super Veggie (10:30), Nutty Pudding (12:30) and the server's 12:00 suggestion are drawn`, !!veg0 && near(veg0.top, 10.5) && !!pud0 && near(pud0.top, 12.5) && !!sg0 && near(sg0.top, 12), JSON.stringify([veg0, pud0, sg0]));

      // 8:50 am, the page left open: the minute tick takes Morning Routine away; Domestic does NOT pop up at 9:00; nothing else moves
      await page.clock.runFor(10 * MIN);
      await page.waitForFunction((k) => ![...document.querySelectorAll(".ev.ghost")].some((x) => x.dataset.key.endsWith(k)), MR, { timeout: 3000 }).catch(() => {});
      check(`${label}: at 8:50 Morning Routine is gone, with no reload`, (await geo(MR)) === null && await page.evaluate(() => window.__sameLoad === true));
      check(`${label}: at 8:50 Domestic does NOT appear at 9:00 (its room is kept, story 9)`, (await geo(DOM)) === null, JSON.stringify(await geo(DOM)));
      const veg1 = await geo(VEG), pud1 = await geo(PUD);
      check(`${label}: at 8:50 Super Veggie and Nutty Pudding have not moved or grown`, JSON.stringify([veg1, pud1]) === JSON.stringify([veg0, pud0]), JSON.stringify([veg1, pud1]));

      // 12:01 pm: the server's 12:00 suggestion is gone too (it follows the same rule) and Nutty Pudding stays where it was. Its panel was opened at
      // 8:50 and left open past 12:00: Accept then adds nothing and says why (review fix: a passed one is never saved)
      await page.locator('.ev.ghost[data-key$="|sg_t"]').first().click();
      await page.waitForSelector("#pAcc");
      await page.clock.runFor((3 * 60 + 11) * MIN);
      await page.locator("#pAcc").first().click();
      await page.waitForFunction(() => document.body.innerText.includes("Its time has passed, so nothing was added"), null, { timeout: 3000 }).catch(() => {});
      check(`${label}: Accept on the 12:00 suggestion, its panel open since 8:50, at 12:01 adds nothing and says its time has passed`, accepts.length === 0 && await page.evaluate(() => document.body.innerText.includes("Its time has passed, so nothing was added")), JSON.stringify(accepts));
      await page.clock.runFor(31000);   // the next tick, now that the panel is closed
      await page.waitForFunction(() => ![...document.querySelectorAll(".ev.ghost")].some((x) => x.dataset.key.endsWith("|sg_t")), null, { timeout: 3000 }).catch(() => {});
      check(`${label}: at 12:01 the server's 12:00 suggestion is gone and Super Veggie (10:30) too`, (await geo("|sg_t")) === null && (await geo(VEG)) === null);
      check(`${label}: at 12:01 Nutty Pudding (12:30) is still drawn where it was, same load`, JSON.stringify(await geo(PUD)) === JSON.stringify(pud0) && await page.evaluate(() => window.__sameLoad === true), JSON.stringify(await geo(PUD)));
      check(`${label}: no page errors`, errors.length === 0, errors.join("; "));
      await ctx.close();
    } finally { server.kill(); }
  }
} finally { await browser.close(); }
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} passed`);
process.exit(bad.length ? 1 : 0);
