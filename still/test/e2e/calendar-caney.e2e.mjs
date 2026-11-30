// Caney's events are drawn faded on Junyan's calendar (Junyan, 2026-11-28: "Focaccia is going to be a Caney action so it actually
// should be showing as translucent on my calendar so I don't think it's for me. I'm working while she's doing this", then "it's
// still solid after a save this needs to be implemented."). A timed event on the Caney calendar is a hollow card: a very pale fill,
// a half-strength bar, a thin outline, in the week, the month and the Now list; selecting it keeps it faded; moving an event to
// Caney and pressing Save fades it at once; Junyan's own card, a Suggested ghost and a done card keep their looks; the title reads 3:1 or better.
// Look B (2026-11-28, "7 B"): no box, no outline, no fill, no icon; grey title and time; ONE thin grey line down the left edge for the block's full height.
// The clock is pinned: the dev server runs with DEV_TODAY=2026-11-26 and DEV_CANEY=1, the page with page.clock (Thu 10:00 Toronto),
// so Sat Nov 28 is today +2: Caney's "Prep focaccia" 15:30 beside Junyan's "Close Scotia account".
// Not part of `node --test`: it needs playwright-core and the test browser (`sh scripts/install-test-browser.sh`).
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-caney.e2e.mjs
//   SHOTS=<folder> also saves half-size pictures there; LOOK=studio-day or studio-night picks the look for them (default both).
import { spawn } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(path.join(process.env.PW_DIR || process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
import { launchTestBrowser } from "../helpers/test-browser.mjs";
import { serverReady } from "../helpers/dev-server.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = +(process.env.PORT || 8847), BASE = `http://localhost:${PORT}`;
const URL_ = `${BASE}/still/calendar.html?api=${encodeURIComponent(BASE)}`;
const SHOTS = process.env.SHOTS || "";
const NOW = new Date("2026-11-26T15:00:00Z");   // Thu 10:00 in Toronto
const SAT = "2026-11-28";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };

const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_TODAY: "2026-11-26", DEV_CANEY: "1", TZ: "America/Toronto" } });
await serverReady(server);
const browser = await launchTestBrowser(chromium);
const desktop = { viewport: { width: 1280, height: 900 }, timezoneId: "America/Toronto" };
async function open(ctxOpts, n, look, ready = ".ev") {
  const ctx = await browser.newContext(ctxOpts), page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(([n, look]) => { localStorage.setItem("quest-key", "test"); localStorage.setItem("cal-n", n); if (look) localStorage.setItem("cal-look", look); }, [n, look || ""]);
  await page.goto(URL_); await page.waitForSelector(ready); await sleep(700);
  return { ctx, page, errors };
}
/** In the page: one card's computed colours and shadow, its opacity, and the contrast of its title (and time) on its own fill. */
const probe = (page, title, day = "2026-11-28") => page.evaluate(([title, day]) => {
  const el = [...document.querySelectorAll(`.day[data-day="${day}"] .ev`)].find((x) => x.querySelector(".t")?.textContent === title);
  if (!el) return null;
  const cs = getComputedStyle(el), num = (v) => { const m = /(?:rgba?|color)\(\s*(?:srgb\s+)?([^)]*)\)/.exec(v); const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); const f = /^color\(/.test(v) ? 255 : 1; return [p[0] * f, p[1] * f, p[2] * f, p[3] ?? 1]; };
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const fill = num(cs.backgroundColor), ink = num(getComputedStyle(el.querySelector("b")).color), time = num(getComputedStyle(el.querySelector("small")).color);
  const page = num(getComputedStyle(document.querySelector(".sc")).backgroundColor);
  return { cls: el.className, bg: cs.backgroundColor, bgImage: cs.backgroundImage, shadow: cs.boxShadow, opacity: cs.opacity, fillA: fill[3], fillDist: Math.round(Math.abs(L(fill) - L(page)) * 1000) / 1000,
    titleRgb: ink.slice(0, 3).join(","), timeRgb: time.slice(0, 3).join(","), icon: !!el.querySelector(".ei") && getComputedStyle(el.querySelector(".ei")).display !== "none",
    title: Math.round(ratio(ink, fill) * 100) / 100, time: Math.round(ratio(time, fill) * 100) / 100 };
}, [title, day]);

