// node --test still/test/commute-suggestion-panel.test.mjs
// ct6 (Junyan, 2026-12-11: "I want to automatically see the commute information before I press accept"): a dashed Commute suggestion opens the same box as an
// accepted block, with no press: Going by (the way picked is highlighted), From, To, the trip time, the map link; Skip and Accept stay. The way can be changed
// before Accept and the suggestion is drawn again at that way's trip time. ct10 (2026-12-12) redrew this panel as mock v2 (tiles and flat rows: the look itself is
// checked in commute-suggestion-panel-v2.test.mjs); what ct6 asked for still holds here. Runs the page's own cmPaint and cmRow (read out of calendar.html); no test reads the clock.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import "../calendar-core.js";
import "../calendar-commute.js";
const C = globalThis.CalCore, K = globalThis.CalCommute;
const TZ = "America/Toronto";
const html = fs.readFileSync(new URL("../calendar.html", import.meta.url), "utf8");
const grab = (a, b) => html.slice(html.indexOf(a), html.indexOf(b, html.indexOf(a)));
const rowSrc = grab("function cmRow(", "/** One chip of Saved places");
const paintSrc = grab("function cmPaint() {", "/* ---------- d31 B");
const esc = (x) => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ghost = { id: "auto:cmabc:2026-12-11", calId: "own", title: "Drive", k: "commute", ghost: true, mode: "drive", s: Date.parse("2026-12-11T21:52:00Z"), e: Date.parse("2026-12-11T22:00:00Z"),
  leg: { kind: "to", mode: "drive", from: { address: "100 Queen St W, Toronto" }, to: { address: "250 Davisville Ave, Toronto" } } };

function paint(ev, { dir = null } = {}) {
  const box = { innerHTML: "", contains: () => false }, more = { innerHTML: "" }, calls = [];
  const CM = { places: [], loaded: { [`g|${ev.calId}|${ev.id}`]: true }, rm: false, editFrom: false, edit: null, pick: {} };
  const dp = dir || { leave: "", quiet: "", early: "", trip: { v: { arrive: "5 pm", minutes: 8, spare: null, late: false, lead: "" }, leave: ev.s, shift: "" }, ways: { walk: { minutes: 110 }, transit: { minutes: 31 }, drive: { minutes: 8 } }, heads: "", quick: "", way: "" };
  const env = {
    $: (s) => (s === "#cmMore" ? more : box), S: { ev, tz: TZ }, CM_FOLD: { more: false }, WAYNAME: { commute: "Walk", transit: "Transit", drive: "Drive" }, cmFmt: (ms) => C.hm(C.wall(ms, TZ).min), document: { activeElement: null }, CM, C, CalCommute: K, esc, keyOf: (e) => `g|${e.calId}|${e.id}`,
    cmTarget: () => ({ address: "250 Davisville Ave, Toronto", name: "GoodLife Fitness Toronto Mount Pleasant and Davisville" }),
    cmFrom: () => ({ address: "100 Queen St W, Toronto", name: "Home" }),
    cmHome: () => ({ address: "100 Queen St W, Toronto" }), cmKeepTyped: () => null, cmRestoreTyped: () => {}, cmDirInput: () => ({ arrive: { at: ev.e } }),
    cmDirParts: () => dp, cmTripMin: () => null, cmUsable: (w) => !!w && Number.isFinite(w.minutes), cmWxBox: () => "", cmWxRun: () => {}, cmLinksHtml: () => '<a href="#">Open in Google Maps</a>',
    cmEditBox: () => "EDIT", cmNoteRow: () => "NOTE", patchEvent: (...a) => calls.push(a), CSS: { escape: (x) => x },
  };
  const names = Object.keys(env);
  const body = `const cmCanEdit = (ev) => !ev.ghost && true; const cmCanPick = (ev) => ev.ghost || cmCanEdit(ev);\n${rowSrc}\n${paintSrc}\nreturn cmPaint;`;
  new Function(...names, body)(...names.map((n) => env[n]))();
  return { html: box.innerHTML, calls };
}

