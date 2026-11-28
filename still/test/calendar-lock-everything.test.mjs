// node --test still/test/calendar-lock-everything.test.mjs
// Lock everything (Junyan, 2026-11-28, li3, li4, li5): one button in Settings > Signed in devices, after a normal sign-in.
// Wording is exactly what he was shown; no other new wording. The click-through is still/test/e2e/calendar-lock-everything.e2e.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const html = fs.readFileSync(fileURLToPath(new URL("../calendar.html", import.meta.url)), "utf8");
const devices = html.slice(html.indexOf("function devicesHTML()"), html.indexOf("const ago = "));

test("Signed in devices has a Lock everything button beside Sign out other devices", () => {
  assert.match(devices, /id="soAll">Sign out other devices<\/button><button class="btn" id="lkBtn">Lock everything<\/button>/);
});

test("the confirm says exactly what Junyan approved, with Lock everything and Cancel", () => {
  assert.ok(devices.includes("Sign out every device, this one too, and remove every Face ID passkey. You will need your user ID and password to get back in."));
  assert.match(devices, /id="lkGo">Lock everything<\/button>/);
  assert.match(devices, /id="lkNo">Cancel<\/button>/);
});

test("after it runs the sign-in screen shows Locked. Every device is signed out.", () => {
  assert.ok(html.includes("Locked. Every device is signed out."));
  assert.match(html, /send\("\/auth\/lock-all", "POST", \{\}\)/);
});

test("the Welcome back line no longer claims 12 hours away", () => {
  assert.ok(!html.includes("You have been away 12 hours."));
  assert.ok(html.includes(">Sign in again to see your calendar.</p>") || html.includes("? \"Sign in again to see your calendar.\""));
});
