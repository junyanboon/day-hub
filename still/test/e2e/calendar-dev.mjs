// A local stand-in for still-api's /planner routes, plus the pages, on one port, so the calendar app can be
// opened and clicked through without touching Junyan's real calendars (2026-11-10, calendar shell).
//   node still/test/e2e/calendar-dev.mjs [port]     then open
//   http://localhost:8791/still/calendar.html?api=http://localhost:8791   and pair with the code "test".
// Nothing here is saved: writes answer OK and change the list in memory only.
import http from "node:http";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

/* DEV_ROOT serves another copy of the pages (the trip read check serves main's copy beside this one, 2026-11-18) */
const ROOT = process.env.DEV_ROOT || fileURLToPath(new URL("../../..", import.meta.url));
const PORT = +(process.argv[2] || process.env.PORT || 8791);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json" };
/* DEV_NO_BDAY=1 plays the old server: no Community Birthdays calendar in the list and none of its events (the page goes live before the server part does) */
const NO_BDAY = !!process.env.DEV_NO_BDAY;
/* DEV_NO_WIND=1 leaves out the sample nightly "Wind down" and daily "Morning Yoga" plans, so the calendar's own suggested night blocks show (the night blocks check) */
const NO_WIND = !!process.env.DEV_NO_WIND;
/* DEV_CANEY=1 (the Caney faded-card check, 2026-11-28): Caney's calendar is writable, as the live one is, and today +2 gets her timed "Prep focaccia" beside Junyan's own "Close Scotia account", and yesterday one of hers that is over */
const DEV_CANEY = !!process.env.DEV_CANEY;
const CALS = [
  { id: "joint", name: "Joint Plans", color: "#33c481", writable: true, ok: true },
  { id: "junyan", name: "Junyan", color: "#f6bf26", writable: true, ok: true },
  { id: "staff", name: "Staff Scheduling", color: "#ff8a3d", writable: true, ok: true },
  { id: "caney", name: "Caney", color: "#a98467", writable: DEV_CANEY, ok: true },
  { id: "bday", name: "Community Birthdays", color: "#c77dff", writable: false, displayOnly: true, ok: true },
];
/* DEV_NOW pins the clock the days are counted from (the Commute check sets it, with TZ, so no test reads the real clock). DEV_TODAY=YYYY-MM-DD does the same by date (the birthdays checks). */
const day0 = process.env.DEV_TODAY ? new Date(process.env.DEV_TODAY + "T00:00:00") : new Date(process.env.DEV_NOW || Date.now()); day0.setHours(0, 0, 0, 0);
const at = (d, h, m = 0) => new Date(day0.getTime() + d * 86400000 + (h * 60 + m) * 60000).toISOString();
const ymd = (d) => { const x = new Date(day0.getTime() + d * 86400000); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
let n = 0;
const E = (d, h1, m1, h2, m2, title, calId = "joint", x = {}) => ({ id: "e" + (++n), calId, title, start: at(d, h1, m1), end: at(d, h2, m2), allDay: false, htmlLink: "https://calendar.google.com", ...x });
const A = (d, span, title, calId = "joint") => ({ id: "e" + (++n), calId, title, start: ymd(d), end: ymd(d + span), allDay: true });
let events = [
  E(-1, 10, 30, 11, 30, "Super Veggie"), E(-1, 13, 15, 14, 45, "Zouk Training"), E(-1, 15, 45, 16, 15, "Prep focaccia"),
  E(0, 8, 30, 9, 0, "Cancel BMO card at the branch", "junyan"), E(0, 9, 0, 10, 15, "Work block · 🎯 0/2", "junyan"),
  E(0, 10, 45, 11, 15, "Need FBS · Elena", "staff"), E(0, 11, 30, 12, 10, "Drive"), E(0, 12, 15, 12, 40, "Accounting: month end", "staff"),
  E(0, 12, 30, 15, 0, "Visit Mom"), E(0, 15, 30, 15, 50, "Isha Kriya"), E(0, 16, 15, 16, 40, "Team meeting", "staff"),
  A(1, 1, "Remembrance Day", "bday"), E(1, 8, 30, 9, 30, "901 Bell Internet will expire Nov 24", "staff"), E(1, 10, 0, 11, 30, "Work block"),
  E(1, 13, 15, 14, 45, "Zouk Training"), E(1, 15, 30, 17, 0, "Studio on-site · 527", "joint", { location: "527 Bloor St W, Toronto" }), E(1, 17, 50, 18, 15, "Need FBS · Elena", "staff"),
  E(2, 9, 30, 11, 0, "Work block"), E(2, 12, 0, 12, 30, "Close Scotia account"), E(2, 13, 0, 15, 0, "Packing & Errands"),
  A(3, 3, "Stay at FICTION"), A(3, 1, "Caney away", "caney"), A(3, 1, "Pay rent"), E(3, 10, 30, 17, 0, "Drive"), E(3, 17, 0, 17, 30, "Check-in"),
  E(4, 13, 0, 14, 30, "Zouk WS"), E(4, 14, 30, 16, 0, "Lambada WS"), E(4, 16, 0, 17, 0, "Solo Battle WS"),
  A(5, 1, "Caney's Birthday", "bday"), A(5, 1, "Ada's Birthday", "bday"), E(0, 15, 0, 16, 0, "Cake at the studio", "bday"), E(5, 9, 0, 10, 0, "Need FBS · Elena", "staff"), E(5, 14, 45, 15, 15, "Studio on-site · 527", "staff"), E(5, 12, 0, 13, 0, "Gym · Jack Woods"), E(5, 13, 0, 14, 30, "Lambada WS"), E(5, 16, 0, 17, 0, "Practica"), E(5, 17, 30, 19, 0, "Dinner w/ everyone?"),
  /* Commute blocks (2026-11-24): one with no address anywhere (asks), one whose next event has an address, one with its own */
  E(1, 9, 35, 10, 0, "Transit"), E(1, 15, 0, 15, 25, "Bus to studio"), E(2, 8, 30, 9, 15, "Subway to class", "joint", { location: "1 Yonge St, Toronto" }), E(2, 9, 15, 9, 30, "Commute"),
  E(-2, 12, 0, 13, 0, "Gym · Jack Woods"), E(20, 13, 15, 14, 45, "Zouk Training"), E(-20, 13, 15, 14, 45, "Zouk Training"),
];
for (let d = -30; d <= 45; d++) events.push(E(d, 18, 0, 19, 0, "Dinner", "joint", { recurringEventId: "dinner" }), E(d, 6, 45, 8, 0, "Morning Yoga"), E(d, 21, 45, 22, 30, "Wind down"));
if (DEV_CANEY) events.push(E(2, 15, 30, 16, 30, "Prep focaccia", "caney"), E(-1, 12, 0, 13, 0, "Caney past plan", "caney"), E(9, 15, 0, 16, 0, "Caney errand", "caney"));
/* DEV_CANEY_TODAY=1 (the box-on-today check, 2026-11-29): two of hers on today, one in the hours already gone and one in the hours still to come when the clock reads 12:00 */
if (process.env.DEV_CANEY_TODAY) events.push(E(0, 2, 0, 3, 0, "Her early plan", "caney"), E(0, 20, 0, 21, 0, "Her evening plan", "caney"));
/* DEV_CANEY_ALLDAY=1 (oc2, 2026-11-29): an all-day event of hers on a day with no other all-day pill, so her pill shows by itself (the one on day 3 sits behind "2 more") */
if (process.env.DEV_CANEY_ALLDAY) events.push(A(1, 1, "Caney at her mom's", "caney"));
if (NO_WIND) events = events.filter((x) => x.title !== "Wind down" && x.title !== "Morning Yoga");
/* DEV_MORNING=1 (calendar routines slice 02): his own Morning Routine tomorrow at 8:00 (after the December sunrise, about 7:30) and the day
   after at 6:30 (before it), for the sunrise line and the morning checklist */
if (process.env.DEV_MORNING) events.push(E(1, 8, 0, 8, 45, "Morning Routine"), E(2, 6, 30, 7, 15, "Morning Routine"));
/* DEV_DINNER=1 (calendar routines slice 03, dinner too close to bed): tomorrow's Dinner is his own at 8:30 to 9:30 pm (an hour before the
   suggested 10:30 pm Sleep: warns), the day after at 6:30 to 7:30 pm (exactly 3 hours: no warning), and day 3 a short one at 9 to 9:45 pm (warns, a
   short block). The sample's 6 pm Dinner is taken off those three days. */
if (process.env.DEV_DINNER) {
  const late = new Set([1, 2, 3].map((d) => at(d, 18, 0)));
  events = events.filter((x) => !(x.title === "Dinner" && late.has(x.start)));
  events.push(E(1, 20, 30, 21, 30, "Dinner", "junyan"), E(2, 18, 30, 19, 30, "Dinner", "junyan"), E(3, 21, 0, 21, 45, "Dinner", "junyan"));
}
let sugg = [{ id: "sg_1", status: "open", title: "Pack for FICTION stay", start: at(2, 19), end: at(2, 20), calId: "joint", by: "Desk Hand session", why: "You drive out at 10:30 Friday" }];
/* DEV_ALLDAY_BARS=1 (wf22, 2026-11-29, all-day events over several days draw as one bar): his "Montreal trip" over today and the next
   two days, Caney's "Caney at her sister's" over the last two of those, a one-day "Pay hydro" on today, and a Suggested all-day
   "Hold for recital" over days 6 and 7. Not for use with DEV_CANEY_ALLDAY (day 1 would then need a third row). */
if (process.env.DEV_ALLDAY_BARS) {
  events.push(A(0, 3, "Montreal trip"), A(1, 2, "Caney at her sister's", "caney"), A(0, 1, "Pay hydro"));
  sugg.push({ id: "sg_ad", status: "open", title: "Hold for recital", start: ymd(6), end: ymd(8), allDay: true, calId: "joint", by: "Desk Hand session", why: "The recital weekend is not on the calendar yet" });
}
/* DEV_MONTH=1 (2026-11-29, Month writes only all-day things, wf38): a month that looks like his. Timed things of every shape, none
   of which Month writes: a repeating series (Morning Routine on weekdays, Caney's work), the calendar's own blocks, which Accept saves
   one day at a time with NO series id (Sleep every night, like the sample Dinner's neighbours Morning Yoga and Wind down), a class
   every Tuesday and a bill on the 1st of each month (both series), and one-offs with real-length titles.
   Day 8 is booked from morning to night and day 10 has nothing timed between 6 am and 10 pm (the "how full" line: long, and none).
   "Conference" (days 13 and 14) takes the week's first all-day row, so "Mom visits" (days 14 to 16) sits on the second and days 15
   and 16 keep an empty line above it. Day -3 has six one-day all-day things: four are written, the rest are its "2 more". */
if (process.env.DEV_MONTH) {
  const dow = (d) => new Date(day0.getTime() + d * 86400000).getDay(), dom = (d) => new Date(day0.getTime() + d * 86400000).getDate();
  for (let d = -45; d <= 60; d++) {
    if (d < -30 || d > 45) events.push(E(d, 18, 0, 19, 0, "Dinner", "joint", { recurringEventId: "dinner" }), E(d, 6, 45, 8, 0, "Morning Yoga"), E(d, 21, 45, 22, 30, "Wind down"));
    events.push(E(d, 23, 0, 31, 0, "Sleep", "junyan"));
    if (dow(d) >= 1 && dow(d) <= 5) events.push(E(d, 8, 0, 8, 45, "Morning Routine", "junyan", { recurringEventId: "morning" }), E(d, 9, 0, 17, 0, "Her work", "caney", { recurringEventId: "her-work" }));
    if (dow(d) === 2) events.push(E(d, 19, 30, 21, 0, "Zouk class with Bruno", "joint", { recurringEventId: "zouk-tue" }));
    if (dom(d) === 1) events.push(E(d, 9, 0, 9, 15, "Pay the Visa bill", "junyan", { recurringEventId: "visa" }));
  }
  events.push(E(-27, 10, 0, 11, 0, "Car service: winter tires"), E(-23, 18, 30, 21, 0, "Mom's birthday dinner at Scaramouche"), E(-16, 16, 0, 16, 45, "Haircut"),
    E(-12, 20, 0, 23, 30, "Halloween party at Sam's"), E(-9, 14, 0, 15, 0, "Dentist"), E(-5, 13, 0, 16, 0, "Recital rehearsal at the studio"),
    E(2, 20, 0, 21, 30, "Dinner with Mom and Dad at Pai"), E(6, 15, 0, 16, 0, "Dress fitting", "caney"), E(8, 9, 0, 21, 0, "Toronto Zouk Festival: workshops"),
    E(13, 10, 0, 11, 0, "Accountant: year-end papers"), E(16, 10, 0, 11, 30, "Farmers market with Mom"), E(16, 14, 0, 16, 0, "AGO with Mom"), E(16, 19, 30, 21, 0, "Book club"), E(20, 8, 5, 9, 25, "Flight to Montreal (AC 412)"), A(13, 2, "Conference"), A(14, 3, "Mom visits"), A(23, 1, "Renew car insurance"),
    A(-3, 1, "Renew passport"), A(-3, 1, "Order costumes"), A(-3, 1, "Call the landlord"), A(-3, 1, "Book the hall"), A(-3, 1, "Pay studio insurance"), A(-3, 1, "Mail the cheques"));
  /* day 10 is left empty: nothing timed starts on it, and the Sleep of the night before (it would run to 7 am) is dropped too. This
     also drops what the other sample sets put on that day; only the Month test sets DEV_MONTH. */
  const dayOf = (x) => Math.floor((Date.parse(x.start) - day0.getTime()) / 86400000);
  events = events.filter((x) => x.allDay || dayOf(x) !== (x.title === "Sleep" ? 9 : 10));
}
const tasks = [];
/* Day Quest's state for /quest/state, merged with the page's own quest-merge.js (still-api runs the same file) */
const qmCtx = {}; qmCtx.globalThis = qmCtx;
vm.runInNewContext(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../../quest-merge.js"), "utf8"), qmCtx);
const QM = qmCtx.QuestMerge;
let qstate = {}, qposts = 0, qfail = false;
let places = [];
const commuteNotes = [], commuteFiles = {}, commuteRoutes = [];   // still-api /quest/commute/*, in memory
/* Slice 2: /quest/commute/directions, faked in still-api's answer shape (test/fake-routes.mjs there holds the same sample trip). The
   times come from the arrive-by the page sends, so nothing here reads a clock. GET /__dev/directions?state=ok|no-key|stopped and
   ?next=1 (the next answer is a later check: leave 6 min earlier, one alert new, one cleared, drive now quicker) steer it. */
let dirState = "ok", dirNext = false, dirCalls = [];
const encPoly = (pts) => { let la = 0, lo = 0, o = ""; const e = (v) => { v = v < 0 ? ~(v << 1) : v << 1; let t = ""; while (v >= 32) { t += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } return t + String.fromCharCode(v + 63); }; for (const [a, b] of pts) { const x = Math.round(a * 1e5), y = Math.round(b * 1e5); o += e(x - la) + e(y - lo); la = x; lo = y; } return o; };
function dirAnswer(b, later) {
  const arrive = Date.parse(b.arriveBy), M = 60000, f = (b.from && b.from.lat) ?? 45.52, g = (b.from && b.from.lng) ?? -73.58, t = (b.to && b.to.lat) ?? 45.5364, h = (b.to && b.to.lng) ?? -73.6148;
  const line = encPoly([[f, g], [(f + t) / 2 + 0.004, (g + h) / 2 - 0.004], [t, h]]);
  const tm = later ? 40 : 34, dm = 27, arriveT = arrive - 1 * M, leaveT = arriveT - tm * M;
  const ride = (label, headsign, from, to, stops, dep, min, wait) => ({ kind: "transit", vehicle: "SUBWAY", line: label.slice(-1), label, headsign, stops, from, to, departsAt: dep, arriveAt: dep + min * M, minutes: min, wait });
  const transit = { mode: "transit", minutes: tm, km: 9, leaveAt: leaveT, arriveAt: arriveT, polyline: line, roads: [], trafficMinutes: 0, steps: [
    { kind: "walk", text: "Walk to Dev Station North", minutes: 6, meters: 450 },
    ride("Line 1 Dev Line", "Union", "Dev Station North", "Dev Junction", 5, leaveT + 6 * M, 12, 0),
    ride("Line 2 Test Line", "Kipling", "Dev Junction", "Dev Station East", 2, leaveT + 21 * M, 7, 3),
    { kind: "walk", text: "Walk to Dev Studio", minutes: 4, meters: 300 }] };
  const drive = { mode: "drive", minutes: dm, km: 8.1, leaveAt: null, arriveAt: null, polyline: line, steps: [], trafficMinutes: later ? 0 : 5, roads: [{ road: "Dev Avenue", km: 3.2, minutes: 10 }, { road: "Test Street", km: 2.2, minutes: 7 }, { road: "Sample Road", km: 2.7, minutes: 8 }] };
  const walk = { mode: "walk", tooFar: true, km: 9 };
  const alerts = [{ id: "ttc:t1", kind: "ttc", mode: "transit", title: "Line 1: trains move slower than usual", detail: "Reduced speed zone, Dev Station North to Dev Junction. Trains run every 8 minutes instead of every 4 while crews repair the track near the junction." }, { id: "wx:snow", kind: "weather", mode: "any", title: "Snow from 1 pm, 2°C", detail: "Roads and sidewalks may be slippery." }];
  const alerts2 = [{ id: "ttc:t3", kind: "ttc", mode: "transit", title: "Line 2: delays of about 5 minutes", detail: "" }, { id: "wx:snow", kind: "weather", mode: "any", title: "Snow from 1 pm, 2°C", detail: "Roads and sidewalks may be slippery." }, { id: "road:c1", kind: "closure", mode: "drive", title: "Dev Avenue closed near Test Street", detail: "Watermain repair." },
    { id: "road:c2", kind: "closure", mode: "drive", title: "Test Street is closed between Dev Avenue and Sample Road", detail: "Until Nov 27. Water main repair with a full closure; expect detours around the block." },
    { id: "road:c3", kind: "closure", mode: "drive", title: "Elsewhere Road is closed between North Gate and South Gate", detail: "Until Dec 2. Bridge work with a full closure and long detours around the area." }];
  return { state: "ok", checkedAt: new Date(process.env.DEV_NOW || Date.now()).getTime() + (later ? 3 * 60000 : 0), ways: { walk, transit, drive }, errors: {}, alerts: later ? alerts2 : alerts, sourcesDown: b.fresh && later ? ["roads"] : [], cached: {} };
}
let routesDown = false;   // GET /__dev/routes?down=1 makes the route calls fail, to check the browser-copy fallback
const uploads = [];   // reservation files the trip page sent (the e2e reads the request log, this keeps the server honest)
let placesMode = "ok"; const placesCalls = [], placeCalls = [];
const GPLACES = [
  { id: "gp-smh", name: "St. Michael's Hospital", sub: "Bond Street, Toronto, ON", address: "30 Bond St, Toronto, ON M5B 1W8", lat: 43.6533, lng: -79.3772 },
  { id: "gp-slm", name: "St. Lawrence Market", sub: "93 Front St E, Toronto, ON", address: "93 Front St E, Toronto, ON M5E 1C3", lat: 43.6487, lng: -79.3715 },
  { id: "gp-sta", name: "St. Andrew Station", sub: "King St W, Toronto, ON", address: "King St W & University Ave, Toronto, ON", lat: 43.6477, lng: -79.3848 },
  { id: "gp-stj", name: "St. James Cathedral", sub: "106 King St E, Toronto, ON", address: "106 King St E, Toronto, ON M5C 1G6", lat: 43.6502, lng: -79.3732 },
  { id: "gp-stp", name: "St. Patrick Station", sub: "Dundas St W, Toronto, ON", address: "Dundas St W & University Ave, Toronto, ON", lat: 43.6546, lng: -79.3886 },
  { id: "gp-stx", name: "St. Extra Place", sub: "Sixth row, Toronto, ON", address: "6 Extra St, Toronto, ON", lat: 43.7, lng: -79.4 },
];
const FOUND = { "schwartz's deli": { lat: 45.5163, lng: -73.5776 }, "jean-talon market": { lat: 45.5364, lng: -73.6148 } };

/* The list (2026-11-28): still-api's GET and POST /planner/list, in memory, to the route contract in the project list
   spec (fleet/wayfinder/mini-apps/project-list/SPEC.md, The store). It starts empty; the two goals are plain test
   names. The server makes every id; a bad id, an empty title or name, an unknown goal or project, or a bad day is a 400
   and nothing changes. GET /__dev/list?mode=ok|down|slow|junk|hang sets how it answers (down: 503; slow: 1.5 s late;
   junk: a 200 that is a web page, not the list; hang: a write is taken but never answered),
   ?reset=1 empties it, and the reply holds the list and every change it was sent (calls).
   2026-11-30, the project manager's first piece: a project also holds now, nowAt, serves and pieces, written by
   project.now { id, now?, pieces? } (the line clips to 300, a piece title to 120, at most 30 pieces, a state that is
   not todo, doing, built or done is a 400; nowAt is stamped only when the line or the pieces changed).
   DEV_LIST_SEED=<file> starts the list from a JSON file ({ goals?, projects, tasks }) kept outside the repo, for a
   look on a phone; ?reset=1 goes back to that file's list. DEV_NOW also pins the time a change is stamped with. */
let LGOALS = [{ id: "g1", name: "Goal one", sentence: "First test goal." }, { id: "g2", name: "Goal two", sentence: "Second test goal." }];
const lstSeed = () => {
  let x = {}; try { if (process.env.DEV_LIST_SEED) x = JSON.parse(fs.readFileSync(process.env.DEV_LIST_SEED, "utf8")); } catch (e) { console.error("list seed not read: " + e.message); }
  if (Array.isArray(x.goals) && x.goals.length) LGOALS = x.goals;
  return { projects: Array.isArray(x.projects) ? x.projects : [], tasks: Array.isArray(x.tasks) ? x.tasks : [] };
};
let lst = lstSeed(), lstMode = "ok", lstN = 0; const lstCalls = [];
const lstRead = () => ({ goals: LGOALS, projects: lst.projects, tasks: lst.tasks, at: new Date().toISOString() });
const PSTATES = ["todo", "doing", "built", "done"];
function lstOp(b) {
  const now = new Date(process.env.DEV_NOW || Date.now()).toISOString(), txt = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
  const last = (a) => a.reduce((m, x) => Math.max(m, x.order), 0) + 1;
  const dayOk = (d) => d === "" || (/^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + "T00:00:00Z")));
  const projOk = (id) => id === "" || lst.projects.some((p) => p.id === id), goalOk = (id) => id === "" || LGOALS.some((g) => g.id === id);
  const has = (k) => Object.prototype.hasOwnProperty.call(b, k);
  if (b.op === "task.add") {
    const t = { id: "t" + (++lstN), title: txt(b.title, 200), note: txt(b.note, 600), project: b.project || "", due: b.due || "", order: last(lst.tasks), done: null, added: now, by: txt(b.by, 40) || "junyan", link: txt(b.link, 600) };
    if (!t.title) return "a task needs a title"; if (!projOk(t.project)) return "no such project"; if (!dayOk(t.due)) return "bad day";
    lst.tasks.push(t); return "";
  }
  if (b.op === "task.set" || b.op === "task.del") {
    const t = lst.tasks.find((x) => x.id === b.id); if (!t) return "no such task";
    if (b.op === "task.del") { lst.tasks = lst.tasks.filter((x) => x !== t); return ""; }
    if (has("title") && !txt(b.title, 200)) return "a task needs a title"; if (has("project") && !projOk(b.project || "")) return "no such project"; if (has("due") && !dayOk(b.due || "")) return "bad day";
    if (has("title")) t.title = txt(b.title, 200); if (has("note")) t.note = txt(b.note, 600); if (has("project")) t.project = b.project || ""; if (has("due")) t.due = b.due || "";
    if (has("order")) t.order = +b.order || 0; if (has("done")) t.done = b.done ? t.done || now : null;
    return "";
  }
  if (b.op === "project.add") {
    const p = { id: "p" + (++lstN), name: txt(b.name, 200), what: txt(b.what, 600), why: txt(b.why, 600), goal: b.goal || "", order: last(lst.projects), closed: null, added: now,
      parked: null, pickup: txt(b.pickup, 300), where: txt(b.where, 300), purpose: txt(b.purpose, 6000), now: "", nowAt: null, serves: txt(b.serves, 300), pieces: [] };
    if (!p.name) return "a project needs a name"; if (!goalOk(p.goal)) return "no such goal";
    lst.projects.push(p); return "";
  }
  if (b.op === "project.set" || b.op === "project.del") {
    const p = lst.projects.find((x) => x.id === b.id); if (!p) return "no such project";
    if (b.op === "project.del") { lst.projects = lst.projects.filter((x) => x !== p); for (const t of lst.tasks) if (t.project === p.id) t.project = ""; return ""; }
    if (has("name") && !txt(b.name, 200)) return "a project needs a name"; if (has("goal") && !goalOk(b.goal || "")) return "no such goal";
    if (has("name")) p.name = txt(b.name, 200); if (has("what")) p.what = txt(b.what, 600); if (has("why")) p.why = txt(b.why, 600); if (has("goal")) p.goal = b.goal || "";
    if (has("order")) p.order = +b.order || 0; if (has("closed")) p.closed = b.closed ? p.closed || now : null;
    if (has("parked")) p.parked = b.parked ? p.parked || now : null;   // 2026-11-29: parked, pick up, lives in, purpose
    if (has("pickup")) p.pickup = txt(b.pickup, 300); if (has("where")) p.where = txt(b.where, 300); if (has("purpose")) p.purpose = txt(b.purpose, 6000);
    if (has("serves")) p.serves = txt(b.serves, 300);
    return "";
  }
  if (b.op === "project.now") {
    const p = lst.projects.find((x) => x.id === b.id); if (!p) return "no such project";
    const line = has("now") ? txt(b.now, 300) : p.now || "";
    let pieces = p.pieces || [];
    if (has("pieces")) {
      if (!Array.isArray(b.pieces) || b.pieces.some((x) => !x || !PSTATES.includes(x.state))) return "a piece is todo, doing, built or done";
      pieces = b.pieces.map((x) => ({ title: txt(x.title, 120), state: x.state })).filter((x) => x.title).slice(0, 30);
    }
    if (line !== (p.now || "") || JSON.stringify(pieces) !== JSON.stringify(p.pieces || [])) p.nowAt = now;
    p.now = line; p.pieces = pieces;
    return "";
  }
  return "unknown op";
}

