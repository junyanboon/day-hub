// Accept or Skip on the dashed block, and no Suggestions list (calendar suggestions slice 01; Junyan, 2026-11-28: "I need to accept it
// or cancel it", "I don't want a suggestions section at all suggestions only show up on the calendar itself", "9 yes").
// On a computer (1280 wide) and two phone sizes (375 x 812 twice, and 375 x 667), with the clock fixed at Wed Nov 25 2026, 10:00 am Toronto:
//  - with suggestions present, no "Suggestions" heading, list or count is in the page;
//  - a click or tap on a dashed block adds nothing by itself; it opens the panel (computer) or the sheet (phone) with the line
//    only the title and the Calendar picker, then Skip (left) and Accept (right) (no "Suggested by" line, for the server's ones too, cs13). On the phone none
//    of the greyed rows (Day, Starts, Ends, All-day, Location, Notes) is drawn, and both buttons sit inside the screen with no scroll;
//  - Skip removes the block for that day ("Skipped for today" / "Skipped for that day") with Undo, which brings it back; a
//    cancel is kept after a reload;
//  - Accept posts the event once, the block turns solid and the note says "Added to <calendar>"; a failed post leaves it dashed
//    with the server's words;
//  - a server suggestion (sg_) opens the same panel; Skip with Undo sends nothing, Skip left alone sends one skip, a skip the
//    server refuses brings the block back with its words, and a reload right after Skip still sends the skip. When the page goes
//    out of sight inside the Undo time the skip is sent at once; if the phone closes the app before the server has it, the cancel
//    is kept on the device and sent the next time the page opens.
// The stand-in server's own plans are set aside (as in calendar-meals.e2e); nothing here touches a real calendar.
// Not covered: WebKit and a real iPhone. Needs playwright-core.
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-suggest-block.e2e.mjs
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
const PORT = +(process.env.PORT || 8897), BASE = `http://localhost:${PORT}`;
const URL_ = `${BASE}/still/calendar.html?api=${encodeURIComponent(BASE)}`;
const NOW = "2026-11-25T15:00:00Z";   // Wed Nov 25, 10:00 am in Toronto
const WED = "2026-11-25", FRI = "2026-11-27";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };
const KEY = { "X-Quest-Key": "test", "content-type": "application/json" };
const J = (x) => JSON.stringify(x);

