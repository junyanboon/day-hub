// The Settings tab as grouped cards (Junyan, 2026-11-28, li7 layout A, li8 no Shortcuts on a phone), in the test browser at
// phone (375 wide) and computer widths. Every label word for word, one line per row and one row height, no height change
// on a tap, each screen opens and "‹ Settings" comes back, the same saves and server calls as before. The /auth routes are
// faked here (sample devices and one passkey); the clock is fixed. Not covered: WebKit and a real iPhone.
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-settings-cards.e2e.mjs
//   SHOTS=<folder> saves pictures of the home screen, the Devices screen and the Lock everything confirm.
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(path.join(process.env.PW_DIR || process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
import { launchTestBrowser } from "../helpers/test-browser.mjs";
import { serverReady } from "../helpers/dev-server.mjs";
import { stubOpenMeteo } from "../helpers/open-meteo-stub.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = +(process.env.PORT || 8887), BASE = `http://localhost:${PORT}`;
const PAGE = `${BASE}/still/calendar.html?api=${encodeURIComponent(BASE)}`;
const NOW = "2026-11-28T15:00:00Z", T0 = Date.parse(NOW);
const before = (min) => new Date(T0 - min * 60000).toISOString();
const SHOTS = process.env.SHOTS || os.tmpdir();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const browser = await launchTestBrowser(chromium);

const LOCK = "Sign out every device, this one too, and remove every Face ID passkey. You will need your user ID and password to get back in.";
const REMOVE = "Remove this passkey? You can still sign in with your password.";
/* the home screen below the Look card: Suggestions (3 rows), Calendar (3), Sign-in (3), then Sign out and Lock everything, each alone in its card. So 5 cards and 2 + 2 + 2 lines between rows (li13). */
const HOME_CARDS = 5, HOME_LINES = 6;
const HOME_ROWS = ["Daily blocks", "Bedtime", "Commute blocks", "Studio shifts in a slim rail", "Main time zone", "Second time zone", "Face ID", "Devices", "Change password", "Sign out", "Lock everything"];
const PHONE = { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const COMPUTER = { viewport: { width: 1280, height: 860 } };

const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_NOW: NOW, TZ: "America/Toronto" } });
await serverReady(server);

