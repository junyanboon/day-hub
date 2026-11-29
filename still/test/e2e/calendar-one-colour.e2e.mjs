// One colour (Junyan, 2026-11-28: "Also maybe the number of colours is just too many and a more simple design is better.", "I like the
// monocolour"; 2026-11-29: "18 yes"). Every event of his is the look's own blue; the block type is told by its icon. This reads the
// page as the browser painted it, in each of the five looks (Ink, Studio day, Studio night, Stage Lights, Velvet & Brass):
//   - his cards in the week on screen, of many different types, show exactly 1 colour: one bar colour, one fill while coming, one when over;
//   - Commute is the same blue, in two bands; a dashed block (Suggested) is the same blue;
//   - his titles and times read 4.5 to 1 or better on every card: coming, over, under the pointer, selected, dashed, striped;
//   - the gold key marks (the shift pips, the keys chip) are still gold, and Caney's card is still hollow and grey;
//   - Month dots and chips, the all-day pill, the list rows, the Type buttons, the left rail, the "Right now" ring and the
//     "Open the X page" button are blue; so are the second time zone label and the commute box, and they read 4.5 to 1;
//   - the Deep Work page and the Trips page draw in blue and their titles read;
//   - Settings, "Block types": one line per type, icon and name, no colour square and no colour bars.
// The blues and golds below are written out by hand from each look's palette as it was before the fold (the gold is the orange that
// Studio On-Site had), so the test does not ask the page what its own blue is.
// The clock is pinned: the dev server runs with DEV_TODAY=2026-11-26 and DEV_CANEY=1, the page with page.clock (Thu 10:00 Toronto).
// A look is put on by hand and read in the same step (the page's own 30 s look timer would put Studio back), with transitions off.
// Caney's page colour and grey are written out by hand too, read once from the page as it was before the fold.
// Not part of `node --test`: it needs playwright-core and the test browser (`sh scripts/install-test-browser.sh`).
//   PW_DIR=<folder with node_modules/playwright-core> node still/test/e2e/calendar-one-colour.e2e.mjs
//   SHOTS=<folder> also saves half-size pictures there; LOOK=<face> runs one look (ink, studio-day, studio-night, stage, velvet).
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

/* face (what the page wears), the look saved for it, its name, its blue, its key gold, and Caney's card: the page colour and her grey */
const FACES = [
  ["ink", "ink", "Ink", "#60a5fa", "#fb923c", "#0e1015", "#6e7686"],
  ["studio-day", "studio", "Studio day", "#2563c8", "#a35a0a", "#faf6ef", "#736a5e"],
  ["studio-night", "studio", "Studio night", "#60a5fa", "#fc980c", "#1c1c1c", "#8c8c8c"],
  ["stage", "stage", "Stage", "#3d8bff", "#ff5c3a", "#120d1a", "#8a7d9e"],
  ["velvet", "velvet", "Velvet", "#4f88e0", "#d0603e", "#0b1a17", "#82907f"],
].filter(([f]) => !process.env.LOOK || process.env.LOOK === f);

