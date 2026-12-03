// node --test still/test/calendar-now-card.test.mjs
// The Now and Shortcuts tabs in the Settings cards' look (Junyan, 2026-11-29, li10: "I don't want any suggestions and rest of
// day on there. Only the Right now and Then.", then "Actually drop Then as that's not even important to me"; li11 "yes").
// Now is the phone's Deep Work button and one summary card, nothing below it. Shortcuts (computer only) is the same ten
// rows in three cards. Suggestions themselves stay: the dashed blocks on the grid and the event sheet's Accept and Skip.
// This file pins the wording and what is gone; the click-through is still/test/e2e/calendar-now-card.e2e.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const html = fs.readFileSync(fileURLToPath(new URL("../calendar.html", import.meta.url)), "utf8");
const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>"));
const cut = (from, to) => { const a = html.indexOf(from), b = html.indexOf(to, a); assert.ok(a > 0 && b > a, `cannot find ${from} ... ${to}`); return html.slice(a, b); };
const pNow = cut("function pNow()", "/** The computer panel's times changed");
const pKeys = cut("function pKeys()", "/* ---------- suggestions ---------- */");
const sugg = cut("/* ---------- suggestions ---------- */", "/* ---------- a block type's own page");
const phone = css.slice(css.indexOf("@media (max-width:760px){"));

test("Now: the three states keep their words", () => {
  for (const s of ['lbl = "Right now"', '+ " left"', '"in " + cur.title', 'lbl = "Up next"', 'big = "Free"', '"free until " + next.title', 'sub = "Nothing else on the calendar"']) assert.ok(pNow.includes(s), `pNow is missing: ${s}`);
});

test("Now: nothing is drawn below the card (no Then, no Rest of today, no Suggestions list)", () => {
  for (const s of ["Then", "Rest of today", "Suggestions", "rowHTML(", "ghosts()", "data-acc", "data-skip", "data-go", "Accept", "Skip", "Show"]) assert.ok(!pNow.includes(s), `pNow still has: ${s}`);
  assert.match(pNow, /<\/div><\/div>`;\s*\}\s*$/, "the card closes the tab");
});

test("Now: the phone's Deep Work button stays above the card, as it was", () => {
  assert.ok(pNow.includes('return `<button class="btn x-phone" data-page="deep">🎯 Deep Work</button><div class="nowcard'), "the button is the first thing, the card the second");
  assert.match(css, /#pbody \.x-phone\[data-page="deep"\]\{min-height:44px\}/);
});

test("the list's leftovers are gone from the whole page: its buttons, its click branches and its styles", () => {
  for (const s of ["data-acc", "data-skip=", "[data-skip]", "data-go", ".sugg{", "Rest of today", "Suggestions (", ".keys-list", "keys-list"]) assert.ok(!html.includes(s), `still on the page: ${s}`);
  assert.doesNotMatch(html, /\bd\.(acc|skip|go)\b/, "the click branch for the list's Accept, Skip and Show buttons");
  assert.doesNotMatch(css, /(^|[},\s])\.ring[\s{.]/, "the old ring's styles (only the Now card used them)");
});

test("the card: one line each, a long title ends in an ellipsis, and it is one fixed height", () => {
  assert.match(css, /\.nowcard\{[^}]*height:92px/);
  assert.match(css, /\.nw-sub\{[^}]*white-space:nowrap[^}]*overflow:hidden[^}]*text-overflow:ellipsis/);
  assert.match(css, /\.nw-live \.nw-lbl\{color:var\(--accent-ink\)\}/, "the label takes the look's accent when something is on now");
  assert.match(css, /\.nw-live \.nw-arc\{stroke:var\(--mine\)\}/, "the ring takes the one blue every block wears (one colour, story 14), not the accent");
  assert.ok(pNow.includes('${cur ? " nw-live" : ""}'), "live only while one of his own events is on");
});

test("the phone sheet keeps its height on Now, the same rule as Settings, and Settings' own rule is untouched", () => {
  assert.match(phone, /\.panel:has\(\.nowcard\)\{height:78%\}/);
  assert.equal(css.split(".panel:has(.st){height:78%}").length - 1, 1);
});