test("ct6: the suggestion's panel shows Going by, From, To, the trip time, Leave by and the map link before Accept, with the picked way highlighted", () => {
  const { html: h, calls } = paint(ghost);
  assert.match(h, /Going by/);
  assert.match(h, /data-v="drive" aria-pressed="true"/, "the way picked is the highlighted one");
  assert.match(h, /data-v="commute" aria-pressed="false"/); assert.match(h, /data-v="transit" aria-pressed="false"/);
  assert.match(h, /<span class="k">From<\/span>[^]*Home/); assert.match(h, /<span class="k">To<\/span>[^]*250 Davisville Ave/);
  assert.match(h, /GoodLife Fitness Toronto Mount Pleasant and Davisville/);
  assert.match(h, /Leave by/); assert.match(h, /Arrive/); assert.match(h, /8 min/);
  assert.match(h, /Open in Google Maps/);
  assert.doesNotMatch(h, /Add a photo|Photos and notes/, "notes and photos belong to a real block");
  assert.doesNotMatch(h, /data-cm="rowfrom"|data-cm="rowto"/, "a suggestion's From and To are read only");
  assert.equal(calls.length, 0, "drawing saves nothing");
});
test("ct6: the Going by chips of a suggestion are not disabled (the way can be changed before Accept)", () => {
  const { html: h } = paint(ghost);
  assert.doesNotMatch(h, /data-cm="mode"[^>]*disabled/);
});
test("ct6: the page opens the box for a suggestion, asks its trip, and a way pick re-draws the suggestion at that way's trip time (never patchEvent)", () => {
  assert.match(html, /function commuteBox\(ev\) \{[^}]*\(!ev\.ghost \|\| ev\.leg\)/);
  assert.equal((html.match(/commuteBox\(ev\)/g) || []).length >= 3, true, "computer panel, phone suggestion and phone sheet");
  const panel = html.slice(html.indexOf("function cmSuggPanel("), html.indexOf("/** The lines under the title"));
  assert.ok(panel.indexOf("${commuteBox(ev)}") > 0 && panel.indexOf("${commuteBox(ev)}") < panel.indexOf('id="pSkip"'), "the suggestion's panel carries the box above Skip and Accept");
  assert.match(html, /if \(ev\.ghost\) \{ CM\.loaded\[key\] = true; cmPaint\(\); return void \(await cmDirections\(ev\)\); \}/);
  assert.match(html, /\(d\.cm === "mode" \|\| d\.cm === "switch"\) && ev\.ghost\) \{[^]*?CM\.pick\[m\[1\]\] = d\.v; render\(\)/);
  assert.match(html, /pick: cmPickOf \}\)/, "the suggestion is sized from the picked way");
});
test("ct6: a picked way sizes the suggestion from that way's trip time; Accept keeps the way and the length", () => {
  const home = { address: "100 Queen St W, Toronto", lat: 43.65, lng: -79.38 };
  const ev = { id: "x", calId: "own", title: "Street Dance", s: C.instant("2026-12-11", 17 * 60, TZ), e: C.instant("2026-12-11", 18 * 60, TZ), allDay: false, k: "other", location: "250 Davisville Ave, Toronto" };
  const places = [{ id: "l", category: "commute-for", list: "loc:250 davisville ave, toronto", address: "250 Davisville Ave, Toronto", name: "x", lat: 43.6985, lng: -79.3873 }];
  const mins = { commute: 110, transit: 31, drive: 8 };
  const run = (pick) => K.commuteSuggestions({ day: "2026-12-11", events: [ev], remembered: places, home, tz: TZ, now: C.instant("2026-12-11", 16 * 60, TZ), tripMin: (leg) => mins[leg.mode], pick }).find((x) => x.why === "To Street Dance");
  const d = run(null); assert.equal(d.mode, "drive"); assert.equal(d.e - d.s, 10 * 60000);
  const t = run((key) => "transit"); assert.equal(t.mode, "transit"); assert.equal(t.e - t.s, 40 * 60000); assert.equal(t.e, ev.s);
  const w = run(() => "commute"); assert.equal(w.e - w.s, 140 * 60000);
});
