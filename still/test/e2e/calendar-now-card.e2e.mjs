// The Now and Shortcuts tabs in the Settings cards' look (Junyan, 2026-11-29, li10 and li11), in the test browser at phone
// (375 wide) and computer widths. Now is the Deep Work button (phone only) and one card, in its three states word for word,
// with nothing below it; the phone sheet keeps the height it has on Settings. Suggestions still work from the grid: a dashed
// block opens the event sheet, Accept and Skip show the same toasts, and on a phone the sheet is closed afterwards.
// Shortcuts (computer only) is the same ten rows in three cards, each row as high as a Settings row.
// The page clock is pinned (Thursday Nov 26, 2026, Toronto). Not covered: WebKit and a real iPhone.
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-now-card.e2e.mjs
//   SHOTS=<folder> saves pictures of the Now tab (on now, up next, free) and the Shortcuts tab.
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
const PAGE = `${BASE}/still/calendar.html?api=${encodeURIComponent(BASE)}`;
const SHOTS = process.env.SHOTS || "";
const KEY = { "x-quest-key": "test", "content-type": "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* Thursday Nov 26 on the sample calendar: Work block 9 to 10:15, Drive 11:30 to 12:10, Visit Mom 12:30 to 3 pm, and the long one added below, 8 to 9 pm */
const ON_NOW = "2026-11-26T19:15:00Z";    // 2:15 pm Toronto: 45 minutes left in Visit Mom
const UP_NEXT = "2026-11-26T15:45:00Z";   // 10:45 am: free until Drive in 45 minutes (the staff "Need FBS" then is not his)
const LONG_ON = "2026-11-27T01:15:00Z";   // 8:15 pm: 45 minutes left in the long-titled block
const LONG = "Deep Work: plan the winter showcase with the whole teaching team and book the hall";
const ALL_CALS = ["joint", "junyan", "staff", "caney", "bday"];
const PHONE = { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const COMPUTER = { viewport: { width: 1280, height: 860 } };
const GONE = /\bThen\b|Rest of today|Suggestions|\bAccept\b|\bSkip\b|\bShow\b/i;

const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_TODAY: "2026-11-26", TZ: "America/Toronto" } });
await serverReady(server);
await fetch(`${BASE}/planner/event`, { method: "POST", headers: KEY, body: JSON.stringify({ calId: "joint", title: LONG, start: "2026-11-27T01:00:00.000Z", end: "2026-11-27T02:00:00.000Z" }) });
const serverEvents = async () => (await (await fetch(`${BASE}/planner/events?from=2026-11-20T00:00:00Z&to=2026-12-05T00:00:00Z`, { headers: KEY })).json()).events;
const browser = await launchTestBrowser(chromium);

