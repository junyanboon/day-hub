/* Commute blocks, slice 1 (Junyan, 2026-11-24: "1 yes, 2 A, 3 yes, 4 A"). The rules behind the Commute panel in
   calendar.html, with no page in them: still/test/commute.test.mjs.
   Where a block is going, when to ask, the Google Maps link, how a photo is shrunk and which place a photo note belongs to.
   Slice 2 (Junyan, 2026-11-24, d1 to d9): the time to leave, the quickest way, Heads up grouping and the once-only check
   before leaving. Every number here comes from the server's directions answer (still-api /quest/commute/directions);
   nothing is made up, and with no answer the panel shows none of it. */
(function (root) {
  "use strict";
  const C = () => root.CalCore;
  const TRAVELMODE = { transit: "transit", drive: "driving", commute: "walking" };
  const clean = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();

  /** The "Open in Google Maps" address. No From: Google starts from where he is. No To: no link. */
  function mapsLink({ from, to, mode }) {
    const dest = clean(to); if (!dest) return "";
    const o = clean(from);
    return "https://www.google.com/maps/dir/?api=1" + (o ? "&origin=" + encodeURIComponent(o) : "") +
      "&destination=" + encodeURIComponent(dest) + "&travelmode=" + (TRAVELMODE[mode] || "walking");
  }

  /** "🎯 DM  Advanced Training · 0/2" → "dm advanced training": what "Remember for every ..." matches on. */
  function titleKey(t) {
    return clean(String(t || "").toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, " ").replace(/\b\d+\b/g, " "));
  }
  /** (d48, 2026-11-25) Gym sessions share one place: any title with the whole word "gym" (any case) is looked up under "for:gym" when its own
      name has no row. Taught once ("Remember for every gym session"), it serves every "Gym · NAME" and any new name. */
  const isGym = (t) => /\bgym\b/i.test(String(t == null ? "" : t));
  const GYM_LIST = "for:gym";
  /** What the Remember switch calls the thing it remembers for: the title, or "gym session" for a gym. */
  const rememberName = (t) => (isGym(t) ? "gym session" : clean(t));
  /** The row remembered for an event's name: its exact "for:" + titleKey row first, then for a gym the shared "for:gym" row. A row with no address is no place. */
  function titleMemory(remembered, title) {
    const rows = Array.isArray(remembered) ? remembered.filter((p) => p && p.category === "commute-for" && clean(p.address)) : [];
    const key = titleKey(title), exact = key ? rows.find((p) => p.list === "for:" + key) : null;
    return exact || (isGym(title) ? rows.find((p) => p.list === GYM_LIST) || null : null);
  }
  /** The place name kept with a remembered row, in its notes (the server stores name, address, notes, url and list; the name column holds the
      event's title). "Place: NAME" gives NAME; a row from before this change has none. */
  const PLACE_LINE = /^Place: (.+)$/m;
  const placeNameOf = (row) => { const m = PLACE_LINE.exec(String((row && row.notes) || "")); return m ? clean(m[1]) : ""; };
  /** The place saved by "Remember for every <title>" (still-api /quest/places, own category so Trips never lists it). A gym title saves under
      "for:gym". placeName is the name of the place he picked (a club from the list), kept in notes so the To line can show it. */
  function rememberPlace({ title, address, lat, lng, placeName }) {
    const gym = isGym(title), key = gym ? "gym" : titleKey(title); if (!key || !clean(address)) return null;
    const pn = clean(placeName), showName = pn && pn.toLowerCase() !== clean(address).toLowerCase() ? pn : "";
    return { name: gym ? "Gym session" : clean(title).slice(0, 200), address: clean(address), lat: lat == null ? null : lat, lng: lng == null ? null : lng,
      category: "commute-for", list: "for:" + key, notes: (gym ? "Where the Commute block before a gym session goes" : "Where the Commute block before this event goes") + (showName ? "\nPlace: " + showName.slice(0, 300) : ""), savedBy: "Calendar" };
  }

  /** "Studio 509A" → "studio 509a": what "Remember this place" for a Location text matches on. Whole text only; numbers are kept
      (unlike titleKey), so "Studio 5" and "Studio 509A" are two texts. */
  function locationKey(t) {
    return clean(String(t == null ? "" : t).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " "));
  }
  /** Can this Location text be remembered? Its key is not empty (a text of only emoji or punctuation has none) and "loc:" + key fits the 120
      characters the server keeps of a place's list (still-api cuts it there; a longer key would be stored cut short and never found). */
  const LOC_LIST_MAX = 120;
  const canRememberLocation = (t) => { const k = locationKey(t); return !!k && ("loc:" + k).length <= LOC_LIST_MAX; };
  /** The place saved by "Remember <Location text> as this place" (same category as rememberPlace, key "loc:"; still-api stores both as free text). */
  function rememberLocation({ text, address, lat, lng }) {
    if (!canRememberLocation(text) || !clean(address)) return null;
    return { name: clean(text).slice(0, 200), address: clean(address), lat: lat == null ? null : lat, lng: lng == null ? null : lng,
      category: "commute-for", list: "loc:" + locationKey(text), notes: "Where the Commute block goes when an event's Location is this text", savedBy: "Calendar" };
  }
  /** The remembered "loc:" row for a Location text (whole text, same key), else null. Only these rows get a Forget link. */
  function locationMemory(remembered, text) {
    const k = locationKey(text);
    return k && Array.isArray(remembered) ? remembered.find((p) => p && p.category === "commute-for" && p.list === "loc:" + k && clean(p.address)) || null : null;
  }
  /** The line beside the Forget link in the To box. */
  const forgetLine = (row, text) => `"${clean(text)}" goes to ${clean(row && row.address)}`;
  /** The one message after the Remember switches. t and l are the results of the title save and the Location save: undefined when that
      switch was off, { ok: true } or { ok: false, error }. One switch keeps its own words; two give one message true for both. */
  function rememberToast({ title, text, t, l }) {
    const T = clean(title), L = '"' + clean(text) + '"';
    if (t && l) {
      if (t.ok && l.ok) return { text: `Remembered for every ${T} and ${L}`, bad: false };
      if (t.ok) return { text: `Remembered for every ${T}. Not remembered ${L}: ${l.error}`, bad: true };
      if (l.ok) return { text: `Remembered ${L}. Not remembered for every ${T}: ${t.error}`, bad: true };
      return { text: `Not remembered for every ${T} or ${L}: ${t.error === l.error ? t.error : t.error + " and " + l.error}`, bad: true };
    }
    const one = t || l; if (!one) return null;
    return one.ok ? { text: t ? "Remembered for every " + T : "Remembered " + L, bad: false } : { text: "Not remembered: " + one.error, bad: true };
  }

  /** The next timed event on the block's day that begins when the block ends or later (not all-day, not a suggestion,
      not another Commute block). */
  function nextEvent(ev, events, tz) {
    const day = C().wall(ev.s, tz).day;
    return events.filter((x) => x.id !== ev.id && !x.allDay && !x.ghost && x.k !== "commute" && x.s >= ev.e && C().wall(x.s, tz).day === day)
      .sort((a, b) => a.s - b.s)[0] || null;
  }
  /** The same place: the same address by its words, else the same saved place id. */
  function samePlace(a, b) {
    const x = placeKey(a), y = placeKey(b);
    return !!x && !!y && x === y;
  }
  /** Where the block goes. A place he picked or typed for this block wins; then the block's own location, the next event's
      location, and the place saved for that event's title. With none of those, Home (shown as Home), unless the trip would
      start at Home too: then source "none" means ask. With no Home saved, "none" as before. */
  function target({ ev, events, tz, remembered = [], typed = null, home = null, from = null }) {
    const next = nextEvent(ev, events || [], tz), nextTitle = next ? next.title : "";
    const locOf = clean(ev.location) || (next ? clean(next.location) : "");   // the Location text a To would come from, kept even when a typed place wins (the page offers to remember it)
    const own = isWebLink(ev.location) ? "" : clean(ev.location), nextLoc = next && !isWebLink(next.location) ? clean(next.location) : "";   // a web link or video call link is not a place (d48)
    const out = (source, o) => ({ source, address: clean(o.address), lat: o.lat == null ? null : o.lat, lng: o.lng == null ? null : o.lng, id: o.id || "", nextTitle, name: clean(o.name), locText: locOf });
    /** A remembered "loc:" row for this Location text (whole text, same key), else null. */
    const forText = (text) => locationMemory(remembered, text);
    if (typed && clean(typed.address)) return out("typed", typed);
    if (own) { const m = forText(ev.location); return m ? out("location", { ...m, name: clean(ev.location) }) : out("block", { address: ev.location }); }
    if (nextLoc) {
      const m = forText(next.location);
      if (m) return out("location", { ...m, name: clean(next.location) });
      if (home && !samePlace(from, home) && isHome({ address: nextLoc, id: "", text: nextLoc }, home)) return out("home", { ...home, name: "Home" });   // the next plan is at Home ("Home" or its address): go there as Home (d67 trip home)
      return out("next", { address: next.location, name: next.title });
    }
    const mem = next ? titleMemory(remembered, next.title) : null;
    if (mem) return out("remembered", { ...mem, name: placeNameOf(mem) });   // its saved name is the event title; the place's own name, when one was picked, is in its notes
    if (home && (clean(home.address) || home.id) && !samePlace(from, home)) return out("home", { ...home, name: "Home" });
    return out("none", {});
  }
  const needsAsk = (t) => !t || t.source === "none";

  /** Where the trip starts when he did not pick it: the place of the block before it that day. Walk back through that day's
      earlier timed events (not all-day, not a suggestion), take the first with a place: a Commute block gives its To
      (targetOf), any other block its location. null when nothing before it has one. */
  function previousPlace({ ev, events, tz, targetOf, remembered = [] }) {
    const day = C().wall(ev.s, tz).day;
    const before = (events || []).filter((x) => x.id !== ev.id && !x.allDay && !x.ghost && x.s < ev.s && C().wall(x.s, tz).day === day)
      .sort((a, b) => b.s - a.s || b.e - a.e);
    for (const x of before) {
      if (x.k === "commute") {
        const t = targetOf ? targetOf(x) : null;
        if (t && !needsAsk(t) && clean(t.address)) return { name: clean(t.name), address: clean(t.address), lat: t.lat == null ? null : t.lat, lng: t.lng == null ? null : t.lng, id: t.id || "", title: x.title };
      } else if (clean(x.location)) return { name: "", address: clean(x.location), lat: null, lng: null, id: "", title: x.title };
      else { const m = titleMemory(remembered, x.title); if (m) return { name: placeNameOf(m), address: clean(m.address), lat: m.lat == null ? null : m.lat, lng: m.lng == null ? null : m.lng, id: m.id || "", title: x.title }; }   // a place remembered for its name (d67: the trip home leaves from it)
    }
    return null;
  }
  /** The From of a block: the one he picked for it, else where the block before it ended, else Home, else null ("Where you are"). */
  function fromFor({ ev, events, tz, targetOf, picked = null, home = null, remembered = [] }) {
    if (picked) return picked;
    const prev = previousPlace({ ev, events, tz, targetOf, remembered });
    if (prev) return prev;
    return home && (clean(home.address) || home.id) ? { name: "Home", address: home.address || "", lat: home.lat == null ? null : home.lat, lng: home.lng == null ? null : home.lng, id: home.id || "" } : null;
  }
  /** Length: one tap of minus or plus moves the end by 15 minutes, never under 15. */
  const stepDur = (min, dir) => Math.max(15, Math.round(min) + (dir < 0 ? -15 : 15));

  /** The key a photo note is kept under: an address by its words (so a saved place and the same address typed by hand are one place), else a saved place by its id. */
  function placeKey(p) {
    const a = clean(p && p.address).toLowerCase();
    return a ? "a:" + a : p && p.id ? "p:" + p.id : "";
  }
  /** A photo's size after shrinking to a long side of max, same shape, never enlarged. */
  function fitSize(w, h, max) {
    const k = Math.min(1, max / Math.max(w, h));
    return { w: Math.round(w * k), h: Math.round(h * k) };
  }

  /* ---------- d48 (Junyan, 2026-11-25: "48 yes suggest commute blocks", "49yes"): suggested Commute blocks ----------
     A dashed Suggested Commute before each of his timed events that has a place away from Home, ending when the event starts.
     Pure rules; the page (calendar.html autoGhosts) draws them with Skip and Accept.
     ct1 to ct3 (Junyan, 2026-12-11: "I need to update my calendar so that the commutes offered actually line up with the travel time"; ct1 "Ask Google":
     the real travel time for each suggestion, checked when the day is drawn and saved so it is not asked again; ct2 "Full length, overlap": a trip longer
     than the free gap keeps its real length and runs into the plan before). A suggestion has a `leg` (the trip it is for). The page asks Google for it
     (legsToAsk, one way per call), saves the minutes (tripMinutes, tripCachePrune) and hands them back as `tripMin`: the block is then that long
     (exact: true, so the fitting round the day never shrinks or hides it). Until the answer comes, or when there is none, it is the old 30 minute block
     (squeezed to the free gap, never under 15): no made-up number. */
  const SUGG_MIN = 30, SUGG_FLOOR = 15;
  /** A web link or a video call link (Zoom, Meet, Teams, Webex...): not a place you can walk to. */
  const isWebLink = (t) => /^\s*(https?:\/\/|www\.)|\b(zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|webex\.com|whereby\.com|gotomeet\.me|skype\.com)\b/i.test(String(t == null ? "" : t));
  /** Where one event is: its Location text (as a remembered "loc:" place when one is, else as written), else the place remembered for its name.
      null when it has neither (an empty Location, or a web link with nothing remembered for the name). */
  function eventPlace(x, remembered) {
    const loc = clean(x && x.location);
    if (loc && !isWebLink(loc)) { const m = locationMemory(remembered, loc); return m ? { address: clean(m.address), id: m.id || "", text: loc } : { address: loc, id: "", text: loc }; }
    const mem = titleMemory(remembered, x && x.title);
    return mem ? { address: clean(mem.address), id: mem.id || "", text: "" } : null;
  }
  /** Is this place Home? Same address as Home by its words, or the Location text "Home". With no Home saved nothing is Home. */
  function isHome(place, home) {
    if (!place || !home || !(clean(home.address) || home.id)) return false;
    return samePlace(place, home) || (!!place.text && place.text.toLowerCase() === "home");
  }
  /** One short key per event, safe for the page's ^auto:(\w+):(.+)$ id pattern: "cm" and two 32 bit hashes of calendar and event id.
      The trip home passes "cm_h": base 36 never holds an underscore, so its key can never equal a "To X" key. */
  function suggestionKey(x, pre = "cm") {
    const s = String(x.calId) + "|" + String(x.id);
    let a = 0x811c9dc5, b = 5381;
    for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619) >>> 0; b = (Math.imul(b, 33) + s.charCodeAt(i)) >>> 0; }
    return pre + a.toString(36) + b.toString(36);
  }
  /* ---- the way of going (Junyan, 2026-11-30, cal5: "Commute should change to drive when drive is clicked (and transit when transit selected). Also you
     should select the appropriate one.. so don't ask me to walk when it's far away.") ----
     The page holds no travel times when a suggestion is drawn (it asks Google for nothing until a block is accepted), so the default is judged from the
     two places' coordinates. The rule: a walk when the trip is 20 minutes or less on foot (straight line x 1.3 for the streets, 4.8 km/h), else the
     faster of drive and transit by a plain estimate (drive 10 min + 30 km/h, transit 8 min + 20 km/h: the drive loses on a short trip to parking, wins from about 2 km); with no coordinates for either end, the old
     default, a walk. Boss pick, Junyan can overrule. */
  const WALK_MAX_MIN = 20, DRIVE_FIXED = 10, TRANSIT_FIXED = 8,   /* minutes added to a drive (park, walk in) and to a ride (wait at the stop); the drive is faster per km, so only these decide the short trips */
    GENERIC_TITLE = { commute: "Commute", drive: "Drive", transit: "Transit" };
  function distanceKm(a, b) {
    const R = Math.PI / 180, dLat = (b.lat - a.lat) * R, dLng = (b.lng - a.lng) * R;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  const hasPoint = (o) => !!o && typeof o.lat === "number" && typeof o.lng === "number" && Number.isFinite(o.lat) && Number.isFinite(o.lng);
  /* Only in Toronto (Junyan, 2026-12-01, cal7: "rule only applies for when we are in toronto"). In Toronto means both ends have coordinates inside this
     box, which covers the whole City of Toronto: latitude 43.58 to 43.86, longitude -79.64 to -79.12 (Boss pick, Junyan can overrule). */
  const TORONTO = { latMin: 43.58, latMax: 43.86, lngMin: -79.64, lngMax: -79.12 };
  const inToronto = (o) => hasPoint(o) && o.lat >= TORONTO.latMin && o.lat <= TORONTO.latMax && o.lng >= TORONTO.lngMin && o.lng <= TORONTO.lngMax;
  /** "commute" (the walk), "transit" or "drive" for a trip between two places in Toronto; null when either end is outside Toronto or has no
      coordinates: the rule does not pick, and the block keeps the plain Commute it had before cal5. */
  function defaultMode(from, to) {
    if (!inToronto(from) || !inToronto(to)) return null;
    const km = distanceKm(from, to);
    if ((km * 1.3 / 4.8) * 60 <= WALK_MAX_MIN) return "commute";
    return DRIVE_FIXED + km / 30 * 60 <= TRANSIT_FIXED + km / 20 * 60 ? "drive" : "transit";
  }
  /** The block's title for a way: Drive, Transit, or Commute for a walk. */
  const titleForMode = (mode) => GENERIC_TITLE[mode] || "Commute";
  /** What to save when a way is picked: the mode, and the title too when the title is one of the plain ones (Commute, Drive, Transit, Walk). A title he wrote stays. */
  function pickMode(title, mode) {
    const out = { mode };
    if (/^\s*(commute|drive|driving|transit|walk)\s*$/i.test(String(title == null ? "" : title))) out.title = titleForMode(mode);
    return out;
  }
  const xyOf = (place, ev, remembered, home) => {
    if (hasPoint(place)) return place;
    if (isHome(place, home)) return home;
    const row = (place && place.id && (remembered || []).find((r) => r && r.id === place.id)) || (place && place.text && locationMemory(remembered, place.text)) || titleMemory(remembered, ev && ev.title)
      || (place && (remembered || []).find((r) => r && samePlace(r, place)));
    return hasPoint(row) ? row : null;
  };
  /* ---------- ct1: the real trip time for a suggestion ---------- */
  const ASK_AHEAD_MS = 14 * 86400000, FAILED_WAIT_MS = 10 * 60000, TRIP_KEEP_MS = 3 * 86400000, TRIP_KEEP_MAX = 200;
  const endOf = (place, xy) => {
    const address = clean(place && (place.address || place.text)); if (!address) return null;
    const p = hasPoint(xy) ? xy : hasPoint(place) ? place : null;
    return { address, lat: p ? p.lat : null, lng: p ? p.lng : null };
  };
  /** The trip a suggestion is for: kind "to" (arrive at `at`) or "home" (leave at `at`), the way (walk when no rule picks one), both ends. null with no address at an end. */
  function legOf({ kind, from, fromXY, to, toXY, mode, at }) {
    const a = endOf(from, fromXY), b = endOf(to, toXY); if (!a || !b) return null;
    return { kind, from: a, to: b, mode: mode || "commute", at, ...(mode ? {} : { auto: true }) };   // auto: no way is picked (no coordinates, or outside Toronto), so every way is asked (ct8)
  }
  /** The way he picked for a suggestion before Accept (ct6): pick(key) gives "commute", "transit" or "drive", else null (the rule's own pick stands). */
  const modePicked = (pick, key) => { const m = typeof pick === "function" ? pick(key) : null; return m === "commute" || m === "transit" || m === "drive" ? m : null; };
  const TRIP_MAX_MIN = 180;
  /** ct8: the way to use when the rule picked none. A walk of 20 minutes or less stays a walk (null: the plain Commute), else the quicker of drive and transit by their saved
      minutes; null when none is known. */
  function sensibleWay(tripMin, leg) {
    if (!leg || !leg.auto || typeof tripMin !== "function") return null;
    const m = (mode) => rawTripMinOf(tripMin, { ...leg, mode });   // Google's own minutes: the 20 minute walk rule is about the real walk, not the padded block (ct21)
    const walk = m("commute"), drive = m("drive"), transit = m("transit");
    if (walk != null && walk <= WALK_MAX_MIN) return null;
    if (drive == null && transit == null) return null;
    if (drive == null) return "transit"; if (transit == null) return "drive";
    return transit < drive ? "transit" : "drive";
  }
  /** The saved minutes for a leg, or null: only a number above zero and up to 180 counts (3 hours; more is an odd answer), so a missing or odd answer keeps the old 30 minute block. */
  function rawTripMinOf(tripMin, leg) {
    if (typeof tripMin !== "function" || !leg) return null;
    const n = Number(tripMin(leg));
    return Number.isFinite(n) && n > 0 && n <= TRIP_MAX_MIN ? Math.max(1, Math.round(n)) : null;
  }
  /** ct20, ct21 (Junyan, 2026-12-12: "always err on the side of more time as it often takes longer than what google says"; "+25%, round up to 5
      (Recommended)"): a suggested Commute is Google's minutes x 1.25, rounded up to the next 5 minutes (24 -> 30, 40 -> 50, 8 -> 10), at most 180. */
  const padTrip = (raw) => Math.min(TRIP_MAX_MIN, Math.ceil(raw * 1.25 / 5 - 1e-9) * 5);
  /** The block's minutes for a leg: the saved Google minutes, padded (padTrip); null when none is saved. The saved answers stay Google's own. */
  function tripMinOf(tripMin, leg) {
    const raw = rawTripMinOf(tripMin, leg);
    return raw == null ? null : padTrip(raw);
  }
  /** ct19: the trip a suggestion's panel shows, the same as its block: {minutes (padded), raw (Google's), leave, arrive}. A trip "to" arrives when the
      plan starts (leg.at); a trip home leaves when the plan is over (leg.at). null when no minutes are saved for that way. */
  function suggTrip({ leg, mode, tripMin }) {
    if (!leg || !Number.isFinite(leg.at)) return null;
    const l = { ...leg, mode: mode || leg.mode }, raw = rawTripMinOf(tripMin, l); if (raw == null) return null;
    const minutes = padTrip(raw), M = 60000;
    return leg.kind === "home" ? { minutes, raw, leave: leg.at, arrive: leg.at + minutes * M } : { minutes, raw, leave: leg.at - minutes * M, arrive: leg.at };
  }
  /** One saved answer is for one trip: From, To, the way and the hour (Toronto's) it is made for. */
  function legKey(leg, tz) {
    const w = root.CalCore.wall(leg.at, tz);
    return [clean(leg.from && leg.from.address).toLowerCase(), clean(leg.to && leg.to.address).toLowerCase(), leg.mode, w.day + "T" + String(Math.floor(w.min / 60)).padStart(2, "0")].join("|");
  }
  /** The minutes of one way in the server's directions answer, whole minutes, or null (no answer, not ok, too far, or no minutes). */
  function tripMinutes(res, mode) {
    const w = res && res.state === "ok" && res.ways && res.ways[WAY[mode] || "walk"];
    return usable(w) && w.minutes > 0 ? Math.max(1, Math.round(w.minutes)) : null;
  }
  /** Which legs to ask Google for now: not saved, not being asked, not failed in the last 10 minutes, with a From and a To address, up to 14 days ahead, each trip once,
      `max` at most. A trip already over is asked too (ct6): its suggestion stays until the day after it ends (ct4, ct5) and must still show the real length, so only a
      trip older than yesterday is left out; legArriveBy moves its time into the days the server answers. saved: {key: {min, at}}; busy: Set of keys; failed: {key: when}. */
  function legsToAsk({ legs, now, tz, saved, busy, failed, max = 5 }) {
    const out = [], seen = new Set(), C0 = root.CalCore, yesterday = C0.addDays(C0.wall(now, tz).day, -1);
    for (const leg of legs || []) {
      if (out.length >= max) break;
      if (!leg || !clean(leg.from && leg.from.address) || !clean(leg.to && leg.to.address) || !Number.isFinite(leg.at)) continue;
      if (legTime(leg) > now + ASK_AHEAD_MS || C0.wall(leg.at, tz).day < yesterday) continue;   // too far ahead, or on a day whose suggestion is already gone
      const k = legKey(leg, tz);
      if (seen.has(k) || (saved && saved[k]) || (busy && busy.has(k)) || (failed && failed[k] && now - failed[k] < FAILED_WAIT_MS)) continue;
      seen.add(k); out.push(leg);
    }
    return out;
  }
  /** When the trip is judged to end: a trip home starts at `at` and is judged to end about 30 minutes later. */
  const legTime = (leg) => (leg.kind === "home" ? leg.at + SUGG_MIN * 60000 : leg.at);
  /** A time the server accepts as an arrive-by. It refuses one more than an hour old (still-api src/directions.mjs), so a time already over is moved to the same
      weekday and clock time (Toronto) a week on, as often as it takes to be ahead (ct6). A time still ahead, or only just over, stays as it is. */
  function aheadOf(t, now, tz) {
    if (!Number.isFinite(now) || t >= now - 30 * 60000) return t;
    const C0 = root.CalCore, w = C0.wall(t, tz);
    for (let weeks = 1; weeks < 60; weeks++) { const at = C0.instant(C0.addDays(w.day, 7 * weeks), w.min, tz); if (at >= now) return at; }
    return t;
  }
  /** What the server is asked for a leg: its arrive-by time (a trip home: its start plus 30 minutes), moved ahead when over (aheadOf). The answer is saved under the real trip. */
  const legArriveBy = (leg, now, tz) => aheadOf(legTime(leg), now, tz);
  /** The saved answers kept 3 days, 200 at most (newest first). */
  function tripCachePrune(saved, now) {
    const rows = Object.entries(saved || {}).filter(([, v]) => v && Number.isFinite(v.at) && now - v.at <= TRIP_KEEP_MS).sort((a, b) => b[1].at - a[1].at).slice(0, TRIP_KEEP_MAX);
    return Object.fromEntries(rows);
  }
  /** The Commute suggestions for one day. events: his own timed events (the page already left out other people's calendars), each with
      title, location, s, e (ms), allDay, ghost, k. remembered: the places rows. home: his Home place or null. now: ms (a day before
      yesterday's date in tz has none; a day keeps every suggestion until the day after it ends, d68, ct4 reversing e6, ct5). Returns
      [{key, kind: "commute", title: "Commute", s, e, why, forId}], earliest first: "To X" before a plan away from Home, and
      "Home" after one (d67, tripHome below). */
  function commuteSuggestions({ day, events, remembered = [], home = null, tz, now = 0, tripMin = null, pick = null }) {
    const M = 60000, timed = (events || []).filter((x) => x && !x.allDay && !x.ghost && Number.isFinite(x.s) && Number.isFinite(x.e));
    if (now && day < C().addDays(C().wall(now, tz).day, -1)) return [];   // yesterday's stay through today (ct5), older days show none; today's earlier ones stay until the day ends (d68, ct4)
    const onDay = timed.filter((x) => C().wall(x.s, tz).day === day).sort((a, b) => a.s - b.s || a.e - b.e);
    const out = [];
    for (const ev of onDay) {
      if (ev.k === "commute") continue;   // not for a Commute block itself
      const place = eventPlace(ev, remembered);
      if (!place || isHome(place, home)) continue;
      const before = onDay.filter((x) => x !== ev && x.s < ev.s), last = before[before.length - 1] || null;
      const winStart = ev.s - SUGG_MIN * M;
      if (last && last.k === "commute") continue;   // the last block before it is a Commute already
      if (before.some((x) => x.k === "commute" && x.e > winStart)) continue;   // a Commute runs into the 30 minutes before it
      const prevPlace = last ? eventPlace(last, remembered) : null;
      if (prevPlace && samePlace(prevPlace, place)) continue;   // already there
      const ends = before.map((x) => x.e).filter((e) => e > winStart && e <= ev.s);
      const s = Math.min(ends.length ? Math.max(...ends) : winStart, ev.s - SUGG_FLOOR * M);
      if (before.some((x) => x.e > ev.s)) continue;   // an earlier plan still runs when this one starts (overlap): no trip to suggest
      let fromXY = prevPlace ? xyOf(prevPlace, last, remembered, home) : home; const toXY = xyOf(place, ev, remembered, home), key = suggestionKey(ev); let mode = modePicked(pick, key) || defaultMode(fromXY, toXY);
      const leg0 = legOf({ kind: "to", from: prevPlace || (home && clean(home.address) ? { address: clean(home.address), text: "" } : null), fromXY, to: place, toXY, mode, at: ev.s });
      if (!mode) mode = sensibleWay(tripMin, leg0);
      const leg = mode && leg0 ? { ...leg0, mode, auto: undefined } : leg0;
      const min = tripMinOf(tripMin, leg), real = min != null;
      out.push({ key, kind: "commute", title: titleForMode(mode), ...(mode ? { mode } : {}), s: real ? ev.s - min * M : s, e: ev.s, ...(real ? { exact: true } : {}), ...(leg ? { leg } : {}), why: "To " + clean(ev.title), forId: ev.id });
    }
    return out.concat(tripHome({ day, onDay, remembered, home, tz, to: out, tripMin, pick })).sort((a, b) => a.s - b.s || a.e - b.e);
  }
  /** d67 (Junyan, 2026-11-25: "67 yes"): the trip home. After a plan at a place away from Home, when the next plan that day is at Home or has
      no place (or nothing else is planned), a Commute for the way home: it starts at the first free moment at or after that plan ends
      (a plan that sits right after it is skipped over), runs 30 minutes, ends when the next plan starts, and is left out under 15 minutes.
      None when the next plan is at another away place (its "To X" covers that) or at the same one, when a Commute block already sits
      between the two, when what sits right after has a place of its own (a Home plan: he is there already; another place: that plan's
      own trip is the one), or when it would overlap a suggestion already made. `to` holds the "To X" suggestions. */
  function tripHome({ day, onDay, remembered, home, tz, to, tripMin = null, pick = null }) {
    const M = 60000, dayEnd = C().instant(C().addDays(day, 1), 0, tz), plans = onDay.filter((x) => x.k !== "commute"), out = [];
    for (const a of plans) {
      const place = eventPlace(a, remembered);
      if (!place || isHome(place, home)) continue;   // only after a plan at a place away from Home
      const next = plans.find((x) => x !== a && x.s >= a.e) || null, nextPlace = next ? eventPlace(next, remembered) : null;
      if (nextPlace && !isHome(nextPlace, home)) continue;   // the next plan is at an away place (the same or another): no trip home
      if (onDay.some((x) => x.k === "commute" && x.s >= a.s && (!next || x.s < next.s))) continue;   // a Commute block already sits between
      let s = a.e, atPlace = false;
      for (let moved = true; moved && !atPlace;) {
        moved = false;
        for (const x of onDay) {
          if (x === a || !(x.s <= s && x.e > s)) continue;
          if (x.k !== "commute" && eventPlace(x, remembered)) { atPlace = true; break; }   // what sits right after has a place: he is there, or its own trip covers it
          s = x.e; moved = true;
        }
      }
      if (atPlace) continue;
      const later = onDay.filter((x) => x.s > s).map((x) => x.s);
      const fromXY = xyOf(place, a, remembered, home), key = suggestionKey(a, "cm_h"); let mode = modePicked(pick, key) || defaultMode(fromXY, home);
      const leg0 = legOf({ kind: "home", from: place, fromXY, to: home && clean(home.address) ? { address: clean(home.address), text: "" } : null, toXY: home, mode, at: s });
      if (!mode) mode = sensibleWay(tripMin, leg0);
      const leg = mode && leg0 ? { ...leg0, mode, auto: undefined } : leg0;
      const min = tripMinOf(tripMin, leg), real = min != null;
      const e = real ? Math.min(s + min * M, dayEnd) : Math.min(s + SUGG_MIN * M, later.length ? Math.min(...later) : Infinity, dayEnd);   // a real trip keeps its length even past the next plan (ct2)
      if ((!real && e - s < SUGG_FLOOR * M) || e <= s || to.concat(out).some((t) => t.s < e && t.e > s)) continue;   // an old 30 minute block is left out under 15 minutes; any block that sits on a suggestion already made
      out.push({ key, kind: "commute", title: titleForMode(mode), ...(mode ? { mode } : {}), s, e, ...(real ? { exact: true } : {}), ...(leg ? { leg } : {}), why: "Home", forId: a.id });
    }
    return out;
  }

  /* ---------- slice 2 ---------- */
  const MIN = 60000;
  /** (d60, d61) "Be there early by": how many minutes before the next plan he wants to arrive. One pick for every trip on this device; 5 is the old fixed rule. */
  const EARLY_CHOICES = [5, 10, 15, 20], EARLY_DEFAULT = 5;
  /** The stored or tapped value as a choice: anything that is not one of the four is 5. */
  function earlyMin(v) { const n = Number(v); return EARLY_CHOICES.includes(n) ? n : EARLY_DEFAULT; }
  /** The chip names a way as C.MODES does (commute is the walk); the server names it walk. */
  const WAY = { commute: "walk", transit: "transit", drive: "drive" };
  const CHIP = { walk: "commute", transit: "transit", drive: "drive" };
  /** When he has to be there: `early` minutes (5, 10, 15 or 20; 5 when left out) before the next event that day, else the end of the block. */
  function arriveTarget(ev, events, tz, early) {
    const next = nextEvent(ev, events || [], tz), b = earlyMin(early);
    return next ? { at: next.s - b * MIN, nextTitle: next.title, buffer: b } : { at: ev.e, nextTitle: "", buffer: 0 };
  }
  const usable = (w) => !!w && !w.tooFar && Number.isFinite(w.minutes);
  /** When to leave: the server's own time for a transit trip (it is a real departure), else the arrive-by time minus the minutes. */
  function leaveBy(way, arriveAt) {
    if (!usable(way)) return null;
    if (Number.isFinite(way.leaveAt)) return way.leaveAt;
    return Math.floor(arriveAt / MIN) * MIN - way.minutes * MIN;
  }
  /** What the trip row, the bar and the quiet line say (null when the way has no minutes): the arrive time, the travel minutes, the minutes
      really left between arriving and the next plan starting (`spare`, below zero when late; null with no next plan), the next plan's
      start time, and `lead`, the words that start the quiet line. */
  function tripView(way, target, fmt) {
    if (!usable(way)) return null;
    const arriveAt = Number.isFinite(way.arriveAt) ? way.arriveAt : target.at, arrive = fmt(arriveAt), minutes = way.minutes;
    if (!target.nextTitle) return { arrive, minutes, spare: null, late: false, nextTitle: "", nextAt: "", lead: "Arrives when the block ends" };
    const startAt = target.at + target.buffer * MIN, spare = Math.round((startAt - arriveAt) / MIN), nextAt = fmt(startAt);
    return spare >= 0
      ? { arrive, minutes, spare, late: false, nextTitle: target.nextTitle, nextAt, lead: `Spare time before ${target.nextTitle} at ${nextAt}` }
      : { arrive, minutes, spare, late: true, nextTitle: target.nextTitle, nextAt, lead: `${-spare} min after ${target.nextTitle} starts` };
  }
  /** The chip of the quickest way (ties go to walking, then transit), or "" when no way has minutes. */
  function bestWay(ways) {
    let best = "", min = Infinity;
    for (const m of ["walk", "transit", "drive"]) { const w = ways && ways[m]; if (usable(w) && w.minutes < min) { min = w.minutes; best = m; } }
    return best ? CHIP[best] : "";
  }
  /** When another way beats the chosen one by at least 3 minutes: {chip, by}. */
  function quickerThan(ways, chip, margin = 3) {
    const cur = ways && ways[WAY[chip]]; if (!usable(cur)) return null;
    const b = bestWay(ways); if (!b || b === chip) return null;
    const by = cur.minutes - ways[WAY[b]].minutes;
    return by >= margin ? { chip: b, by } : null;
  }
  /** Alerts for one way: a TTC alert only for transit, a road closure only for driving, the weather for every way. */
  function alertsFor(alerts, chip) {
    const w = WAY[chip];
    return (alerts || []).filter((a) => a.mode === "any" || a.mode === w);
  }
  /** Compare two checks by alert id: New (in the latest only), Still on (in both), Cleared (in the earlier only). With no earlier check nothing is "new". */
  function groupAlerts(prev, cur) {
    cur = cur || [];
    if (!prev) return { added: [], still: cur, cleared: [], compared: false };
    const had = new Set(prev.map((a) => a.id)), has = new Set(cur.map((a) => a.id));
    return { added: cur.filter((a) => !had.has(a.id)), still: cur.filter((a) => had.has(a.id)), cleared: prev.filter((a) => !has.has(a.id)), compared: true };
  }
  /** "6 min earlier" / "4 min later" / "" when the leave-by time did not move (whole minutes). */
  function leaveShift(before, after) {
    if (!Number.isFinite(before) || !Number.isFinite(after)) return "";
    const d = Math.round((before - after) / MIN);
    return d > 0 ? `${d} min earlier` : d < 0 ? `${-d} min later` : "";
  }
  /** The page checks by itself only while it is open, once, in the hour before leaving. */
  function autoCheckDue({ now, leaveAt, done }) {
    return !done && Number.isFinite(leaveAt) && now >= leaveAt - 60 * MIN && now < leaveAt;
  }
  /** Google's encoded polyline to [[lat, lng], ...]. */
  function decodePolyline(str) {
    const out = []; let i = 0, lat = 0, lng = 0; str = String(str || "");
    const next = () => { let r = 0, sh = 0, b; do { b = str.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32 && i <= str.length); return r & 1 ? ~(r >> 1) : r >> 1; };
    while (i < str.length) { lat += next(); lng += next(); out.push([lat / 1e5, lng / 1e5]); }
    return out;
  }

  /* ---------- d24 to d27 (Junyan, 2026-11-24, "Yes to all four") ---------- */
  /** Organic Maps' own link format (source: omaps.app/api, "om://route" and "om://map"; the https://omaps.app/route and
      /map forms take the same parameters and open the app, or a web page when it is not installed). Both ends with
      coordinates: the trip in the picked way. Only the To with coordinates: that spot. No To coordinates: no link. */
  const OM_TYPE = { transit: "transit", drive: "vehicle", commute: "pedestrian" };
  const hasXY = (o) => !!o && typeof o.lat === "number" && typeof o.lng === "number" && Number.isFinite(o.lat) && Number.isFinite(o.lng);
  const omName = (o) => clean(o && o.name) || clean(o && o.address);
  function organicMapsLink({ from, to, mode }) {
    if (!hasXY(to)) return "";
    if (hasXY(from)) {
      return "https://omaps.app/route?sll=" + from.lat + "," + from.lng + "&saddr=" + encodeURIComponent(omName(from)) +
        "&dll=" + to.lat + "," + to.lng + "&daddr=" + encodeURIComponent(omName(to)) + "&type=" + (OM_TYPE[mode] || "pedestrian");
    }
    return "https://omaps.app/map?v=1&ll=" + to.lat + "," + to.lng + (omName(to) ? "&n=" + encodeURIComponent(omName(to)) : "");
  }
  /** The places list starts at 3 characters. */
  const placesAskable = (q) => clean(q).length >= 3;
  /** The server's /quest/commute/places answer as the list to draw: up to 5 rows with an id and a name. Only "ok" gives rows;
      "stopped" is flagged (one soft line); no-key, error and anything odd give nothing and say nothing. */
  function readSuggestions(res) {
    if (!res || typeof res !== "object") return { items: [], stopped: false };
    if (res.state === "stopped") return { items: [], stopped: true };
    if (res.state !== "ok" || !Array.isArray(res.suggestions)) return { items: [], stopped: false };
    const items = res.suggestions.filter((x) => x && clean(x.id) && clean(x.name)).slice(0, 5).map((x) => ({ id: String(x.id), name: clean(x.name), sub: clean(x.sub) }));
    return { items, stopped: false };
  }
  /** The server's /quest/commute/place answer as a place to save, or null (it needs coordinates and something to call it). */
  function readPlace(res) {
    const p = res && res.state === "ok" && res.place;
    if (!p || !hasXY(p) || !(clean(p.name) || clean(p.address))) return null;
    return { name: clean(p.name), address: clean(p.address), lat: p.lat, lng: p.lng };
  }
  /** What a picked place puts into an event's Location: "Name, full address", or just the address when it already starts with the
      name, or the name alone with no address. With the answer failed, the row's own words go in as {name, address: sub}. */
  function locationText(o) {
    if (!o) return "";
    const name = clean(o.name), addr = clean(o.address);
    if (!addr) return name;
    if (!name || addr.toLowerCase() === name.toLowerCase() || addr.toLowerCase().startsWith(name.toLowerCase())) return addr;
    return name + ", " + addr;
  }
  const keyText = (s) => clean(s).toLowerCase().replace(/\s+/g, "");
  /** The place to save for "Keep in Saved places" (still-api cleanPlace's shape, a category of its own so Trips never lists it),
      or null: it needs coordinates and something to call it. */
  function keepPlace(o) {
    if (!o) return null;
    const name = clean(o.name) || clean(o.address);
    if (!name || !hasXY(o)) return null;
    return { name: name.slice(0, 200), address: clean(o.address).slice(0, 300), lat: o.lat, lng: o.lng, category: "saved", savedBy: "Calendar", list: "", notes: "Kept from the Commute box" };
  }
  /** Already among the saved places: the same name and address, ignoring case and spaces. */
  function alreadyKept(places, o) {
    if (!o || !Array.isArray(places)) return false;
    const n = keyText(o.name || o.address), a = keyText(o.address);
    return places.some((p) => p && keyText(p.name) === n && keyText(p.address) === a);
  }
  /** The Saved places chips of a From or To box: Home first, then the places kept from here, then the Trips places as before
      (the Trips places keep their 12). Remembered-for places, the Home card itself and places with no address and no pin stay out. */
  function savedChips(places, home) {
    const all = (Array.isArray(places) ? places : []).filter((p) => p && p.category !== "commute-for" && p.category !== "home" && p !== home && (p.address || p.lat != null));
    const rest = [...all.filter((p) => p.category === "saved"), ...all.filter((p) => p.category !== "saved").slice(0, 12)];
    return [...(home ? [{ id: home.id, name: "Home" }] : []), ...rest];
  }
  /** Whether the x may show on a chip (d34, Junyan, 2026-11-25): only a place kept from the From and To box (category "saved") with an id to send.
      Home never; a Trips place never (it belongs to a trip and is removed in the Travel tab); a remembered-for place is not a chip. */
  const removableChip = (p) => !!p && p.category === "saved" && !!p.id;
  /** The Edit link shows only when at least one chip of the list can be removed. */
  const anyRemovable = (chips) => Array.isArray(chips) && chips.some(removableChip);
  /** How a place reads on a From or To row: the name over its address (Home alone, a typed place once). */
  function rowText(o) {
    if (!o) return { main: "", sub: "" };
    const name = clean(o.name), addr = clean(o.address);
    if (name === "Home") return { main: "Home", sub: "" };
    if (name && addr && name !== addr) return { main: name, sub: addr };
    return { main: name || addr, sub: "" };
  }

  /* ---------- d31 B (Junyan, 2026-11-25: "31 B"): the weather box that replaces the small map ----------
     Open-Meteo (free, no key), asked from the page for the From place only. Field names read from open-meteo.com/en/docs and proven
     with one real call: hourly temperature_2m, apparent_temperature, precipitation_probability, weather_code; timeformat=unixtime gives
     each hour as seconds (so a daylight saving change cannot shift the hour); forecast_days=16 reaches the end of today plus 15 days. */
  const WX_FIELDS = "temperature_2m,apparent_temperature,precipitation_probability,weather_code";
  const WX_DAYS = 16;
  const WX_TEXT = { loading: "Checking the weather…", far: "No forecast yet for that day.", none: "Weather is not available right now." };
  /** Two decimals (about 1 km): all the page tells Open-Meteo about where he is. */
  const r2 = (n) => { const s = Number(n).toFixed(2); return s === "-0.00" ? "0.00" : s; };
  /** The rounded point of a place with coordinates, or null. */
  function weatherPlace(o) {
    if (!hasXY(o)) return null;
    return { lat: r2(o.lat), lng: r2(o.lng) };
  }
  /** The key one answer is kept under: the rounded point. "" with no pin. */
  function weatherKey(o) { const p = weatherPlace(o); return p ? p.lat + "," + p.lng : ""; }
  /** The Open-Meteo address: the rounded From point, the hourly fields, the time zone, the day count. Nothing else. "" with no pin. */
  function weatherUrl({ lat, lng, tz }) {
    const p = weatherPlace({ lat, lng}); if (!p) return "";
    return "https://api.open-meteo.com/v1/forecast?latitude=" + p.lat + "&longitude=" + p.lng + "&hourly=" + WX_FIELDS +
      "&timezone=" + encodeURIComponent(tz) + "&timeformat=unixtime&forecast_days=" + WX_DAYS;
  }
  /** WMO weather code (open-meteo.com/en/docs) to an icon and plain words. An unknown code keeps a plain icon and no words.
      The optional third entry marks the codes that mean rain or snow; the two lists below are read from it, not repeated. */
  const WX_CODES = {
    0: ["☀️", "clear"], 1: ["🌤️", "mostly clear"], 2: ["⛅", "partly cloudy"], 3: ["☁️", "overcast"], 45: ["🌫️", "fog"], 48: ["🌫️", "fog"],
    51: ["🌦️", "light drizzle", "rain"], 53: ["🌦️", "drizzle", "rain"], 55: ["🌦️", "heavy drizzle", "rain"], 56: ["🌧️", "freezing drizzle", "rain"], 57: ["🌧️", "freezing drizzle", "rain"],
    61: ["🌧️", "light rain", "rain"], 63: ["🌧️", "rain", "rain"], 65: ["🌧️", "heavy rain", "rain"], 66: ["🌧️", "freezing rain", "rain"], 67: ["🌧️", "freezing rain", "rain"],
    71: ["🌨️", "light snow", "snow"], 73: ["🌨️", "snow", "snow"], 75: ["🌨️", "heavy snow", "snow"], 77: ["🌨️", "snow grains", "snow"],
    80: ["🌦️", "light showers", "rain"], 81: ["🌦️", "showers", "rain"], 82: ["🌧️", "heavy showers", "rain"], 85: ["🌨️", "snow showers", "snow"], 86: ["🌨️", "heavy snow showers", "snow"],
    95: ["⛈️", "thunderstorm", "rain"], 96: ["⛈️", "thunderstorm with hail", "rain"], 97: ["⛈️", "thunderstorm", "rain"], 99: ["⛈️", "thunderstorm with hail", "rain"] };
  function weatherWords(code) { const x = WX_CODES[code]; return x ? { icon: x[0], words: x[1] } : { icon: "🌡️", words: "" }; }
  const HOUR = 3600000;
  /** The hour of the answer to read for instant `at`: the entry nearest to it, within half an hour (half past goes to the later hour). null when
      the answer has none (before its first hour or after its last) or is not the shape asked for. */
  function pickHour(res, at) {
    const h = res && res.hourly, t = h && h.time;
    if (!Array.isArray(t) || !Number.isFinite(at)) return null;
    let best = -1, gap = Infinity;
    t.forEach((s, i) => { const d = Math.abs(s * 1000 - at); if (Number.isFinite(d) && (d < gap || (d === gap && s * 1000 > t[best] * 1000))) { gap = d; best = i; } });
    if (best < 0 || gap > HOUR / 2) return null;
    const v = (k) => { const x = h[k] && h[k][best]; return Number.isFinite(x) ? x : null; };
    const temp = v("temperature_2m"); if (temp == null) return null;
    return { temp, feels: v("apparent_temperature"), pop: v("precipitation_probability"), code: v("weather_code") };
  }
  /** Why no hour could be read: "far" when the instant is after the last hour the answer holds, else "none". */
  function missingHour(res, at) {
    const t = res && res.hourly && res.hourly.time;
    return Array.isArray(t) && t.length && at > t[t.length - 1] * 1000 ? "far" : "none";
  }
  /** (d36) One rule for "the block is over": its end is known and is now or earlier. The directions and the weather both ask it. */
  const blockEnded = (end, now) => Number.isFinite(end) && end <= now;
  /** "ended": the block is over, so no box at all. "far": the day is past what the forecast reaches (today and 15 days more, on the calendar's
      clock). Otherwise "ok". */
  function weatherWindow({ at, end, now, tz }) {
    if (blockEnded(end, now)) return "ended";
    return C().wall(at, tz).day > C().addDays(C().wall(now, tz).day, WX_DAYS - 1) ? "far" : "ok";
  }
  /** How much of the trip is outside: the whole of a walk, the walking legs of transit, nothing said for a drive. null when none or no way. */
  function outsideMinutes(chip, way) {
    if (!usable(way)) return null;
    let n = null;
    if (chip === "commute") n = way.minutes;
    else if (chip === "transit") n = (way.steps || []).filter((x) => x && x.kind === "walk" && Number.isFinite(x.minutes)).reduce((a, x) => a + x.minutes, 0);
    return n > 0 ? Math.round(n) : null;
  }
  const codesOf = (kind) => new Set(Object.keys(WX_CODES).filter((c) => WX_CODES[c][2] === kind).map(Number));
  const RAIN = codesOf("rain"), SNOW = codesOf("snow");
  /** One tip line, or "": rain or snow is likely at that hour (the words say so, or the chance is 50 percent or more). The minutes outside
      ride on the tip and never stand alone. */
  function weatherTip(hr, outside) {
    if (!hr) return "";
    const snow = SNOW.has(hr.code), rain = RAIN.has(hr.code), likely = Number.isFinite(hr.pop) && hr.pop >= 50;
    let tip = "";
    if (snow || (!rain && likely && hr.temp <= 0)) tip = "Snow is likely. Dress for it.";
    else if (rain || likely) tip = "Bring an umbrella.";
    return tip && Number.isFinite(outside) && outside >= 1 ? tip + ` About ${Math.round(outside)} min of the trip is outside.` : tip;
  }
  const deg = (x) => { const r = Math.sign(x) * Math.round(Math.abs(x)); return (r === 0 ? 0 : r) + "°"; };
  /** What the box says: icon, big line "3° · light rain", the small words after it ("feels like 0° when you leave"), and the tip. */
  function weatherCard({ hr, leaving, outside }) {
    const w = weatherWords(hr.code), when = leaving ? "when you leave" : "when the block starts";
    return { icon: w.icon, big: deg(hr.temp) + (w.words ? " · " + w.words : ""),
      small: Number.isFinite(hr.feels) ? `feels like ${deg(hr.feels)} ${when}` : when,
      tip: weatherTip(hr, outside) };
  }
  /** An answer kept in memory is fresh for 30 minutes; a failed ask is remembered for 2 so a repaint does not ask again at once. */
  const wxFresh = (e, now) => !!e && now - e.at < (e.fail ? 2 : 30) * 60000;

  /* ---------- the tidy panel (Junyan, 2026-11-25, d36, d37, d40) ---------- */
  /** The one quiet line under Leave by: "Checked 10:45 am", or "Checked by itself 10:45 am" when the page's own check made the answer. */
  function checkedLine({ at, auto, fmt }) {
    const t = Number.isFinite(at) ? clean(fmt(at)) : "";
    return t ? `Checked ${auto ? "by itself " : ""}${t}` : "";
  }
  const lowerWords = (s) => clean(String(s || "").toLowerCase().replace(/[.,]/g, " ").replace(/[^a-z0-9\s]/g, " ")).split(" ").filter(Boolean)
    .map((w) => ({ st: "street", ave: "avenue", rd: "road", blvd: "boulevard", dr: "drive", hwy: "highway", pkwy: "parkway", cres: "crescent", ln: "lane", ct: "court", w: "west", e: "east", n: "north", s: "south" }[w] || w)).join(" ");
  /** A drive closure is on the route when the street it names is one of the roads of the chosen way (same words, abbreviations ignored).
      The server's closure title is "<road> is closed ...", and a way's roads come from the same directions answer. Nothing else is guessed. */
  function onRoute(alert, way, chip) {
    if (chip !== "drive" || !alert || alert.kind !== "closure" || !way || !Array.isArray(way.roads)) return false;
    const road = lowerWords(String(alert.title || "").replace(/\s+is closed\b.*$/i, ""));
    return !!road && way.roads.some((r) => lowerWords(r && r.road) === road);
  }
  /** What one Heads up alert shows: a short line (on your route, until when) and whether the long description waits behind a tap.
      A description that is already short is the line itself. */
  function alertLine(a, { onRoute: on = false } = {}) {
    const detail = clean(a && a.detail), until = /^(Until [^.]+)\./.exec(detail), rest = until ? clean(detail.slice(until[0].length)) : detail;
    const parts = [on ? "On your route" : "", until ? until[1] : ""].filter(Boolean);
    if (!parts.length && detail && detail.length <= 60) return { short: detail, expandable: false, detail: "" };
    const expandable = !!rest;
    return { short: parts.join(" · ") || (expandable ? "Tap for details" : ""), expandable, detail: expandable ? detail : "" };
  }
  const NO_ROUTE = "Google found no route.";
  /** (d37) The words for a way with no directions: when Google found no route and the To has no pin, say which place it cannot find. */
  function noRouteText({ err, to, noPin }) {
    const e = clean(err), name = clean(to);
    if (e === NO_ROUTE && noPin && name) return `Google cannot find "${name}". Tap To and pick the real place.`;
    return e || "No directions for this way.";
  }

  /* (d45, Junyan, 2026-11-25: "45 yes I want to be able to see it still") The directions he was using stay on screen once the block is
     over, and a re-check that comes back not ok never replaces a good answer for the same trip. Pure rules; the page only draws them. */
  /** The ok answer the page holds for this same trip (same From, To and arrive time = same sig): the one in memory, else the one kept in
      this browser. {res, sig} or null. An answer that is not ok, or for another trip, is never returned. */
  function keptAnswer({ mem, stored, sig }) {
    const ok = (x) => !!sig && !!x && !!x.res && x.res.state === "ok" && x.sig === sig;
    return ok(mem) ? { res: mem.res, sig } : ok(stored) ? { res: stored.res, sig } : null;
  }
  /** What a block that is over shows: show "answer" with the kept directions and "Checked TIME", or "none" (nothing at all). It never offers a Check again. */
  function endedView({ kept, fmt }) {
    const at = kept && kept.res ? kept.res.checkedAt : NaN, t = Number.isFinite(at) ? clean(fmt(at)) : "";
    return { show: kept ? "answer" : "none", checked: kept && t ? "Checked " + t : "" };
  }
  /** Does a new answer replace the one held? Always, unless it is not ok and the held one is ok for the same trip (then the good one stays). */
  const replacesHeld = ({ held, heldSig, sig, res }) => !!res && (res.state === "ok" || !(held && held.state === "ok" && !!sig && heldSig === sig));
  /** (Junyan, 2026-11-25, 53) After a reload the page holds nothing, so a first check that fails (not ok, or no answer at all) falls back to the good
      answer this browser kept for the same trip. {res, sig} or null: null when the page already holds an ok answer for this trip (it keeps that one),
      when nothing is kept, or when what is kept is for another trip or not ok. */
  function restoredAfterFail({ held, heldSig, stored, sig }) {
    if (held && held.state === "ok" && !!sig && heldSig === sig) return null;
    return keptAnswer({ mem: null, stored, sig });
  }
  /** The words for an answer that is not ok (the server's own message when it sent one). */
  const notOkText = (res) => (res && res.state === "no-key" ? "Directions need the Google key" : (res && res.message) || "Directions are not available.");

  root.CalCommute = { padTrip, suggTrip, legKey, legsToAsk, legArriveBy, aheadOf, tripMinutes, tripCachePrune, keptAnswer, endedView, replacesHeld, restoredAfterFail, notOkText, checkedLine, onRoute, alertLine, noRouteText, blockEnded, missingHour, RAIN_CODES: RAIN, SNOW_CODES: SNOW, arriveTarget, leaveBy, tripView, EARLY_CHOICES, earlyMin, bestWay, quickerThan, alertsFor, groupAlerts, leaveShift, autoCheckDue, decodePolyline, WAY, CHIP, mapsLink, organicMapsLink, placesAskable, readSuggestions, readPlace, locationText, keepPlace, alreadyKept, savedChips, removableChip, anyRemovable, rowText, weatherUrl, weatherPlace, weatherKey, weatherWords, pickHour, weatherWindow, outsideMinutes, weatherTip, weatherCard, wxFresh, WX_TEXT, titleKey, rememberPlace, isGym, rememberName, titleMemory, placeNameOf, isWebLink, eventPlace, commuteSuggestions, defaultMode, inToronto, pickMode, titleForMode, locationKey, canRememberLocation, rememberLocation, locationMemory, forgetLine, rememberToast, nextEvent, target, needsAsk, samePlace, previousPlace, fromFor, stepDur, placeKey, fitSize, TRAVELMODE };
})(typeof window !== "undefined" ? window : globalThis);