const send = (res, code, body) => { res.writeHead(code, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*" }); res.end(JSON.stringify(body)); };
const readBody = (req) => new Promise((ok) => { let s = ""; req.on("data", (c) => s += c); req.on("end", () => { try { ok(JSON.parse(s || "{}")); } catch { ok({}); } }); });
http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  if (req.method === "OPTIONS") return send(res, 200, {});
  /* still-api's trip list as Day Quest's Trips view and the calendar's Trips page read it (fixed dates, no Notion) */
  if (u.pathname === "/quest/trips") {
    if (req.headers["x-quest-key"] !== "test") return send(res, 401, { error: "wrong pairing code (the dev server's code is: test)" });
    return send(res, 200, { trips: [
      { name: "2026 Montreal Birthday", start: "2026-11-12", end: "2026-11-17", need: 3, booked: 7, bookings: 43 },
      { name: "2027 🇧🇷 Brazil Carnaval", start: "2027-01-02", end: "2027-02-07", booked: 13, bookings: 14 },
      { name: "2025 Egypt", start: "2025-03-01", end: "2025-03-09", bookings: 6 },
    ] });
  }
  /* one trip and its saved places (slice 04, the trip map): still-api's /quest/trips/one and /quest/places, in memory.
     Montreal Birthday has one Notion card of its own, the stay, at an address that is not a saved place (a plain dot).
     Slice 05 (read a trip) gave the stay Day Quest's ticks and a note, a Notion page and Booked through, and added one
     plan with no date (a Maybe) and one after the trip (Outside the trip dates).
     A new place is "found" only for the names in FOUND, as the server's lookup would; anything else has no pin. */
  /* a reservation file dropped on a plan's card (2026-11-18): still-api's POST /quest/trips/file, faked. The server
     names it Ref.<Confirmation #>_<name>_confirmation.<ext> and adds it to the card's Files & media. */
  if (u.pathname === "/quest/trips/file" && req.method === "POST") {
    if (req.headers["x-quest-key"] !== "test") return send(res, 401, { error: "wrong pairing code (the dev server's code is: test)" });
    const b = await readBody(req);
    if (!/^data:(application\/pdf|image\/[a-z]+);base64,./.test(b.data || "")) return send(res, 400, { error: "send a PDF or an image" });
    const nm = `Ref._Montreal stay_confirmation.${/pdf/.test(b.data.slice(0, 30)) ? "pdf" : "png"}`;
    uploads.push({ id: b.id, filename: b.filename });
    return send(res, 200, { ok: true, name: nm, item: { id: b.id, files: [{ name: nm, url: "https://files.example/" + encodeURIComponent(nm) }] } });
  }
  /* photo notes of Commute blocks (slice 1): still-api's /quest/commute/photo and /quest/commute/photos, faked */
  if (u.pathname === "/__dev/list") { if (u.searchParams.get("mode")) lstMode = u.searchParams.get("mode"); if (u.searchParams.get("reset")) { lst = lstSeed(); lstCalls.length = 0; lstMode = "ok"; } return send(res, 200, { mode: lstMode, list: lstRead(), calls: lstCalls }); }
  if (u.pathname === "/__dev/routes") { routesDown = u.searchParams.get("down") === "1"; return send(res, 200, { routesDown }); }
  if (u.pathname === "/__dev/directions") { if (u.searchParams.get("state")) dirState = u.searchParams.get("state"); if (u.searchParams.get("next")) dirNext = true; if (u.searchParams.get("reset")) { dirNext = false; dirCalls = []; dirState = "ok"; } return send(res, 200, { dirState, dirNext, calls: dirCalls }); }
  if (u.pathname === "/quest/commute/directions") {
    if (req.headers["x-quest-key"] !== "test") return send(res, 401, { error: "wrong pairing code (the dev server's code is: test)" });
    const b = await readBody(req); dirCalls.push({ fresh: b.fresh === true, arriveBy: b.arriveBy, from: b.from && b.from.address, to: b.to && b.to.address });
    if (dirState === "no-key") return send(res, 200, { state: "no-key", message: "Directions need the Google key" });
    if (dirState === "stopped") return send(res, 200, { state: "stopped", message: "Directions are off for the rest of this month. They come back on the 1st." });
    const later = dirNext && b.fresh === true, a = dirAnswer(b, later);
    if (dirState === "quiet") { a.alerts = []; a.sourcesDown = []; }   // GET /__dev/directions?state=quiet: a trip with no alerts at all
    if (dirState === "noroute") { a.ways = {}; a.errors = { walk: "Google found no route.", transit: "Google found no route.", drive: "Google found no route." }; }   // ?state=noroute: Google finds no route for any way
    return send(res, 200, a);
  }
  /* d25: /quest/commute/places and /quest/commute/place, faked in the contract's shape (the real routes are in still-api, deployed
     separately). GET /__dev/places?mode=ok|no-key|stopped|error|404 sets the answer; ?reset=1 clears the call log. A q holding "slow"
     answers 900 ms late, to prove a late answer for changed text is ignored. */
  if (u.pathname === "/__dev/places") { if (u.searchParams.get("mode")) placesMode = u.searchParams.get("mode"); if (u.searchParams.get("reset")) { placesCalls.length = 0; placeCalls.length = 0; placesMode = "ok"; } return send(res, 200, { placesMode, placesCalls, placeCalls }); }
  if (u.pathname === "/quest/commute/places" || u.pathname === "/quest/commute/place") {
    if (req.headers["x-quest-key"] !== "test") return send(res, 401, { error: "wrong pairing code (the dev server's code is: test)" });
    const b = await readBody(req), one = u.pathname.endsWith("/place");
    (one ? placeCalls : placesCalls).push(b);
    if (placesMode === "404") return send(res, 404, { error: "not found" });
    if (placesMode !== "ok") return send(res, 200, { state: placesMode, message: "dev: " + placesMode });
    if (one) { const pl = GPLACES.find((x) => x.id === b.id); return send(res, 200, pl ? { state: "ok", place: pl } : { state: "error", message: "no such place" }); }
    const q = String(b.q || "").toLowerCase();
    if (q.length < 3) return send(res, 200, { state: "ok", suggestions: [] });
    const hits = q.includes("slow") ? [{ id: "gp-slow", name: "Slow answer", sub: "Late, Toronto" }] : GPLACES.filter((x) => x.name.toLowerCase().includes(q) || q.includes("st")).map(({ id, name, sub }) => ({ id, name, sub })).slice(0, 5);
    if (q.includes("slow")) await new Promise((r) => setTimeout(r, 900));
    return send(res, 200, { state: "ok", suggestions: hits });
  }
  if (u.pathname.startsWith("/quest/commute/")) {
    if (req.headers["x-quest-key"] !== "test") return send(res, 401, { error: "wrong pairing code (the dev server's code is: test)" });
    /* d9: a block's typed To and changed From, kept by block key (still-api /quest/commute/route), faked the way the server does it */
    if (u.pathname === "/quest/commute/route") {
      if (routesDown) return send(res, 503, { error: "dev: the server is down" });
      if (req.method === "GET") return send(res, 200, { route: commuteRoutes.find((x) => x.block === u.searchParams.get("block")) || null });
      const b = await readBody(req);
      const cur = commuteRoutes.find((x) => x.block === b.block) || { block: b.block, to: null, from: null };
      for (const side of ["to", "from"]) if (b[side] !== undefined && !(b.onlyIfEmpty && cur[side])) cur[side] = b[side];
      if (!commuteRoutes.includes(cur)) commuteRoutes.push(cur);
      return send(res, 200, { ok: true, route: cur.to || cur.from ? cur : null });
    }
    if (u.pathname === "/quest/commute/photos") {
      const pl = u.searchParams.get("place"), bl = u.searchParams.get("block");
      return send(res, 200, { notes: commuteNotes.filter((x) => (pl ? x.place === pl && x.withPlace : x.block === bl)).sort((a, b) => (b.date + b.at).localeCompare(a.date + a.at)) });
    }
    if (u.pathname === "/quest/commute/photo" && req.method === "GET") { const id = u.searchParams.get("id"); return commuteFiles[id] ? send(res, 200, { data: commuteFiles[id] }) : send(res, 404, { error: "no such photo" }); }
    const b = await readBody(req);
    if (!b.note && !b.data) return send(res, 400, { error: "send a note or a photo" });
    const note = { id: "cp-" + (++n), place: b.place || "", placeName: b.placeName || "", block: b.block || "", date: b.date || "", note: b.note || "", withPlace: !!b.withPlace && !!b.place, hasFile: !!b.data, at: String(n).padStart(6, "0") };
    if (b.data) commuteFiles[note.id] = b.data;
    commuteNotes.push(note); return send(res, 200, { ok: true, note });
  }
  if (u.pathname === "/quest/trips/one" || u.pathname === "/quest/places") {
    if (req.headers["x-quest-key"] !== "test") return send(res, 401, { error: "wrong pairing code (the dev server's code is: test)" });
    const name = u.searchParams.get("name") || u.searchParams.get("trip") || "";
    if (u.pathname === "/quest/trips/one") {
      const mtl = /montreal birthday/i.test(name) && !/🇨🇦/u.test(name);
      return send(res, 200, { name, places: places.filter((p) => p.trip === name),
        extras: mtl ? { "notion-stay": { check: { 0: true, 3: true }, notes: "Late check-in is fine, call the desk" } } : {}, items: mtl ? [
        { id: "notion-stay", db: "planner", icon: "🏨", name: "Montreal stay", start: "2026-11-13T17:00:00-05:00", end: "2026-11-17T10:30:00-05:00", status: "Prepaid", tags: "Hotel",
          url: "https://www.notion.so/montreal-stay", fields: { Address: { type: "rich_text", value: "1255 Rue Jeanne-Mance, Montréal" }, "Booked Through": { type: "select", value: "Airbnb" } }, files: [], trips: [name] },
        { id: "notion-poutine", db: "planner", icon: "🍟", name: "Poutine crawl", start: "", status: "Idea", fields: {}, files: [], trips: [name] },
        { id: "notion-brunch", db: "planner", icon: "🥞", name: "Goodbye brunch", start: "2026-11-18T11:00:00-05:00", end: "2026-11-18T12:30:00-05:00", status: "Planned", fields: {}, files: [], trips: [name] }] : [] });
    }
    if (req.method === "GET") return send(res, 200, { places: name ? places.filter((p) => p.trip === name) : places });
    const b = await readBody(req);
    if (b.op === "del") { const k = places.length; places = places.filter((p) => p.id !== b.id); return send(res, 200, { ok: true, removed: k - places.length }); }
    if (!b.place || !String(b.place.name || "").trim()) return send(res, 400, { error: "a place needs a name" });
    const f = FOUND[String(b.place.name).toLowerCase().replace(/’/g, "'")];
    const pl = { category: "place", notes: "", savedBy: "Junyan", lat: null, lng: null, ...b.place, id: b.place.id || "pl" + (++n), ...(b.place.lat == null && f ? f : {}) };
    const i = places.findIndex((p) => p.id === pl.id); if (i >= 0) places[i] = pl; else places.push(pl);
    return send(res, 200, { ok: true, place: pl });
  }
  /* Day Quest's synced state (still-api GET and POST /quest/state), in memory and merged the server's way (quest-merge.js, the same file), for
     the Wind Down block's deathbed answer (calendar routines slice 01). GET /__dev/state peeks; ?reset=1 empties it; ?fail=1 makes every save
     answer 500 until ?fail=0; POST /__dev/state seeds it. */
  if (u.pathname === "/__dev/state") {
    if (req.method === "POST") { qstate = await readBody(req); return send(res, 200, { ok: true }); }
    if (u.searchParams.get("reset")) { qstate = {}; qposts = 0; qfail = false; }
    if (u.searchParams.get("fail")) qfail = u.searchParams.get("fail") === "1";
    return send(res, 200, { state: qstate, posts: qposts, fail: qfail });
  }
  if (u.pathname === "/quest/state") {
    if (req.headers["x-quest-key"] !== "test") return send(res, 401, { error: "wrong pairing code (the dev server's code is: test)" });
    if (req.method === "GET") return send(res, 200, qstate);
    const b = await readBody(req); qposts++;
    if (qfail) return send(res, 500, { error: "the state store is down" });
    if (typeof b.ts !== "number" || typeof b.xp !== "number") return send(res, 400, { error: "need {ts, xp, ...}" });
    const merged = QM.mergeQuest(qstate, b);
    if (!QM.same(merged, b)) merged.ts = Math.max(+qstate.ts || 0, b.ts) + 1;
    qstate = merged;
    return send(res, 200, { ok: true, state: qstate });
  }
  if (u.pathname.startsWith("/planner/")) {
    if (req.headers["x-quest-key"] !== "test") return send(res, 401, { error: "wrong pairing code (the dev server's code is: test)" });
    const b = req.method === "GET" || req.method === "DELETE" ? {} : await readBody(req);
    if (u.pathname === "/planner/list") {
      if (lstMode === "down") return send(res, 503, { error: "the list is not here" });
      if (lstMode === "slow") await new Promise((ok) => setTimeout(ok, 1500));
      if (lstMode === "junk") { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); return res.end("<!doctype html><title>Sign in</title><p>Not the list.</p>"); }
      if (req.method === "GET") return send(res, 200, lstRead());
      if (req.method !== "POST") return send(res, 405, { error: "GET or POST" });
      lstCalls.push(b); const bad = lstOp(b);
      if (lstMode === "hang") return;
      return bad ? send(res, 400, { error: bad }) : send(res, 200, { ok: true, list: lstRead() });
    }
    if (u.pathname === "/planner/calendars") return send(res, 200, { calendars: NO_BDAY ? CALS.filter((c) => c.id !== "bday") : CALS });
    if (u.pathname === "/planner/events") { const f = Date.parse(u.searchParams.get("from")), t = Date.parse(u.searchParams.get("to")); return send(res, 200, { events: events.filter((e) => !(NO_BDAY && e.calId === "bday")).filter((e) => { const s = Date.parse(e.start), x = Date.parse(e.end); return x > f && s < t; }).map((e) => (e.calId === "bday" ? { ...e, displayOnly: true } : e)) }); }
    /* still-api refuses every write to Community Birthdays (displayOnly), whatever Google says */
    if (u.pathname === "/planner/event" && req.method !== "GET" && (b.calId === "bday" || b.toCalId === "bday" || u.searchParams.get("calId") === "bday")) return send(res, 403, { error: "Community Birthdays is read-only here (display only)" });
    if (u.pathname === "/planner/suggestions" && req.method === "GET") return send(res, 200, { suggestions: sugg });
    if (u.pathname === "/planner/suggestions/accept") { const g = sugg.find((x) => x.id === b.id); sugg = sugg.filter((x) => x !== g); events.push({ id: "e" + (++n), calId: b.calId || g.calId, title: b.title || g.title, start: g.start, end: g.end, allDay: false }); return send(res, 200, { suggestion: { eventCalId: b.calId || g.calId } }); }
    if (u.pathname === "/planner/suggestions/skip") { sugg = sugg.filter((x) => x.id !== b.id); return send(res, 200, { ok: true }); }
    if (u.pathname === "/planner/tasks" && req.method === "POST") { tasks.push(b.title); console.log("task:", b.title); return send(res, 200, { task: { id: "t" + tasks.length, title: b.title } }); }
    if (u.pathname === "/planner/event" && req.method === "POST") { const ev = { id: "e" + (++n), allDay: false, ...b }; events.push(ev); return send(res, 200, { event: ev }); }
    if (u.pathname === "/planner/event" && req.method === "PATCH") { const ev = events.find((x) => x.id === b.id); if (!ev) return send(res, 404, { error: "no such event" }); const { toCalId, id, calId, scope, seriesId, originalStart, ...f } = b; Object.assign(ev, f, toCalId ? { calId: toCalId } : {}); return send(res, 200, { event: ev }); }
    if (u.pathname === "/planner/event" && req.method === "DELETE") { events = events.filter((x) => x.id !== u.searchParams.get("id")); return send(res, 200, { ok: true }); }
    return send(res, 404, { error: "not in the dev server" });
  }
  const file = path.join(ROOT, decodeURIComponent(u.pathname));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end("not found"); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store", "Referrer-Policy": "same-origin" });   // the live site sends this header (still-api src/site.mjs): a tile request then carries no Referer unless the tile layer asks for one
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`calendar dev server on http://localhost:${PORT}/still/calendar.html?api=http://localhost:${PORT}  (pairing code: test)`));