/** A page on the fake backend with the clock pinned. hide: every calendar switched off, so nothing is on his calendar. */
async function open(opts, when, { hide = false } = {}) {
  const ctx = await browser.newContext({ ...opts, timezoneId: "America/Toronto" }), page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  stubOpenMeteo(page);
  await page.clock.setFixedTime(new Date(when));
  await page.addInitScript((off) => { localStorage.setItem("quest-key", "test"); if (off) localStorage.setItem("cal-hidden", JSON.stringify(off)); }, hide ? ALL_CALS : null);
  await page.goto(PAGE); await page.waitForFunction(() => S.cals.length > 0 && !!document.querySelector("#strip")); await sleep(900);
  return { ctx, page, errors };
}
const isPhone = (opts) => opts === PHONE;
const popen = (page) => page.evaluate(() => document.body.classList.contains("popen"));
/** Show the Now tab: on a phone the triple bar opens the sheet (it always opens on Now); the computer's side panel is already there. */
async function showNow(page, phone) {
  if (phone) { if (!(await popen(page))) await page.locator("#panelBtn").tap(); await page.waitForFunction(() => document.body.classList.contains("popen")); }
  else await page.locator('.ptabs [data-p="now"]').click();
  await page.waitForSelector("#pbody .nowcard, #pbody .card"); await sleep(450);
}
/** A tap on the dim area above the sheet closes it (the triple bar is under the dim layer while the sheet is open). */
const closePhoneSheet = async (page) => { if (await popen(page)) { await page.evaluate(() => document.querySelector("#scrim").click()); await sleep(400); } };
const card = (page) => page.evaluate(() => {
  const q = (s) => document.querySelector("#pbody " + s), c = q(".nowcard"); if (!c) return null;
  const r = c.getBoundingClientRect(), sub = q(".nw-sub"), big = q(".nw-big"), probe = document.createElement("i");
  probe.style.cssText = "color:var(--mine);background:var(--accent-ink);border-color:var(--faint)"; document.body.appendChild(probe);
  const pc = getComputedStyle(probe), look = { mine: pc.color, ink: pc.backgroundColor }; probe.remove();
  return { lbl: q(".nw-lbl")?.textContent, big: big?.textContent, sub: sub?.textContent, live: c.classList.contains("nw-live"), h: Math.round(r.height * 10) / 10, left: Math.round(r.left), right: Math.round(r.right),
    lblColor: getComputedStyle(q(".nw-lbl")).color, arc: getComputedStyle(q(".nw-arc")).stroke, look,
    subLines: Math.round(sub.getBoundingClientRect().height / parseFloat(getComputedStyle(sub).lineHeight || 17)), subH: Math.round(sub.getBoundingClientRect().height), subCut: sub.scrollWidth > sub.clientWidth, subEll: getComputedStyle(sub).textOverflow,
    bigH: Math.round(big.getBoundingClientRect().height), inCard: sub.getBoundingClientRect().right <= r.right + 0.5 };
});
/** What the Now tab holds: the things drawn in it, top to bottom, and its words. */
const tabBody = (page) => page.evaluate(() => { const b = document.querySelector("#pbody"); return {
  kids: [...b.children].filter((x) => x.getClientRects().length).map((x) => (x.matches('button[data-page="deep"]') ? "deep" : x.classList.contains("nowcard") ? "card" : x.tagName + "." + x.className)),
  text: b.innerText.replace(/\s+/g, " ").trim(), old: b.querySelectorAll(".sugg,.row,[data-acc],[data-skip],[data-go],.lbl").length,
  sheetH: Math.round(document.querySelector("#panel").getBoundingClientRect().height), wide: b.scrollWidth - b.clientWidth, docWide: document.documentElement.scrollWidth - innerWidth }; });
const toastText = (page) => page.evaluate(() => { const t = document.querySelector("#toast"); return t.classList.contains("on") ? t.textContent : ""; });
const shown = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, sel);
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name), scale: "css" }); };