test("suggestions still work from the event sheet, and Accept or Skip on a phone closes the sheet", () => {
  // The Accept and Skip code and its notes are the suggestions piece's, as it went live (day-hub PR 191, his iPhone look, wf31): this file only pins that the Now tab's change left them alone.
  assert.match(html, /const suggDone = \(\) => \{ if \(sheetOn\(\)\) closeSheet\(\); else panel\("now"\); \};/);
  assert.equal(sugg.split('panel("now")').length - 1, 1, "only suggDone names the Now tab: acceptSugg and skipSugg go through it");
  assert.equal(sugg.split("suggDone();").length - 1, 2, "two uses: Accept (one line for the calendar's own and the server's, since the double-accept guard, 2026-12-02) and Skip (one line for both kinds)");
  for (const s of ['toast("Added to " + calOf(d.suggestion.eventCalId).name)', '"Skipped for today" : "Skipped for that day"', "toast(note, { undo })", 'toast("Added " + done.join(", ")']) assert.ok(sugg.includes(s), `note changed: ${s}`);
  assert.ok(html.includes("const g = S.ev.auto ? findByKey(keyOf(S.ev)) : S.ev;") && html.includes("else acceptSugg(g, { calId: $(\"#pCal\").value, title: $(\"#pTitle\").value.trim() || S.ev.title });"));
  assert.ok(html.includes('else if (t.id === "pSkip") skipSugg(S.ev);'));
  assert.ok(html.includes('id="routineSw"') && html.includes('id="cmSuggSw"'), "the two Settings switches stay");
});

test("Shortcuts: three groups, the same ten rows, in order", () => {
  const titles = [...pKeys.matchAll(/\["(Move|View|Tasks and panel)", \[/g)].map((m) => m[1]);
  assert.deepEqual(titles, ["Move", "View", "Tasks and panel"]);
  const rows = [...pKeys.matchAll(/\["([^"]+)", (?:key\(|`|ARROWS|SWIPE)/g)].map((m) => m[1]);
  assert.deepEqual(rows, ["Swipe left or right", "Back and forward", "Today", "Day", "3 days", "Week", "Month", "New task", "Show or hide this panel", "Close details"]);
  for (const s of ['key("1", "D")', 'key("7", "W")', 'key("T")', 'key("3")', 'key("M")', 'key("N")', 'key("P")', 'key("Esc")', '"one finger, sideways" : "two fingers"', '<kbd>←</kbd><kbd>→</kbd>']) assert.ok(pKeys.includes(s), `pKeys is missing: ${s}`);
  assert.ok(pKeys.includes('<span class="ky-or">or</span>'), '"or" sits between two keys');
  assert.ok(pKeys.includes("stGroup(") && pKeys.includes("st-card") && pKeys.includes("st-row"), "built from the Settings groups, cards and rows, so the rows are the same height");
});

test("the thin line between a card's rows is written below the row rule, so the row's border:0 cannot wipe it (li13)", () => {
  // Junyan, 2026-11-29, li13: "13 yes". Both rules weigh the same, so the later one wins; what the browser draws is checked in
  // still/test/e2e/calendar-settings-cards.e2e.mjs (Settings, Signed in devices, Face ID passkeys and the Shortcuts cards).
  const line = css.indexOf(".st-card>*+*{border-top:1px solid var(--line)}"), row = css.indexOf(".st-row{height:48px");
  assert.ok(row > 0 && line > row, "the line rule comes after .st-row");
  assert.equal(css.split(".st-card>*+*{").length - 1, 1, "written once");
  assert.ok(css.indexOf(".st-card.looks>*+*{border-top:0}") > line, "the Look card (two tiles, no rows) still switches it off, later still");
});

test("the Shortcuts tab is still hidden on a phone and the page's build name moved on", () => {
  assert.match(phone, /\.ptabs \[data-p="keys"\]\{display:none\}/);
  assert.match(html, /const BUILD = "2026-12-03a morning list, synced ticks";/);
});
