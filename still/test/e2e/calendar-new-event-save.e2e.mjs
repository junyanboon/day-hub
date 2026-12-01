// Save on a NEW event in the computer panel (cal11, cal12, 2026-12-01): the new-event branch of saveEvent used to close the
// panel first (which clears the form) and then read the form's times, so it threw "Cannot read properties of null (reading 'tf')"
// and sent nothing. Now Save creates the event, also when Starts, Ends or Length were changed, and Enter in the title does the same.
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-new-event-save.e2e.mjs
import { spawn } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(path.join(process.env.PW_DIR || process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
import { launchTestBrowser } from "../helpers/test-browser.mjs";
import { serverReady } from "../helpers/dev-server.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = +(process.env.PORT || 8892), BASE = `http://localhost:${PORT}`;
const NOW = "2026-11-24T15:00:00Z";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };
const hm = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_NOW: NOW, TZ: "America/Toronto" } });
const browser = await launchTestBrowser(chromium);
try {
  await serverReady(server);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Toronto" }), page = await ctx.newPage(), errors = [], sent = [];
  page.setDefaultTimeout(8000);
  await page.clock.install({ time: new Date(NOW) });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => { if (/\/planner\/event(\?|$)/.test(r.url()) && r.method() === "POST") sent.push(JSON.parse(r.postData() || "{}")); });
  await page.addInitScript(() => { localStorage.setItem("quest-key", "test"); });
  await page.goto(`${BASE}/still/calendar.html?api=${encodeURIComponent(BASE)}`); await page.waitForSelector(".ev", { state: "attached" }); await sleep(600);
  // the same draft the grid click makes: 3 days out, 14:00 to 15:00 Toronto
  const openNew = async () => {
    const d = await page.evaluate(() => { const k = C.addDays(today(), 3), cal = homeCal(), s = C.instant(k, 14 * 60, S.tz), e2 = s + 3600000;
      panel("event", { isNew: true, id: "draft", calId: cal.id, title: "", s, e: e2, start: new Date(s).toISOString(), end: new Date(e2).toISOString(), k: "other" }); return { calId: cal.id, start: new Date(s).toISOString(), end: new Date(e2).toISOString() }; });
    await sleep(400); return d;
  };
  const setT = async (sel, v) => { await page.fill(sel, v); await page.dispatchEvent(sel, "change"); await sleep(200); };

  let d = await openNew(), n = sent.length;
  await page.fill("#pTitle", "Plain new one"); await page.click("#pSave"); await sleep(900);
  let p = sent[n];
  check("Save on a new event sends one create", sent.length === n + 1, JSON.stringify(sent.slice(n)));
  check("it carries the title, calendar, start and end of the clicked slot", !!p && p.title === "Plain new one" && p.calId === d.calId && p.start === d.start && p.end === d.end, JSON.stringify(p));

  d = await openNew(); n = sent.length;
  await setT("#pStart", "16:00"); await setT("#pEnd", "17:30");
  await page.fill("#pLoc", "  12 Main St  "); await page.fill("#pTitle", "Moved one"); await page.click("#pSave"); await sleep(900);
  p = sent[n];
  check("Starts and Ends changed: the create carries 16:00 to 17:30, the location trimmed", sent.length === n + 1 && !!p && p.title === "Moved one" && hm(p.start) === "16:00" && hm(p.end) === "17:30" && p.location === "12 Main St", JSON.stringify(p));

  d = await openNew(); n = sent.length;
  await page.click('[data-lenstep="1"]'); await sleep(200);
  await page.fill("#pTitle", "Longer one"); await page.click("#pSave"); await sleep(900);
  p = sent[n];
  check("Length changed: the create ends later than an hour", sent.length === n + 1 && !!p && hm(p.start) === "14:00" && (Date.parse(p.end) - Date.parse(p.start)) > 3600000, JSON.stringify(p));

  d = await openNew(); n = sent.length;
  await page.fill("#pTitle", "Enter one"); await page.press("#pTitle", "Enter"); await sleep(900);
  p = sent[n];
  check("Enter in the title creates it too", sent.length === n + 1 && !!p && p.title === "Enter one" && p.start === d.start, JSON.stringify(p));

  d = await openNew(); n = sent.length;
  await page.click("#pSave"); await sleep(500);
  check("an empty title sends nothing and keeps the panel open", sent.length === n && await page.evaluate(() => !!document.querySelector("#pTitle")));

  check("no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
} finally { await browser.close(); server.kill(); }
const failed = results.filter((r) => !r.ok); console.log(`\n${results.length - failed.length}/${results.length} passed`); process.exit(failed.length ? 1 : 0);
