// node --test still/test/commute-suggestion-panel-v2.test.mjs
// ct10 (Junyan, 2026-12-12: "Yes please implement th emock"): the panel of a suggested Commute, before Accept, is drawn as mock v2: three even way tiles
// with the minutes as the big thing, Leave by and Arrive as big times on a dotted line, flat one-line rows (From, To, Open in Google Maps, the calendar
// with no "Calendar" label), and Skip beside a wide Accept that stays on screen. What the mock leaves out of the picture (the best-way badge, the travel
// bar, Check again, Be there early by, the weather, Heads up, The way there, Organic Maps) sits under a closed "More" row: nothing is removed.
// An accepted Commute block keeps the panel it had. Runs the page's own cmPaint and cmSuggPanel (read out of calendar.html); no test reads the clock.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import "../calendar-core.js";
import "../calendar-commute.js";
const C = globalThis.CalCore, K = globalThis.CalCommute;
const TZ = "America/Toronto";
const html = fs.readFileSync(new URL("../calendar.html", import.meta.url), "utf8");
const grab = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); assert.ok(i >= 0 && j > i, `calendar.html holds ${a}`); return html.slice(i, j); };
const rowSrc = grab("function cmRow(", "/** One chip of Saved places");
const paintSrc = grab("function cmPaint() {", "/* ---------- d31 B");
const esc = (x) => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const cmFmt = (ms) => (Number.isFinite(ms) ? C.hm(C.wall(ms, TZ).min) : "");
const at = (h, m) => C.instant("2026-12-15", h * 60 + m, TZ);
const LEG = { kind: "to", mode: "drive", from: { address: "100 Queen St W, Toronto" }, to: { address: "1585 Dundas St W, Toronto" } };
/* Tue Dec 15 (ct8): the suggested trip to the 7 pm Showcase */
const drive = { id: "auto:cmabc:2026-12-15", calId: "joint", title: "Drive", k: "commute", ghost: true, auto: true, mode: "drive", s: at(18, 40), e: at(19, 0), leg: LEG };
const walk = { ...drive, title: "Commute", mode: "commute", s: at(16, 46), leg: { ...LEG, mode: "commute" } };
const WAYS = { walk: { minutes: 134 }, transit: { minutes: 35 }, drive: { minutes: 20 } };
/** What cmDirParts hands back for a trip with an answer: the old strings, plus the parts the new look draws itself (trip, quiet, early). */
const known = (ev, min) => ({
  leave: '<div class="cmleave">OLD-LEAVE</div>', way: '<div class="cmfold" id="cmWay">THE-WAY-THERE</div>', heads: '<div class="cmfold" id="cmHeads">HEADS-UP</div>', quick: "", ways: WAYS, loading: false,
  trip: { v: { arrive: cmFmt(ev.e), minutes: min, spare: null, late: false, nextTitle: "", nextAt: "", lead: "Arrives when the block ends" }, leave: ev.e - min * 60000, shift: "" },
  quiet: '<div class="cmchecked">Checked 6:10 pm · <button type="button" class="cmlink" data-cm="check">Check again</button></div>',
  early: '<div class="cmearly"><p class="lbl">Be there early by</p></div>',
});
const NONE = { leave: "", way: "", heads: "", quick: "", ways: null, loading: false };