const SEED = [{ id: "sb1", calId: "joint", title: "Samba", start: "2026-11-27T23:00:00Z", end: "2026-11-28T00:00:00Z", allDay: false, htmlLink: "https://calendar.google.com" }];   // Friday 6 to 7 pm, so Dinner is suggested 5 to 6 pm
const SG = "Pack for FICTION stay";   // the stand-in server's one sg_ suggestion: Friday 7 to 8 pm, Joint Plans
const browser = await launchTestBrowser(chromium);
const serverEvents = async () => (await (await fetch(BASE + "/planner/events?from=2026-11-20T00:00:00Z&to=2026-12-05T00:00:00Z", { headers: KEY })).json()).events;
const serverSugg = async () => (await (await fetch(BASE + "/planner/suggestions", { headers: KEY })).json()).suggestions;
try {
  const sizes = [
    ["computer", { viewport: { width: 1280, height: 860 } }],
    ["phone", { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
    ["small phone", { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
    ["phone, app closed", { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
  ];
  for (const [label, opts] of sizes) {
    if (process.env.ONLY && process.env.ONLY !== label) continue;
    const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_NOW: NOW, TZ: "America/Toronto", DEV_NO_WIND: "1" } });
    await serverReady(server);
    try {
      const phone = label !== "computer", small = label === "small phone", closed = label === "phone, app closed";
      const baseIds = new Set((await (await fetch(BASE + "/planner/events?from=2020-01-01T00:00:00Z&to=2031-01-01T00:00:00Z", { headers: KEY })).json()).events.map((e) => e.id));
      for (const e of SEED) await fetch(BASE + "/planner/event", { method: "POST", headers: KEY, body: JSON.stringify(e) });
      const ctx = await browser.newContext({ ...opts, timezoneId: "America/Toronto" });
      const page = await ctx.newPage();
      await page.clock.install({ time: new Date(NOW) });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      /* every write the page sends to the planner (anything but a read) */
      const writes = [];
      page.on("request", (r) => { const u = new URL(r.url()); if (r.method() !== "GET" && u.pathname.startsWith("/planner/")) writes.push({ path: u.pathname, body: r.postData() || "" }); });
      const sent = (from, p) => writes.slice(from).filter((w) => !p || w.path === p);
      await page.route("**/planner/events*", async (route) => {
        const res = await route.fetch(); const j = await res.json();
        await route.fulfill({ response: res, json: { ...j, events: (j.events || []).filter((e) => !baseIds.has(e.id)) } });
      });
      stubOpenMeteo(page);
      await page.addInitScript(() => { try { localStorage.setItem("quest-key", "test"); } catch {} });   // about:blank (the closed app, below) has no storage
      const dayView = async (d) => { await page.evaluate(() => setN(1)); await sleep(300); await page.evaluate((x) => goTo(x, false), d); await sleep(600); };
      const load = async (d) => { await page.goto(URL_); await page.waitForSelector(".ev", { state: "attached" }); await sleep(900); await dayView(d); };
      /* a block in a day's column, by its title: scrolled into view, then where its middle is */
      const find = async (day, title, ghost = true) => {
        const args = [day, title, ghost];
        const pick = ([d, t, g]) => [...document.querySelectorAll(`.col[data-day="${d}"] ${g ? ".ev.ghost" : ".ev:not(.ghost)"}`)].find((x) => x.querySelector(".t")?.textContent === t);
        if (!(await page.evaluate(`(${pick})(${J(args)})?.scrollIntoView({ block: "center" }) || !!(${pick})(${J(args)})`))) return null;
        await sleep(250);
        return page.evaluate(`(() => { const el = (${pick})(${J(args)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 16), key: el.dataset.key, border: getComputedStyle(el).borderTopStyle }; })()`);
      };
      /* a real click (computer) or a real finger tap (phone) on the block itself, the way he opens it */
      const press = async (day, title) => {
        const at = await find(day, title); if (!at) return null;
        if (phone) await page.touchscreen.tap(at.x, at.y); else await page.mouse.click(at.x, at.y);
        await sleep(700);   // the sheet has finished sliding in
        return at;
      };
      const hit = async (sel) => {
        const [x, y] = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
        if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
      };
      const toastNow = () => page.evaluate(() => { const t = document.querySelector("#toast"), b = t.querySelector("button"); return { on: t.classList.contains("on"), bad: t.classList.contains("bad"), text: (t.innerText || "").replace(/\s+/g, " ").trim().replace(/\s*Undo$/, ""), undo: b ? b.textContent.trim() : "" }; });
      const undo = async () => { const b = page.locator("#toast.on button"); if (phone) await b.tap({ timeout: 3000 }); else await b.click({ timeout: 3000 }); await sleep(400); };
      const sheetOpen = () => page.evaluate(() => document.body.classList.contains("popen"));
      /* what the open panel or sheet shows for the suggestion */
      const panelNow = () => page.evaluate(() => {
        const b = document.querySelector("#pbody"), q = (s) => b.querySelector(s), ev = S.ev || {};
        const box = (s) => { const el = q(s); if (!el) return null; const r = el.getBoundingClientRect(), mid = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { text: el.textContent.trim(), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), onTop: mid === el || el.contains(mid) }; };
        let scrolled = 0; for (let el = q("#pAcc"); el; el = el.parentElement) scrolled += el.scrollTop;
        return { ghost: !!ev.ghost, id: ev.id, text: b.innerText.replace(/\s+/g, " ").trim(), meta: ([...b.querySelectorAll(".meta")].find((m) => /^Suggested/.test(m.textContent.trim()))?.textContent || "").trim(), want: `Suggested by ${ev.by}${ev.why ? ": " + ev.why : ""}`,
          title: q("#pTitle")?.value, titleOff: !!q("#pTitle")?.disabled, when: typeof whenText === "function" && ev.s ? whenText(ev) : "", cal: q("#pCal")?.value, calOff: !!q("#pCal")?.disabled,
          rows: [...b.querySelectorAll(".srow > span:first-child")].map((s) => s.textContent.trim()), fields: ["#pLoc", "#pStart", "#pEnd", "[data-lenstep]", "[data-f]", "#pSave", "#pDel"].filter((s) => q(s)),
          acc: box("#pAcc"), skip: box("#pSkip"), head: !!q(".shead"), h: innerHeight, w: innerWidth, scrolled, focus: document.activeElement?.id || "" };
      });
      const skips = () => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("cal-routine-skip") || "{}")));
      const inScreen = (p) => !!p.acc && !!p.skip && [p.acc, p.skip].every((r) => r.top >= 0 && r.bottom <= p.h && r.left >= 0 && r.right <= p.w && r.onTop) && p.scrolled === 0;
      const sizeOf = (p) => `Skip bottom ${p.skip?.bottom}, Accept bottom ${p.acc?.bottom}, window ${p.w} x ${p.h}, scrolled ${p.scrolled}`;

      await load(FRI);
      // 1. suggestions are on screen, and no Suggestions heading, list or count is in the page
      const have = await page.evaluate(() => ({ auto: S.autoG.length, sg: S.sugg.filter((g) => g.status === "open").map((g) => g.id), dashed: document.querySelectorAll(".ev.ghost").length }));
      check(`${label}: suggestions are present (calendar-made ones, the server's sg_1, dashed blocks on screen)`, have.auto > 0 && have.sg.join() === "sg_1" && have.dashed > 0, J(have));
      const list = await page.evaluate(() => { const c = document.body.cloneNode(true); c.querySelectorAll("script,style").forEach((x) => x.remove()); return { word: /Suggestions/i.test(c.textContent), cards: document.querySelectorAll(".sugg").length, buttons: document.querySelectorAll("[data-acc],[data-skip],[data-go]").length, now: document.querySelector("#pbody").innerText.replace(/\s+/g, " ").trim().slice(0, 200) }; });
      check(`${label}: no "Suggestions" heading, list or count anywhere in the page, and no Accept, Skip or Show buttons in the Now panel`, !list.word && list.cards === 0 && list.buttons === 0, J(list));

      // 2. a click or tap on a dashed block adds nothing; its panel has the line, the title, the day and time, the Calendar picker, Skip and Accept
      let n0 = writes.length;
      const sv = await press(FRI, "Super Veggie");
      let p = await panelNow();
      check(`${label}: a ${phone ? "tap" : "click"} on the dashed Super Veggie block opens it${phone ? " in the sheet" : ""} and sends nothing`, !!sv && sv.border === "dashed" && p.ghost && /^auto:/.test(p.id || "") && (!phone || await sheetOpen()) && sent(n0).length === 0, J({ sv, id: p.id, sent: sent(n0) }));
      // Junyan, 2026-11-29: "dropp that suggested and short from stuff this is obvious to me. id otn' even need the mon nov 30 or Event ehading
      // just Domestics (calendar) skip and accept are enough"
      check(`${label}: it shows only the title and the Calendar picker: no "Suggested by" line, no day and time, no "Event" heading`, !p.meta && p.title === "Super Veggie" && !p.titleOff && !!p.when && !p.text.includes(p.when) && !/\bEvent\b/.test(p.text) && !p.head && !!p.cal && !p.calOff, J({ meta: p.meta, title: p.title, when: p.when, text: p.text.slice(0, 160), cal: p.cal, head: p.head }));
      check(`${label}: the buttons read Skip (left) and Accept (right)`, p.skip?.text === "Skip" && p.acc?.text === "Accept" && p.skip.right <= p.acc.left, J({ skip: p.skip, acc: p.acc }));
      check(`${label}: no greyed rows or boxes (Day, Starts, Ends, All-day, Location, Notes), no Save and no Delete`, p.fields.length === 0 && (!phone || p.rows.join() === "Calendar"), J({ rows: p.rows, fields: p.fields }));
      if (phone) {
        check(`${label}: Accept and Skip are fully inside the screen when the sheet opens, with no scroll`, inScreen(p), sizeOf(p));
        check(`${label}: the title box does not take the focus (so no keyboard covers the buttons)`, p.focus !== "pTitle", p.focus);
      }

      // 3. Skip on another day: gone, "Skipped for that day" with Undo; Undo brings it back
      n0 = writes.length;
      await hit("#pSkip"); await sleep(400);
      let t = await toastNow();
      check(`${label}: Skip removes the block and says "Skipped for that day" with Undo`, (await find(FRI, "Super Veggie")) === null && t.on && !t.bad && t.text === "Skipped for that day" && t.undo === "Undo", J(t));
      check(`${label}: ...it is kept in this browser, nothing is sent${phone ? ", and the sheet closes so the calendar shows" : ""}`, (await skips()).some((id) => /^auto:.*:2026-11-27$/.test(id)) && sent(n0).length === 0 && (!phone || !(await sheetOpen())), J({ skips: await skips(), sent: sent(n0) }));
      let ok = true; try { await undo(); } catch (e) { ok = false; }
      check(`${label}: Undo brings the block back, dashed, and the cancel is forgotten`, ok && (await find(FRI, "Super Veggie"))?.border === "dashed" && (await skips()).length === 0, J({ pressed: ok, skips: await skips() }));

      if (!small) {
        // 4. Skip today: "Skipped for today", and it stays cancelled after a reload
        await dayView(WED);
        const np = await press(WED, "Nutty Pudding");
        await hit("#pSkip"); await sleep(400);
        t = await toastNow();
        check(`${label}: Skip on today's Nutty Pudding says "Skipped for today" with Undo`, !!np && (await find(WED, "Nutty Pudding")) === null && t.on && t.text === "Skipped for today" && t.undo === "Undo", J({ np: !!np, t }));
        await load(WED);
        check(`${label}: after a reload it is still cancelled (and Dinner, not cancelled, is still suggested)`, (await find(WED, "Nutty Pudding")) === null && !!(await find(WED, "Dinner")));
        await page.clock.fastForward(8000); await sleep(200);
        check(`${label}: the note goes away on its own, and its Undo with it`, await page.evaluate(() => { const x = document.querySelector("#toast"); return !x.classList.contains("on") && !x.querySelector("button"); }));

        // 5. Accept fails: the server's words show and the block stays dashed
        await dayView(FRI);
        const refuse = (route) => route.request().method() === "POST" ? route.fulfill({ status: 502, contentType: "application/json", body: J({ error: "Google Calendar said no" }) }) : route.fallback();
        await page.route("**/planner/event", refuse);
        n0 = writes.length;
        await press(FRI, "Dinner"); await hit("#pAcc"); await sleep(700);
        t = await toastNow();
        check(`${label}: a failed Accept shows the server's words and leaves the block dashed`, t.on && t.bad && t.text === "Google Calendar said no" && (await find(FRI, "Dinner"))?.border === "dashed" && (await find(FRI, "Dinner", false)) === null && sent(n0, "/planner/event").length === 1, J({ t, sent: sent(n0) }));
        await page.unroute("**/planner/event", refuse);

        // 6. Accept: one post, the block turns solid, "Added to <calendar>"; the calendar picked in the panel is the one used
        n0 = writes.length;
        await press(FRI, "Dinner");
        await page.selectOption("#pCal", "joint"); await sleep(200);
        await hit("#pAcc"); await sleep(1200);
        t = await toastNow();
        const posted = sent(n0), body = posted.length ? JSON.parse(posted[0].body || "{}") : {};
        check(`${label}: Accept posts the event once, to the calendar picked`, posted.length === 1 && posted[0].path === "/planner/event" && body.title === "Dinner" && body.calId === "joint" && body.start === "2026-11-27T22:00:00.000Z" && body.end === "2026-11-27T23:00:00.000Z", J(posted));
        const solid = await find(FRI, "Dinner", false);
        check(`${label}: ...the block turns solid and the note says "Added to Joint Plans"`, !!solid && solid.border !== "dashed" && (await find(FRI, "Dinner")) === null && t.text === "Added to Joint Plans" && !t.bad && !t.undo, J({ solid, t }));
        check(`${label}: ...and the stand-in server holds one Dinner`, (await serverEvents()).filter((e) => e.title === "Dinner" && !baseIds.has(e.id)).length === 1);
      }

      // 7. a server suggestion (sg_) opens the same panel
      n0 = writes.length;
      const pk = await press(FRI, SG);
      p = await panelNow();
      check(`${label}: the server's suggestion opens the same slim panel: only its title, Calendar, Skip and Accept, no "Suggested by" line (Junyan, 2026-11-29, cs13: "drop all of those suggseted by lines"), nothing sent`, !!pk && pk.border === "dashed" && p.id === "sg_1" && !p.meta && !/Suggested by|You drive out/.test(p.text) && !p.head && p.title === SG && !p.text.includes(p.when) && p.skip?.text === "Skip" && p.acc?.text === "Accept" && p.fields.length === 0 && sent(n0).length === 0, J({ pk: !!pk, id: p.id, meta: p.meta, fields: p.fields, sent: sent(n0) }));
      if (phone) check(`${label}: its Accept and Skip are inside the screen too`, inScreen(p) && p.rows.join() === "Calendar", sizeOf(p));

      if (label === "computer") {
        // Skip, then Undo: nothing is ever sent; then Accept with a new title posts once
        await hit("#pSkip"); await sleep(300);
        t = await toastNow();
        await page.evaluate(() => refresh(true)); await sleep(300);   // a fresh read from the server does not bring it back while Undo is on offer
        check(`${label}: Skip hides it at once ("Skipped for that day", Undo) and a fresh read does not bring it back`, t.text === "Skipped for that day" && t.undo === "Undo" && (await find(FRI, SG)) === null, J(t));
        ok = true; try { await undo(); } catch (e) { ok = false; }
        await page.clock.fastForward(8000); await sleep(300);
        check(`${label}: Undo brings it back and nothing was sent to the server, also once the note is gone`, ok && (await find(FRI, SG))?.border === "dashed" && sent(n0).length === 0 && (await serverSugg()).length === 1, J({ pressed: ok, sent: sent(n0) }));
        n0 = writes.length;
        await press(FRI, SG);
        if (await page.$("#pTitle")) { await page.fill("#pTitle", "Pack the car"); await hit("#pAcc"); await sleep(1200); }
        t = await toastNow();
        const acc = sent(n0), ab = acc.length ? JSON.parse(acc[0].body || "{}") : {};
        check(`${label}: Accept posts once with the new title, the block turns solid and the note says "Added to Joint Plans"`, acc.length === 1 && acc[0].path === "/planner/suggestions/accept" && ab.id === "sg_1" && ab.title === "Pack the car" && (await find(FRI, "Pack the car", false))?.border !== "dashed" && !!(await find(FRI, "Pack the car", false)) && (await find(FRI, SG)) === null && t.text === "Added to Joint Plans", J({ acc, t }));
      } else if (closed) {
        // he switches apps inside the Undo time and the phone then closes the app without a word (iOS): the cancel must not be lost.
        // Here every skip this page tries to send fails (counted in __tries), as if the app died before it left; then the page is opened again.
        await page.evaluate(() => { const real = window.fetch; window.__tries = 0; window.fetch = (u, o) => String(u).includes("/planner/suggestions/skip") ? (window.__tries++, Promise.reject(new TypeError("Failed to fetch"))) : real(u, o); });
        await hit("#pSkip"); await sleep(300);
        const gone = (await find(FRI, SG)) === null && sent(n0).length === 0;
        await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); }); await sleep(400);
        t = await toastNow();
        const tries = await page.evaluate(() => window.__tries);
        check(`${label}: the page going out of sight sends the skip at once, and the Undo note goes with it`, gone && tries === 1 && !t.on && !t.undo && (await find(FRI, SG)) === null, J({ gone, t, tries }));
        await page.goto("about:blank"); await sleep(300);
        const held = (await serverSugg()).length;   // the server never got it
        n0 = writes.length;
        await load(FRI);
        let left = 1; for (let i = 0; i < 20 && (left = (await serverSugg()).length); i++) await sleep(150);
        check(`${label}: the skip never reached the server, yet after the page opens again the block stays gone and the skip is sent then`, held === 1 && left === 0 && (await find(FRI, SG)) === null && sent(n0, "/planner/suggestions/skip").length === 1 && !!(await find(FRI, "Super Veggie")), J({ held, left, sent: sent(n0) }));
        await load(FRI);
        check(`${label}: ...and one more reload sends nothing more`, (await find(FRI, SG)) === null && sent(n0, "/planner/suggestions/skip").length === 1, J(sent(n0)));
      } else if (!small) {
        // the server refuses the skip: the block comes back with its words; then a skip that works is sent once and lasts
        const busy = (route) => route.fulfill({ status: 503, contentType: "application/json", body: J({ error: "The server is busy" }) });
        await page.route("**/planner/suggestions/skip", busy);
        await hit("#pSkip"); await sleep(300);
        const gone = (await find(FRI, SG)) === null && sent(n0).length === 0;
        await page.clock.fastForward(8000); await sleep(500);
        t = await toastNow();
        check(`${label}: Skip hides it and sends nothing while Undo is on offer; when the server then refuses, the block is back with its words`, gone && t.on && t.bad && t.text === "The server is busy" && (await find(FRI, SG))?.border === "dashed" && sent(n0, "/planner/suggestions/skip").length === 1, J({ gone, t, sent: sent(n0) }));
        await page.unroute("**/planner/suggestions/skip", busy);
        n0 = writes.length;
        await press(FRI, SG); await hit("#pSkip"); await sleep(300);
        await page.clock.fastForward(8000); await sleep(500);
        check(`${label}: left alone, Skip sends one skip and the block is gone`, sent(n0).length === 1 && sent(n0)[0].path === "/planner/suggestions/skip" && JSON.parse(sent(n0)[0].body).id === "sg_1" && (await find(FRI, SG)) === null && (await serverSugg()).length === 0, J(sent(n0)));
        await load(FRI);
        check(`${label}: ...and still gone after a reload`, (await find(FRI, SG)) === null && !!(await find(FRI, "Super Veggie")));
      } else {
        // a reload right after Skip (Undo still on offer) still sends the skip
        await hit("#pSkip"); await sleep(300);
        const gone = (await find(FRI, SG)) === null && sent(n0).length === 0;
        await load(FRI);
        let left = 1; for (let i = 0; i < 20 && (left = (await serverSugg()).length); i++) await sleep(150);
        check(`${label}: a reload right after Skip still sends the skip, and the block stays gone`, gone && left === 0 && (await find(FRI, SG)) === null, J({ gone, left }));
      }
      check(`${label}: no page errors`, errors.length === 0, errors.join(" | "));
      await ctx.close();
    } finally { server.kill(); }
  }
} finally { await browser.close(); }
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length} passed, ${bad.length} failed`);
process.exit(bad.length ? 1 : 0);