try {
  for (const look of process.env.LOOK ? [process.env.LOOK] : ["studio-day", "studio-night"]) {
    const L = look === "studio-day" ? "cream" : "dark";
    const { ctx, page, errors } = await open(desktop, "7", look === "studio-day" ? "studio" : "ink");
    /* the look: "studio" follows the sun, so force the face by hand for the picture */
    await page.evaluate((look) => { document.documentElement.dataset.look = look === "studio-day" ? "studio-day" : "ink"; }, look); await sleep(400);
    const her = await probe(page, "Prep focaccia"), mine = await probe(page, "Close Scotia account"), past = await probe(page, "Caney past plan", "2026-11-25"), done = await probe(page, "Zouk Training", "2026-11-25");
    check(`${L}: Prep focaccia on Sat Nov 28 draws with the her class`, !!her && /\bher\b/.test(her.cls), her && her.cls);
    check(`${L}: Junyan's own card beside it has no her class`, !!mine && !/\bher\b/.test(mine.cls), mine && mine.cls);
    check(`${L}: hers is hollow: its fill is far nearer the page than his`, her.fillDist < mine.fillDist / 2, `${her.fillDist} vs ${mine.fillDist}`);
    check(`${L}: not see-through, not dashed, not striped`, her.opacity === "1" && her.bgImage === "none" && !/dashed/.test(her.shadow));
    check(`${L}: her title reads at 3:1 or better (${her.title}:1) and so does her time (${her.time}:1)`, her.title >= 3 && her.time >= 3);
    check(`${L}: no colour on her card: title and time are the same grey, the fill is the page's own, there is one thin grey line on the left edge and no box, no icon`, her.titleRgb === her.timeRgb && her.fillDist === 0 && her.shadow.split("inset").length - 1 === 1 && / 1px 0px 0px 0px inset$/.test(her.shadow) && !her.icon, `${her.titleRgb} ${her.shadow}`);
    /* one colour, slice 02 (2026-11-29): his cards have no bar down the left any more, so a finished card of his is told from hers by its fill and, where the columns have the room, its ticked circle */
    check(`${L}: her card differs from one of his that is over: his is tinted with the blue and has no line down the left, hers is hollow and grey with her one thin line`, !!past && /\bher\b/.test(past.cls) && !!done && !/\bher\b/.test(done.cls) && done.fillDist > 0 && !/inset/.test(done.shadow) && her.fillDist === 0 && past.fillDist === 0 && / 1px 0px 0px 0px inset$/.test(past.shadow), `his: ${done && done.shadow}; hers: ${past && past.shadow}`);
    { const wide = await open(desktop, "3", look === "studio-day" ? "studio" : "ink");
      await wide.page.evaluate((look) => { document.documentElement.dataset.look = look === "studio-day" ? "studio-day" : "ink"; }, look); await sleep(400);
      const marks = await wide.page.evaluate(() => { const f = (t) => { const el = [...document.querySelectorAll('.day[data-day="2026-11-25"] .ev')].find((x) => x.querySelector(".t")?.textContent === t); if (!el) return null; const m = getComputedStyle(el.querySelector("b"), "::before"); return { content: m.content, shown: m.content !== "none" && m.display !== "none", w: m.width }; }; return { his: f("Zouk Training"), hers: f("Caney past plan") }; });
      check(`${L}, 3 days: his finished card shows a ticked circle before its title; her finished card shows no circle at all`, !!marks.his && marks.his.shown && /\u2713/.test(marks.his.content) && marks.his.w === "13px" && !!marks.hers && !marks.hers.shown, JSON.stringify(marks));
      await wide.ctx.close(); }
    if (SHOTS) { await page.screenshot({ path: path.join(SHOTS, `caney-${L}-after.png`), clip: { x: 56 + 236, y: 0, width: 1280 - 56 - 236 - 324, height: 900 } }); }

    /* selecting hers keeps it faded */
    await page.mouse.move(5, 5); await sleep(300);
    const before = await probe(page, "Prep focaccia");
    await page.click(`.day[data-day="${SAT}"] .ev.her`); await page.mouse.move(5, 5); await sleep(600);
    const sel = await probe(page, "Prep focaccia");
    check(`${L}: selected, hers stays faded (still her class, a grey wash, a 2px grey line, no ring box)`, /\bon\b/.test(sel.cls) && sel.bg !== before.bg && sel.fillA === 1 && sel.title >= 3 && sel.shadow !== before.shadow && / 2px 0px 0px 0px inset/.test(sel.shadow) && !/ 0px 0px 0px [12]px( |$)/.test(sel.shadow), `${sel.shadow}`);
    if (SHOTS) { await page.screenshot({ path: path.join(SHOTS, `caney-${L}-selected.png`), clip: { x: 56 + 236, y: 0, width: 1280 - 56 - 236 - 324, height: 900 } }); }
    await page.keyboard.press("Escape"); await sleep(200);

    check(`${L}: no page errors`, errors.length === 0, errors.join(" | "));
    await ctx.close();
  }

  /* moving one of his to Caney and pressing Save fades it at once (the live bug: it stayed solid after a save) */
  { const { ctx, page, errors } = await open(desktop, "7", "ink");
    const name = "Close Scotia account";
    check(`"${name}" starts as Junyan's: solid`, !/\bher\b/.test((await probe(page, name)).cls));
    await page.click(`.day[data-day="${SAT}"] .ev:has(.t:text-is("${name}"))`); await sleep(500);
    await page.selectOption("#pCal", "caney"); await sleep(200);
    await page.click("#pSave"); await sleep(900); await page.mouse.move(5, 5); await sleep(300);
    const moved = await probe(page, name);
    check(`"${name}" moved to Caney and saved draws faded`, !!moved && /\bher\b/.test(moved.cls), moved && moved.cls);
    check(`and it is not see-through, and its title still reads at 3:1 or better (${moved && moved.title}:1)`, moved.opacity === "1" && moved.title >= 3);
    check("no page errors", errors.length === 0, errors.join(" | "));
    await ctx.close(); }

  /* month view and the Now list (computer, one look) */
  { const { ctx, page, errors } = await open(desktop, "m", "ink", ".mday .p");
    /* Month writes only all-day things since slice 04 (wf38): her all-day "Caney away" and his "Pay rent" of the same day are chips; her timed "Caney errand" and his "Super Veggie" are not written */
    const chips = await page.evaluate(() => { const f = (t) => { const e = [...document.querySelectorAll(".mday .p")].find((x) => x.textContent.includes(t)); return e ? { cls: e.className, color: getComputedStyle(e).color } : null; }; return { her: f("Caney away"), mine: f("Pay rent"), timedHer: f("Caney errand"), timedMine: f("Super Veggie") }; });
    check("month: Caney's all-day chip is grey, Junyan's is not; her timed errand and his timed one are not written", !!chips.her && !!chips.mine && /\bher\b/.test(chips.her.cls) && !/\bher\b/.test(chips.mine.cls) && chips.her.color !== chips.mine.color && !chips.timedHer && !chips.timedMine, JSON.stringify(chips));
    check("month: no page errors", errors.length === 0, errors.join(" | "));
    await ctx.close(); }
  /* The Now tab is one card since 2026-11-29 (Junyan, li10), so the rows are read from the panel's own plain list (the one a day's
     "All day" opens in), filled with that day's timed events, the way calendar-one-colour reads it. */
  const listRows = (page, day) => page.evaluate((day) => {
    const evs = eventsFor(day, C.addDays(day, 1)).filter((e) => !e.allDay && !isStaff(e) && C.wall(e.s, S.tz).day === day);
    panel("list", { title: "Today", sub: dayLabel(day), events: evs });
    return [...document.querySelectorAll("#pbody .row")].map((r) => ({ t: r.textContent.replace(/\s+/g, " ").trim(), her: r.classList.contains("her") }));
  }, day);
  { const { ctx, page, errors } = await open(desktop, "7", "ink");
    const rows = await listRows(page, "2026-11-26");
    check("the list: Thursday has rows to read", rows.length >= 1, `${rows.length} rows`);
    check("the list: no Caney row on Thursday, none wrongly faded", rows.length >= 1 && rows.every((r) => !r.her), JSON.stringify(rows.slice(0, 4)));
    const sat = await listRows(page, SAT);
    check("the list: Caney's Saturday row is there and faded (so the check above can fail)", sat.some((r) => r.her && /focaccia/i.test(r.t)), JSON.stringify(sat.slice(0, 4)));
    check("no page errors", errors.length === 0, errors.join(" | "));
    await ctx.close(); }
} finally {
  await browser.close(); server.kill();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