function paint(ev, dp, { home = { address: "100 Queen St W, Toronto" }, loaded = true, foldMore = false, typed = null, onMore = false } = {}) {
  const box = { innerHTML: "", contains: () => false, querySelector: () => null }, calls = [], more = { innerHTML: "", querySelector: (q) => ({ focus: () => calls.push(["focus", q]) }) };
  const CM = { places: [], loaded: loaded ? { [`g|${ev.calId}|${ev.id}`]: true } : {}, rm: false, editFrom: false, edit: null, pick: {} };
  const env = {
    $: (s) => (s === "#cmMore" ? more : s === "#cmBox" ? box : null), S: { ev, tz: TZ }, document: { activeElement: onMore ? { id: "", dataset: { cm: "fold", v: "more" }, closest: (q) => (q === "#cmMore" ? more : null) } : null }, CM, C, CalCommute: K, esc, cmFmt, keyOf: (e) => `g|${e.calId}|${e.id}`,
    CM_FOLD: { key: "", way: false, heads: true, more: foldMore, alerts: {} }, WAYNAME: { commute: "Walk", transit: "Transit", drive: "Drive" },
    cmTarget: () => ({ address: "1585 Dundas St W, Toronto", name: "Lula Lounge" }), cmFrom: () => ({ address: "100 Queen St W, Toronto", name: "Home" }),
    cmHome: () => home, cmKeepTyped: () => typed, cmRestoreTyped: (b, k) => { if (k) calls.push(["typed", k]); }, cmDirInput: () => ({ arrive: { at: ev.e } }),
    cmDirParts: () => dp, cmTripMin: () => null, cmUsable: (w) => !!w && !w.tooFar && Number.isFinite(w.minutes), cmWxBox: () => '<div class="cmwx" id="cmWx">WEATHER</div>', cmWxRun: () => {},
    cmLinksHtml: () => '<a class="btn" href="https://maps.example/g">Open in Google Maps</a><a class="btn" href="om://x">Open in Organic Maps</a>',
    cmEditBox: () => "EDIT", cmNoteRow: () => "NOTE", patchEvent: (...a) => calls.push(a), CSS: { escape: (x) => x },
  };
  const names = Object.keys(env);
  const body = `const cmCanEdit = (ev) => !ev.ghost && true; const cmCanPick = (ev) => ev.ghost || cmCanEdit(ev);\n${rowSrc}\n${paintSrc}\nreturn cmPaint;`;
  new Function(...names, body)(...names.map((n) => env[n]))();
  return { box: box.innerHTML, more: more.innerHTML, calls };
}
const tile = (h, name) => (h.match(new RegExp(`<button[^>]*class="sgway"[^>]*>(?:(?!</button>)[^])*?${name}(?:(?!</button>)[^])*?</button>`)) || [""])[0];
const count = (h, rx) => (h.match(rx) || []).length;