/** A page on the fake backend. signin adds the made-up /auth routes: three devices and one passkey. */
async function open(opts, { signin = true } = {}) {
  const ctx = await browser.newContext({ ...opts, timezoneId: "America/Toronto" });
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await page.clock.install({ time: new Date(NOW) });
  const errors = [], calls = [];
  const st = { locked: false, sessions: [
    { id: "aaaaaaaaaaaa", device: "iPhone Safari", how: "password", seen: before(0), current: true },
    { id: "bbbbbbbbbbbb", device: "Mac Chrome", how: "password", seen: before(180) },
    { id: "cccccccccccc", device: "iPad Safari", how: "passkey", seen: before(2880) }],
    passkeys: [{ id: "pk0123456789abcdef", label: "iPhone Safari", created: before(4320), used: before(120) }] };
  page.on("pageerror", (e) => errors.push(e.message));
  stubOpenMeteo(page);
  await page.route("**/auth/**", async (route) => {
    const req = route.request(), u = new URL(req.url()), h = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: h });
    let body = null; try { body = req.postDataJSON(); } catch {}
    calls.push({ path: u.pathname, method: req.method(), body });
    const j = (o) => route.fulfill({ status: 200, headers: h, body: JSON.stringify(o) });
    if (u.pathname === "/auth/me") return j({ signedIn: !st.locked, known: !st.locked, hasPassword: true, hasPasskey: !st.locked, device: "iPhone Safari", user: "JunyanBoon" });
    if (u.pathname === "/auth/sessions") return j({ sessions: st.sessions, log: [] });
    if (u.pathname === "/auth/sessions/end") { const n = st.sessions.length; st.sessions = st.sessions.filter((x) => (body.all ? x.current : x.id !== body.id)); return j({ ended: n - st.sessions.length }); }
    if (u.pathname === "/auth/passkey/list") return j({ passkeys: st.passkeys });
    if (u.pathname === "/auth/passkey/remove") { st.passkeys = st.passkeys.filter((x) => x.id !== body.id); return j({ ok: true }); }
    if (u.pathname === "/auth/lock-all") { st.locked = true; return j({ ok: true, ended: 3, removed: 1 }); }
    return j({ ok: true });
  });
  await page.addInitScript(() => { localStorage.setItem("quest-key", "test"); });
  await page.goto(PAGE + (signin ? "&signin=1" : "")); await page.waitForSelector(".ev", { state: "attached" }); await sleep(500);
  await page.evaluate(() => { if (!document.body.classList.contains("popen") && innerWidth <= 1100) document.querySelector("#panelBtn").click(); document.querySelector('.ptabs [data-p="set"]').click(); });
  await page.waitForSelector("#pbody .st-row", { state: "attached" }); await sleep(600);
  return { ctx, page, errors, calls, st, sent: (p) => calls.filter((c) => c.path === p && c.method === "POST") };
}
const tap = async (page, sel) => { await page.locator(sel).first().click(); await sleep(350); };
/** What must not move on a tap: the panel's box, the length of the page inside it, and every row's height. */
const measure = (page) => page.evaluate(() => { const p = document.querySelector("#panel").getBoundingClientRect(), b = document.querySelector("#pbody");
  return { panel: [Math.round(p.top), Math.round(p.height)], page: b.scrollHeight, rows: [...b.querySelectorAll(".st-row")].map((r) => Math.round(r.getBoundingClientRect().height * 10) / 10), wide: document.documentElement.scrollWidth > innerWidth || b.scrollWidth > b.clientWidth }; });
const rows = (page) => page.evaluate(() => [...document.querySelectorAll("#pbody .st-row")].map((r) => ({ label: (r.querySelector(".st-lb") || r).textContent.trim(), val: r.querySelector(".st-val")?.textContent.trim() || "", btn: r.querySelector(".st-mini")?.textContent || "",
  h: r.getBoundingClientRect().height, cut: [...r.querySelectorAll(".st-lb")].some((l) => l.scrollWidth > l.clientWidth + 0.5), lines: Math.round(((r.querySelector(".st-lb") || r).getBoundingClientRect().height) / parseFloat(getComputedStyle(r.querySelector(".st-lb") || r).lineHeight) || 1) })));
const head = (page) => page.evaluate(() => ({ back: document.querySelector("#pbody .st-back")?.textContent.trim() || "", title: document.querySelector("#pbody .st-big")?.textContent.trim() || "", note: [...document.querySelectorAll("#pbody .st-note")].map((n) => n.textContent.trim()) }));
const ask = (page) => page.evaluate(() => { const m = document.querySelector(".modal .st-dlg"); return m ? { text: m.querySelector("p").textContent, btns: [...m.querySelectorAll("button")].map((b) => b.textContent), onTop: document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest(".modal") != null } : null; });
const toastText = (page) => page.evaluate(() => document.querySelector(".toast.on")?.textContent || "");
const shown = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, sel);
/** The thin line between the rows of a card (Junyan, 2026-11-29, li13: "13 yes"), read as the browser draws it in each of the
    three looks: inside every card on screen, each thing after the first has a 1px solid line on top in the look's line
    colour, and the first has none. The Look card (two tiles side by side) has no rows and is left out. */
