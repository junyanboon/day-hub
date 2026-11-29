// One colour (Junyan, 2026-11-28: "Also maybe the number of colours is just too many and a more simple design is better.", "I like the
// monocolour"; 2026-11-29: "18 yes"). Every event of his is the look's own blue; the block type is told by its icon. This reads the
// page as the browser painted it, in each of the three faces (Ink, Studio day, Studio night):
//   - his cards in the week on screen, of many different types, show exactly 1 colour: one soft fill while coming, a paler one when over,
//     each a share of the blue on the look's grey chip; no bar down the left, corners of 6 (the Todoist look, slice 02);
//   - Commute is the same blue, in stripes; a dashed block (Suggested) is a dashed blue outline on the page colour;
//   - his titles and times read 4.5 to 1 or better on every card: coming, over, under the pointer, selected, dashed, striped;
//   - the gold key marks (the shift pips, the keys chip) are still gold, and Caney's card is still hollow and grey;
//   - Month dots and chips, the all-day pill, the list rows, the Type buttons, the left rail, the "Right now" ring and the
//     "Open the X page" button are blue; so are the second time zone label and the commute box, and they read 4.5 to 1;
//   - Caney's all-day pill and Month chip take her look (oc2): her grey, no fill, her thin grey line, no blue;
//   - the Deep Work page and the Trips page draw in blue and their titles read;
//   - Settings has no "Block types" row and no list of types (oc1);
//   - where a day column has the room (3 days on the computer, 1 day on the phone): a ring before each title of his, a ticked circle on a
//     finished card, none on Caney's card or a Suggested block; the ring is only a mark (wf14), so a click or tap on it opens the event
//     and a drag from it moves the card; the selected card wears a ring in the look's accent;
//   - on close columns (the computer's week, the phone at 3 and 7 days) no ring, and his letters keep the sizes they have on main (oc10);
//   - the strip under each date: an accent mark at "now" on today, the hours gone washed faint, a past day's bars faint.
// The blues, golds and accents below are written out by hand from each look's palette as it was before the fold (the gold is the orange
// that Studio On-Site had), so the test does not ask the page what its own blue is.
// The clock is pinned: the dev server runs with DEV_TODAY=2026-11-26, DEV_CANEY=1 and DEV_CANEY_ALLDAY=1, the page with page.clock (Thu 10:00 Toronto).
// A look is put on by hand and read in the same step (the page's own 30 s look timer would put Studio back), with transitions off.
// Caney's page colour and grey are written out by hand too, read once from the page as it was before the fold.
// Not part of `node --test`: it needs playwright-core and the test browser (`sh scripts/install-test-browser.sh`).
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-one-colour.e2e.mjs
//   SHOTS=<folder> also saves half-size pictures there; LOOK=<face> runs one look (ink, studio-day, studio-night).
import { spawn } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(path.join(process.env.PW_DIR || process.cwd(), "x.js"));
const { chromium } = require("playwright-core");
import { launchTestBrowser } from "../helpers/test-browser.mjs";
import { serverReady } from "../helpers/dev-server.mjs";
const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = +(process.env.PORT || 8901), BASE = `http://localhost:${PORT}`;
const URL_ = `${BASE}/still/calendar.html?api=${encodeURIComponent(BASE)}`;
const SHOTS = process.env.SHOTS || "";
const NOW = new Date("2026-11-26T15:00:00Z");   // Thu 10:00 in Toronto
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };

/* face (what the page wears), the look saved for it, its name, its blue, its key gold, Caney's card (the page colour and her grey), and the look's accent */
const FACES = [
  ["ink", "ink", "Ink", "#60a5fa", "#fb923c", "#0e1015", "#6e7686", "#ff4f5e"],
  ["studio-day", "studio", "Studio day", "#2563c8", "#a35a0a", "#faf6ef", "#736a5e", "#d24a22"],
  ["studio-night", "studio", "Studio night", "#60a5fa", "#fc980c", "#1c1c1c", "#8c8c8c", "#ff7a59"],
].filter(([f]) => !process.env.LOOK || process.env.LOOK === f);

const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_TODAY: "2026-11-26", DEV_CANEY: "1", DEV_CANEY_ALLDAY: "1", TZ: "America/Toronto" } });
await serverReady(server);
const browser = await launchTestBrowser(chromium);
const desktop = { viewport: { width: 1280, height: 900 }, timezoneId: "America/Toronto" };
const phone = { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: "America/Toronto" };

/* Runs in the page before its own code: the colour maths every read below uses (window.OC). */
function helpers() {
  const num = (v) => {
    const m = /(?:rgba?|color)\(\s*(?:srgb\s+)?([^)]*)\)/.exec(v); if (!m) return [0, 0, 0, 0];
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number), f = /^color\(/.test(v.trim()) ? 255 : 1;
    return [p[0] * f, p[1] * f, p[2] * f, p[3] ?? 1];
  };
  const hex = (h) => { const n = h.trim().replace("#", ""); return [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16)).concat(1); };
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return Math.round((x + 0.05) / (y + 0.05) * 100) / 100; };
  const same = (a, b, tol = 1.6) => [0, 1, 2].every((i) => Math.abs(a[i] - b[i]) <= tol);
  /* is c a share of `of` laid on `base`? gives the share (0 to 1), or -1 when c is not on the line between the two */
  const share = (c, base, of) => {
    const d = [0, 1, 2].map((i) => of[i] - base[i]), len = d.reduce((s, x) => s + x * x, 0);
    const p = [0, 1, 2].reduce((s, i) => s + (c[i] - base[i]) * d[i], 0) / len;
    const off = Math.max(...[0, 1, 2].map((i) => Math.abs(c[i] - (base[i] + p * d[i]))));
    return off <= 2.5 && p > 0.015 && p <= 1.01 ? Math.round(p * 100) / 100 : -1;
  };
  const rgb = (c) => c.slice(0, 3).map((x) => Math.round(x)).join(",");
  const css = (el, prop) => getComputedStyle(el)[prop];
  const paint = (el, prop) => num(css(el, prop));   // one painted colour of an element, as numbers
  const v = (name) => { const s = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return s[0] === "#" ? hex(s) : num(s); };
  const raw = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim().toLowerCase();
  /* the first solid colour behind an element */
  const behind = (el) => { for (let e = el; e; e = e.parentElement) { const c = num(css(e, "backgroundColor")); if (c[3] >= 0.99) return c; } return v("--bg"); };
  /* every colour written in a value (a gradient, a shadow) */
  const colours = (s) => (s.match(/rgba?\([^)]*\)|color\([^)]*\)/g) || []).map(num);
  const face = (f) => { const r = document.documentElement; if (f === "ink") delete r.dataset.look; else r.dataset.look = f; };
  const kind = (el) => (/\bk-([a-z]+)\b/.exec(el.className) || [])[1] || "";
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth; };
  const title = (el) => el.querySelector(".t")?.textContent || "";
  /* a saved card of his on screen, by its title */
  const card = (name) => [...document.querySelectorAll(".col .ev:not(.ghost):not(.her)")].find((e) => shown(e) && title(e) === name);
  /* a colour the page's own variables work out to, as numbers (the grey chip under his cards) */
  const probe = (expr) => { const x = document.createElement("i"); x.style.color = expr; document.body.appendChild(x); const c = num(getComputedStyle(x).color); x.remove(); return c; };
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  /* the mark the title draws before itself: the ring, or the ticked circle */
  const ring = (el) => {
    const cs = getComputedStyle(el.querySelector("b"), "::before"), on = cs.content !== "none" && cs.content !== "normal" && cs.display !== "none";
    return { shown: on, content: cs.content, w: cs.width, h: cs.height, round: cs.borderTopLeftRadius === "50%", line: parseFloat(cs.borderTopWidth) || 0, edge: num(cs.borderTopColor), bg: num(cs.backgroundColor), ink: num(cs.color),
      read: `${cs.content} ${cs.display} ${cs.width}x${cs.height} line ${cs.borderTopWidth} ${cs.borderTopColor} fill ${cs.backgroundColor}` };
  };
  /* his saved cards on screen that a pointer can reach at their top left corner (nothing lies over them) */
  const reach = () => [...document.querySelectorAll(".col .ev:not(.ghost):not(.her)")].filter((e) => { const b = e.querySelector("b").getBoundingClientRect(), top = b.width > 0 && document.elementFromPoint(b.left + 6, b.top + 8); return shown(e) && !!top && top.closest(".ev") === e; });
  /* Caney's one thin line down the left: a single 1 px inset shadow with none of the blue in it */
  const herLine = (p, blue) => { const sh = css(p, "boxShadow"); return sh.split("inset").length - 1 === 1 && / 1px 0px 0px 0px inset$/.test(sh) && colours(sh).every((c) => !same(c, blue)); };
  /* wf20: which cards on screen show their time line. On a close column none does; on a column with the room every card but a tiny one does.
     The time itself stays in the page either way (kept). Also: which of his cards show no title, or have a type icon and do not show it. */
  const timeLines = () => {
    const out = { snug: document.querySelector(".strip").classList.contains("snug"), his: 0, hers: 0, dashed: 0, commute: 0, shown: [], missing: [], kept: true, noTitle: [], noIcon: [], icons: 0 };
    for (const el of document.querySelectorAll(".col .ev")) {
      if (!shown(el)) continue;
      const sm = el.querySelector("small"), t = el.querySelector(".t"), ei = el.querySelector(".ei"), hers = el.classList.contains("her");
      if (hers) out.hers++; else if (el.classList.contains("ghost")) out.dashed++; else out.his++;
      if (kind(el) === "commute") out.commute++;
      out.kept = out.kept && !!sm && /\d/.test(sm.textContent);
      if (sm && sm.getClientRects().length) out.shown.push(title(el)); else if (!el.classList.contains("sm")) out.missing.push(title(el));
      if (!t || !t.textContent.trim() || t.getBoundingClientRect().width <= 0) out.noTitle.push(title(el));
      if (ei && !hers) { if (css(ei, "display") !== "none" && ei.getBoundingClientRect().width > 0) out.icons++; else out.noIcon.push(title(el)); }
    }
    return out;
  };
  window.OC = { num, hex, ratio, same, share, rgb, css, paint, v, raw, behind, colours, face, kind, shown, title, card, probe, far, ring, reach, herLine, timeLines };
  addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "*,*::before,*::after{transition:none!important;animation:none!important}"; document.head.appendChild(s); });
}
/* the week is drawn once one thing from each source is on the page (his cards, a Suggested block, Caney's card, and whatever else is named) and the fonts are in */
const WEEK = [".col .ev:not(.her):not(.ghost)", ".col .ev.ghost", ".col .ev.her"], DESK = [...WEEK, ".pill", ".pip", ".dn .keys", ".second .hours span", "#pbody .nowcard .nw-ring circle"];
const drawn = (page, sels) => page.waitForFunction((sels) => sels.every((s) => document.querySelector(s)) && document.fonts.status === "loaded", sels);
const clickIn = (page, sel) => page.evaluate((sel) => document.querySelector(sel).click(), sel);
async function open(ctxOpts, n, look, extra = {}, sels = WEEK) {
  const ctx = await browser.newContext(ctxOpts), page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(helpers);
  await page.addInitScript(([n, look, extra]) => { localStorage.setItem("quest-key", "test"); localStorage.setItem("cal-n", n); localStorage.setItem("cal-look", look); for (const [k, x] of Object.entries(extra)) localStorage.setItem(k, x); }, [n, look, extra]);
  await page.goto(URL_); await drawn(page, sels);
  return { ctx, page, errors };
}
const clickCard = (page, re) => page.evaluate((src) => [...document.querySelectorAll(".col .ev:not(.ghost)")].find((e) => OC.shown(e) && new RegExp(src).test(OC.title(e))).click(), re.source);
const has = (page, sels) => page.waitForFunction((sels) => sels.every((s) => document.querySelector(s)), sels);