test("ct10 trip known: three even tiles with the minutes, the way picked is the pressed one, and the big Leave by and Arrive times on one line", () => {
  const { box: h, calls } = paint(drive, known(drive, 20));
  assert.equal(count(h, /class="sgway"/g), 3, "three tiles");
  assert.match(tile(h, "Walk"), /aria-pressed="false"/); assert.match(tile(h, "Walk"), /<span class="m">170 min<\/span>/);
  assert.match(tile(h, "Transit"), /aria-pressed="false"/); assert.match(tile(h, "Transit"), /<span class="m">45 min<\/span>/);
  assert.match(tile(h, "Drive"), /aria-pressed="true"/); assert.match(tile(h, "Drive"), /<span class="m">25 min<\/span>/);
  assert.doesNotMatch(h, /data-cm="mode"[^>]*disabled/, "the way can be changed before Accept");
  assert.match(h, /class="sgtrip"/);
  assert.match(h, /Leave by<\/span><div class="big">6:35<small>pm<\/small>/, "the leave time is the big one, am or pm small beside it");
  assert.match(h, /Arrive<\/span><div class="ar">7:00<small>pm<\/small>/);
  assert.match(h, /class="sgmid"><i><\/i><span>🚗 25 min<small class="sgraw">Google: 20 min<\/small><\/span><i><\/i>/, "dot, line, the way and its minutes, line, dot");
  assert.ok(h.indexOf("Going by") < h.indexOf("sgtrip") && h.indexOf("sgtrip") < h.indexOf(">From<"), "tiles, then the trip, then the rows");
  assert.equal(calls.length, 0, "drawing saves nothing");
});
test("ct10 rows: From, To (the name, the address small beside it) and Open in Google Maps are flat one-line rows; From and To cannot be pressed", () => {
  const { box: h } = paint(drive, known(drive, 20));
  assert.match(h, /<div class="sgrow"><span class="k">From<\/span><span class="v">Home/);
  assert.match(h, /<div class="sgrow"><span class="k">To<\/span><span class="v">Lula Lounge<small>1585 Dundas St W, Toronto<\/small><\/span>/);
  assert.match(h, /<a class="sgrow link" href="https:\/\/www\.google\.com\/maps\/dir\/[^"]*travelmode=driving[^"]*" target="_blank" rel="noopener"><span class="v">Open in Google Maps<\/span>/);
  assert.doesNotMatch(h, /data-cm="rowfrom"|data-cm="rowto"/, "a suggestion's From and To are read only");
  assert.doesNotMatch(h, /Add a photo|Photos and notes/, "notes and photos belong to a real block (ct6)");
  assert.doesNotMatch(h, /OLD-LEAVE/, "the old Leave by row is not drawn a second time");
});
test("ct10 nothing is removed: the travel bar, Check again, Be there early by, the weather, Heads up, The way there, the best way and Organic Maps sit under a closed More row", () => {
  const { box, more } = paint(drive, known(drive, 20));
  assert.doesNotMatch(box, /Check again|Be there early by|WEATHER|HEADS-UP|THE-WAY-THERE|Organic Maps|class="cmtb"/, "none of it is in the picture the mock draws");
  assert.match(more, /<button type="button" class="sgrow sgmore" data-cm="fold" data-v="more" aria-expanded="false" aria-controls="sgMoreBody"><span class="v">More<\/span>/);
  assert.match(more, /<div id="sgMoreBody" class="sgmorebody" hidden>/);
  for (const part of [/class="cmtb"[^>]*aria-label="20 min of travel"/, /Check again/, /Be there early by/, /WEATHER/, /HEADS-UP/, /THE-WAY-THERE/, /id="cmLinks">[^]*Open in Organic Maps/, /Drive<\/b> <small class="cmbest">best way<\/small>/])
    assert.match(more, part);
  assert.match(paint(drive, known(drive, 20), { foldMore: true }).more, /aria-expanded="true"[^]*<div id="sgMoreBody" class="sgmorebody">/, "an opened More stays open over a repaint");
});
test("ct10 trip pending: the tiles show no minutes yet, one quiet line says the trip is being looked up, and no times are drawn", () => {
  const { box: h, more } = paint(drive, { ...NONE, loading: true, way: '<div class="meta" role="status">Getting directions…</div>' });
  assert.equal(count(h, /class="sgway"/g), 3);
  assert.doesNotMatch(h, /\d+ min/); assert.equal(count(h, /<span class="m">…<\/span>/g), 3, "each tile waits with a …");
  assert.match(tile(h, "Drive"), /aria-pressed="true"/);
  assert.match(h, /Getting directions…/); assert.doesNotMatch(h, /Leave by|Arrive/);
  assert.match(h, />From</); assert.match(h, />To</); assert.match(h, /Open in Google Maps/);
  assert.doesNotMatch(more, /class="cmtb"|best way/);
});
test("ct10 no way picked (ct8): every tile can be pressed and the one the block is drawn at is the pressed one", () => {
  const { box: h } = paint({ ...walk, mode: undefined }, NONE);
  assert.equal(count(h, /class="sgway"[^>]*aria-pressed="true"/g), 1); assert.match(tile(h, "Walk"), /aria-pressed="true"/);
  assert.doesNotMatch(h, /data-cm="mode"[^>]*disabled/);
  assert.equal(count(h, /<span class="m">–<\/span>/g), 3, "no answer and none coming: a dash, never a made up time");
});
test("ct10 long trip (ct8: 4:46 to 7:00 pm on foot): the tile and the line say 134 min, and the quicker ways are one press away", () => {
  const { box: h } = paint(walk, known(walk, 134));
  assert.match(tile(h, "Walk"), /aria-pressed="true"/); assert.match(tile(h, "Walk"), /<span class="m">170 min<\/span>/);
  assert.match(h, /Leave by<\/span><div class="big">4:10<small>pm<\/small>/); assert.match(h, /<span>🚶 170 min<small class="sgraw">Google: 134 min<\/small><\/span>/);
  assert.match(tile(h, "Drive"), /data-cm="mode" data-v="drive"/); assert.match(tile(h, "Drive"), /25 min/);
});
test("ct10 no route for the way picked: the reason is on screen, not behind More; a way with no minutes shows a dash", () => {
  const dp = { ...NONE, ways: { walk: { tooFar: true, km: 9 }, transit: { minutes: 35 }, drive: { minutes: 20 } }, leave: '<div class="cmleave"><div class="cmchecked">Checked 6:10 pm · Check again</div></div>', way: '<div class="meta" id="cmNoRoute">Too far to walk (9 km).</div>' };
  const { box: h, more } = paint(walk, dp);
  assert.match(h, /Too far to walk \(9 km\)\./); assert.match(tile(h, "Walk"), /<span class="m">–<\/span>/); assert.match(tile(h, "Transit"), /45 min/);
  assert.doesNotMatch(h, /Leave by/); assert.match(more, /Check again/, "Check again stays reachable");
});
test("ct10 a failed lookup keeps Try again on screen", () => {
  const { box: h } = paint(drive, { ...NONE, way: '<div class="meta">Could not get directions.</div><div class="r"><button class="btn" data-cm="check">Try again</button></div>' });
  assert.match(h, /Could not get directions\.[^]*Try again/);
});
test("ct10 while his places load the tiles and one waiting line are drawn; with no Home the Home prompt is still there", () => {
  const w = paint(drive, NONE, { loaded: false });
  assert.equal(count(w.box, /class="sgway"/g), 3); assert.match(w.box, /Looking up your places…/); assert.doesNotMatch(w.box, />From</);
  assert.match(paint(drive, NONE, { home: null }).box, /Add your home address/);
});
test("ct10 an accepted Commute block keeps the panel it had: chips, its own rows, nothing of the new look", () => {
  const real = { ...drive, id: "e9", ghost: false, auto: false, leg: undefined };
  const { box: h, more } = paint(real, known(real, 20));
  assert.match(h, /class="chip k-commute" data-cm="mode"/); assert.match(h, /<span class="lbl">From<\/span>/); assert.match(h, /OLD-LEAVE/); assert.match(h, /Photos and notes/);
  assert.doesNotMatch(h, /sgway|sgrow|sgtrip/); assert.equal(more, "", "no More row on a real block");
});