const rowLines = (page) => page.evaluate(() => {
  const root = document.documentElement, was = root.dataset.look, out = {};
  for (const f of ["studio-day", "studio-night", ""]) {
    if (f) root.dataset.look = f; else delete root.dataset.look;
    const probe = document.createElement("i"); probe.style.cssText = "color:var(--line)"; document.body.appendChild(probe); const line = getComputedStyle(probe).color; probe.remove();
    const cards = [...document.querySelectorAll("#pbody .st-card:not(.looks)")].filter((c) => c.getClientRects().length), o = { cards: cards.length, lines: 0, bad: [] };
    for (const c of cards) [...c.children].filter((k) => k.getClientRects().length).forEach((k, i) => {
      const s = getComputedStyle(k), top = `${s.borderTopWidth} ${s.borderTopStyle} ${s.borderTopColor}`;
      if (i === 0 ? s.borderTopWidth === "0px" : top === `1px solid ${line}`) o.lines += i ? 1 : 0; else o.bad.push(`${i ? "no line above" : "a line above the first row"} "${k.textContent.trim().slice(0, 24)}": ${top}`);
    });
    out[f || "ink"] = o;
  }
  if (was) root.dataset.look = was; else delete root.dataset.look; return out;
});
/** Every look has the same count of cards and of lines, and nothing is wrong in any of them. */
const linesOk = (L, cards, lines) => Object.values(L).length === 3 && Object.values(L).every((o) => o.cards === cards && o.lines === lines && !o.bad.length);
const linesSay = (L) => Object.entries(L).map(([f, o]) => `${f}: ${o.cards} cards, ${o.lines} lines${o.bad.length ? ", " + o.bad.slice(0, 2).join("; ") : ""}`).join(" | ");
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, name + ".png"), scale: "css" }).catch(() => {});

