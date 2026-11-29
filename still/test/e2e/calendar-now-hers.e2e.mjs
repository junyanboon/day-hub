// The Now panel and the rail's live dot ignore Caney's events (Junyan, 2026-11-28: "I'm working while she's doing this"; wf2 "2 yes").
// Dev server: DEV_TODAY=2026-11-26 DEV_CANEY=1. Sat Nov 28 holds Junyan's "Close Scotia account" 12:00 to 12:30 and Caney's
// "Prep focaccia" 15:30 to 16:30. The page clock is pinned (page.clock): 12:15 Sat (his event on) and 15:45 Sat (only hers on).
// 2026-11-29 (li10): the Now tab is one card, with no "Rest of today" list, so "her event is still there" reads the grid.
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-now-hers.e2e.mjs
//   SHOTS=<folder> saves half-size pictures there.
import { spawn } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(path.join(process.env.PW_DIR || process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
import { launchTestBrowser } from "../helpers/test-browser.mjs";
import { serverReady } from "../helpers/dev-server.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = +(process.env.PORT || 8851), BASE = `http://localhost:${PORT}`;
const URL_ = `${BASE}/still/calendar.html?api=${encodeURIComponent(BASE)}`;
const SHOTS = process.env.SHOTS || "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };

const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_TODAY: "2026-11-26", DEV_CANEY: "1", TZ: "America/Toronto" } });
await serverReady(server);
const browser = await launchTestBrowser(chromium);
async function open(when, tag) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Toronto" }), page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.setFixedTime(new Date(when));
  await page.addInitScript(() => { localStorage.setItem("quest-key", "test"); localStorage.setItem("cal-n", "7"); });
  await page.goto(URL_); await page.waitForSelector(".ev"); await sleep(700);
  await page.evaluate(() => { const b = document.querySelector('[data-p="now"]'); if (b) b.click(); });
  await sleep(300);
  const panel = await page.evaluate(() => ({ text: document.querySelector("#pbody")?.innerText.replace(/\s+/g, " ").trim() || "", lbl: document.querySelector("#pbody .nowcard .nw-lbl")?.textContent || "", big: document.querySelector("#pbody .nowcard .nw-big")?.textContent || "", sub: document.querySelector("#pbody .nowcard .nw-sub")?.textContent || "", cardLive: document.querySelector("#pbody .nowcard")?.classList.contains("nw-live") || false,
    hers: [...document.querySelectorAll('.col[data-day="2026-11-28"] .ev.her .t')].map((x) => x.textContent), live: [...document.querySelectorAll("#rail button.live")].map((b) => b.title) }));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `now-${tag}.png`), scale: "css" });
  return { ctx, page, errors, panel };
}
try {
  { const { ctx, errors, panel } = await open("2026-11-28T20:45:00Z", "caney-on");   // Sat 15:45 Toronto: only "Prep focaccia" is on
    check(`during Prep focaccia the card does not say "Right now" (it says "${panel.lbl}")`, panel.lbl !== "Right now" && !/Right now/.test(panel.text), panel.text);
    check(`and never names her event as what he is in (sub line: "${panel.sub}")`, !/in Prep focaccia/.test(panel.sub) && !/ left$/.test(panel.big), panel.big);
    check(`the card reads "Up next" and is not lit (label and ring stay grey)`, panel.lbl === "Up next" && !panel.cardLive && !/Prep focaccia/.test(panel.text), panel.text);
    check("Prep focaccia still draws on the grid, as hers (hollow)", panel.hers.includes("Prep focaccia"), JSON.stringify(panel.hers));
    check("the rail has no live dot", panel.live.length === 0, panel.live.join(","));
    check("no page errors", errors.length === 0, errors.join(" | ")); await ctx.close(); }
  { const { ctx, errors, panel } = await open("2026-11-28T17:15:00Z", "his-on");   // Sat 12:15 Toronto: "Close Scotia account" is on
    check(`during his own Close Scotia account the card says "Right now" and "in Close Scotia account", lit`, panel.lbl === "Right now" && /^in Close Scotia account/.test(panel.sub) && panel.cardLive, `${panel.lbl} | ${panel.big} | ${panel.sub}`);
    check("the rail's live dot is lit for it", panel.live.length === 1, panel.live.join(","));
    check("no page errors", errors.length === 0, errors.join(" | ")); await ctx.close(); }
} finally { await browser.close(); server.kill(); }
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