/* ---------- the panel around the box: title, the calendar row with no label, More, Skip and the wide Accept ---------- */
const cmSuggPanel = (...a) => new Function("esc", "commuteBox", `${grab("function cmSuggPanel(", "/** The lines under the title")}\nreturn cmSuggPanel;`)(esc, () => '<div class="cmbox sg" id="cmBox"></div>')(...a);
const CALS = [{ id: "joint", name: "Joint Plans" }, { id: "junyan", name: "Junyan" }];
test("ct10 the panel: the title, the box, the calendar as a flat row with no Calendar label, More, then Skip beside a wide Accept", () => {
  const h = cmSuggPanel(drive, { title: "Drive", cals: CALS, calId: "joint" });
  assert.match(h, /<input class="tinput" id="pTitle" value="Drive"/, "the title can still be typed over, and Enter accepts");
  assert.match(h, /<select id="pCal" aria-label="Calendar">\s*<option value="joint" selected>Joint Plans<\/option>\s*<option value="junyan" >Junyan<\/option>/);
  assert.doesNotMatch(h.replace(/aria-label="Calendar"/g, ""), /Calendar/, "the word Calendar is not drawn (the mock drops it); screen readers still hear it");
  assert.match(h, /<div class="sgacts"><button class="btn" id="pSkip">Skip<\/button><button class="btn pri" id="pAcc">Accept<\/button><\/div>/);
  const order = ["pTitle", 'id="cmBox"', 'id="pCal"', 'id="cmMore"', "sgacts"].map((x) => h.indexOf(x));
  assert.ok(order.every((x, i) => x >= 0 && (!i || x > order[i - 1])), "title, box, calendar, More, buttons: " + order);
});
test("ct10 both the phone sheet and the computer panel draw a suggested Commute with that panel; other suggestions keep theirs, Calendar label and all", () => {
  const pEvent = grab("function pEvent(ev)", "/* ---------- the phone's event sheet"), pSheet = grab("function pSheet(ev)", "/** The words in the sheet's rows");
  assert.match(pSheet, /if \(cmSugg\(ev\)\) return `<div class="sheet sg2">\$\{cmSuggPanel\(ev, /);
  assert.match(pEvent, /if \(cmSugg\(ev\)\) return `<div class="sg2">[^`]*data-p="now"[^`]*\$\{cmSuggPanel\(ev, /, "the computer keeps its way back to Now");
  assert.match(html, /const cmSugg = \(ev\) => !!ev\.ghost && ev\.k === "commute" && !!ev\.leg/, "only a suggested Commute that has its trip");
  assert.match(pSheet, /\$\{commuteBox\(ev\)\}<div class="rows">\$\{calRow\}<\/div>/, "meals, Domestic and the night blocks keep their sheet");
});
test("ct10 Skip and Accept stay on screen: the row sticks to the bottom of the panel above the phone's home bar, and Accept takes the width", () => {
  const css = html.slice(html.indexOf("/* ct10:"), html.indexOf("/* ct10 end */"));
  assert.match(css, /\.sgacts\{[^}]*position:sticky;[^}]*bottom:0/); assert.match(css, /\.sgacts\{[^}]*env\(safe-area-inset-bottom/);
  assert.match(css, /\.sgacts \.btn\.pri\{[^}]*flex:1/); assert.match(css, /\.sgacts \.btn\{[^}]*min-height:4[4-8]px/);
  assert.match(css, /\.sgway\{[^}]*min-height:6\dpx/, "a tile is a full touch target");
  assert.doesNotMatch(css, /#[0-9a-f]{3,6}\b/i, "colours come from the look variables, so both looks work");
});
test("ct10 More opens and closes like the other folds, and a new block starts with it closed", () => {
  assert.match(html, /const CM_FOLD = \{ key: "", way: false, heads: true, more: false, alerts: \{\} \}/);
  assert.match(grab("function cmFoldReset", "const CM_AUTO_NOTE"), /more: false/);
});

test("a suggestion whose time has passed keeps the 'over' words and no early chips, as a real block does", () => {
  const ok = html.slice(html.indexOf("function cmOkParts("), html.indexOf("out.way = cmFold(\"cmWay\""));
  assert.match(ok, /if \(cmSugg\(ev\)\) \{[^\n]*out\.quiet = over \? cmOver\(over, lead\) : cmChecked\(/, "the quiet line is the over line once the block is over");
  assert.match(ok, /if \(cmSugg\(ev\)\) \{[^\n]*out\.early = over \? "" : cmEarlyChips\(inp\)/, "no Be there early by on a block that is over");
});

test("a repaint of a suggestion keeps what he is typing into the Home box, and keeps him on More if he is on it", () => {
  const typed = { id: "cmHomeIn", v: "100 Que", focus: true, at: 7 };
  const a = paint(drive, { ...NONE, way: "" }, { home: null, typed });
  assert.deepEqual(a.calls.filter((c) => c[0] === "typed"), [["typed", typed]], "the typed home address is put back after the redraw");
  const b = paint(drive, { ...NONE, way: "" }, { onMore: true });
  assert.deepEqual(b.calls.filter((c) => c[0] === "focus"), [["focus", '[data-cm="fold"][data-v="more"]']], "the More row has the focus again");
  assert.deepEqual(paint(drive, { ...NONE, way: "" }).calls, [], "nothing is focused when he was not on it");
});

test("the real keeper of typed text also keeps the Home box (the one a suggestion with no home shows)", () => {
  const src = html.slice(html.indexOf("function cmKeepTyped("), html.indexOf("function cmRestoreTyped("));
  const inp = { id: "cmHomeIn", value: "100 Que", selectionStart: 7 };
  const box = { querySelector: (q) => (q.split(",").map((x) => x.trim()).includes("#cmHomeIn") ? inp : null) };
  const keep = new Function("document", src + "\nreturn cmKeepTyped;")({ activeElement: inp })(box);
  assert.deepEqual({ id: keep.id, v: keep.v, focus: keep.focus, at: keep.at }, { id: "cmHomeIn", v: "100 Que", focus: true, at: 7 });
});
