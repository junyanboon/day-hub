// Suggestions never overlap (suggestions slice 02; Junyan, 2026-11-28: "shrink them down so they can fit no overlap", e5; e10, e12 B, e13 B).
// On a computer and a phone width, with its own seed (the dev server's own plans are set aside), the clock fixed at Thursday 8 am:
// - a late Thursday show puts Friday's Morning Routine at 8 to 9, Super Veggie at his usual 10:30 to 11:30 and Domestic right after it, 11:30 to 12:30,
//   all whole (meals at his usual times, cal4 and cal5, PR 202; Domestic follows Super Veggie, PR 204);
// - Saturday's Work 9 am to 2:45 pm puts Super Veggie at 8 to 9 and Domestic at 2:45 to 3:45, Nutty Pudding sits at his usual 3 pm, so Domestic is drawn
//   2:45 to 3, full width at its true 15 minute height, and Accept writes 2:45 to 3;
// - in the 1, 3 and 7 day views no dashed block shares a minute with another or with one of his own blocks.
// Not covered: WebKit and a real iPhone. Needs playwright-core.
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-place.e2e.mjs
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
const PORT = +(process.env.PORT || 8883), BASE = `http://localhost:${PORT}`;
const URL_ = `${BASE}/still/calendar.html?api=${encodeURIComponent(BASE)}`;
const NOW = "2026-11-26T13:00:00Z";   // Thursday 8 am in Toronto
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };
const KEY = { "X-Quest-Key": "test", "content-type": "application/json" };