try {
  for (const opts of [PHONE, COMPUTER]) {
    const phone = isPhone(opts), label = phone ? "phone 375" : "computer 1280", want = phone ? ["deep", "card"] : ["card"];

    /* ---- on now: Right now / 45 min left / in Visit Mom ---- */
    { const { ctx, page, errors } = await open(opts, ON_NOW);
      await showNow(page, phone);
      const c = await card(page), b = await tabBody(page);
      check(`${label}: on now, the card reads "Right now", "45 min left", "in Visit Mom"`, !!c && c.lbl === "Right now" && c.big === "45 min left" && c.sub === "in Visit Mom", JSON.stringify(c));
      check(`${label}: on now, the label takes the look's accent and the ring the one blue every block wears`, !!c && c.live && c.lblColor === c.look.ink && c.arc === c.look.mine && c.look.mine !== c.look.ink, JSON.stringify(c));
      check(`${label}: the Now tab holds ${phone ? "the Deep Work button and the card" : "the card"} and nothing else`, same(b.kids, want) && b.old === 0, JSON.stringify(b.kids) + " old:" + b.old);
      check(`${label}: no "Then", "Rest of today", "Suggestions", Accept, Skip or Show on the Now tab`, !GONE.test(b.text), b.text);
      check(`${label}: the card is 92 high, one line under the big number, nothing runs sideways`, !!c && c.h === 92 && c.subLines === 1 && c.bigH <= 28 && b.wide <= 0 && b.docWide <= 0, JSON.stringify({ h: c?.h, sub: c?.subH, big: c?.bigH, wide: b.wide, doc: b.docWide }));
      await shot(page, `now-${phone ? "phone" : "computer"}-on-now.png`);

      /* the sheet (phone) or the card's edges (computer) match Settings */
      await page.locator('.ptabs [data-p="set"]').click(); await page.waitForSelector("#pbody .st-row"); await sleep(450);
      const set = await page.evaluate(() => { const r = document.querySelector("#pbody .st-card:not(.looks)").getBoundingClientRect(); return { sheetH: Math.round(document.querySelector("#panel").getBoundingClientRect().height), left: Math.round(r.left), right: Math.round(r.right), bg: getComputedStyle(document.querySelector("#pbody .st-card:not(.looks)")).backgroundColor, radius: getComputedStyle(document.querySelector("#pbody .st-card:not(.looks)")).borderRadius }; });
      await page.locator('.ptabs [data-p="now"]').click(); await page.waitForSelector("#pbody .nowcard"); await sleep(450);
      const c2 = await card(page), b2 = await tabBody(page), face = await page.evaluate(() => { const s = getComputedStyle(document.querySelector("#pbody .nowcard")); return { bg: s.backgroundColor, radius: s.borderRadius }; });
      if (phone) check(`${label}: the sheet is as tall on Now as on Settings (${b2.sheetH} and ${set.sheetH}), 78% of the screen`, b2.sheetH === set.sheetH && b.sheetH === set.sheetH && Math.abs(set.sheetH - 812 * 0.78) <= 1);
      check(`${label}: the card has the Settings cards' edges, colour and corners`, !!c2 && c2.left === set.left && c2.right === set.right && face.bg === set.bg && face.radius === set.radius, JSON.stringify({ c: [c2?.left, c2?.right], set, face }));

      /* every look: the card stands off the panel and its words read */
      const faces = await page.evaluate(() => {
        const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number), lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]), con = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
        const out = {}, root = document.documentElement, was = root.dataset.look, cs = (s) => getComputedStyle(document.querySelector(s));
        for (const f of ["studio-day", "studio-night", ""]) {
          if (f) root.dataset.look = f; else delete root.dataset.look;
          const cardBg = rgb(cs("#pbody .nowcard").backgroundColor), panel = rgb(cs("#panel").backgroundColor);
          out[f || "ink"] = { off: cardBg.join() !== panel.join(), big: +con(rgb(cs("#pbody .nw-big").color), cardBg).toFixed(1), sub: +con(rgb(cs("#pbody .nw-sub").color), cardBg).toFixed(1), lbl: +con(rgb(cs("#pbody .nw-lbl").color), cardBg).toFixed(1), arc: +con(rgb(cs("#pbody .nw-arc").stroke), cardBg).toFixed(1) };
        }
        if (was) root.dataset.look = was; else delete root.dataset.look; return out;
      });
      check(`${label}: in all three faces the card stands off the panel, the big number 7:1, the line under it and the coral label 4.5:1, the ring 3:1`, Object.values(faces).every((f) => f.off && f.big >= 7 && f.sub >= 4.5 && f.lbl >= 4.5 && f.arc >= 3), JSON.stringify(faces));

      /* ---- the Deep Work button ---- */
      if (phone) {
        const btn = await page.evaluate(() => { const x = document.querySelector('#pbody button[data-page="deep"]'), r = x.getBoundingClientRect(), k = document.querySelector("#pbody .nowcard").getBoundingClientRect(); return { text: x.textContent, h: Math.round(r.height), above: r.bottom <= k.top, cls: x.className }; });
        check(`${label}: the "🎯 Deep Work" button is above the card, 44 high or more`, btn.text === "🎯 Deep Work" && btn.h >= 44 && btn.above && btn.cls === "btn x-phone", JSON.stringify(btn));
        await page.locator('#pbody button[data-page="deep"]').tap(); await page.waitForSelector("#page .dl-in"); await sleep(250);
        check(`${label}: it still opens the Deep Work page`, await page.evaluate(() => S.page === "deep" && !document.querySelector("#page").hidden));
        await page.evaluate(() => showPage("cal")); await sleep(400);
      } else {
        check(`${label}: no Deep Work button in the side panel (it is the phone's way in)`, !(await shown(page, '#pbody button[data-page="deep"]')));
      }

      /* ---- suggestions still work from the grid ---- */
      const dashed = await page.evaluate(() => [...document.querySelectorAll('.col[data-day="2026-11-26"] .ev.ghost, .day[data-day="2026-11-26"] .ev.ghost, .ev.ghost[data-key$=":2026-11-26"]')].filter((x) => getComputedStyle(x).borderStyle.includes("dashed")).length);
      check(`${label}: today still has dashed suggestion blocks on the grid (${dashed})`, dashed >= 2);
      const openGhost = async (id) => { await closePhoneSheet(page); await page.locator(`.ev.ghost[data-key$="${id}"]`).first().click(); await page.waitForSelector("#pAcc"); await sleep(400); };
      /** After Accept or Skip: a phone is back on the calendar with the sheet closed; the computer's side panel shows Now. */
      const after = async () => (phone ? !(await popen(page)) && !(await shown(page, "#pAcc")) : (await page.evaluate(() => S.tab === "now" && !document.body.classList.contains("nopanel"))) && (await shown(page, "#pbody .nowcard")));
      const where = phone ? "the sheet is closed" : "the side panel is back on Now";
      /* Friday for the phone and Saturday for the computer: what one width accepts is written to the shared sample calendar,
         and today has to stay as it is for the other states below */
      const day = phone ? "2026-11-27" : "2026-11-28", night = day;

      await openGhost(`auto:pudding:${day}`);
      const sheetBtns = await page.evaluate(() => ({ acc: document.querySelector("#pAcc")?.textContent, skip: document.querySelector("#pSkip")?.textContent, by: /Suggested by/.test(document.querySelector("#pbody").textContent) }));
      check(`${label}: a dashed block opens the event sheet with Accept and Skip`, sheetBtns.acc === "Accept" && sheetBtns.skip === "Skip" && sheetBtns.by, JSON.stringify(sheetBtns));
      await page.locator("#pSkip").click(); await sleep(350);
      const t1 = await toastText(page); await sleep(500);
      check(`${label}: Skip says "Skipped for that day" with Undo, its block goes, and ${where}`, t1 === "Skipped for that dayUndo" && (await page.locator(`.ev.ghost[data-key$="auto:pudding:${day}"]`).count()) === 0 && await after(), t1);

      await openGhost(`auto:domestic:${day}`);
      await page.locator("#pAcc").click(); await sleep(450);
      const t2 = await toastText(page); await sleep(1500);
      const wrote = (await serverEvents()).filter((e) => e.title === "Domestic" && e.start.slice(0, 10) === day);
      check(`${label}: Accept says "Added to Junyan", writes the event, and ${where} once the calendar has reloaded`, t2 === "Added to Junyan" && wrote.length === 1 && await after(), `${t2} | ${wrote.length}`);

      await openGhost(`auto:sleep:${night}`);
      await page.locator("#pAcc").click(); await sleep(900);
      const t3 = await toastText(page); await sleep(1500);
      check(`${label}: Accept on Sleep adds the night's blocks together ("${t3}"), and ${where}`, /^Added .*Sleep.* and /.test(t3) && await after(), t3);

      if (phone) {   // the one suggestion the server holds (Saturday, in the phone's three days)
        await openGhost("sg_1");
        await page.locator("#pAcc").click(); await sleep(450);
        const t4 = await toastText(page); await sleep(1500);
        check(`${label}: Accept on a server suggestion says "Added to Joint Plans", and ${where}`, t4 === "Added to Joint Plans" && await after() && (await serverEvents()).some((e) => e.title === "Pack for FICTION stay"), t4);
        await page.locator("#panelBtn").tap(); await page.waitForFunction(() => document.body.classList.contains("popen")); await sleep(450);
        const again = await tabBody(page);
        check(`${label}: the triple bar opens the sheet on Now again, still the button and the card only`, same(again.kids, want) && !GONE.test(again.text), again.text);
      }
      check(`${label}: no page errors (on now)`, errors.length === 0, errors.join(" | ")); await ctx.close(); }

    /* ---- up next: Up next / 45 min / free until Drive ---- */
    { const { ctx, page, errors } = await open(opts, UP_NEXT);
      await showNow(page, phone);
      const c = await card(page), b = await tabBody(page);
      check(`${label}: up next, the card reads "Up next", "45 min", "free until Drive"`, !!c && c.lbl === "Up next" && c.big === "45 min" && c.sub === "free until Drive", JSON.stringify(c));
      check(`${label}: up next, the label and the ring are grey, not the accent and not the blue`, !!c && !c.live && c.lblColor !== c.look.ink && c.arc !== c.look.mine && c.arc !== c.look.ink, JSON.stringify(c));
      check(`${label}: up next, the tab holds the same things, same card height${phone ? ", same sheet height" : ""}`, same(b.kids, want) && !GONE.test(b.text) && c?.h === 92 && (!phone || Math.abs(b.sheetH - 812 * 0.78) <= 1), JSON.stringify(b));
      await shot(page, `now-${phone ? "phone" : "computer"}-up-next.png`);
      check(`${label}: no page errors (up next)`, errors.length === 0, errors.join(" | ")); await ctx.close(); }

    /* ---- free: Up next / Free / Nothing else on the calendar ---- */
    { const { ctx, page, errors } = await open(opts, UP_NEXT, { hide: true });
      await showNow(page, phone);
      const c = await card(page), b = await tabBody(page);
      check(`${label}: nothing on the calendar, the card reads "Up next", "Free", "Nothing else on the calendar"`, !!c && c.lbl === "Up next" && c.big === "Free" && c.sub === "Nothing else on the calendar" && !c.live, JSON.stringify(c));
      check(`${label}: free, the tab holds the same things, same card height${phone ? ", same sheet height" : ""}`, same(b.kids, want) && !GONE.test(b.text) && c?.h === 92 && (!phone || Math.abs(b.sheetH - 812 * 0.78) <= 1), JSON.stringify(b));
      await shot(page, `now-${phone ? "phone" : "computer"}-free.png`);
      check(`${label}: no page errors (free)`, errors.length === 0, errors.join(" | ")); await ctx.close(); }

    /* ---- a long title stays on one line and ends in an ellipsis ---- */
    { const { ctx, page, errors } = await open(opts, LONG_ON);
      await showNow(page, phone);
      const c = await card(page), b = await tabBody(page);
      check(`${label}: a long title is one line that ends in "…", inside the card, and the card is no taller`, !!c && c.lbl === "Right now" && c.big === "45 min left" && c.sub === "in " + LONG && c.subLines === 1 && c.subCut && c.subEll === "ellipsis" && c.inCard && c.h === 92 && b.wide <= 0 && b.docWide <= 0, JSON.stringify(c));
      await shot(page, `now-${phone ? "phone" : "computer"}-long-title.png`);
      check(`${label}: no page errors (long title)`, errors.length === 0, errors.join(" | ")); await ctx.close(); }
  }

  /* ---- Shortcuts: the computer only ---- */
  { const { ctx, page, errors } = await open(PHONE, ON_NOW);
    await showNow(page, true);
    check("phone 375: no Shortcuts tab; Now and Settings are there", !(await shown(page, '.ptabs [data-p="keys"]')) && await shown(page, '.ptabs [data-p="now"]') && await shown(page, '.ptabs [data-p="set"]'));
    check("phone 375: no page errors (tabs)", errors.length === 0, errors.join(" | ")); await ctx.close(); }
  { const { ctx, page, errors } = await open(COMPUTER, ON_NOW);
    await page.locator('.ptabs [data-p="set"]').click(); await page.waitForSelector("#pbody .st-row"); await sleep(400);
    const setRow = await page.evaluate(() => { const r = document.querySelector("#pbody .st-card:not(.looks) .st-row").getBoundingClientRect(), c = document.querySelector("#pbody .st-card:not(.looks)").getBoundingClientRect(); return { h: r.height, left: Math.round(c.left), right: Math.round(c.right) }; });
    await page.locator('.ptabs [data-p="keys"]').click(); await page.waitForSelector("#pbody .st-card"); await sleep(400);
    const keys = await page.evaluate(() => [...document.querySelectorAll("#pbody .st-grp")].map((g) => ({ title: g.querySelector(".st-h")?.textContent, cards: g.querySelectorAll(".st-card").length,
      rows: [...g.querySelectorAll(".st-row")].map((r) => ({ label: r.querySelector(".st-lb").textContent, right: [...r.children].slice(1).map((x) => x.innerText.replace(/\s+/g, " ").trim()).join(" "), keys: [...r.querySelectorAll("kbd")].map((k) => k.textContent), h: r.getBoundingClientRect().height, cut: r.querySelector(".st-lb").scrollWidth > r.querySelector(".st-lb").clientWidth,
        order: r.querySelector(".st-lb").getBoundingClientRect().right <= r.children[1].getBoundingClientRect().left + 0.5 })) })));
    check("computer: Shortcuts has three cards titled Move, View, Tasks and panel", same(keys.map((g) => g.title), ["Move", "View", "Tasks and panel"]) && keys.every((g) => g.cards === 1), JSON.stringify(keys.map((g) => g.title)));
    const flat = keys.map((g) => g.rows.map((r) => `${r.label} = ${r.right}`));
    check("computer: the same ten rows, grouped, with \"or\" between two keys", same(flat, [["Swipe left or right = two fingers", "Back and forward = ← →", "Today = T"], ["Day = 1 or D", "3 days = 3", "Week = 7 or W", "Month = M"], ["New task = N", "Show or hide this panel = P", "Close details = Esc"]]), JSON.stringify(flat));
    const rows = keys.flatMap((g) => g.rows);
    check("computer: the keys are key boxes (\"two fingers\" is plain text), two boxes where there are two keys", same(rows.map((r) => r.keys), [[], ["←", "→"], ["T"], ["1", "D"], ["3"], ["7", "W"], ["M"], ["N"], ["P"], ["Esc"]]), JSON.stringify(rows.map((r) => r.keys)));
    check(`computer: every row is one line, as high as a Settings row (${setRow.h}), label left and keys right`, rows.every((r) => r.h === setRow.h && !r.cut && r.order) && setRow.h === 48, JSON.stringify(rows.map((r) => r.h)));
    const edge = await page.evaluate(() => { const c = document.querySelector("#pbody .st-card").getBoundingClientRect(), b = document.querySelector("#pbody"), k = document.querySelector("#pbody kbd").getBoundingClientRect(); return { left: Math.round(c.left), right: Math.round(c.right), wide: b.scrollWidth - b.clientWidth, old: b.querySelectorAll(".keys-list").length, kh: k.height, kw: k.width }; });
    check("computer: the cards have the Settings cards' edges, the key boxes are 26 high, nothing runs sideways", edge.left === setRow.left && edge.right === setRow.right && edge.wide <= 0 && edge.old === 0 && edge.kh === 26 && edge.kw >= 26, JSON.stringify(edge));
    await shot(page, "shortcuts-computer.png");
    const faces = await page.evaluate(() => {
      const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number), lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]), con = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
      const out = {}, root = document.documentElement, was = root.dataset.look, cs = (s) => getComputedStyle(document.querySelector(s));
      for (const f of ["studio-day", "studio-night", ""]) {
        if (f) root.dataset.look = f; else delete root.dataset.look;
        const cardBg = rgb(cs("#pbody .st-card").backgroundColor), panel = rgb(cs("#panel").backgroundColor), key = rgb(cs("#pbody kbd").backgroundColor);
        out[f || "ink"] = { off: cardBg.join() !== panel.join(), label: +con(rgb(cs("#pbody .st-row .st-lb").color), cardBg).toFixed(1), key: +con(rgb(cs("#pbody kbd").color), key).toFixed(1) };
      }
      if (was) root.dataset.look = was; else delete root.dataset.look; return out;
    });
    check("computer: in all three faces the Shortcuts cards stand off the panel, labels 7:1, key letters 4.5:1", Object.values(faces).every((f) => f.off && f.label >= 7 && f.key >= 4.5), JSON.stringify(faces));
    for (const [w, wantTab] of [[760, false], [761, true]]) { await page.setViewportSize({ width: w, height: 860 }); await sleep(250); check(`computer: at ${w} wide the Shortcuts tab is ${wantTab ? "there" : "hidden"}`, (await shown(page, '.ptabs [data-p="keys"]')) === wantTab); }
    check("computer: no page errors (Shortcuts)", errors.length === 0, errors.join(" | ")); await ctx.close(); }
} finally { await browser.close(); server.kill(); }
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
