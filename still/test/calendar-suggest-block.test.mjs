// node --test still/test/calendar-suggest-block.test.mjs
// Calendar suggestions slice 01 (Junyan, 2026-11-28: "I need to accept it or cancel it"; "I don't want a suggestions section at all
// suggestions only show up on the calendar itself"; "9 yes": Cancel removes the suggestion for that day).
// These read the page's source for the words he approved and for what left. What the page does with them (the panel, the
// sheet at 375 wide, Cancel, Undo, Accept) is checked in a test browser: still/test/e2e/calendar-suggest-block.e2e.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../calendar.html", import.meta.url), "utf8");

test("the Suggestions list is gone: no heading with a count, no cards, no Accept, Skip and Show buttons of its own", () => {
  assert.doesNotMatch(html, /Suggestions \(/, "the heading with its count");
  assert.doesNotMatch(html, /class="sugg"/, "the cards");
  assert.doesNotMatch(html, /^\.sugg\{/m, "the cards' style");
  assert.doesNotMatch(html, /data-(acc|skip|go)\b/, "the list's own buttons, and their click handling");
});

test("the suggestion's two buttons read Cancel then Accept, in the panel and in the phone sheet", () => {
  const pair = html.match(/<button class="btn" id="pSkip">Cancel<\/button><span class="spacer"><\/span><button class="btn pri" id="pAcc">Accept<\/button>/g) || [];
  assert.equal(pair.length, 2, "once in the computer panel, once in the phone sheet");
  assert.doesNotMatch(html, />Skip<\/button>/);
});

test("the notes are the approved ones: Cancelled for today / that day with Undo, and Added to <calendar>", () => {
  assert.match(html, /"Cancelled for today"/);
  assert.match(html, /"Cancelled for that day"/);
  assert.match(html, /"Undo"/);
  assert.doesNotMatch(html, /Skipped/, "the old notes");
  assert.doesNotMatch(html, /"Accepted, on "/, "a server suggestion says Added to <calendar> like the others");
});

test("BUILD names this copy", () => {
  assert.match(html, /const BUILD = "2026-11-29a accept or cancel";/);
});