const EV = (id, title, s, e, x = {}) => ({ id, calId: "joint", title, start: s, end: e, allDay: false, htmlLink: "https://calendar.google.com", ...x });
const SEED = [
  EV("p1", "Late show", "2026-11-27T04:00:00Z", "2026-11-27T05:45:00Z"),   // Thursday 11 pm to 12:45 am: Friday's routine runs 8 to 9 am
  EV("p2", "Work", "2026-11-28T14:00:00Z", "2026-11-28T19:45:00Z"),        // Saturday 9 am to 2:45 pm
  EV("p4", "Lunch with Mum", "2026-11-29T20:00:00Z", "2026-11-29T21:00:00Z", { calId: "caney" }),   // Sunday 3 to 4 pm, on Caney's calendar (writable here, as live)
];
const FRI = "2026-11-27", SAT = "2026-11-28", SUN = "2026-11-29";
const browser = await launchTestBrowser(chromium);
const serverEvents = async () => (await (await fetch(BASE + "/planner/events?from=2026-11-20T00:00:00Z&to=2026-12-05T00:00:00Z", { headers: KEY })).json()).events;
try {
  const sizes = [
    ["computer", { viewport: { width: 1280, height: 860 } }],
    ["phone", { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
  ];
  for (const [label, opts] of sizes) {
    if (process.env.ONLY && process.env.ONLY !== label) continue;
    const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_NOW: NOW, DEV_CANEY: "1", TZ: "America/Toronto" } });
    await serverReady(server);
    try {
      const phone = label === "phone";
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
      stubOpenMeteo(page);
      await page.addInitScript(() => { localStorage.setItem("quest-key", "test"); });
      await page.goto(URL_); await page.waitForSelector(".ev.ghost", { state: "attached" });
      const view = async (n, d) => { await page.evaluate((x) => setN(x), n); await page.waitForFunction((x) => S.n === x, n); await page.evaluate((x) => goTo(x, false), d); await page.waitForFunction((x) => !!document.querySelector(`.col[data-day="${x}"] .ev`), d); };
      const closeSheet = async () => { if (phone && await page.evaluate(() => document.body.classList.contains("popen"))) { await page.evaluate(() => document.querySelector("#scrim").click()); await sleep(400); } };
      /* where a block is drawn in a column, in hours from that column's midnight, and its width against the column's */
      const geo = (day, key) => page.evaluate(([d, k]) => {
        const col = document.querySelector(`.col[data-day="${d}"]`), el = col && [...col.querySelectorAll(".ev.ghost")].find((x) => x.dataset.key.endsWith(k));
        if (!el) return null;
        const c = col.getBoundingClientRect(), r = el.getBoundingClientRect();
        return { top: (r.top - c.top) / S.h, bottom: (r.bottom - c.top) / S.h, hpx: r.height, h: S.h, wide: r.width / c.width };
      }, [day, key]);
      const near = (a, b, t = 0.05) => Math.abs(a - b) < t;
      /* every column on screen: each calendar-made dashed block against every other dashed block and his own blocks (not Caney's, not
         read-only, not studio shifts), by drawn pixels; and each dashed block is full width (no side-by-side halves), unless it shares minutes
         with one of Caney's blocks: those it may sit beside (cs12, Junyan, 2026-11-29: "12 suggestions can go on top of Caney's blocks"). */
      const clashes = () => page.evaluate(() => {
        const bad = [];
        for (const col of document.querySelectorAll(".col[data-day]")) {
          const r = (el) => { const b = el.getBoundingClientRect(); return { el, t: b.top, b: b.bottom, w: b.width, key: el.dataset.key }; };
          const auto = [...col.querySelectorAll(".ev.ghost")].filter((x) => x.dataset.key.includes("|auto:")).map(r);
          const others = [...col.querySelectorAll(".ev.ghost, .ev:not(.ghost):not(.her):not(.ro)")].map(r);
          const hers = [...col.querySelectorAll(".ev.her")].map(r);
          const cw = col.getBoundingClientRect().width;
          for (const a of auto) {
            if (a.w < cw * 0.8 && !hers.some((h) => a.t < h.b - 1 && h.t < a.b - 1)) bad.push(`${a.key} is ${Math.round(a.w)} of ${Math.round(cw)} px wide`);
            for (const o of others) if (o.el !== a.el && a.t < o.b - 1 && o.t < a.b - 1) bad.push(`${a.key} meets ${o.key}`);
          }
        }
        return bad;
      });

      // Friday: Morning Routine 8 to 9, Super Veggie 10:30 to 11:30 and Domestic 11:30 to 12:30 are all whole
      await view(1, FRI);
      const mr = await geo(FRI, "auto:morning:2026-11-26"), veg = await geo(FRI, "auto:veggie:2026-11-27"), dom = await geo(FRI, "auto:domestic:2026-11-27");
      check(`${label}: Friday's Morning Routine is drawn 8 to 9 and Super Veggie 10:30 to 11:30, whole`, !!mr && near(mr.top, 8) && near(mr.bottom, 9 - 2 / mr.h) && !!veg && near(veg.top, 10.5) && near(veg.bottom, 11.5 - 2 / veg.h), JSON.stringify([mr, veg]));
      check(`${label}: Friday's Domestic is drawn 11:30 to 12:30, right after Super Veggie, whole`, !!dom && near(dom.top, 11.5) && near(dom.bottom, 12.5 - 2 / dom.h), JSON.stringify(dom));

      // Saturday: Domestic is cut to 2:45 to 3 by Nutty Pudding 3 to 3:30, drawn full width at its true 15 minute height
      await view(1, SAT);
      const sd = await geo(SAT, "auto:domestic:2026-11-28"), pud = await geo(SAT, "auto:pudding:2026-11-28");
      check(`${label}: Saturday's Nutty Pudding keeps 3 to 3:30`, !!pud && near(pud.top, 15), JSON.stringify(pud));
      check(`${label}: Saturday's Domestic is drawn 2:45 to 3, full width, at its true height (no 19 px floor)`, !!sd && near(sd.top, 14.75) && Math.abs(sd.hpx - (sd.h / 4 - 2)) < 1.5 && sd.wide > 0.8, JSON.stringify(sd));

      // cs12 (Junyan, 2026-11-29: "12 suggestions can go on top of Caney's blocks"): her Lunch with Mum 3 to 4 pm is not his time, so Sunday's
      // Nutty Pudding keeps 3 to 3:30, whole, on top of it
      await view(1, SUN);
      const sp = await geo(SUN, "auto:pudding:2026-11-29");
      check(`${label}: Caney's Lunch with Mum (3 to 4 pm) leaves Sunday's Nutty Pudding whole at 3 to 3:30`, !!sp && near(sp.top, 15) && near(sp.bottom, 15.5 - 2 / sp.h), JSON.stringify(sp));

      for (const [n, d] of [[1, FRI], [1, SAT], [3, FRI], [7, FRI]]) {
        await view(n, d);
        const bad = await clashes();
        check(`${label}: ${n} day view from ${d}: no dashed block shares a minute with another or with his own blocks`, bad.length === 0, bad.join("; "));
      }

      // a refit while the panel is open hides the suggestion: Accept then saves nothing (it never writes the old, now clashing, time)
      await view(1, SAT);
      await page.locator('.ev.ghost[data-key$="auto:domestic:2026-11-28"]').first().click();
      await page.waitForSelector("#pAcc");
      const blocker = (await (await fetch(BASE + "/planner/event", { method: "POST", headers: KEY, body: JSON.stringify(EV("p3", "Long rehearsal", "2026-11-28T19:45:00Z", "2026-11-29T03:00:00Z")) })).json()).event;
      await page.evaluate(() => refresh(true)); await page.waitForFunction(() => !S.autoG.some((g) => g.id === "auto:domestic:2026-11-28"));
      await page.locator("#pAcc").first().click(); await sleep(600);
      const stale = (await serverEvents()).filter((e) => e.title === "Domestic");
      const note = await page.evaluate(() => document.body.innerText.includes("That suggestion no longer fits, so nothing was added"));
      check(`${label}: Accept on a suggestion a refit hid while its ${phone ? "sheet" : "panel"} was open saves nothing and says so`, stale.length === 0 && note, JSON.stringify(stale));
      await fetch(BASE + "/planner/event?id=" + blocker.id + "&calId=joint", { method: "DELETE", headers: KEY });
      await page.evaluate(() => refresh(true)); await page.waitForFunction(() => S.autoG.some((g) => g.id === "auto:domestic:2026-11-28"));
      await closeSheet();

      // the panel says so, and Accept writes the time he sees
      await view(1, SAT);
      await page.locator('.ev.ghost[data-key$="auto:domestic:2026-11-28"]').first().click();
      await page.waitForSelector("#pAcc");
      const txt = await page.evaluate(() => (document.querySelector(".sheet") || document.querySelector("#pbody")).innerText);
      // Junyan, 2026-11-29: "dropp that suggested and short from stuff this is obvious to me. id otn' even need the mon nov 30 or Event ehading
      // just Domestics (calendar) skip and accept are enough"
      const slim = await page.evaluate(() => { const b = document.querySelector("#pbody"); return { title: b.querySelector("#pTitle")?.value, cal: !!b.querySelector("#pCal"), skip: b.querySelector("#pSkip")?.textContent, acc: b.querySelector("#pAcc")?.textContent, head: !!b.querySelector(".shead") }; });
      check(`${label}: the shortened Domestic's ${phone ? "sheet" : "panel"} has only its title, its calendar, Skip and Accept: no Suggested or Shortened line, no date, no "Event" heading`, !/Shortened|Suggested|Sat Nov 28|\bEvent\b/.test(txt) && slim.title === "Domestic" && slim.cal && slim.skip === "Skip" && slim.acc === "Accept" && !slim.head, JSON.stringify({ ...slim, txt: txt.replace(/\s+/g, " ").slice(0, 300) }));
      await page.locator("#pAcc").first().click();
      await page.waitForFunction(() => !document.querySelector('.ev.ghost[data-key$="auto:domestic:2026-11-28"]'));
      let wrote = null; for (let i = 0; i < 20 && !wrote; i++) { wrote = (await serverEvents()).find((e) => e.title === "Domestic" && e.start.startsWith("2026-11-28")); if (!wrote) await sleep(200); }
      check(`${label}: Accept wrote Domestic for Saturday 2:45 to 3, the shown time, not 2:45 to 3:45`, !!wrote && wrote.start === "2026-11-28T19:45:00.000Z" && wrote.end === "2026-11-28T20:00:00.000Z", JSON.stringify(wrote));
      await closeSheet();

      await view(1, FRI);
      await page.locator('.ev.ghost[data-key$="auto:veggie:2026-11-27"]').first().click();
      await page.waitForSelector("#pAcc");
      const whole = await page.evaluate(() => (document.querySelector(".sheet") || document.querySelector("#pbody")).innerText);
      check(`${label}: a whole suggestion's ${phone ? "sheet" : "panel"} has no Shortened line`, !/Shortened/.test(whole));
      await closeSheet();
      check(`${label}: no page errors`, errors.length === 0, errors.join(" | "));
      await ctx.close();
    } finally { server.kill(); }
  }
} finally { await browser.close(); }
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length} passed, ${bad.length} failed`);
process.exit(bad.length ? 1 : 0);
