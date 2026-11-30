// node --test still/test/calendar-place.test.mjs
// Suggestions slice 02, "Suggestions never overlap" (Junyan, 2026-11-28: "shrink them down so they can fit no overlap" (e5); e10: 15 minutes
// smallest, hidden below; e12 B: Commute, the night blocks and meals keep their size, Domestic gives way; e13 B: "the purpose is just to help
// it doesn't force"). C.placeSuggestions is pure: his real blocks and the suggestions in, each suggestion's shown time (or hidden) out.
// Fixed instants only: no test reads the real clock.
import test from "node:test";
import assert from "node:assert/strict";
import "../calendar-core.js";
const C = globalThis.CalCore;
const TO = "America/Toronto", FRI = "2026-11-27", SAT = "2026-11-28";
const at = (day, h, m = 0) => C.instant(day, h * 60 + m, TO);
const hm = (ms) => { const w = C.wall(ms, TO), h = Math.floor(w.min / 60), m = w.min % 60; return `${w.day.slice(8)} ${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };
const real = (title, day, h1, m1, h2, m2) => ({ title, s: at(day, h1, m1), e: at(day, h2, m2) });
// a suggestion as autoGhosts makes it: id, kind (commute, wind, yoga, cook, home), wanted s and e
const sg = (id, kind, day, h1, m1, h2, m2) => ({ id, kind, title: id, s: at(day, h1, m1), e: at(day, h2, m2) });
const place = (r, s) => Object.fromEntries(C.placeSuggestions(r, s).map((o) => [o.id, o]));
const shown = (o) => (o.hidden ? "hidden" : `${hm(o.s)} to ${hm(o.e)}`);

test("his late morning: Morning Routine and Super Veggie stay whole, Domestic has no room and is hidden", () => {
  const p = place([], [
    sg("Morning Routine", "yoga", FRI, 8, 45, 9, 45),
    sg("Domestic", "home", FRI, 9, 0, 10, 0),
    sg("Super Veggie", "cook", FRI, 9, 45, 10, 45),
  ]);
  assert.equal(shown(p["Morning Routine"]), "27 8:45 am to 27 9:45 am");
  assert.equal(shown(p["Super Veggie"]), "27 9:45 am to 27 10:45 am");
  assert.equal(shown(p.Domestic), "hidden");
});

test("a real block moved onto Nutty Pudding leaves it 15 minutes, then hides it", () => {
  const pud = [sg("Nutty Pudding", "cook", FRI, 12, 30, 13, 0)];
  assert.equal(shown(place([], pud)["Nutty Pudding"]), "27 12:30 pm to 27 1:00 pm");
  assert.equal(shown(place([real("RBC", FRI, 12, 45, 13, 15)], pud)["Nutty Pudding"]), "27 12:30 pm to 27 12:45 pm", "15 minutes left: drawn short");
  assert.equal(shown(place([real("RBC", FRI, 12, 40, 13, 10)], pud)["Nutty Pudding"]), "hidden", "10 minutes left: hidden");
  assert.equal(shown(place([real("RBC", FRI, 12, 15, 12, 45)], pud)["Nutty Pudding"]), "27 12:45 pm to 27 1:00 pm", "the free end piece, never moved later than 1 pm");
});

test("accepting one refits the rest: the accepted block is now his own and the others give way to it", () => {
  const all = [sg("Domestic", "home", FRI, 12, 0, 13, 0), sg("Nutty Pudding", "cook", FRI, 12, 30, 13, 0)];
  let p = place([], all);
  assert.equal(shown(p.Domestic), "27 12:00 pm to 27 12:30 pm", "the meal keeps its size, Domestic is shortened");
  // he accepts Domestic as shown (12 to 12:30): it is a real block now, and the pudding is no longer a suggestion beside it
  p = place([real("Domestic", FRI, 12, 0, 12, 30)], [all[1]]);
  assert.equal(shown(p["Nutty Pudding"]), "27 12:30 pm to 27 1:00 pm");
  // he accepts Nutty Pudding moved to 12:15 instead: Domestic, still a suggestion, refits round it
  p = place([real("Nutty Pudding", FRI, 12, 15, 12, 45)], [all[0]]);
  assert.equal(shown(p.Domestic), "27 12:00 pm to 27 12:15 pm", "the earliest piece of 15 minutes or more (12:45 to 1 is later)");
});

test("who keeps their size: Commute, then the night blocks, then meals, then Domestic; a tie goes to the earlier wanted start", () => {
  const p = place([], [
    sg("Domestic", "home", FRI, 17, 0, 18, 0),
    sg("Dinner", "cook", FRI, 17, 30, 18, 30),
    sg("Wind Down", "wind", FRI, 18, 15, 19, 0),
    sg("Commute", "commute", FRI, 18, 45, 19, 15),
  ]);
  assert.equal(shown(p.Commute), "27 6:45 pm to 27 7:15 pm");
  assert.equal(shown(p["Wind Down"]), "27 6:15 pm to 27 6:45 pm");
  assert.equal(shown(p.Dinner), "27 5:30 pm to 27 6:15 pm");
  assert.equal(shown(p.Domestic), "27 5:00 pm to 27 5:30 pm");
  const tie = place([], [sg("B", "cook", FRI, 12, 30, 13, 30), sg("A", "cook", FRI, 12, 0, 13, 0)]);
  assert.equal(shown(tie.A), "27 12:00 pm to 27 1:00 pm", "the earlier wanted start keeps its size");
  assert.equal(shown(tie.B), "27 1:00 pm to 27 1:30 pm");
});

test("by clock time across midnight: tonight's Sleep and the next day's Morning Routine meet the next day's suggestions", () => {
  const p = place([real("Late call", FRI, 23, 30, 24, 30)], [
    sg("Sleep", "wind", FRI, 23, 0, 31, 0),
    sg("Morning Routine", "yoga", SAT, 7, 0, 8, 0),
    sg("Domestic", "home", SAT, 7, 30, 8, 30),
  ]);
  assert.equal(shown(p.Sleep), "27 11:00 pm to 27 11:30 pm", "the earliest free piece: before the call");
  assert.equal(shown(p["Morning Routine"]), "28 7:00 am to 28 8:00 am");
  assert.equal(shown(p.Domestic), "28 8:00 am to 28 8:30 am");
});

test("the server's suggestions keep their time like a real block: the calendar's own ones fit round them", () => {
  const server = { id: "sg_abc", title: "Call the bank", s: at(FRI, 12, 30), e: at(FRI, 12, 45) };
  const p = place([server], [sg("Nutty Pudding", "cook", FRI, 12, 30, 13, 0)]);
  assert.equal(shown(p["Nutty Pudding"]), "27 12:45 pm to 27 1:00 pm");
});

test("no result starts before or ends after its wanted time, none grows, and none shares a minute with a fixed block or another", () => {
  const kinds = ["commute", "wind", "yoga", "cook", "home"];
  let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let round = 0; round < 300; round++) {
    const fixed = Array.from({ length: rnd(5) }, (_, i) => { const s = 360 + rnd(64) * 15; return { title: "r" + i, s: at(FRI, 0, s), e: at(FRI, 0, s + 15 + rnd(8) * 15) }; });
    const sugg = Array.from({ length: 1 + rnd(8) }, (_, i) => { const s = 360 + rnd(64) * 15; return { id: "g" + i, kind: kinds[rnd(5)], s: at(FRI, 0, s), e: at(FRI, 0, s + 15 + rnd(8) * 15) }; });
    const out = C.placeSuggestions(fixed, sugg);
    assert.equal(out.length, sugg.length);
    const kept = out.filter((o) => !o.hidden);
    for (const [i, o] of out.entries()) {
      assert.equal(o.wantS, sugg[i].s); assert.equal(o.wantE, sugg[i].e);
      if (o.hidden) continue;
      assert.ok(o.s >= o.wantS && o.e <= o.wantE && o.e - o.s >= 15 * 60000, `${o.id} ${hm(o.s)}-${hm(o.e)} within ${hm(o.wantS)}-${hm(o.wantE)}`);
      for (const x of [...fixed, ...kept.filter((k) => k !== o)]) assert.ok(o.e <= x.s || o.s >= x.e, `${o.id} overlaps ${x.id || x.title}`);
    }
  }
});

test("placeSuggestions has no clock of its own (now is passed in) and leaves its input alone", () => {
  assert.equal(C.placeSuggestions.length, 3, "placeSuggestions(fixed, sugg, now)");
  const g = sg("Dinner", "cook", FRI, 18, 0, 19, 0), copy = { ...g };
  C.placeSuggestions([real("Call", FRI, 18, 0, 18, 30)], [g], at(FRI, 18, 40));
  assert.deepEqual(g, copy);
  assert.equal(shown(place([], [g])["Dinner"]), "27 6:00 pm to 27 7:00 pm", "no now: nothing has passed");
});

/* ---- slice 03, "A suggestion is gone once its start passes" (Junyan, 2026-11-28: "yes if it passes it will just disappear", e6; d70 and d68
   reversed). After the fitting, a suggestion whose shown start is before now is not drawn, but it keeps its room, so the clock moving on never
   makes another one appear, grow or shift (story 9). ---- */
const placeAt = (now, r, s) => Object.fromEntries(C.placeSuggestions(r, s, now).map((o) => [o.id, o]));
const lateMorning = () => [
  sg("Morning Routine", "yoga", FRI, 8, 45, 9, 45),
  sg("Domestic", "home", FRI, 9, 0, 10, 0),
  sg("Super Veggie", "cook", FRI, 9, 45, 10, 45),
];

test("at 9:01 am the 8:45 Morning Routine and the 9:00 Domestic are gone and the 9:45 Super Veggie stays", () => {
  const p = placeAt(at(FRI, 9, 1), [], lateMorning());
  assert.equal(shown(p["Morning Routine"]), "hidden");
  assert.equal(shown(p.Domestic), "hidden");
  assert.equal(shown(p["Super Veggie"]), "27 9:45 am to 27 10:45 am");
  // a Domestic that was drawn at 9:00 (a free morning) goes at 9:01 too: it no longer stays to be accepted late (d70 reversed)
  const free = placeAt(at(FRI, 9, 1), [], [sg("Domestic", "home", FRI, 9, 0, 10, 0)]);
  assert.equal(shown(free.Domestic), "hidden");
  assert.equal(free.Domestic.passed, true, "gone because its start passed, not for want of room");
  assert.equal(shown(placeAt(at(FRI, 8, 59), [], [sg("Domestic", "home", FRI, 9, 0, 10, 0)]).Domestic), "27 9:00 am to 27 10:00 am", "a minute before: still drawn");
});

test("at 4:01 pm the 4:00 Commute is gone and the 4:45 one stays (d68 reversed: no Commute stays until the day ends)", () => {
  const p = placeAt(at(FRI, 16, 1), [real("Dentist", FRI, 16, 30, 16, 45), real("Class", FRI, 17, 15, 18, 0)], [
    sg("Commute 4", "commute", FRI, 16, 0, 16, 30),
    sg("Commute 445", "commute", FRI, 16, 45, 17, 15),
  ]);
  assert.equal(shown(p["Commute 4"]), "hidden");
  assert.equal(shown(p["Commute 445"]), "27 4:45 pm to 27 5:15 pm");
});

test("on his late morning at 8:50 am Morning Routine is gone and Domestic does NOT appear at 9:00 (its room is kept)", () => {
  const p = placeAt(at(FRI, 8, 50), [], lateMorning());
  assert.equal(shown(p["Morning Routine"]), "hidden");
  assert.equal(p["Morning Routine"].passed, true);
  assert.equal(shown(p.Domestic), "hidden", "Morning Routine still holds 9:00 to 9:45, Super Veggie 9:45 to 10:45");
  assert.equal(shown(p["Super Veggie"]), "27 9:45 am to 27 10:45 am");
});

test("the clock reads the SHOWN start, not the wanted one: a shortened Nutty Pudding drawn 12:45 is still there at 12:40", () => {
  const pud = [sg("Nutty Pudding", "cook", FRI, 12, 30, 13, 0)], rbc = [real("RBC", FRI, 12, 15, 12, 45)];
  assert.equal(shown(placeAt(at(FRI, 12, 40), rbc, pud)["Nutty Pudding"]), "27 12:45 pm to 27 1:00 pm");
  assert.equal(shown(placeAt(at(FRI, 12, 46), rbc, pud)["Nutty Pudding"]), "hidden");
});

test("as the clock moves on, no suggestion still drawn ever changes its time, and none appears that was hidden before", () => {
  const kinds = ["commute", "wind", "yoga", "cook", "home"];
  let seed = 11; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let round = 0; round < 200; round++) {
    const fixed = Array.from({ length: rnd(4) }, (_, i) => { const s = 360 + rnd(64) * 15; return { title: "r" + i, s: at(FRI, 0, s), e: at(FRI, 0, s + 15 + rnd(8) * 15) }; });
    const sugg = Array.from({ length: 1 + rnd(8) }, (_, i) => { const s = 360 + rnd(64) * 15; return { id: "g" + i, kind: kinds[rnd(5)], s: at(FRI, 0, s), e: at(FRI, 0, s + 15 + rnd(8) * 15) }; });
    const none = place(fixed, sugg);
    for (let m = 360; m <= 1440; m += 5) {
      const now = at(FRI, 0, m), p = placeAt(now, fixed, sugg);
      for (const id of Object.keys(p)) {
        if (p[id].hidden) { if (!none[id].hidden) assert.ok(none[id].s < now, `${id} hidden at ${hm(now)} but its start ${hm(none[id].s)} has not passed`); continue; }
        assert.ok(!none[id].hidden && p[id].s === none[id].s && p[id].e === none[id].e && p[id].s >= now, `${id} at ${hm(now)} moved or appeared`);
      }
    }
  }
});

test("the page: BUILD names this copy, the core file's cache tag moved on, and a suggestion's panel has no Shortened line (Junyan, 2026-11-29: \"dropp that suggested and short from stuff this is obvious to me\")", async () => {
  const { readFileSync } = await import("node:fs");
  const html = readFileSync(new URL("../calendar.html", import.meta.url), "utf8");
  assert.match(html, /const BUILD = "2026-11-30a gone once the start passes";/);
  assert.match(html, /<script src="calendar-core\.js\?v=49"><\/script>/);
  assert.doesNotMatch(html, /so nothing overlaps/);
  assert.doesNotMatch(html, /function shortLine/);
  assert.doesNotMatch(html, /Suggested by/, "no suggestion, the server's included, shows a Suggested by line (cs13)");
});
