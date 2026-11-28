// Lock everything (Junyan, 2026-11-28, li3, li4, li5): the button, the confirm, the sign-in screen after, in the test browser at
// phone (375 wide) and computer widths. The /auth routes are faked in the test (the real server is still-api PR 13).
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-lock-everything.e2e.mjs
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
const PORT = +(process.env.PORT || 8881), BASE = `http://localhost:${PORT}`;
const URL_ = `${BASE}/still/calendar.html?signin=1&api=${encodeURIComponent(BASE)}`;
const NOW = "2026-11-28T15:00:00Z";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };
const browser = await launchTestBrowser(chromium);
const CONFIRM = "Sign out every device, this one too, and remove every Face ID passkey. You will need your user ID and password to get back in.";

try {
  for (const [label, opts] of [["phone 375", { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }], ["computer", { viewport: { width: 1280, height: 860 } }]]) {
    const phone = label.startsWith("phone");
    const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_NOW: NOW, TZ: "America/Toronto" } });
    await serverReady(server);
    const ctx = await browser.newContext({ ...opts, timezoneId: "America/Toronto" });
    const page = await ctx.newPage(); page.setDefaultTimeout(8000);
    await page.clock.install({ time: new Date(NOW) });
    const errors = [], calls = [];
    let locked = false;
    page.on("pageerror", (e) => errors.push(e.message));
    stubOpenMeteo(page);
    await page.route("**/auth/**", async (route) => {
      const u = new URL(route.request().url()), h = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json" };
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: h });
      calls.push(u.pathname);
      const j = (o) => route.fulfill({ status: 200, headers: h, body: JSON.stringify(o) });
      if (u.pathname === "/auth/me") return j({ signedIn: !locked, known: !locked, hasPassword: true, hasPasskey: !locked, device: "iPhone Safari", user: "JunyanBoon" });
      if (u.pathname === "/auth/sessions") return j({ sessions: [{ id: "abcdefabcdef", device: "iPhone Safari", how: "password", seen: new Date().toISOString(), current: true }], log: [] });
      if (u.pathname === "/auth/passkey/list") return j({ passkeys: [{ id: "pk0123456789abcdef", label: "iPhone", created: NOW, used: null }] });
      if (u.pathname === "/auth/lock-all") { locked = true; return j({ ok: true, ended: 1, removed: 1 }); }
      return j({});
    });
    await page.addInitScript(() => { localStorage.setItem("quest-key", "test"); });
    await page.goto(URL_); await page.waitForSelector(".ev", { state: "attached" }); await sleep(600);
    await page.evaluate(() => document.querySelector('[data-p="set"]').click()); await page.waitForSelector("#lkBtn", { state: "attached" }); await sleep(500);
    await page.locator("#lkBtn").scrollIntoViewIfNeeded();

    // Since the Settings cards (li7, 2026-11-28) Lock everything is a card of its own, the last thing on the home screen,
    // and its confirm is a card on top of the page: nothing unfolds, so no row and no page height can change.
    const size = () => page.evaluate(() => { const p = document.querySelector("#panel").getBoundingClientRect(), b = document.querySelector("#pbody");
      return JSON.stringify({ panel: [Math.round(p.top), Math.round(p.height)], page: b.scrollHeight, rows: [...b.querySelectorAll(".st-row")].map((r) => r.getBoundingClientRect().height), wide: document.documentElement.scrollWidth > innerWidth }); });
    const place = await page.evaluate(() => { const lk = document.querySelector("#lkBtn"), card = lk.closest(".st-card"); return { text: lk.textContent, alone: card.querySelectorAll(".st-row").length === 1, last: document.querySelector("#pbody .st").lastElementChild === card, before: card.previousElementSibling?.textContent }; });
    check(`${label}: the button reads Lock everything, alone in the last card, under Sign out`, place.text === "Lock everything" && place.alone && place.last && place.before === "Sign out", JSON.stringify(place));
    const before = await size();
    check(`${label}: nothing runs off the side`, !JSON.parse(before).wide);

    const shot = path.join(process.env.SHOTS || "/tmp", `lock-${label.replace(/\W+/g, "")}`);
    check(`${label}: no confirm at first`, await page.evaluate(() => !document.querySelector(".modal")));
    await page.click("#lkBtn"); await sleep(300);
    const box = await page.evaluate(() => { const m = document.querySelector(".modal .st-dlg"); return { shown: !!m, text: m?.querySelector("p").textContent, btns: [...(m?.querySelectorAll("button") || [])].map((b) => b.textContent) }; });
    check(`${label}: the confirm text, word for word`, box.shown && box.text === CONFIRM, box.text);
    check(`${label}: confirm buttons are Lock everything and Cancel`, JSON.stringify(box.btns) === JSON.stringify(["Lock everything", "Cancel"]), box.btns.join(" | "));
    check(`${label}: opening the confirm changes no row and no page height`, (await size()) === before);
    await page.screenshot({ path: shot + "-confirm.png", scale: "css" }).catch(() => {});
    await page.click("#lkNo"); await sleep(300);
    check(`${label}: Cancel closes it and nothing was sent`, await page.evaluate(() => !document.querySelector(".modal")) && !calls.includes("/auth/lock-all") && (await size()) === before);
    await page.click("#lkBtn"); await sleep(200); await page.click("#lkGo"); await sleep(800);
    check(`${label}: it called /auth/lock-all once`, calls.filter((c) => c === "/auth/lock-all").length === 1);
    const si = await page.evaluate(() => ({ form: !!document.querySelector("#siForm"), h2: document.querySelector("#siForm h2")?.textContent, p: document.querySelector("#siForm p.meta")?.textContent, face: !!document.querySelector("#siPk") }));
    check(`${label}: the sign-in screen shows Locked. Every device is signed out.`, si.form && si.p === "Locked. Every device is signed out.", JSON.stringify(si));
    check(`${label}: no Face ID button after the lock`, !si.face);
    await page.screenshot({ path: shot + "-after.png", scale: "css" }).catch(() => {});
    // a reload with a known-but-away device shows the corrected Welcome back line
    locked = false;
    await page.evaluate(() => { S.auth.notice = ""; S.auth.known = true; S.auth.signedIn = false; render(); });
    check(`${label}: Welcome back no longer says 12 hours`, await page.evaluate(() => document.querySelector("#siForm p.meta")?.textContent === "Sign in again to see your calendar."));
    check(`${label}: no page errors`, !errors.length, errors.join(" | "));
    await ctx.close(); server.kill();
  }
} finally { await browser.close(); }
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length} of ${results.length} passed`);
process.exit(bad.length ? 1 : 0);