try {
  for (const [face, saved, look, blueHex, goldHex, pageHex, greyHex, accentHex] of FACES) {
    const { ctx, page, errors } = await open(desktop, "7", saved, { "cal-tz2": "Europe/London" }, DESK);
    const args = [face, blueHex, goldHex, pageHex, greyHex, accentHex];

    /* ---- the look's variables ---- */
    const vars = await page.evaluate(([face]) => { OC.face(face); return { mine: OC.raw("--mine"), key: OC.raw("--key"), kinds: [...new Set(["deep", "studio", "yoga", "gym", "dance", "cook", "travel", "commute", "pack", "social", "errand", "wind", "rest", "home", "other"].map((k) => OC.raw("--k-" + k)))] }; }, args);
    check(`${look}: all 15 block types resolve to one colour, the look's blue ${blueHex}`, vars.kinds.length === 1 && vars.kinds[0] === blueHex && vars.mine === blueHex, `${vars.kinds.join(" ")}`);

    /* ---- his cards in the week on screen ---- */
    const cards = await page.evaluate(([face, blueHex]) => {
      OC.face(face);
      const blue = OC.hex(blueHex), bg = OC.v("--bg"), chip = OC.probe("var(--chip)"), chipDone = OC.probe("var(--chip-done)");
      const out = { kinds: new Set(), radii: new Set(), coming: new Set(), over: new Set(), bars: [], rings: [], notBlue: [], low: [], n: 0, nOver: 0, minTitle: 99, minTime: 99, commute: [], dashed: [], comingFar: 0, overFar: 0 };
      for (const el of document.querySelectorAll(".col .ev:not(.her)")) {
        if (!OC.shown(el)) continue;
        const cs = getComputedStyle(el), k = OC.kind(el), ghost = el.classList.contains("ghost"), over = el.classList.contains("done") || !!el.closest(".day.past");
        const ink = OC.paint(el.querySelector("b"), "color"), sm = el.querySelector("small"), time = sm && OC.css(sm, "display") !== "none" ? OC.paint(sm, "color") : null;
        const bands = cs.backgroundImage !== "none" ? OC.colours(cs.backgroundImage) : [OC.num(cs.backgroundColor)];
        for (const b of bands) {
          const t = OC.ratio(ink, b), s = time ? OC.ratio(time, b) : 99;
          out.minTitle = Math.min(out.minTitle, t); out.minTime = Math.min(out.minTime, s);
          if (t < 4.5 || s < 4.5) out.low.push(`${OC.title(el)} ${t} ${s}`);
        }
        if (ghost) { out.dashed.push({ k, style: cs.borderTopStyle, edge: OC.share(OC.num(cs.borderTopColor), bg, blue), hollow: cs.backgroundImage === "none" && OC.same(bands[0], bg, 0.6), ring: OC.ring(el).shown }); continue; }
        out.n++; out.kinds.add(k); if (over) out.nOver++;
        out.radii.add(cs.borderTopLeftRadius);
        if (/inset/.test(cs.boxShadow)) out.bars.push(OC.title(el));
        if (OC.ring(el).shown) out.rings.push(OC.title(el));
        const base = over ? chipDone : chip, uniq = [...new Map(bands.map((b) => [OC.rgb(b), b])).values()];
        if (k === "commute") { out.commute.push({ over, bands: uniq.length, fill: OC.share(uniq[0], base, blue), pale: uniq[1] ? OC.share(uniq[1], bg, blue) : -1 }); continue; }
        (over ? out.over : out.coming).add(OC.rgb(bands[0])); out[over ? "overFar" : "comingFar"] = Math.round(OC.far(bands[0], bg) * 10) / 10;
        if (OC.share(bands[0], base, blue) < 0) out.notBlue.push(`${k} ${OC.title(el)} ${OC.rgb(bands[0])}`);
      }
      for (const key of ["kinds", "radii", "coming", "over"]) out[key] = [...out[key]];
      return out;
    }, args);
    check(`${look}: the week on screen holds his cards of many different types`, cards.n >= 20 && cards.kinds.length >= 9 && cards.nOver >= 2, `${cards.n} cards, ${cards.kinds.length} types: ${cards.kinds.join(" ")}`);
    check(`${look}: his cards have no bar down the left, and corners of 6`, cards.bars.length === 0 && cards.radii.length === 1 && cards.radii[0] === "6px", `a bar on: ${cards.bars.slice(0, 3).join("; ") || "none"}; corners ${cards.radii.join(" ")}`);
    check(`${look}: his cards show exactly 1 colour: one fill on every coming card and one on every card that is over, each a share of the blue on the look's grey chip, the finished one paler`, cards.coming.length === 1 && cards.over.length === 1 && cards.notBlue.length === 0 && cards.overFar > 0 && cards.overFar < cards.comingFar, `coming ${cards.coming.join(" | ")} (${cards.comingFar} from the page), over ${cards.over.join(" | ")} (${cards.overFar}); not blue: ${cards.notBlue.slice(0, 4).join("; ") || "none"}`);
    check(`${look}: on the week's close columns no card of his shows a ring or a tick (oc10)`, cards.rings.length === 0, `a ring on: ${cards.rings.slice(0, 3).join("; ") || "none"}`);
    check(`${look}: Commute is the same blue, drawn in stripes, coming and over: a band of the card's own fill and a paler band`, cards.commute.length >= 3 && cards.commute.every((c) => c.bands === 2 && c.fill > 0 && c.pale > 0), JSON.stringify(cards.commute.slice(0, 3)));
    check(`${look}: a dashed block (Suggested) is a dashed outline in the blue on the page colour: no fill and no ring`, cards.dashed.length >= 3 && cards.dashed.every((d) => d.style === "dashed" && d.edge >= 0.7 && d.hollow && !d.ring), `${cards.dashed.length} dashed, types ${[...new Set(cards.dashed.map((d) => d.k))].join(" ")}, edge ${[...new Set(cards.dashed.map((d) => d.edge))].join(" ")} of the blue`);
    check(`${look}: his title reads 4.5 to 1 or better on every card of the week, coming, over, dashed or striped (${cards.minTitle})`, cards.low.length === 0 && cards.minTitle >= 4.5, cards.low.slice(0, 3).join("; "));
    const weekLines = await page.evaluate(() => OC.timeLines());
    check(`${look}: the week's day columns are close (under 160 wide), so no card shows a time line: his, Caney's, a Suggested block or a Commute (wf20); each still shows its title, his its type icon, and the time is still in the page`, weekLines.snug && weekLines.shown.length === 0 && weekLines.his >= 20 && weekLines.hers >= 1 && weekLines.dashed >= 3 && weekLines.commute >= 3 && weekLines.kept && weekLines.noTitle.length === 0 && weekLines.noIcon.length === 0 && weekLines.icons >= 15, `a time line on: ${weekLines.shown.slice(0, 3).join("; ") || "none"}; no title: ${weekLines.noTitle.slice(0, 3).join("; ") || "none"}; icon gone: ${weekLines.noIcon.slice(0, 3).join("; ") || "none"}; ${weekLines.icons} icons`);
    /* a card the mouse is moving on a close column still shows its new time while it moves, as on main (once: the look does not change a drag) */
    if (face === FACES[0][0]) {
      const g = await page.evaluate(() => { const el = OC.card("Visit Mom"), r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 10, hour: S.h, start: findByKey(el.dataset.key).s }; });
      await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.mouse.move(g.x, g.y + g.hour / 2, { steps: 4 }); await page.mouse.move(g.x, g.y + g.hour, { steps: 4 });
      const held = await page.evaluate(() => { const el = document.querySelector(".col .ev.dragging"), sm = el && el.querySelector("small"); return { dragging: !!el, shown: !!sm && sm.getClientRects().length > 0, text: sm ? sm.textContent : "" }; });
      await page.mouse.move(g.x, g.y, { steps: 4 }); await page.mouse.up(); await page.mouse.move(5, 5);
      await page.waitForFunction(() => !document.querySelector(".col .ev.dragging") && !document.querySelector(".col .ev:hover"));
      const after = await page.evaluate(() => { const el = OC.card("Visit Mom"); return { start: findByKey(el.dataset.key).s, shown: el.querySelector("small").getClientRects().length > 0, open: !!S.ev }; });
      check(`${look}, week: a card the mouse holds mid-move shows its new time (${held.text}) while it moves, as on main; put back where it was, nothing changes and its time line is out of sight again`, held.dragging && held.shown && held.text === "1:30 pm" && after.start === g.start && !after.shown && !after.open, JSON.stringify({ held, after }));
    }

    /* ---- the gold key marks ---- */
    const keys = await page.evaluate(([face, blueHex, goldHex]) => {
      OC.face(face);
      const gold = OC.hex(goldHex), blue = OC.hex(blueHex), bg = OC.v("--bg"), bar = OC.v("--bar");
      const pips = [...document.querySelectorAll(".pip")].filter(OC.shown), chips = [...document.querySelectorAll(".dn .keys")].filter(OC.shown);
      const pipBg = [...new Set(pips.map((p) => OC.rgb(OC.paint(p, "backgroundColor"))))], chipInk = [...new Set(chips.map((c) => OC.rgb(OC.paint(c, "color"))))], chipBg = [...new Set(chips.map((c) => OC.rgb(OC.paint(c, "backgroundColor"))))];
      return { pips: pips.length, chips: chips.length, pipBg, chipInk, chipBg, gold: OC.rgb(gold),
        pipGold: pips.every((p) => OC.share(OC.paint(p, "backgroundColor"), bg, gold) > 0.2), pipBlue: pips.some((p) => OC.share(OC.paint(p, "backgroundColor"), bg, blue) > 0),
        chipGold: chips.every((c) => OC.same(OC.paint(c, "color"), gold) && OC.share(OC.paint(c, "backgroundColor"), bar, gold) > 0.1) };
    }, args);
    check(`${look}: the key marks are still gold: every shift pip is a tint of the gold ${goldHex}, never of the blue`, keys.pips >= 3 && keys.pipGold && !keys.pipBlue && keys.pipBg.length === 1, `key marks: ${keys.pips} pips ${keys.pipBg.join(" | ")}`);
    check(`${look}: the keys chip under a date is gold: gold ink on a gold tint`, keys.chips >= 2 && keys.chipGold && keys.chipInk.length === 1 && keys.chipInk[0] === keys.gold, `key marks: ${keys.chips} chips, ink ${keys.chipInk.join(" | ")} on ${keys.chipBg.join(" | ")}`);

    /* ---- Caney's card ---- */
    const her = await page.evaluate(([face, blueHex, , pageHex, greyHex]) => {
      OC.face(face);
      const el = [...document.querySelectorAll('.day[data-day="2026-11-28"] .ev')].find((x) => OC.title(x) === "Prep focaccia"), cs = getComputedStyle(el), blue = OC.hex(blueHex);
      const fill = OC.num(cs.backgroundColor), ink = OC.paint(el.querySelector("b"), "color"), time = OC.paint(el.querySelector("small"), "color"), z2 = OC.paint(el.querySelector(".z2"), "color");
      return { cls: el.className.trim(), read: `fill ${OC.rgb(fill)} title ${OC.rgb(ink)} time ${OC.rgb(time)} second zone ${OC.rgb(z2)} shadow ${cs.boxShadow} image ${cs.backgroundImage} opacity ${cs.opacity} icon ${el.querySelector(".ei") ? OC.css(el.querySelector(".ei"), "display") : "none"}`,
        hollow: OC.same(fill, OC.hex(pageHex), 0.6) && cs.backgroundImage === "none" && cs.opacity === "1", grey: OC.same(ink, OC.hex(greyHex), 0.6) && OC.same(time, OC.hex(greyHex), 0.6),
        line: cs.boxShadow.split("inset").length - 1 === 1 && / 1px 0px 0px 0px inset$/.test(cs.boxShadow), noBlue: OC.colours(cs.boxShadow).every((c) => !OC.same(c, blue)), z2Blue: OC.same(z2, blue) };
    }, args);
    check(`${look}: Caney's card is unchanged: hollow on the page colour ${pageHex}, title and time in the same grey as before (${greyHex}), one thin grey line on the left, no blue`, /\bher\b/.test(her.cls) && her.hollow && her.grey && her.line && her.noBlue && her.z2Blue, `Caney: ${her.read}`);

    /* ---- under the pointer, and selected ---- */
    const rest = await page.evaluate(([face, blueHex]) => {
      OC.face(face);
      const el = OC.card("Visit Mom"), r = el.getBoundingClientRect();
      return { at: [r.left + r.width / 2, r.top + Math.min(r.height / 2, 30)], hovered: el.matches(":hover"), share: OC.share(OC.paint(el, "backgroundColor"), OC.probe("var(--chip)"), OC.hex(blueHex)) };
    }, args);
    await page.mouse.move(rest.at[0], rest.at[1]); await page.waitForFunction(() => OC.card("Visit Mom").matches(":hover"));
    const hov = await page.evaluate(([face, blueHex]) => {
      OC.face(face);
      const el = OC.card("Visit Mom"), fill = OC.paint(el, "backgroundColor");
      return { share: OC.share(fill, OC.probe("var(--chip)"), OC.hex(blueHex)), title: OC.ratio(OC.paint(el.querySelector("b"), "color"), fill), time: OC.ratio(OC.paint(el.querySelector("small"), "color"), fill) };
    }, args);
    check(`${look}: under the pointer his card takes a little more of the blue than it had (${rest.share} to ${hov.share}) and still reads: title ${hov.title}, time ${hov.time}`, !rest.hovered && rest.share > 0 && hov.share > rest.share && hov.title >= 4.5 && hov.time >= 4.5);
    await page.mouse.move(5, 5); await page.waitForFunction(() => !OC.card("Visit Mom").matches(":hover"));

    /* ---- the second time zone's label beside the hours ---- */
    const gut = await page.evaluate(([face, blueHex]) => {
      OC.face(face);
      const spans = [...document.querySelectorAll(".second .hours span")].filter(OC.shown), blue = OC.hex(blueHex);
      return { n: spans.length, blue: spans.every((s) => OC.same(OC.paint(s, "color"), blue)), reads: Math.min(...spans.map((s) => OC.ratio(OC.paint(s, "color"), OC.behind(s)))) };
    }, args);
    check(`${look}: the second time zone's hours are blue and read 4.5 to 1 or better (${gut.reads})`, gut.n >= 10 && gut.blue && gut.reads >= 4.5, `${gut.n} labels`);

    /* ---- the side panel, Now: the "Right now" ring and the list rows ----
       The Now tab is one card since 2026-11-29 (Junyan, li10: no "Then", no "Rest of today"), so the ring is read from the new
       card (.nw-ring, .nw-lbl) and the rows from the panel's own plain list (the one a day's "All day" and "Studio shifts"
       open in), filled with the rows "Rest of today" used to hold. The two checks are the same as before. */
    const now = await page.evaluate(([face, blueHex]) => {
      OC.face(face);
      const blue = OC.hex(blueHex), ring = document.querySelectorAll("#pbody .nowcard .nw-ring circle")[1];
      const out = { lbl: document.querySelector("#pbody .nowcard .nw-lbl").textContent, ring: OC.same(OC.paint(ring, "stroke"), blue), ringRead: OC.css(ring, "stroke") };
      const t = today(), at = Date.now(), open = document.body.classList.contains("popen");
      const mine = eventsFor(t, C.addDays(t, 7)).filter((e) => !e.allDay && !isStaff(e)).sort((a, b) => a.s - b.s), { cur } = C.pickNow(mine, at, calOf);
      panel("list", { title: "Today", sub: dayLabel(t), events: mine.filter((e) => e.e > at && e !== cur && C.wall(e.s, S.tz).day === t) });
      const rows = [...document.querySelectorAll("#pbody .row:not(.her):not(.plain)")];
      Object.assign(out, { rows: rows.length, kinds: [...new Set(rows.map(OC.kind))], dots: [...new Set(rows.map((r) => OC.rgb(OC.paint(r.querySelector("i"), "backgroundColor"))))], blue: OC.rgb(blue) });
      panel("now"); document.body.classList.toggle("popen", open);
      return out;
    }, args);
    check(`${look}: the "Right now" ring is blue`, now.lbl === "Right now" && now.ring, now.ringRead);
    check(`${look}: every list row's dot is the blue, whatever its type`, now.rows >= 5 && now.kinds.length >= 4 && now.dots.length === 1 && now.dots[0] === now.blue, `${now.rows} rows, types ${now.kinds.join(" ")}, dots ${now.dots.join(" | ")}`);

    /* ---- the all-day pill: his, and Caney's (oc2) ---- */
    const pill = await page.evaluate(([face, blueHex, , , greyHex]) => {
      OC.face(face);
      const blue = OC.hex(blueHex), grey = OC.hex(greyHex), chip = OC.probe("var(--chip)"), pills = [...document.querySelectorAll(".pill:not(.more):not(.ghost):not(.her)")].filter(OC.shown), hers = [...document.querySelectorAll(".pill.her")].filter(OC.shown);
      const line = (p) => OC.herLine(p, blue);
      return { n: pills.length, kinds: [...new Set(pills.map(OC.kind))], noBar: pills.every((p) => OC.css(p, "boxShadow") === "none"), fill: pills.every((p) => OC.share(OC.paint(p, "backgroundColor"), chip, blue) > 0), corners: [...new Set(pills.map((p) => OC.css(p, "borderTopLeftRadius")))].join(" "),
        reads: Math.min(...pills.map((p) => OC.ratio(OC.paint(p, "color"), OC.paint(p, "backgroundColor")))),
        hers: hers.length, herTitles: hers.map((p) => p.textContent).join(" | "), herGrey: hers.every((p) => OC.same(OC.paint(p, "color"), grey, 0.6)), herHollow: hers.every((p) => OC.paint(p, "backgroundColor")[3] === 0 && OC.css(p, "backgroundImage") === "none" && OC.css(p, "opacity") === "1"),
        herLine: hers.every(line), herReads: Math.min(...hers.map((p) => OC.ratio(OC.paint(p, "color"), OC.behind(p)))), herRead: hers[0] ? `ink ${OC.rgb(OC.paint(hers[0], "color"))} fill ${OC.css(hers[0], "backgroundColor")} shadow ${OC.css(hers[0], "boxShadow")}` : "no pill of hers on screen" };
    }, args);
    check(`${look}: his all-day pill is the same quiet card: a soft blue fill, no bar, corners of 6, and its title reads 4.5 to 1 or better (${pill.reads})`, pill.n >= 1 && pill.noBar && pill.fill && pill.corners === "6px" && pill.reads >= 4.5, `${pill.n} pills, types ${pill.kinds.join(" ")}, corners ${pill.corners}`);
    check(`${look}: Caney's all-day pill takes her look (oc2): her grey ${greyHex}, no fill, her one thin grey line on the left, no blue, and it reads 3 to 1 or better (${pill.herReads})`, pill.hers >= 1 && pill.herGrey && pill.herHollow && pill.herLine && pill.herReads >= 3, `Caney: ${pill.herTitles}: ${pill.herRead}`);

    /* ---- an event's page in the panel: selected card, the Type buttons, the "Open the X page" button ---- */
    await clickCard(page, /^Work block · /); await has(page, [".col .ev.on", "#pbody [data-typechange]", "#pbody .btn[data-page]"]);
    await clickIn(page, "#pbody [data-typechange]"); await page.waitForSelector('#typeChips .chip[aria-pressed="true"]', { state: "visible" });
    const panel = await page.evaluate(([face, blueHex, , , , accentHex]) => {
      OC.face(face);
      const blue = OC.hex(blueHex), accent = OC.hex(accentHex), bar = OC.v("--bar"), on = document.querySelector(".col .ev.on"), chip = document.querySelector('#typeChips .chip[aria-pressed="true"]'), go = document.querySelector("#pbody .btn[data-page]");
      const fill = OC.paint(on, "backgroundColor"), chips = [...document.querySelectorAll("#typeChips .chip")];
      return { on: !!on && OC.same(OC.colours(OC.css(on, "boxShadow"))[0], accent) && /\) 0px 0px 0px 2px/.test(OC.css(on, "boxShadow")) && !/inset/.test(OC.css(on, "boxShadow")) && !OC.colours(OC.css(on, "boxShadow")).some((c) => OC.same(c, blue)), onRead: on ? OC.css(on, "boxShadow") : "", title: OC.ratio(OC.paint(on.querySelector("b"), "color"), fill), time: OC.ratio(OC.paint(on.querySelector("small"), "color"), fill),
        chips: chips.length, chipEdge: OC.same(OC.paint(chip, "borderTopColor"), blue), chipFill: OC.share(OC.paint(chip, "backgroundColor"), bar, blue), chipText: chip.textContent, chipReads: OC.ratio(OC.paint(chip, "color"), OC.paint(chip, "backgroundColor")),
        go: go && go.textContent.trim(), goKind: go && OC.kind(go), goEdge: go && OC.same(OC.paint(go, "borderTopColor"), blue), goRead: go && OC.css(go, "borderTopColor") };
    }, args);
    check(`${look}: the selected card wears one ring in the look's accent ${accentHex}, 2 wide, with no bar and none of the blue in it, and reads: title ${panel.title}, time ${panel.time}`, panel.on && panel.title >= 4.5 && panel.time >= 4.5, panel.onRead);
    check(`${look}: the chosen Type button is blue: blue edge, pale blue fill, and its name reads (${panel.chipReads})`, panel.chips === 16 && panel.chipEdge && panel.chipFill > 0 && panel.chipReads >= 4.5, `"${panel.chipText}", ${panel.chips} buttons`);
    check(`${look}: the "Open the Deep Work page" button has a blue edge`, /^Open the Deep Work page/.test(panel.go || "") && panel.goKind === "deep" && panel.goEdge, `${panel.go}: ${panel.goRead}`);

    /* ---- the commute box in the panel ---- */
    await clickCard(page, /^Subway to class$/); await page.waitForFunction(() => document.querySelector('#cmBox .chip[aria-pressed="true"]') && document.querySelectorAll("#cmBox .lbl, #cmBox .v, #cmBox .meta").length >= 4);
    const box = await page.evaluate(([face, blueHex]) => {
      OC.face(face);
      const blue = OC.hex(blueHex), bg = OC.v("--bg"), bar = OC.v("--bar"), box = document.querySelector("#cmBox"), tint = OC.paint(box, "backgroundColor"), chip = box.querySelector('.chip[aria-pressed="true"]');
      /* the "best way" badge and the "quicker right now" box only show with live travel times: put one of each in to read its paint, then take them out */
      const best = document.createElement("small"); best.className = "cmbest"; best.textContent = "best way"; chip.appendChild(best);
      const quick = document.createElement("div"); quick.className = "cmquick"; quick.innerHTML = "<span><b>Transit is quicker right now</b><small>5 min quicker than walking</small></span>"; box.appendChild(quick);
      const text = [...box.querySelectorAll(".lbl,.v,.meta,.cmquick b,.cmquick small")].filter(OC.shown).map((e) => OC.ratio(OC.paint(e, "color"), tint));
      const out = { tint: OC.share(tint, bg, blue), chipEdge: OC.same(OC.paint(chip, "borderTopColor"), blue), chipFill: OC.share(OC.paint(chip, "backgroundColor"), bar, blue),
        best: OC.same(OC.paint(best, "backgroundColor"), blue), bestReads: OC.ratio(OC.paint(best, "color"), OC.paint(best, "backgroundColor")), quick: OC.same(OC.paint(quick, "borderTopColor"), blue), texts: text.length, textReads: Math.min(...text) };
      best.remove(); quick.remove();
      return out;
    }, args);
    check(`${look}: the commute box is blue: a pale blue box, a blue chosen way, a blue "best way" badge and a blue "quicker" outline`, box.tint > 0 && box.chipEdge && box.chipFill > 0 && box.best && box.quick, JSON.stringify(box));
    check(`${look}: the commute box reads 4.5 to 1 or better: its words on the pale blue (${box.textReads}) and the "best way" badge (${box.bestReads})`, box.texts >= 4 && box.textReads >= 4.5 && box.bestReads >= 4.5);

    /* ---- the left rail and the Deep Work page ---- */
    await clickIn(page, '#rail [data-page="deep"]'); await has(page, ['#rail [data-page="deep"][aria-pressed="true"]', "#page h2", "#page .pi", '#page .dl-tabs [aria-pressed="true"]', ".dl-fab", "#page .wkd .tod", "#page .wkd .plan", "#page .row.k-deep i"]);
    const deep = await page.evaluate(([face, blueHex]) => {
      OC.face(face);
      const blue = OC.hex(blueHex), bg = OC.v("--bg"), bar = OC.v("--bar"), q = (s) => document.querySelector(s), rail = q('#rail [data-page="deep"]'), pg = q("#page");
      const tab = q('#page .dl-tabs [aria-pressed="true"]'), fab = q(".dl-fab"), tod = q("#page .wkd .tod"), plan = q("#page .wkd .plan"), dot = q("#page .row.k-deep i"), pi = q("#page .pi");
      const words = [...pg.querySelectorAll("h2,.dl-tabs button,.dl-empty,.lbl,.row span,.row small,.wkd i,.dl-btn")].filter(OC.shown).map((e) => [OC.ratio(OC.paint(e, "color"), OC.behind(e)), e.textContent.trim().slice(0, 20)]).sort((a, b) => a[0] - b[0]);
      return { rail: rail.getAttribute("aria-pressed") === "true" && OC.share(OC.paint(rail, "backgroundColor"), bg, blue) > 0, railRead: OC.css(rail, "backgroundColor"),
        tab: OC.share(OC.paint(tab, "backgroundColor"), bar, blue) > 0, fab: !!fab && OC.same(OC.paint(fab, "backgroundColor"), blue), fabReads: fab ? OC.ratio(OC.paint(fab, "color"), OC.paint(fab, "backgroundColor")) : 0,
        tod: OC.same(OC.paint(tod, "borderTopColor"), blue), plan: OC.same(OC.paint(plan, "borderTopColor"), blue), dot: OC.same(OC.paint(dot, "backgroundColor"), blue), pi: OC.share(OC.paint(pi, "backgroundColor"), bg, blue) > 0,
        h2: OC.ratio(OC.paint(q("#page h2"), "color"), OC.behind(q("#page h2"))), nRows: pg.querySelectorAll(".row span").length, rows: Math.min(...[...pg.querySelectorAll(".row span")].map((e) => OC.ratio(OC.paint(e, "color"), OC.behind(e)))), lowest: words.slice(0, 3) };
    }, args);
    check(`${look}: the left rail's pressed button is a pale blue`, deep.rail, deep.railRead);
    check(`${look}: the Deep Work page draws in blue: its badge, the chosen tab, the round + button, the week marks and the block dots`, deep.pi && deep.tab && deep.fab && deep.tod && deep.plan && deep.dot, JSON.stringify({ pi: deep.pi, tab: deep.tab, fab: deep.fab, tod: deep.tod, plan: deep.plan, dot: deep.dot }));
    check(`${look}: the Deep Work page reads: its title ${deep.h2}, its rows ${deep.rows}, the + on its button ${deep.fabReads}; nothing under 3 to 1`, deep.h2 >= 4.5 && deep.nRows >= 1 && deep.rows >= 4.5 && deep.fabReads >= 4.5 && deep.lowest[0][0] >= 3, `lowest: ${deep.lowest.map((w) => w.join(" ")).join("; ")}`);
    if (SHOTS && /^studio-/.test(face)) { await page.evaluate(([face]) => OC.face(face), args); await page.screenshot({ path: path.join(SHOTS, `deep-work-${face}.png`), scale: "css" }); }

    /* ---- the Trips page ---- */
    await clickIn(page, '#rail [data-page="travel"]'); await has(page, ['#rail [data-page="travel"][aria-pressed="true"]', "#page .tcard[data-trip] .t", "#page .tcard .s", "#page .pi", "#page h2"]);
    const trips = await page.evaluate(([face, blueHex]) => {
      OC.face(face);
      const blue = OC.hex(blueHex), bg = OC.v("--bg"), line = OC.v("--line"), q = (s) => document.querySelector(s), card = q("#page .tcard"), pi = q("#page .pi"), rail = q('#rail [data-page="travel"]');
      return { card: OC.share(OC.paint(card, "borderTopColor"), line, blue), pi: OC.share(OC.paint(pi, "backgroundColor"), bg, blue) > 0, rail: OC.share(OC.paint(rail, "backgroundColor"), bg, blue) > 0,
        h2: OC.ratio(OC.paint(q("#page h2"), "color"), OC.behind(q("#page h2"))), t: OC.ratio(OC.paint(card.querySelector(".t"), "color"), OC.behind(card)), s: OC.ratio(OC.paint(card.querySelector(".s"), "color"), OC.behind(card)) };
    }, args);
    check(`${look}: the Trips page draws in blue (its badge, the trip card's edge, the rail) and reads: page title ${trips.h2}, trip name ${trips.t}, dates ${trips.s}`, trips.card > 0 && trips.pi && trips.rail && trips.h2 >= 4.5 && trips.t >= 4.5 && trips.s >= 4.5, JSON.stringify(trips));
    if (SHOTS && /^studio-/.test(face)) { await page.evaluate(([face]) => OC.face(face), args); await page.screenshot({ path: path.join(SHOTS, `trips-${face}.png`), scale: "css" }); }

    /* ---- one trip's own page ---- */
    await clickIn(page, "#page .tcard[data-trip]"); await has(page, ["#page .trip", "#page [data-tback]"]);
    const trip = await page.evaluate(([face, blueHex]) => {
      OC.face(face);
      const blue = OC.hex(blueHex), bg = OC.v("--bg"), pi = [...document.querySelectorAll("#page .pi")].find(OC.shown), h2 = [...document.querySelectorAll("#page h2")].find(OC.shown);
      const words = [...document.querySelectorAll("#page h2, #page .meta, #page .ttabs2 button, #page .tsh")].filter(OC.shown).map((e) => OC.ratio(OC.paint(e, "color"), OC.behind(e)));
      return { name: h2 ? h2.textContent.trim() : "", pi: !!pi && OC.share(OC.paint(pi, "backgroundColor"), bg, blue) > 0, h2: h2 ? OC.ratio(OC.paint(h2, "color"), OC.behind(h2)) : 0, words: words.length, lowest: Math.min(...words) };
    }, args);
    check(`${look}: one trip's own page draws in blue (its badge) and reads: its title ${trip.h2}; nothing under 3 to 1`, trip.pi && trip.h2 >= 4.5 && trip.words >= 3 && trip.lowest >= 3, `${trip.name}: ${trip.words} labels, lowest ${trip.lowest}`);

    /* ---- every type's own page, from the left rail ---- */
    const types = await page.evaluate(() => [...document.querySelectorAll("#rail [data-page]")].filter((b) => OC.kind(b)).map((b) => b.dataset.page));   // not Calendar, Cards or Packing: those are no type's page
    const pages = [];
    for (const k of types) {
      await clickIn(page, `#rail [data-page="${k}"]`); await has(page, [`#rail [data-page="${k}"][aria-pressed="true"]`, `#page.k-${k} h2`, `#page.k-${k} .pi`]);
      pages.push(await page.evaluate(([face, blueHex, k]) => {
        OC.face(face);
        const blue = OC.hex(blueHex), bg = OC.v("--bg"), pi = [...document.querySelectorAll("#page .pi")].find(OC.shown), h2 = [...document.querySelectorAll("#page h2")].find(OC.shown), rail = document.querySelector(`#rail [data-page="${k}"]`);
        return { k, ok: !!pi && !!h2 && OC.share(OC.paint(pi, "backgroundColor"), bg, blue) > 0 && OC.share(OC.paint(rail, "backgroundColor"), bg, blue) > 0 && OC.ratio(OC.paint(h2, "color"), OC.behind(h2)) >= 4.5 };
      }, [face, blueHex, k]));
    }
    check(`${look}: every type's own page draws in blue (its badge and its rail button) and its title reads 4.5 to 1 or better`, pages.length >= 10 && pages.every((p) => p.ok), `${pages.length} pages; not ok: ${pages.filter((p) => !p.ok).map((p) => p.k).join(" ") || "none"}`);
    await clickIn(page, '#rail [data-page="cal"]'); await has(page, ['#rail [data-page="cal"][aria-pressed="true"]', ".col .ev"]);

    /* ---- Month ---- */
    /* slice 03 (wf22): an all-day event over several days is one chip across its cells, a child of the month grid itself, so the
       all-day chips are read from the whole month (.month .p.ad), not only from inside the day cells */
    /* slice 04 (wf27): Month writes only what stands out, so the daily things have no dot there any more: 23 dots of 7 types, where it was 40 or more */
    await page.keyboard.press("m"); await has(page, [".mday .p.ad:not(.her)", ".mday .p.ad.her", ".mday .p.her i", ".mday .p:not(.ad):not(.her) i"]);
    const month = await page.evaluate(([face, blueHex, , , greyHex]) => {
      OC.face(face);
      const blue = OC.hex(blueHex), grey = OC.hex(greyHex), chip = OC.probe("var(--chip)"), dots = [...document.querySelectorAll(".mday .p:not(.ad):not(.her)")], ad = [...document.querySelectorAll(".month .p.ad:not(.her)")], adHer = [...document.querySelectorAll(".month .p.ad.her")], hers = [...document.querySelectorAll(".mday .p.her i")];
      const line = (p) => OC.herLine(p, blue);
      return { dots: dots.length, kinds: [...new Set(dots.map(OC.kind))], dotCols: [...new Set(dots.map((d) => OC.rgb(OC.paint(d.querySelector("i"), "backgroundColor"))))], blue: OC.rgb(blue),
        ad: ad.length, adKinds: [...new Set(ad.map(OC.kind))], adFills: [...new Set(ad.map((a) => OC.rgb(OC.paint(a, "backgroundColor"))))], adBlue: ad.every((a) => OC.share(OC.paint(a, "backgroundColor"), chip, blue) > 0 && OC.css(a, "boxShadow") === "none"),
        adReads: Math.min(...ad.map((a) => OC.ratio(OC.paint(a, "color"), OC.paint(a, "backgroundColor")))),
        adHer: adHer.length, adHerTitles: [...new Set(adHer.map((a) => a.textContent))].join(" | "), adHerOk: adHer.every((a) => OC.same(OC.paint(a, "color"), grey, 0.6) && OC.paint(a, "backgroundColor")[3] === 0 && line(a)), adHerReads: Math.min(...adHer.map((a) => OC.ratio(OC.paint(a, "color"), OC.behind(a)))),
        adHerRead: adHer[0] ? `ink ${OC.rgb(OC.paint(adHer[0], "color"))} fill ${OC.css(adHer[0], "backgroundColor")} shadow ${OC.css(adHer[0], "boxShadow")}` : "none",
        hers: hers.length, hersBlue: hers.some((h) => OC.same(OC.paint(h, "backgroundColor"), blue)), hersRead: [...new Set(hers.map((h) => OC.rgb(OC.paint(h, "backgroundColor"))))].join(" | ") };
    }, args);
    check(`${look}: Month: every dot of his is the blue, whatever the type`, month.dots >= 20 && month.kinds.length >= 6 && month.dotCols.length === 1 && month.dotCols[0] === month.blue, `${month.dots} dots, ${month.kinds.length} types, colours ${month.dotCols.join(" | ")}`);
    check(`${look}: Month: his all-day chip is the same quiet card (one soft blue fill, no bar) and reads 4.5 to 1 or better (${month.adReads})`, month.ad >= 2 && month.adFills.length === 1 && month.adBlue && month.adReads >= 4.5, `${month.ad} chips, types ${month.adKinds.join(" ")}, fills ${month.adFills.join(" | ")}`);
    check(`${look}: Month: Caney's all-day chip takes her look (oc2): her grey ${greyHex}, no fill, her thin grey line, no blue, and it reads 3 to 1 or better (${month.adHerReads})`, month.adHer >= 2 && month.adHerOk && month.adHerReads >= 3, `Caney: ${month.adHer} chips (${month.adHerTitles}): ${month.adHerRead}`);
    check(`${look}: Month: Caney's dot is still grey, not blue`, month.hers >= 2 && !month.hersBlue, `Caney: month dot ${month.hersRead}`);

    /* ---- Settings: no Block types (oc1) ---- */
    await clickIn(page, '.ptabs [data-p="set"]'); await has(page, ["#pbody .st-card", "#pbody button[data-look]"]);
    const st = await page.evaluate(() => ({ cards: document.querySelectorAll("#pbody .st-card").length, kinds: document.querySelectorAll('#pbody [data-st="kinds"], #pbody .st-kind, #pbody .st-kinds, #pbody .st-bars').length, named: /Block types/.test(document.querySelector("#pbody").textContent) }));
    check(`${look}: Settings has no "Block types" row and no list of types (oc1)`, st.cards >= 3 && st.kinds === 0 && !st.named, `${st.cards} cards of settings`);

    check(`${look}: no page errors`, errors.length === 0, errors.join(" | "));
    await ctx.close();

    /* ---- 3 days on the computer, where a day column has the room: the ring, the tick, the letter sizes, the strip, a drag, a click on the ring ---- */
    const wide = await open(desktop, "3", saved, {}, WEEK), wp = wide.page;
    const rings = await wp.evaluate(([face, blueHex]) => {
      OC.face(face);
      const blue = OC.hex(blueHex), bg = OC.v("--bg"), out = { snug: document.querySelector(".strip").classList.contains("snug"), coming: 0, over: 0, bad: [], sizes: new Set(), hers: 0, herRing: 0, herSizes: new Set(), ghosts: 0, ghostRing: 0, tickReads: 99, inside: 0 };
      for (const el of document.querySelectorAll(".col .ev")) {
        if (!OC.shown(el)) continue;
        const r = OC.ring(el), b = el.querySelector("b"), size = `${OC.css(b, "fontSize")} ${OC.css(b, "fontWeight")} ${OC.css(el.querySelector("small"), "fontSize")}`;
        out.inside += el.querySelectorAll("button,a,input,select,[tabindex],[role]").length;
        if (el.classList.contains("her")) { out.hers++; if (r.shown) out.herRing++; out.herSizes.add(size); continue; }
        if (el.classList.contains("ghost")) { out.ghosts++; if (r.shown) out.ghostRing++; continue; }
        out.sizes.add(size);
        const circle = r.shown && r.w === "13px" && r.h === "13px" && r.round;
        if (el.classList.contains("done") || el.closest(".day.past")) {
          out.over++; out.tickReads = Math.min(out.tickReads, OC.ratio(r.ink, r.bg));
          if (!(circle && /\u2713/.test(r.content) && r.line === 0 && OC.share(r.bg, bg, blue) >= 0.6)) out.bad.push(`over, ${OC.title(el)}: ${r.read}`);
        } else {
          out.coming++;
          if (!(circle && r.content === '""' && r.line >= 1 && OC.same(r.edge, blue) && r.bg[3] === 0)) out.bad.push(`coming, ${OC.title(el)}: ${r.read}`);
        }
      }
      out.sizes = [...out.sizes]; out.herSizes = [...out.herSizes];
      return out;
    }, args);
    check(`${look}, 3 days: a ring sits before each title of his still to come (13 across, a line in the blue, nothing inside), and a finished card shows a ticked circle in the blue instead`, !rings.snug && rings.coming >= 6 && rings.over >= 2 && rings.bad.length === 0, `${rings.coming} to come, ${rings.over} over; wrong: ${rings.bad.slice(0, 3).join("; ") || "none"}`);
    check(`${look}, 3 days: the tick reads on its circle, 3 to 1 or better (${rings.tickReads})`, rings.over >= 2 && rings.tickReads >= 3);
    check(`${look}, 3 days: no ring on Caney's card and none on a Suggested block`, rings.hers >= 1 && rings.herRing === 0 && rings.ghosts >= 2 && rings.ghostRing === 0, `Caney: ${rings.hers} card(s), ${rings.herRing} with a ring; ${rings.ghosts} dashed, ${rings.ghostRing} with a ring`);
    check(`${look}, 3 days: his title is 13 point at weight 600 and his time 11.5 point; Caney's card keeps the 12 and 11 it has on main`, rings.sizes.join() === "13px 600 11.5px" && rings.herSizes.join() === "12px 600 11px", `his ${rings.sizes.join(" | ")}; Caney: ${rings.herSizes.join(" | ")}`);
    check(`${look}, 3 days: the ring is only a mark (wf14): nothing inside a card can be pressed or tabbed to`, rings.inside === 0, `${rings.inside} things inside cards`);

    /* the time line: a column with the room keeps it (wf20 takes it only from close columns), and his reads on every kind of card */
    const lines3 = await wp.evaluate(() => OC.timeLines());
    check(`${look}, 3 days: a day column with the room (160 wide or more) keeps the time line on every card but the tiny ones: his, Caney's, a Suggested block and a Commute`, !lines3.snug && lines3.missing.length === 0 && lines3.shown.length >= 10 && lines3.hers >= 1 && lines3.dashed >= 2 && lines3.commute >= 1, `${lines3.shown.length} cards show it; without one: ${lines3.missing.slice(0, 3).join("; ") || "none"}`);
    const reads3 = await wp.evaluate(([face]) => {
      OC.face(face);
      const out = { n: 0, over: 0, dashed: 0, striped: 0, minTitle: 99, minTime: 99, low: [] };
      for (const el of document.querySelectorAll(".col .ev:not(.her)")) {
        const sm = el.querySelector("small"); if (!OC.shown(el) || !sm || !sm.getClientRects().length) continue;
        const cs = getComputedStyle(el), bands = cs.backgroundImage !== "none" ? OC.colours(cs.backgroundImage) : [OC.num(cs.backgroundColor)], ink = OC.paint(el.querySelector("b"), "color"), time = OC.paint(sm, "color");
        out.n++; if (el.classList.contains("ghost")) out.dashed++; else if (el.classList.contains("done") || el.closest(".day.past")) out.over++; if (bands.length > 1) out.striped++;
        for (const b of bands) { const t = OC.ratio(ink, b), m = OC.ratio(time, b); out.minTitle = Math.min(out.minTitle, t); out.minTime = Math.min(out.minTime, m); if (t < 4.5 || m < 4.5) out.low.push(`${OC.title(el)} ${t} ${m}`); }
      }
      return out;
    }, args);
    check(`${look}, 3 days: where the time line shows, his title (${reads3.minTitle}) and his time (${reads3.minTime}) read 4.5 to 1 or better on every card, coming, over, dashed or striped`, reads3.n >= 10 && reads3.over >= 1 && reads3.dashed >= 2 && reads3.striped >= 1 && reads3.low.length === 0, `${reads3.n} cards, ${reads3.over} over, ${reads3.dashed} dashed, ${reads3.striped} striped; low: ${reads3.low.slice(0, 3).join("; ") || "none"}`);

    /* the strip under each date */
    const strip = await wp.evaluate(([face, , , , , accentHex]) => {
      OC.face(face);
      const sh = document.querySelector("#nowshape"), w = sh.getBoundingClientRect().width, a = getComputedStyle(sh, "::after"), b = getComputedStyle(sh, "::before");
      return { today: !!sh.closest(".day.today") && document.querySelectorAll("#nowshape").length === 1, mark: Math.round(parseFloat(a.left) / w * 1000) / 1000, gone: Math.round(parseFloat(b.width) / w * 1000) / 1000, wash: OC.num(b.backgroundColor)[3], accent: OC.same(OC.num(a.backgroundColor), OC.hex(accentHex)), markW: a.width,
        others: [...document.querySelectorAll(".day:not(.today) .shape")].every((s) => getComputedStyle(s, "::after").content === "none" && getComputedStyle(s, "::before").content === "none") };
    }, args);
    check(`${look}, 3 days: the strip under today's date has a small mark in the accent ${accentHex} at "now" (10:00 is a quarter of the way from 6 am to 10 pm), the hours gone are washed faint, and no other day has the mark`, strip.today && Math.abs(strip.mark - 0.25) <= 0.01 && Math.abs(strip.gone - 0.25) <= 0.01 && strip.accent && strip.markW === "2px" && strip.wash >= 0.4 && strip.wash < 1 && strip.others, JSON.stringify(strip));

    /* a drag from the ring moves the card (once: the look does not change how a drag works), then back, so the next look sees the same day */
    if (face === FACES[0][0]) {
      const grab = () => wp.evaluate(() => { const el = OC.card("Visit Mom"), b = el.querySelector("b").getBoundingClientRect(); return { x: b.left + 6, y: b.top + 8, top: el.getBoundingClientRect().top, hour: S.h, start: findByKey(el.dataset.key).s }; });
      const drag = async (g, dy) => { await wp.mouse.move(g.x, g.y); await wp.mouse.down(); await wp.mouse.move(g.x, g.y + dy / 2, { steps: 4 }); await wp.mouse.move(g.x, g.y + dy, { steps: 4 }); await wp.mouse.up(); };
      const g0 = await grab();
      await drag(g0, g0.hour); await wp.waitForFunction((s) => { const el = OC.card("Visit Mom"); return el && !el.classList.contains("dragging") && findByKey(el.dataset.key).s !== s; }, g0.start);
      const g1 = await grab();
      await drag(g1, -g1.hour); await wp.waitForFunction((s) => { const el = OC.card("Visit Mom"); return el && !el.classList.contains("dragging") && findByKey(el.dataset.key).s !== s; }, g1.start);
      const g2 = await grab(), open1 = await wp.evaluate(() => !!S.ev);
      check(`${look}, 3 days: a drag that starts on the ring moves the card: down an hour (12:30 to 1:30), and back up again; it does not open the event`, g1.start - g0.start === 3600000 && Math.abs(g1.top - g0.top - g0.hour) <= 1 && g2.start === g0.start && !open1, `moved ${(g1.start - g0.start) / 60000} min and ${Math.round(g1.top - g0.top)} px, then ${(g2.start - g1.start) / 60000} min`);
      await wp.mouse.move(5, 5);
    }

    /* a click on the ring opens the event, and the selected card wears the accent */
    const hit = await wp.evaluate(() => { const el = OC.card("Visit Mom"), b = el.querySelector("b").getBoundingClientRect(), at = [b.left + 6, b.top + 8], top = document.elementFromPoint(at[0], at[1]); return { at, inCard: !!top && top.closest(".ev") === el, tag: top ? top.tagName : "", ring: OC.ring(el).shown, on: el.classList.contains("on") }; });
    await wp.mouse.click(hit.at[0], hit.at[1]); await has(wp, [".col .ev.on", "#pbody [data-typechange]"]); await wp.mouse.move(5, 5);
    const sel = await wp.evaluate(([face, blueHex, , , , accentHex]) => {
      OC.face(face);
      const on = document.querySelector(".col .ev.on"), sh = OC.css(on, "boxShadow"), fill = OC.paint(on, "backgroundColor");
      return { title: OC.title(on), open: S.ev ? S.ev.title : "", sh, accent: OC.same(OC.colours(sh)[0], OC.hex(accentHex)) && /\) 0px 0px 0px 2px/.test(sh) && !/inset/.test(sh), blue: OC.colours(sh).some((c) => OC.same(c, OC.hex(blueHex))), ring: OC.ring(on).shown,
        reads: Math.min(OC.ratio(OC.paint(on.querySelector("b"), "color"), fill), OC.ratio(OC.paint(on.querySelector("small"), "color"), fill)) };
    }, args);
    check(`${look}, 3 days: a click on the ring opens the event, as a click anywhere else on the card does`, hit.ring && hit.inCard && !hit.on && sel.title === "Visit Mom" && sel.open === "Visit Mom", `the click landed on a <${hit.tag.toLowerCase()}> of the card`);
    check(`${look}, 3 days: the selected card wears one ring in the look's accent ${accentHex}, not the blue, keeps its own small ring, and still reads (${sel.reads})`, sel.accent && !sel.blue && sel.ring && sel.reads >= 4.5, sel.sh);

    /* a Suggested block that is selected wears the accent ring too, round its dashed outline (code review, 2026-11-29) */
    const gAt = await wp.evaluate(() => { const el = [...document.querySelectorAll(".col .ev.ghost")].find((e) => { const r = e.getBoundingClientRect(), top = OC.shown(e) && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!top && top.closest(".ev") === e; }), r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await wp.mouse.click(gAt[0], gAt[1]); await has(wp, [".col .ev.ghost.on"]); await wp.mouse.move(5, 5);
    const gSel = await wp.evaluate(([face, , , , , accentHex]) => {
      OC.face(face);
      const on = document.querySelector(".col .ev.ghost.on"), sh = OC.css(on, "boxShadow"), cs = getComputedStyle(on);
      return { sh, accent: sh !== "none" && OC.same(OC.colours(sh)[0], OC.hex(accentHex)) && /\) 0px 0px 0px 2px/.test(sh) && !/inset/.test(sh), dashed: cs.borderTopStyle === "dashed", hollow: cs.backgroundImage === "none" && OC.same(OC.paint(on, "backgroundColor"), OC.v("--bg"), 0.6), ring: OC.ring(on).shown };
    }, args);
    check(`${look}, 3 days: a selected Suggested block wears the ring in the look's accent ${accentHex} too, and stays a dashed outline with no fill and no small ring`, gSel.accent && gSel.dashed && gSel.hollow && !gSel.ring, gSel.sh);

    /* a past day on screen: its strip is faint */
    await clickIn(wp, "#prev"); await wp.waitForFunction(() => [...document.querySelectorAll(".day.past .shape i")].some((i) => OC.shown(i)));
    const past = await wp.evaluate(([face]) => {
      OC.face(face);
      const bars = (sel) => { const all = [...document.querySelectorAll(sel)].filter((i) => i.getBoundingClientRect().width > 0), on = all.filter(OC.shown), i = on[0] || all[0]; return { n: on.length, reads: i ? OC.ratio(OC.paint(i, "backgroundColor"), OC.behind(i.closest(".shape").parentElement)) : 0, seeThrough: i ? OC.paint(i, "backgroundColor")[3] < 1 || OC.css(i, "opacity") !== "1" : true }; };
      return { past: bars(".day.past .shape i"), coming: bars(".day:not(.past):not(.today) .shape i") };
    }, args);
    check(`${look}, 3 days, a past day on screen: its strip is faint: its bars stand out much less than a coming day's (${past.past.reads} against ${past.coming.reads}), by colour, not by being see-through`, past.past.n >= 2 && past.past.reads >= 1.1 && past.past.reads - 1 <= (past.coming.reads - 1) * 0.6 && !past.past.seeThrough, JSON.stringify(past));

    /* a new event drawn on that past day, not saved yet: a dashed outline with no fill, and still so under the pointer (code review, 2026-11-29) */
    const freeSpot = () => {
      for (const col of document.querySelectorAll(".day.past .col")) {
        const r = col.getBoundingClientRect(), x = r.left + r.width / 2; if (r.width < 40 || x < 0 || x > innerWidth) continue;
        for (let y = Math.max(r.top, 0) + 200; y < innerHeight - 80; y += 12) { const top = document.elementFromPoint(x, y); if (top === col && [...col.querySelectorAll(".ev")].every((e) => { const b = e.getBoundingClientRect(); return b.bottom < y - 70 || b.top > y + 70; })) return [x, y]; }
      }
      return null;
    };
    await wp.waitForTimeout(700);   // the strip is still sliding to the earlier days
    const free = await wp.evaluate(freeSpot);
    if (free) { await wp.mouse.click(free[0], free[1]); await has(wp, [".day.past .col .ev.draft"]); }
    const dAt = free && await wp.evaluate(() => { const r = document.querySelector(".day.past .col .ev.draft").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    const dRead = () => wp.evaluate(([face]) => { OC.face(face); const d = document.querySelector(".day.past .col .ev.draft"), cs = getComputedStyle(d); return { under: d.matches(":hover"), dashed: cs.borderTopStyle === "dashed", hollow: cs.backgroundImage === "none" && OC.same(OC.paint(d, "backgroundColor"), OC.v("--bg"), 0.6), ring: OC.ring(d).shown, fill: cs.backgroundColor }; }, args);
    let dOff = null, dOn = null;
    if (dAt) { await wp.mouse.move(5, 5); dOff = await dRead(); await wp.mouse.move(dAt[0], dAt[1]); await wp.waitForFunction(() => document.querySelector(".day.past .col .ev.draft").matches(":hover")); dOn = await dRead(); await wp.mouse.move(5, 5); }
    check(`${look}, 3 days, a new event drawn on a past day and not saved yet: a dashed outline with no fill and no ring, and the same under the pointer`, !!dOff && !!dOn && !dOff.under && dOff.dashed && dOff.hollow && !dOff.ring && dOn.under && dOn.dashed && dOn.hollow && !dOn.ring, dOn ? `under the pointer its fill is ${dOn.fill}` : "no free spot on a past day to draw one");
    check(`${look}, 3 days: no page errors`, wide.errors.length === 0, wide.errors.join(" | "));
    await wide.ctx.close();

    const onPhone = await open(phone, "3", saved, { "cal-tz2": "Europe/London" }, WEEK);

    /* ---- the phone's close columns (3 days at 375 wide): no ring, no time line, main's title size, and a tap changes no card ---- */
    const pp = onPhone.page;
    const close = await pp.evaluate(([face]) => {
      OC.face(face);
      const out = { snug: document.querySelector(".strip").classList.contains("snug"), n: 0, rings: [], sizes: new Set(), pads: new Set(), radii: new Set(), bars: 0, hers: new Set() };
      for (const el of document.querySelectorAll(".col .ev:not(.ghost)")) {
        if (!OC.shown(el)) continue;
        const cs = getComputedStyle(el), size = OC.css(el.querySelector("b"), "fontSize");
        if (el.classList.contains("her")) { out.hers.add(size); continue; }
        out.n++; if (OC.ring(el).shown) out.rings.push(OC.title(el)); if (/inset/.test(cs.boxShadow)) out.bars++;
        out.sizes.add(size); out.pads.add(parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight)); out.radii.add(cs.borderTopLeftRadius);
      }
      for (const k of ["sizes", "pads", "radii", "hers"]) out[k] = [...out[k]];
      return out;
    }, args);
    check(`${look}, phone: on its close columns (3 days at 375 wide) his cards show no ring and no tick, and keep the title size (12) and the room across (16 of padding) they have on main, so no title loses a letter (oc10)`, close.snug && close.n >= 8 && close.rings.length === 0 && close.sizes.join() === "12px" && close.pads.join() === "16", `${close.n} cards, sizes ${close.sizes.join(" | ")}, padding ${close.pads.join(" | ")}, a ring on: ${close.rings.slice(0, 3).join("; ") || "none"}`);
    check(`${look}, phone: his cards there still take the new look (corners of 6, no bar down the left), and Caney's title keeps its 12`, close.radii.join() === "6px" && close.bars === 0 && close.hers.join() === "12px", `corners ${close.radii.join(" ")}, ${close.bars} bars; Caney: ${close.hers.join(" | ")}`);
    const lines = await pp.evaluate(() => OC.timeLines());
    check(`${look}, phone: on its close columns no card shows a time line: his, Caney's, a Suggested block or a Commute (wf20: "20 1")`, lines.snug && lines.shown.length === 0 && lines.his >= 8 && lines.hers >= 1 && lines.dashed >= 1 && lines.commute >= 1, `${lines.his} of his, ${lines.hers} of Caney's, ${lines.dashed} dashed, ${lines.commute} Commute; a time line on: ${lines.shown.slice(0, 3).join("; ") || "none"}`);
    check(`${look}, phone: every card there still shows its title, each of his with a type still shows its icon, and the time is still in the page, only out of sight`, lines.noTitle.length === 0 && lines.noIcon.length === 0 && lines.icons >= 6 && lines.kept, `${lines.icons} icons; no title: ${lines.noTitle.slice(0, 3).join("; ") || "none"}; icon gone: ${lines.noIcon.slice(0, 3).join("; ") || "none"}`);
    const shapes = () => pp.evaluate(() => [...document.querySelectorAll(".col .ev")].map((el) => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return `${el.closest(".day").dataset.day} ${OC.title(el)}: ${Math.round(r.width * 10) / 10} by ${Math.round(r.height * 10) / 10}, corners ${cs.borderTopLeftRadius}, edge ${cs.borderTopWidth} ${cs.borderTopStyle}, padding ${cs.padding}, letters ${OC.css(el.querySelector("b"), "fontSize")}`; }));
    const before = await shapes();
    const spot = await pp.evaluate(() => { const el = OC.reach().find((e) => { const r = e.getBoundingClientRect(); return r.top > 220 && r.top < innerHeight - 260 && r.left >= 0 && r.right <= innerWidth; }), b = el.querySelector("b").getBoundingClientRect(); return { title: OC.title(el), at: [b.left + 6, b.top + 8] }; });
    await pp.touchscreen.tap(spot.at[0], spot.at[1]); await pp.waitForFunction(() => S.ev && document.querySelector(".col .ev.on") && document.querySelector("#pSave"));
    const after = await shapes(), tapped = await pp.evaluate(() => {
      const on = document.querySelector(".col .ev.on"), from = document.querySelector('.sheet input[data-f="start"]'), to = document.querySelector('.sheet input[data-f="end"]'), words = document.querySelector('.sheet output[data-v="start"]'), m = /^(\d+)(?::(\d+))? (am|pm)/.exec(on.querySelector("small .t1").textContent);
      return { open: S.ev.title, on: OC.title(on), cardTime: m ? `${String(+m[1] % 12 + (m[3] === "pm" ? 12 : 0)).padStart(2, "0")}:${m[2] || "00"}` : "", from: from && from.getClientRects().length ? from.value : "", to: to && to.getClientRects().length ? to.value : "", words: words && words.getClientRects().length ? words.textContent.trim() : "", lineShown: on.querySelector("small").getClientRects().length > 0 };
    });
    const changed = before.filter((x, i) => x !== after[i]);
    check(`${look}, phone: a tap on a card's top left corner, where the ring sits on a wider column, opens that event's sheet`, tapped.open === spot.title && tapped.on === spot.title, `tapped "${spot.title}", opened "${tapped.open}"`);
    check(`${look}, phone: the sheet that opens shows the event's full time, start (${tapped.words}) and end (${tapped.to}), the start being the one the card holds out of sight`, !tapped.lineShown && /^\d+:\d\d [AP]M$/.test(tapped.words) && /^\d\d:\d\d$/.test(tapped.from) && /^\d\d:\d\d$/.test(tapped.to) && tapped.from === tapped.cardTime && tapped.to !== tapped.from, `the card holds ${tapped.cardTime}`);
    check(`${look}, phone: the tap changes no card's height or shape (${before.length} cards read before and after)`, before.length >= 20 && before.length === after.length && changed.length === 0, changed.slice(0, 2).join("; "));
    check(`${look}, phone: no page errors`, onPhone.errors.length === 0, onPhone.errors.join(" | "));
    await onPhone.ctx.close();

    /* ---- the phone at 1 day: a column with the room, so the ring shows, and a tap on it opens the sheet ---- */
    const one = await open(phone, "1", saved, { "cal-tz2": "Europe/London" }, [".col .ev:not(.her):not(.ghost)", ".col .ev .z2"]), op = one.page;
    const ringAt = await op.evaluate(([face]) => {
      OC.face(face);
      const el = OC.reach().find((e) => { const r = e.getBoundingClientRect(); return r.top > 220 && r.top < innerHeight - 260; }), b = el.querySelector("b").getBoundingClientRect(), r = OC.ring(el);
      return { title: OC.title(el), width: innerWidth, snug: document.querySelector(".strip").classList.contains("snug"), ring: r.shown && r.w === "13px", at: [b.left + 6, b.top + 8] };
    }, args);
    await op.touchscreen.tap(ringAt.at[0], ringAt.at[1]); await op.waitForFunction(() => S.ev && document.querySelector(".col .ev.on") && document.querySelector("#pSave"));
    const ringTap = await op.evaluate(() => S.ev.title);
    check(`${look}, phone, 1 day (375 wide): the day column has the room, so the ring shows, and a tap on the ring opens that event's sheet`, ringAt.width === 375 && !ringAt.snug && ringAt.ring && ringTap === ringAt.title, `tapped the ring on "${ringAt.title}", opened "${ringTap}"`);
    const lines1 = await op.evaluate(() => OC.timeLines());
    check(`${look}, phone, 1 day: the day column has the room, so every card but the tiny ones keeps its time line`, !lines1.snug && lines1.missing.length === 0 && lines1.shown.length >= 4, `${lines1.shown.length} cards show it; without one: ${lines1.missing.slice(0, 3).join("; ") || "none"}`);
    /* the second time zone's line on a card (only a touch screen shows it, and only where the time line shows: wf20) */
    const zone = await op.evaluate(([face, blueHex]) => {
      OC.face(face);
      const blue = OC.hex(blueHex), out = { n: 0, over: 0, low: [], min: 99, hers: 0, hersBlue: true, blueish: true };
      for (const el of document.querySelectorAll(".col .ev")) {
        const z2 = el.querySelector(".z2"); if (!z2 || !OC.shown(el) || !z2.getClientRects().length) continue;
        const ink = OC.paint(z2, "color");
        if (el.classList.contains("her")) { out.hers++; out.hersBlue = out.hersBlue && OC.same(ink, blue); continue; }
        const cs = getComputedStyle(el), bands = cs.backgroundImage !== "none" ? OC.colours(cs.backgroundImage) : [OC.num(cs.backgroundColor)];
        out.n++; if (el.classList.contains("done") || el.closest(".day.past")) out.over++;
        out.blueish = out.blueish && OC.share(ink, OC.v("--ink"), blue) >= 0.5;
        for (const b of bands) { const r = OC.ratio(ink, b); out.min = Math.min(out.min, r); if (r < 4.5) out.low.push(`${OC.title(el)} ${r}`); }
      }
      return out;
    }, args);
    check(`${look}, phone, 1 day: the second time zone's line on his cards is still mostly blue and reads 4.5 to 1 or better on every card that shows it, the ones that are over too (${zone.min})`, zone.n >= 8 && zone.over >= 1 && zone.blueish && zone.low.length === 0, `${zone.n} cards, ${zone.over} over; low: ${zone.low.slice(0, 3).join("; ") || "none"}`);
    check(`${look}, phone, 1 day: on Caney's card that line is the same plain blue as before`, zone.hers >= 1 && zone.hersBlue, `Caney: ${zone.hers} card(s)`);
    check(`${look}, phone, 1 day: no page errors`, one.errors.length === 0, one.errors.join(" | "));
    await one.ctx.close();

    /* ---- the phone at 7 days: the narrowest columns still read ---- */
    const week = await open(phone, "7", saved, {}, [".col .ev:not(.her):not(.ghost)"]);
    const narrow = await week.page.evaluate(([face]) => {
      OC.face(face);
      const out = { narrow: document.querySelector(".strip").classList.contains("narrow"), n: 0, min: 99, rings: 0, sizes: new Set(), thin: [], icons: 0, lines: 0 };
      for (const el of document.querySelectorAll(".col .ev:not(.her):not(.ghost)")) {
        if (!OC.shown(el)) continue;
        const cs = getComputedStyle(el), b = el.querySelector("b"), t = el.querySelector(".t"), ink = OC.paint(b, "color"), bands = cs.backgroundImage !== "none" ? OC.colours(cs.backgroundImage) : [OC.num(cs.backgroundColor)];
        out.n++; for (const x of bands) out.min = Math.min(out.min, OC.ratio(ink, x));
        if (OC.ring(el).shown) out.rings++;
        out.sizes.add(OC.css(b, "fontSize")); if (el.querySelector("small").getClientRects().length) out.lines++;
        const ei = el.querySelector(".ei"); if (ei && OC.css(ei, "display") !== "none") out.icons++;
        if (t.getBoundingClientRect().width < 20) out.thin.push(`${OC.title(el)} ${Math.round(t.getBoundingClientRect().width)}`);
      }
      out.sizes = [...out.sizes];
      return out;
    }, args);
    check(`${look}, phone, 7 days: on the narrowest columns his cards still read: every title 4.5 to 1 or better (${narrow.min}), in main's small letters (10.5), each with room for its title, no type icon, no ring and no time line`, narrow.narrow && narrow.n >= 15 && narrow.min >= 4.5 && narrow.rings === 0 && narrow.icons === 0 && narrow.lines === 0 && narrow.sizes.join() === "10.5px" && narrow.thin.length === 0, `${narrow.n} cards, sizes ${narrow.sizes.join(" | ")}, too thin: ${narrow.thin.slice(0, 3).join("; ") || "none"}`);
    check(`${look}, phone, 7 days: no page errors`, week.errors.length === 0, week.errors.join(" | "));
    await week.ctx.close();

    /* ---- the picture: 3 days, half size ---- */
    if (SHOTS) {
      const c2 = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 0.5, timezoneId: "America/Toronto" }), p2 = await c2.newPage();
      await p2.clock.setFixedTime(NOW); await p2.addInitScript(helpers);
      await p2.addInitScript(([look]) => { localStorage.setItem("quest-key", "test"); localStorage.setItem("cal-n", "3"); localStorage.setItem("cal-look", look); }, [saved]);
      await p2.goto(URL_); await drawn(p2, WEEK);
      await p2.evaluate(([face]) => OC.face(face), args); await p2.screenshot({ path: path.join(SHOTS, `3-days-${face}.png`) });
      await c2.close();
    }
  }
} catch (e) {
  check("the run finished without an error", false, String(e && e.stack || e).slice(0, 600));
} finally {
  await browser.close(); server.kill();
}
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length} of ${results.length} checks passed`);
process.exit(bad.length ? 1 : 0);