try {
  for (const [label, opts] of [["phone 375", PHONE], ["computer", COMPUTER]]) {
    const phone = label.startsWith("phone"), tag = phone ? "phone375" : "computer";
    const { ctx, page, errors, calls, sent } = await open(opts);

    /* ---- the home screen: groups, labels, one line and one height ---- */
    const titles = await page.evaluate(() => [...document.querySelectorAll("#pbody .st-h")].map((x) => x.textContent));
    check(`${label}: groups are Look, Suggestions, Calendar, Sign-in`, same(titles, ["Look", "Suggestions", "Calendar", "Sign-in"]), titles.join(" | "));
    let r = await rows(page);
    check(`${label}: the rows, word for word and in order`, same(r.map((x) => x.label), HOME_ROWS), r.map((x) => x.label).join(" | "));
    check(`${label}: every row is 48 high`, r.length === 11 && r.every((x) => x.h === 48), r.map((x) => x.h).join(","));
    let L = await rowLines(page);
    check(`${label}: a thin line sits between the rows of each Settings card, in all three looks, and none above a card's first row (li13)`, linesOk(L, HOME_CARDS, HOME_LINES), linesSay(L));
    check(`${label}: no label is cut short or on two lines`, r.every((x) => !x.cut && x.lines === 1), r.filter((x) => x.cut || x.lines !== 1).map((x) => x.label).join(" | "));
    check(`${label}: Face ID shows its count and Devices its count`, r[6].val === "1" && r[7].val === "3", `${r[6].val} / ${r[7].val}`);
    const look = await page.evaluate(() => ({ names: [...document.querySelectorAll("#pbody button[data-look] .lk-nm")].map((x) => x.textContent), note: document.querySelector("#pbody .st-note")?.textContent, tops: new Set([...document.querySelectorAll("#pbody button[data-look]")].map((b) => Math.round(b.getBoundingClientRect().top))).size }));
    check(`${label}: the two looks on one line, with the new help line`, same(look.names, ["Studio", "Ink"]) && look.tops === 1 && look.note === "This device only. Studio goes dark after sunset.", JSON.stringify(look));
    /* each tile shows that look's own blue (slice 03): Studio's is half day blue, half night blue; no amber, cyan or pink bar is left */
    const tiles = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#pbody button[data-look]")].map((b) => [b.dataset.look, [...b.querySelectorAll(".lk-chip i")].map((i) => { const c = getComputedStyle(i); return c.backgroundImage === "none" ? c.backgroundColor : c.backgroundImage; })])));
    const DAY = "rgb(37, 99, 200)", NIGHT = "rgb(96, 165, 250)";
    check(`${label}: the Studio tile is its day blue and its night blue, the Ink tile its own blue`, same(Object.keys(tiles), ["studio", "ink"]) && tiles.studio[0] === DAY && tiles.studio[2] === NIGHT && tiles.studio[1].includes(DAY) && tiles.studio[1].includes(NIGHT)
      && tiles.ink[0] === NIGHT && tiles.ink[2] === NIGHT && tiles.ink[1].split(NIGHT).length === 3, JSON.stringify(tiles));
    const kinds = await page.evaluate(() => ({ sw: [...document.querySelectorAll('#pbody input[role="switch"]')].map((i) => i.id), chev: [...document.querySelectorAll("#pbody .st-row")].filter((x) => x.querySelector(".st-chev:not(.st-dn)")).map((x) => x.querySelector(".st-lb").textContent) }));
    const marks = await page.evaluate(() => [...document.querySelectorAll("#pbody .st-chev")].map((c) => { const r = c.getBoundingClientRect(); return Math.round(Math.max(r.width, r.height)); }));
    check(`${label}: every chevron is the same small mark (no other rule on the page reaches it)`, marks.length === 6 && marks.every((m) => m === marks[0] && m <= 12), marks.join(","));
    check(`${label}: three switches, and a chevron on the three rows that open a screen`, same(kinds.sw, ["routineSw", "cmSuggSw", "railSw"]) && same(kinds.chev, ["Face ID", "Devices", "Change password"]), JSON.stringify(kinds));
    const m0 = await measure(page);
    check(`${label}: nothing runs off the side`, !m0.wide);
    if (phone) await shot(page, `settings-${tag}-home-top`);

    /* ---- a tap never changes a row or the page: switches, a look, a pick ---- */
    for (const [id, key] of [["routineSw", "cal-routine"], ["cmSuggSw", "cal-commute-suggest"], ["railSw", "cal-rail"]]) {
      const was = await page.evaluate((i) => document.querySelector("#" + i).checked, id);
      await tap(page, `.st-row:has(#${id})`);
      const now = await page.evaluate(([i, k]) => ({ on: document.querySelector("#" + i).checked, saved: localStorage.getItem(k) }), [id, key]);
      check(`${label}: ${id} flips and saves ${key}`, now.on === !was && now.saved === (now.on ? "1" : "0"), JSON.stringify(now));
      check(`${label}: ${id}: no height change`, same(await measure(page), m0));
      await tap(page, `.st-row:has(#${id})`);
    }
    await tap(page, 'button[data-look="ink"]');
    check(`${label}: a look tap saves it, no height change`, await page.evaluate(() => localStorage.getItem("cal-look") === "ink" && !document.documentElement.dataset.look) && same(await measure(page), m0));
    await page.selectOption("#bedSel", "1350"); await sleep(350);
    await page.selectOption("#tz2", "Asia/Tokyo"); await sleep(350);
    check(`${label}: Bedtime and Second time zone save as before, no height change`, await page.evaluate(() => localStorage.getItem("cal-bedtime") === "1350" && localStorage.getItem("cal-tz2") === "Asia/Tokyo") && same(await measure(page), m0));
    await page.selectOption("#tz2", ""); await sleep(300);

    /* ---- every look: the cards stand off the panel and the labels read ---- */
    const faces = await page.evaluate(() => {
      const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number), lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]), con = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
      const out = {}, root = document.documentElement, cs = (s) => getComputedStyle(document.querySelector(s));
      for (const f of ["studio-day", "studio-night", ""]) {
        if (f) root.dataset.look = f; else delete root.dataset.look;
        const card = rgb(cs("#pbody .st-card:not(.looks)").backgroundColor), panel = rgb(cs("#panel").backgroundColor);
        out[f || "ink"] = { off: card.join() !== panel.join(), label: +con(rgb(cs("#pbody .st-row .st-lb").color), card).toFixed(1), title: +con(rgb(cs("#pbody .st-h").color), panel).toFixed(1), lock: +con(rgb(cs("#lkBtn").color), card).toFixed(1) };
      }
      delete root.dataset.look; return out;
    });
    check(`${label}: in all three faces the card stands off the panel, labels 7:1, titles 4.5:1, Lock everything 3:1`, Object.values(faces).every((f) => f.off && f.label >= 7 && f.title >= 4.5 && f.lock >= 3), JSON.stringify(faces));

    /* ---- oc1 (Junyan, 2026-11-29: "we can just remove the block types altogether"): no row, and no screen behind it ---- */
    const noKinds = await page.evaluate(() => ({ row: !!document.querySelector('[data-st="kinds"]'), words: /Block types/.test(document.querySelector("#pbody").textContent), list: document.querySelectorAll(".st-kind").length }));
    check(`${label}: Settings has no Block types row and no list of types`, !noKinds.row && !noKinds.words && noKinds.list === 0, JSON.stringify(noKinds));
    await page.evaluate(() => { S.setScr = "kinds"; render(); }); await sleep(300);
    check(`${label}: a leftover "kinds" screen name draws no Block types screen`, (await head(page)).title !== "Block types" && !(await page.evaluate(() => document.querySelectorAll(".st-kind").length)), JSON.stringify(await head(page)));
    await page.evaluate(() => { S.setScr = "home"; render(); }); await sleep(300);
    await page.evaluate(() => { document.querySelector("#pbody").scrollTop = 120; }); await page.locator('[data-st="devices"]').scrollIntoViewIfNeeded(); await sleep(200);
    const top0 = await page.evaluate(() => document.querySelector("#pbody").scrollTop);

    /* ---- Devices ---- */
    await tap(page, '[data-st="devices"]');
    let h = await head(page); r = await rows(page);
    check(`${label}: Devices opens Signed in devices`, h.back === "‹ Settings" && h.title === "Signed in devices", JSON.stringify(h));
    L = await rowLines(page);
    check(`${label}: Signed in devices: a thin line between its four rows, in all three looks (li13)`, linesOk(L, 1, 3), linesSay(L));
    check(`${label}: device rows: name, how and when, Sign out on the others only`, same(r.map((x) => [x.label, x.val, x.btn]), [["iPhone Safari (this one)", "password, now", ""], ["Mac Chrome", "password, 3 h ago", "Sign out"], ["iPad Safari", "Face ID, 2 days ago", "Sign out"], ["Sign out other devices", "", ""]]), JSON.stringify(r.map((x) => [x.label, x.val, x.btn])));
    check(`${label}: device rows are 48 high, one line, nothing cut`, r.every((x) => x.h === 48 && !x.cut && x.lines === 1) && !(await measure(page)).wide, r.filter((x) => x.h !== 48 || x.cut || x.lines !== 1).map((x) => x.label).join(" | "));
    check(`${label}: the panel is the same box on this screen`, same((await measure(page)).panel, m0.panel));
    if (phone) await shot(page, `settings-${tag}-devices`);
    await page.evaluate(() => render()); await sleep(300);
    check(`${label}: a redraw keeps him on the Devices screen with its rows`, (await head(page)).title === "Signed in devices" && (await rows(page)).length === 4);
    await tap(page, '[data-end="bbbbbbbbbbbb"]'); await sleep(300);
    check(`${label}: Sign out on one device sends its id and says Signed out 1 device`, same(sent("/auth/sessions/end").map((c) => c.body), [{ id: "bbbbbbbbbbbb" }]) && (await toastText(page)) === "Signed out 1 device" && (await rows(page)).length === 3, await toastText(page));
    await tap(page, "#soAll"); await sleep(300);
    check(`${label}: Sign out other devices sends all:true`, same(sent("/auth/sessions/end").map((c) => c.body), [{ id: "bbbbbbbbbbbb" }, { all: true }]) && (await toastText(page)) === "Signed out 1 device", await toastText(page));
    await tap(page, ".st-back");
    check(`${label}: back home, Devices now shows 1`, (await rows(page))[7].val === "1");
    check(`${label}: ‹ Settings returns to the same place on the home screen`, same((await rows(page)).map((x) => x.label), HOME_ROWS) && (await page.evaluate(() => document.querySelector("#pbody").scrollTop)) === top0);

    /* ---- Face ID ---- */
    await tap(page, '[data-st="faceid"]');
    h = await head(page); r = await rows(page);
    check(`${label}: Face ID opens Face ID passkeys`, h.back === "‹ Settings" && h.title === "Face ID passkeys", JSON.stringify(h));
    check(`${label}: the passkey row: name, added, Remove; then Add Face ID passkey`, r.length === 2 && r[0].label === "iPhone Safari" && /^added 3 days ago(, used 2 h ago)?$/.test(r[0].val) && r[0].btn === "Remove" && r[1].label === "Add Face ID passkey" && r.every((x) => x.h === 48 && !x.cut), JSON.stringify(r));
    L = await rowLines(page);
    check(`${label}: Face ID passkeys: a thin line between "iPhone Safari" and "Add Face ID passkey", in all three looks (li13)`, linesOk(L, 1, 1), linesSay(L));
    const mf = await measure(page);
    await tap(page, "[data-pkrm]");
    let a = await ask(page);
    check(`${label}: Remove asks on a card: the same text, Remove and Cancel`, !!a && a.text === REMOVE && same(a.btns, ["Remove", "Cancel"]) && a.onTop, JSON.stringify(a));
    check(`${label}: the card changes no height`, same(await measure(page), mf));
    await tap(page, ".modal .st-dlg button:last-child");
    check(`${label}: Cancel closes it and sends nothing`, !(await ask(page)) && !sent("/auth/passkey/remove").length);
    await tap(page, "[data-pkrm]"); await tap(page, ".modal .st-dlg button:first-child"); await sleep(300);
    r = await rows(page);
    check(`${label}: Remove sends the id once, says Passkey removed, and the list reads None yet`, same(sent("/auth/passkey/remove").map((c) => c.body), [{ id: "pk0123456789abcdef" }]) && (await toastText(page)) === "Passkey removed" && r[0].label === "None yet. Add one to sign in with Face ID." && r[0].h === 48 && !r[0].cut, JSON.stringify(r));
    await tap(page, ".st-back");
    check(`${label}: back home, Face ID now shows None`, (await rows(page))[6].val === "None");

    /* ---- Change password ---- */
    await tap(page, '[data-st="password"]');
    h = await head(page);
    const form = await page.evaluate(() => ({ boxes: [...document.querySelectorAll("#pbody input:not([name=username])")].map((i) => [i.id, i.type, i.placeholder, i.autocomplete, parseFloat(getComputedStyle(i).fontSize) >= 16]), user: document.querySelector("#pbody input[name=username]")?.value, go: document.querySelector("#pwGo")?.textContent }));
    check(`${label}: Change password opens its own screen, same boxes and words`, h.title === "Change password" && h.back === "‹ Settings" && same(h.note, ["This signs out every other device."]) && same(form.boxes, [["pwCur", "password", "Current password", "current-password", true], ["pwNew", "password", "New password (12 or more characters)", "new-password", true]]) && form.user === "JunyanBoon" && form.go === "Save new password", JSON.stringify({ h, form }));
    await page.fill("#pwCur", "old-password-here"); await page.fill("#pwNew", "a-new-long-password");
    await page.evaluate(() => render()); await sleep(300);
    check(`${label}: a redraw while typing keeps what he typed`, await page.evaluate(() => document.querySelector("#pwCur")?.value === "old-password-here" && document.querySelector("#pwNew")?.value === "a-new-long-password"));
    await tap(page, "#pwGo"); await sleep(300);
    const pw = sent("/auth/password");
    check(`${label}: Save sends the two passwords once, says so, and goes back home`, pw.length === 1 && same(pw[0].body, { current: "old-password-here", password: "a-new-long-password" }) && (await toastText(page)) === "Password changed. Other devices are signed out." && same((await rows(page)).map((x) => x.label), HOME_ROWS), JSON.stringify(pw) + " " + (await toastText(page)));

    /* ---- Shortcuts tab (li8) ---- */
    check(`${label}: the Shortcuts tab is ${phone ? "hidden" : "there"}; Now and Settings are there`, (await shown(page, '.ptabs [data-p="keys"]')) === !phone && await shown(page, '.ptabs [data-p="now"]') && await shown(page, '.ptabs [data-p="set"]'));
    if (!phone) {
      for (const [w, want] of [[760, false], [761, true], [1280, true]]) { await page.setViewportSize({ width: w, height: 860 }); await sleep(200); check(`computer: at ${w} wide the Shortcuts tab is ${want ? "there" : "hidden"}`, (await shown(page, '.ptabs [data-p="keys"]')) === want); }
      await tap(page, '.ptabs [data-p="keys"]');
      check("computer: Shortcuts still lists the keys", await page.evaluate(() => document.querySelectorAll("#pbody .st-row").length === 10 && document.querySelectorAll("#pbody .st-row kbd").length === 12));   // ten rows in three cards since 2026-11-29 (li11); twelve key boxes, "two fingers" is plain text
      L = await rowLines(page);
      check("computer: Shortcuts: a thin line between the rows of its three cards (2 + 3 + 2), in all three looks (li13)", linesOk(L, 3, 7), linesSay(L));
      await tap(page, '.ptabs [data-p="set"]');
    }

    /* ---- Sign out and Lock everything: each its own card, Lock everything last ---- */
    const end = await page.evaluate(() => { const cards = [...document.querySelectorAll("#pbody .st-card")], last = cards.slice(-2).map((c) => [...c.querySelectorAll(".st-row")].map((x) => x.textContent.trim())); const so = document.querySelector("#soBtn").getBoundingClientRect(), c = cards[cards.length - 3].getBoundingClientRect(); return { last, full: Math.abs(so.width - (c.width - 2)) <= 2, lastEl: document.querySelector("#pbody .st").lastElementChild.contains(document.querySelector("#lkBtn")) }; });
    check(`${label}: Sign out is its own full-width card and Lock everything sits alone at the very bottom`, same(end.last, [["Sign out"], ["Lock everything"]]) && end.full && end.lastEl, JSON.stringify(end));
    await page.locator("#lkBtn").scrollIntoViewIfNeeded(); await sleep(200);
    const ml = await measure(page);
    await tap(page, "#lkBtn");
    a = await ask(page);
    check(`${label}: Lock everything asks on a card on top: the approved text, Lock everything and Cancel`, !!a && a.text === LOCK && same(a.btns, ["Lock everything", "Cancel"]) && a.onTop, JSON.stringify(a));
    check(`${label}: the confirm changes no row and no page height`, same(await measure(page), ml), JSON.stringify(await measure(page)).slice(0, 80) + " vs " + JSON.stringify(ml).slice(0, 80));
    if (phone) await shot(page, `settings-${tag}-lock-confirm`);
    if (!phone) {   // the keyboard stays inside the card, Esc is Cancel, and focus goes back to the button that opened it
      const ids = []; for (let i = 0; i < 3; i++) { await page.keyboard.press("Tab"); ids.push(await page.evaluate(() => document.activeElement?.id)); }
      check("computer: Tab stays on the confirm's two buttons", same(ids, ["lkGo", "lkNo", "lkGo"]), ids.join(","));
      await page.keyboard.press("Escape"); await sleep(200);
      check("computer: Esc closes the confirm, sends nothing, and focus is back on Lock everything", !(await ask(page)) && !sent("/auth/lock-all").length && await page.evaluate(() => document.activeElement?.id === "lkBtn"));
      await tap(page, "#lkBtn");
    }
    await tap(page, "#lkNo");
    check(`${label}: Cancel closes it and sends nothing`, !(await ask(page)) && !sent("/auth/lock-all").length && same(await measure(page), ml));
    if (phone) await shot(page, `settings-${tag}-home-bottom`);
    await tap(page, "#lkBtn"); await tap(page, "#lkGo"); await sleep(600);
    const si = await page.evaluate(() => ({ p: document.querySelector("#siForm p.meta")?.textContent, ask: !!document.querySelector(".modal") }));
    check(`${label}: Lock everything calls /auth/lock-all once and the sign-in screen says Locked. Every device is signed out.`, sent("/auth/lock-all").length === 1 && si.p === "Locked. Every device is signed out." && !si.ask, JSON.stringify(si));
    check(`${label}: no page errors`, !errors.length, errors.join(" | "));
    check(`${label}: nothing was sent that the page did not send before`, calls.every((c) => ["/auth/me", "/auth/sessions", "/auth/sessions/end", "/auth/passkey/list", "/auth/passkey/remove", "/auth/password", "/auth/lock-all"].includes(c.path)), [...new Set(calls.map((c) => c.path))].join(" "));
    await ctx.close();
  }

  /* ---- Sign out: one call, then the sign-in screen (phone) ---- */
  { const { ctx, page, errors, sent } = await open(PHONE);
    // the two lists are asked for, he signs out (or locks) before the answers land: the late answers are dropped
    const late = await page.evaluate(async () => { const had = Array.isArray(S.auth.sessions) && Array.isArray(S.auth.passkeys); const a = loadDevices(), b = loadPasskeys(); stReset(); await a; await b; return had && S.auth.sessions === null && S.auth.passkeys === null; });
    check("phone 375: a list answer that lands after a sign-out or a lock is dropped", late);
    await tap(page, "#soBtn"); await sleep(400);
    check("phone 375: Sign out calls /auth/logout once and shows the sign-in screen", sent("/auth/logout").length === 1 && await page.evaluate(() => !!document.querySelector("#siForm") && !document.body.classList.contains("popen")));
    check("phone 375, sign out: no page errors", !errors.length, errors.join(" | "));
    await ctx.close(); }

  /* ---- a copy with no sign-in: This device, Change pairing code, same cards ---- */
  { const { ctx, page, errors, calls } = await open(PHONE, { signin: false });
    const titles = await page.evaluate(() => [...document.querySelectorAll("#pbody .st-h")].map((x) => x.textContent)), r = await rows(page);
    check("no sign-in copy: groups are Look, Suggestions, Calendar, This device", same(titles, ["Look", "Suggestions", "Calendar", "This device"]), titles.join(" | "));
    check("no sign-in copy: the last row is Change pairing code; no Sign out, no Lock everything", same(r.map((x) => x.label), [...HOME_ROWS.slice(0, 6), "Change pairing code"]) && r.every((x) => x.h === 48 && !x.cut), r.map((x) => x.label).join(" | "));
    await tap(page, "#pairBtn");
    check("no sign-in copy: Change pairing code still opens the pairing box", await page.evaluate(() => !!document.querySelector("#pairIn") && !document.body.classList.contains("popen")));
    check("no sign-in copy: no /auth call and no page errors", !calls.length && !errors.length, errors.join(" | "));
    await ctx.close(); }
} finally { await browser.close(); server.kill(); }
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length} of ${results.length} passed`);
process.exit(bad.length ? 1 : 0);
