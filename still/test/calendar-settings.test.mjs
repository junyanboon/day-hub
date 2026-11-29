// node --test still/test/calendar-settings.test.mjs
// The Settings tab as grouped cards (Junyan, 2026-11-28, li7: layout A, "a short page: Block types, Face ID, Devices and
// Change password each open their own screen"; li8: no Shortcuts tab on a phone). He picked it from a clickable mock-up
// after "the design is really all ove rthe place". This file pins the wording, word for word; the click-through, the
// one-line rows and the no-height-change measure are in still/test/e2e/calendar-settings-cards.e2e.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const html = fs.readFileSync(fileURLToPath(new URL("../calendar.html", import.meta.url)), "utf8");
const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>"));
const script = html.slice(html.indexOf("<script>", html.indexOf("</style>")));
const settings = script.slice(script.indexOf("/* settings:start */"), script.indexOf("/* settings:end */"));
const has = (s) => assert.ok(settings.includes(s), `Settings is missing: ${s}`);
const gone = (s) => assert.ok(!html.includes(s), `still on the page: ${s}`);

test("the Settings code sits between its two markers", () => {
  assert.ok(script.includes("/* settings:start */") && script.includes("/* settings:end */"));
  assert.ok(settings.includes("function pSet()"));
});

test("group titles: Look, Suggestions, Calendar, Sign-in", () => {
  for (const t of ['"Look"', '"Suggestions"', '"Calendar"', '"Sign-in"']) has(t);
  for (const old of [">Time zones<", ">Studio shifts</p>", ">Daily blocks</p>"]) gone(old);
});

test("row labels, word for word", () => {
  for (const l of ["Daily blocks", "Bedtime", "Commute blocks", "Studio shifts in a slim rail", "Main time zone", "Second time zone",
    "Face ID", "Devices", "Change password", "Sign out", "Lock everything", "Sign out other devices", "Add Face ID passkey"]) has(`"${l}"`);
  has("&#8249; Settings");
  has('"Face ID passkeys"'); has('"Signed in devices"');
});

/* Junyan, 2026-11-29, 12:19 pm, oc1: "we can just remove the block types altogether". With one colour a type has nothing left to show
   there. The types themselves, their icons, the Type buttons on an event and what is saved all stay. */
test("oc1: Settings has no Block types row and no screen behind it; the types, their icons and the Type buttons stay", () => {
  gone("Block types"); gone("Guessed from the title. Change one on its event and it sticks."); gone("st-kind"); gone('"kinds"');
  assert.match(script, /const scr = SIGNIN && S\.setScr \? S\.setScr : "home";/, "only the sign-in screens are left to open");
  assert.ok(script.includes('C.KINDS.map(([k, n]) => `<button class="chip k-${k}" data-kind="${k}"'), "the Type buttons on an event");
  assert.ok(script.includes("KICON[e.k]"), "a card's type icon");
});

test("the help lines", () => {
  has("This device only. Studio goes dark after sunset.");
  gone("Tap one to try it on the whole calendar.");
  gone("Suggest Domestic, meals (Super Veggie, Nutty Pudding, Dinner), Wind Down, Sleep and Morning Routine");
  gone("Suggest a Commute block before plans away from home");
  gone("Show in a slim rail, not as full blocks");
});

test("unchanged wording stays: the lists, the password screen, the copies with no sign-in", () => {
  for (const s of ["None yet. Add one to sign in with Face ID.", "This browser cannot use passkeys.", "Loading…", "Could not load the passkeys: ", "Could not load the devices: ",
    "Current password", "New password (12 or more characters)", "Save new password", "This signs out every other device.", " (this one)",
    '"This device"', "Change pairing code"]) has(s);
  for (const t of ["Face ID passkey added", "Passkey removed", "This device already has a passkey here.", "Signed out 1 device", "Password changed. Other devices are signed out.", "Locked. Every device is signed out."]) assert.ok(script.includes(t), t);
});

test("a device row reads \"password, now\": the word \"used\" is dropped there", () => {
  assert.ok(!/password"\}, used /.test(settings) && !settings.includes('"password"}, used'));
  assert.match(settings, /x\.how === "passkey" \? "Face ID" : "password"\}, \$\{ago\(x\.seen\)\}/);
});

test("the passkey remove confirm is a card with Remove and Cancel, same text; no browser pop-up", () => {
  has("Remove this passkey? You can still sign in with your password.");
  assert.doesNotMatch(script, /(?<![\w.])confirm\(/, "the browser's own confirm box is gone");
  assert.match(settings, /"Remove", "Cancel"/);
});

test("the Lock everything confirm: the approved text with Lock everything and Cancel, and one call to /auth/lock-all", () => {
  has("Sign out every device, this one too, and remove every Face ID passkey. You will need your user ID and password to get back in.");
  assert.match(settings, /"Lock everything", "Cancel"/);
  assert.equal(script.split('send("/auth/lock-all", "POST", {})').length - 1, 1);
});

test("the same saves as before: each control keeps its id and its stored key", () => {
  for (const id of ["routineSw", "bedSel", "cmSuggSw", "railSw", "tz1", "tz2"]) has(`id="${id}"`);
  for (const [id, key] of [["railSw", "cal-rail"], ["routineSw", "cal-routine"], ["bedSel", "cal-bedtime"], ["cmSuggSw", "cal-commute-suggest"], ["tz1", "cal-tz"], ["tz2", "cal-tz2"]])
    assert.match(script, new RegExp(`t\\.id === "${id}"\\) \\{[^}]*store\\.set\\("${key}"`), `${id} saves ${key}`);
  for (const path of ["/auth/sessions/end", "/auth/passkey/remove", "/auth/passkey/list", "/auth/sessions", "/auth/logout", "/auth/password"]) assert.ok(script.includes(`"${path}"`), path);
});

test("the switches are real tick boxes drawn as switches, and the password boxes keep their autofill names", () => {
  assert.match(settings, /type="checkbox" role="switch"/);
  for (const a of ['autocomplete="current-password"', 'autocomplete="new-password"', 'autocomplete="username"']) has(a);
});

test("li8: the Shortcuts tab is hidden where the panel is the phone's bottom sheet (760 wide or less), and only there", () => {
  const phone = css.slice(css.indexOf("@media (max-width:760px){"));
  assert.match(phone, /\.ptabs \[data-p="keys"\]\{display:none\}/);
  assert.equal(css.split('.ptabs [data-p="keys"]{display:none}').length - 1, 1, "one rule, in the phone block");
  assert.ok(css.indexOf('.ptabs [data-p="keys"]{display:none}') > css.indexOf("@media (max-width:760px){"));
  assert.match(html, /<button data-p="keys">Shortcuts<\/button>/, "the tab itself stays for the computer");
});

test("every row is one fixed height and never wraps", () => {
  assert.match(css, /\.st-row\{[^}]*height:48px[^}]*white-space:nowrap/);
  assert.match(css, /\.st-row select\{[^}]*font-size:16px/, "a pick is 16px so the iPhone never zooms");
});