const server = spawn(process.execPath, [path.join(here, "calendar-dev.mjs"), String(PORT)], { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, DEV_TODAY: "2026-11-26", DEV_CANEY: "1", TZ: "America/Toronto" } });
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
  window.OC = { num, hex, ratio, same, share, rgb, css, paint, v, raw, behind, colours, face, kind, shown, title, card };
  addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "*,*::before,*::after{transition:none!important;animation:none!important}"; document.head.appendChild(s); });
}
/* the week is drawn once one thing from each source is on the page (his cards, a Suggested block, Caney's card, and whatever else is named) and the fonts are in */
const WEEK = [".col .ev:not(.her):not(.ghost)", ".col .ev.ghost", ".col .ev.her"], DESK = [...WEEK, ".pill", ".pip", ".dn .keys", ".second .hours span", "#pbody .nowcard .ring circle", "#pbody .row"];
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
  for (const [face, saved, look, blueHex, goldHex, pageHex, greyHex] of FACES) {
    const { ctx, page, errors } = await open(desktop, "7", saved, { "cal-tz2": "Europe/London" }, DESK);
    const args = [face, blueHex, goldHex, pageHex, greyHex];

    /* ---- the look's variables ---- */
    const vars = await page.evaluate(([face]) => { OC.face(face); return { mine: OC.raw("--mine"), key: OC.raw("--key"), kinds: [...new Set(["deep", "studio", "yoga", "gym", "dance", "cook", "travel", "commute", "pack", "social", "errand", "wind", "rest", "home", "other"].map((k) => OC.raw("--k-" + k)))] }; }, args);
    check(`${look}: all 15 block types resolve to one colour, the look's blue ${blueHex}`, vars.kinds.length === 1 && vars.kinds[0] === blueHex && vars.mine === blueHex, `${vars.kinds.join(" ")}`);

    /* ---- his cards in the week on screen ---- */
    const cards = await page.evaluate(([face, blueHex]) => {
      OC.face(face);
      const blue = OC.hex(blueHex), bg = OC.v("--bg");
      const out = { kinds: new Set(), bars: new Set(), coming: new Set(), over: new Set(), notBlue: [], low: [], n: 0, nOver: 0, minTitle: 99, minTime: 99, commute: [], dashed: [] };
      for (const el of document.querySelectorAll(".col .ev:not(.her)")) {
        if (!OC.shown(el)) continue;
        const cs = getComputedStyle(el), k = OC.kind(el), ghost = el.classList.contains("ghost"), over = el.classList.contains("done") || !!el.closest(".day.past");
        const ink = OC.paint(el.querySelector("b"), "color"), sm = el.querySelector("small"), time = sm && OC.css(sm, "display") !== "none" ? OC.paint(sm, "color") : null;
        const bands = cs.backgroundImage !== "none" ? OC.colours(cs.backgroundImage) : [OC.num(cs.backgroundColor)];
        for (const b of bands) {
          const t = OC.ratio(ink, b), s = time ? OC.ratio(time, b) : 99;
          out.minTitle = Math.min(out.minTitle, t); out.minTime = Math.min(out.minTime, s);
          if (t < 4.5 || s < 4.5) out.low.push(`${OC.title(el)} ${t} ${s}`);
          if (OC.share(b, bg, blue) < 0) out.notBlue.push(`${k} ${OC.title(el)} ${OC.rgb(b)}`);
        }
        if (ghost) { out.dashed.push({ k, style: cs.borderTopStyle, edge: OC.same(OC.num(cs.borderTopColor), blue), fill: OC.share(bands[0], bg, blue) }); continue; }
        out.n++; out.kinds.add(k); if (over) out.nOver++;
        out.bars.add(OC.rgb(OC.colours(cs.boxShadow)[0]));
        if (k === "commute") out.commute.push({ over, bands: [...new Set(bands.map(OC.rgb))].length, shares: [...new Set(bands.map((b) => OC.share(b, bg, blue)))] });
        else (over ? out.over : out.coming).add(OC.rgb(bands[0]));
      }
      for (const key of ["kinds", "bars", "coming", "over"]) out[key] = [...out[key]];
      out.blue = OC.rgb(blue);
      return out;
    }, args);
    check(`${look}: the week on screen holds his cards of many different types`, cards.n >= 20 && cards.kinds.length >= 9 && cards.nOver >= 2, `${cards.n} cards, ${cards.kinds.length} types: ${cards.kinds.join(" ")}`);
    check(`${look}: his cards show exactly 1 colour: one bar colour, the look's blue`, cards.bars.length === 1 && cards.bars[0] === cards.blue, `${cards.bars.length} bar colours: ${cards.bars.join(" | ")}`);
    check(`${look}: one fill on every coming card of his and one on every card that is over, each a share of the blue`, cards.coming.length === 1 && cards.over.length === 1 && cards.notBlue.length === 0, `coming ${cards.coming.length}, over ${cards.over.length}; not blue: ${cards.notBlue.slice(0, 4).join("; ") || "none"}`);
    check(`${look}: Commute is the same blue, drawn in two bands, coming and over`, cards.commute.length >= 3 && cards.commute.every((c) => c.bands === 2 && c.shares.every((s) => s >= 0)), JSON.stringify(cards.commute.slice(0, 3)));
    check(`${look}: a dashed block (Suggested) is dashed in the blue with a pale blue fill`, cards.dashed.length >= 3 && cards.dashed.every((d) => d.style === "dashed" && d.edge && d.fill > 0), `${cards.dashed.length} dashed, types ${[...new Set(cards.dashed.map((d) => d.k))].join(" ")}`);
    check(`${look}: his title reads 4.5 to 1 or better on every card, coming, over, dashed or striped (${cards.minTitle}), and so does his time (${cards.minTime})`, cards.low.length === 0 && cards.minTitle >= 4.5 && cards.minTime >= 4.5, cards.low.slice(0, 3).join("; "));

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
      return { at: [r.left + r.width / 2, r.top + Math.min(r.height / 2, 30)], hovered: el.matches(":hover"), share: OC.share(OC.paint(el, "backgroundColor"), OC.v("--bg"), OC.hex(blueHex)) };
    }, args);
    await page.mouse.move(rest.at[0], rest.at[1]); await page.waitForFunction(() => OC.card("Visit Mom").matches(":hover"));
    const hov = await page.evaluate(([face, blueHex]) => {
      OC.face(face);
      const el = OC.card("Visit Mom"), fill = OC.paint(el, "backgroundColor");
      return { share: OC.share(fill, OC.v("--bg"), OC.hex(blueHex)), title: OC.ratio(OC.paint(el.querySelector("b"), "color"), fill), time: OC.ratio(OC.paint(el.querySelector("small"), "color"), fill) };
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

    /* ---- the side panel, Now: the "Right now" ring and the list rows ---- */
    const now = await page.evaluate(([face, blueHex]) => {
      OC.face(face);
      const blue = OC.hex(blueHex), ring = document.querySelectorAll("#pbody .nowcard .ring circle")[1], rows = [...document.querySelectorAll("#pbody .row:not(.her):not(.plain)")];
      return { lbl: document.querySelector("#pbody .nowcard .lbl").textContent, ring: OC.same(OC.paint(ring, "stroke"), blue), ringRead: OC.css(ring, "stroke"),
        rows: rows.length, kinds: [...new Set(rows.map(OC.kind))], dots: [...new Set(rows.map((r) => OC.rgb(OC.paint(r.querySelector("i"), "backgroundColor"))))], blue: OC.rgb(blue) };
    }, args);
    check(`${look}: the "Right now" ring is blue`, now.lbl === "Right now" && now.ring, now.ringRead);
    check(`${look}: every list row's dot is the blue, whatever its type`, now.rows >= 5 && now.kinds.length >= 4 && now.dots.length === 1 && now.dots[0] === now.blue, `${now.rows} rows, types ${now.kinds.join(" ")}, dots ${now.dots.join(" | ")}`);

    /* ---- the all-day pill ---- */
    const pill = await page.evaluate(([face, blueHex]) => {
      OC.face(face);
      const blue = OC.hex(blueHex), bar = OC.v("--bar"), pills = [...document.querySelectorAll(".pill:not(.more):not(.ghost)")].filter(OC.shown);
      return { n: pills.length, kinds: [...new Set(pills.map(OC.kind))], bar: pills.every((p) => OC.same(OC.colours(OC.css(p, "boxShadow"))[0], blue)), fill: pills.every((p) => OC.share(OC.paint(p, "backgroundColor"), bar, blue) > 0),
        reads: Math.min(...pills.map((p) => OC.ratio(OC.paint(p, "color"), OC.paint(p, "backgroundColor")))) };
    }, args);
    check(`${look}: the all-day pill is blue (bar and fill) and its title reads 4.5 to 1 or better (${pill.reads})`, pill.n >= 1 && pill.bar && pill.fill && pill.reads >= 4.5, `${pill.n} pills, types ${pill.kinds.join(" ")}`);

    /* ---- an event's page in the panel: selected card, the Type buttons, the "Open the X page" button ---- */
    await clickCard(page, /^Work block · /); await has(page, [".col .ev.on", "#pbody [data-typechange]", "#pbody .btn[data-page]"]);
    await clickIn(page, "#pbody [data-typechange]"); await page.waitForSelector('#typeChips .chip[aria-pressed="true"]', { state: "visible" });
    const panel = await page.evaluate(([face, blueHex]) => {
      OC.face(face);
      const blue = OC.hex(blueHex), bar = OC.v("--bar"), on = document.querySelector(".col .ev.on"), chip = document.querySelector('#typeChips .chip[aria-pressed="true"]'), go = document.querySelector("#pbody .btn[data-page]");
      const fill = OC.paint(on, "backgroundColor"), chips = [...document.querySelectorAll("#typeChips .chip")];
      return { on: !!on && OC.colours(OC.css(on, "boxShadow")).slice(0, 2).every((c) => OC.same(c, blue)), title: OC.ratio(OC.paint(on.querySelector("b"), "color"), fill), time: OC.ratio(OC.paint(on.querySelector("small"), "color"), fill),
        chips: chips.length, chipEdge: OC.same(OC.paint(chip, "borderTopColor"), blue), chipFill: OC.share(OC.paint(chip, "backgroundColor"), bar, blue), chipText: chip.textContent, chipReads: OC.ratio(OC.paint(chip, "color"), OC.paint(chip, "backgroundColor")),
        go: go && go.textContent.trim(), goKind: go && OC.kind(go), goEdge: go && OC.same(OC.paint(go, "borderTopColor"), blue), goRead: go && OC.css(go, "borderTopColor") };
    }, args);
    check(`${look}: the selected card keeps the blue (bar and outline) and reads: title ${panel.title}, time ${panel.time}`, panel.on && panel.title >= 4.5 && panel.time >= 4.5);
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
    await page.keyboard.press("m"); await has(page, [".mday .p.ad", ".mday .p.her i", ".mday .p:not(.ad):not(.her) i"]);
    const month = await page.evaluate(([face, blueHex]) => {
      OC.face(face);
      const blue = OC.hex(blueHex), bg = OC.v("--bg"), dots = [...document.querySelectorAll(".mday .p:not(.ad):not(.her)")], ad = [...document.querySelectorAll(".mday .p.ad")], hers = [...document.querySelectorAll(".mday .p.her i")];
      return { dots: dots.length, kinds: [...new Set(dots.map(OC.kind))], dotCols: [...new Set(dots.map((d) => OC.rgb(OC.paint(d.querySelector("i"), "backgroundColor"))))], blue: OC.rgb(blue),
        ad: ad.length, adKinds: [...new Set(ad.map(OC.kind))], adFills: [...new Set(ad.map((a) => OC.rgb(OC.paint(a, "backgroundColor"))))], adBlue: ad.every((a) => OC.share(OC.paint(a, "backgroundColor"), bg, blue) > 0 && OC.same(OC.colours(OC.css(a, "boxShadow"))[0], blue)),
        adReads: Math.min(...ad.map((a) => OC.ratio(OC.paint(a, "color"), OC.paint(a, "backgroundColor")))), hers: hers.length, hersBlue: hers.some((h) => OC.same(OC.paint(h, "backgroundColor"), blue)), hersRead: [...new Set(hers.map((h) => OC.rgb(OC.paint(h, "backgroundColor"))))].join(" | ") };
    }, args);
    check(`${look}: Month: every dot of his is the blue, whatever the type`, month.dots >= 40 && month.kinds.length >= 6 && month.dotCols.length === 1 && month.dotCols[0] === month.blue, `${month.dots} dots, ${month.kinds.length} types, colours ${month.dotCols.join(" | ")}`);
    check(`${look}: Month: an all-day chip is blue (one fill, blue edge) and reads 4.5 to 1 or better (${month.adReads})`, month.ad >= 2 && month.adFills.length === 1 && month.adBlue && month.adReads >= 4.5, `${month.ad} chips, types ${month.adKinds.join(" ")}, fills ${month.adFills.join(" | ")}`);
    check(`${look}: Month: Caney's dot is still grey, not blue`, month.hers >= 2 && !month.hersBlue, `Caney: month dot ${month.hersRead}`);

    /* ---- Settings, Block types ---- */
    await clickIn(page, '.ptabs [data-p="set"]'); await has(page, ['#pbody [data-st="kinds"]']);
    const home = await page.evaluate(() => { const row = document.querySelector('#pbody [data-st="kinds"]'); return { text: row.textContent.trim(), kids: [...row.children].map((c) => c.className).join(" "), bars: document.querySelectorAll("#pbody .st-bars").length }; });
    await clickIn(page, '#pbody [data-st="kinds"]'); await has(page, ["#pbody .st-kind"]);
    const st = await page.evaluate(([face]) => {
      OC.face(face);
      const ks = [...document.querySelectorAll("#pbody .st-kind")];
      return { n: ks.length, squares: document.querySelectorAll("#pbody .st-kind i, #pbody .st-bars").length, oneLine: ks.every((k) => k.getBoundingClientRect().height === 36 && k.scrollWidth <= k.clientWidth + 0.5),
        text: ks.map((k) => k.textContent.trim()), painted: ks.filter((k) => OC.paint(k, "backgroundColor")[3] > 0 || k.children.length > 0).length, inks: [...new Set(ks.map((k) => OC.css(k, "color")))].length,
        reads: Math.min(...ks.map((k) => OC.ratio(OC.paint(k, "color"), OC.behind(k)))) };
    }, args);
    check(`${look}: Settings: the "Block types" row is its name and an arrow, no colour bars`, home.text === "Block types" && home.bars === 0 && home.kids === "st-lb st-chev", `${home.text} [${home.kids}]`);
    check(`${look}: Settings, Block types: 15 types, icon and name on one line each, no colour square, all in one ink that reads (${st.reads})`, st.n === 15 && st.squares === 0 && st.painted === 0 && st.oneLine && st.inks === 1 && st.reads >= 4.5 && st.text[0] === "🎯 Deep Work" && st.text[1] === "🔑 Studio On-Site" && st.text[14] === "Other", st.text.slice(0, 4).join(" | "));
    if (SHOTS && /^studio-/.test(face)) { await page.evaluate(([face]) => OC.face(face), args); await page.screenshot({ path: path.join(SHOTS, `settings-block-types-${face}.png`), scale: "css" }); }

    check(`${look}: no page errors`, errors.length === 0, errors.join(" | "));
    await ctx.close();

    /* ---- the phone: the second time zone's line on a card (only a touch screen shows it) ---- */
    const onPhone = await open(phone, "3", saved, { "cal-tz2": "Europe/London" }, [...WEEK, ".col .ev .z2"]);
    const zone = await onPhone.page.evaluate(([face, blueHex]) => {
      OC.face(face);
      const blue = OC.hex(blueHex), out = { n: 0, over: 0, low: [], min: 99, hers: 0, hersBlue: true, blueish: true };
      for (const el of document.querySelectorAll(".col .ev")) {
        const z2 = el.querySelector(".z2"); if (!z2 || !OC.shown(el) || !z2.getClientRects().length) continue;
        const ink = OC.paint(z2, "color");
        if (el.classList.contains("her")) { out.hers++; out.hersBlue = out.hersBlue && OC.same(ink, blue); continue; }
        const cs = getComputedStyle(el), bands = cs.backgroundImage !== "none" ? OC.colours(cs.backgroundImage) : [OC.num(cs.backgroundColor)];
        out.n++; if (el.classList.contains("done") || el.closest(".day.past")) out.over++;
        out.blueish = out.blueish && OC.share(ink, OC.v("--ev-ink"), blue) >= 0.5;
        for (const b of bands) { const r = OC.ratio(ink, b); out.min = Math.min(out.min, r); if (r < 4.5) out.low.push(`${OC.title(el)} ${r}`); }
      }
      return out;
    }, args);
    check(`${look}, phone: the second time zone's line on his cards is still mostly blue and reads 4.5 to 1 or better on every card that shows it, the ones that are over too (${zone.min})`, zone.n >= 8 && zone.over >= 1 && zone.blueish && zone.low.length === 0, `${zone.n} cards, ${zone.over} over; low: ${zone.low.slice(0, 3).join("; ") || "none"}`);
    check(`${look}, phone: on Caney's card that line is the same plain blue as before`, zone.hers >= 1 && zone.hersBlue, `Caney: ${zone.hers} card(s)`);
    check(`${look}, phone: no page errors`, onPhone.errors.length === 0, onPhone.errors.join(" | "));
    await onPhone.ctx.close();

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
