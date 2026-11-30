// node --test still/test/calendar-look.test.mjs
// Junyan, 2026-11-11: "the colours are a bit confusing. Give me a complete colour and visual redesign to make it much
// more professional and exciting", and "the month and stuff fade out on the top edge so it needs to be clean".
// Then, the same day: "Can you give me three more colour schemes. Make it really inspirational for a dancer and
// business owner". Then, on the one light look, Studio Morning: "How about a dark version instead?" (Studio Evening).
// Then, with a screenshot of Studio Morning and a picture of a charcoal header reading "November 2026": "Let's go wtih
// the calendar mode with the night mode for when it's night".
// The page had four looks. Stage Lights and Velvet & Brass were dropped on 2026-11-29 (Junyan, wf23: "Drop the velget
// and brass and stage lightsas I don't like them at all."), so it has two (calendar-core.js LOOKS): Studio (the
// default; its day half is Studio Morning and its night half a neutral charcoal, picked by the sun) and Ink (the plain
// :root block), each face one :root[data-look="..."] block of variables over Ink's. Every face is checked here the same way: each
// block type a clearly different colour in the same family as Ink, the "now" accent never mistaken for a type,
// readable text on every event card (past ones too), solid bars, and nothing but colours changed.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import "../calendar-core.js";
const C = globalThis.CalCore;

const html = fs.readFileSync(fileURLToPath(new URL("../calendar.html", import.meta.url)), "utf8");
const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>"));
const head = html.slice(0, html.indexOf("</head>"));
const varsOf = (body) => Object.fromEntries([...body.matchAll(/--([\w-]+):([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const base = varsOf(css.match(/:root\{([\s\S]*?)\}/)[1]);
const blockOf = (id) => { const m = css.match(new RegExp(`:root\\[data-look="${id}"\\]\\{([^}]*)\\}`)); return m && m[1]; };
/** The variables a look ends up with: Ink's, with its own block on top. */
const varsFor = (id) => (id === "ink" ? base : { ...base, ...varsOf(blockOf(id) || "") });
const resolver = (vars) => (v) => { let x = v; for (let i = 0; i < 6; i++) { const m = /^var\(--([\w-]+)\)$/.exec(x); if (!m) break; x = vars[m[1]]; } return x; };
const hex = (h) => { const n = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16)); };
/** color-mix(in srgb, a p, b): plain sRGB mixing, as the browser does it. */
const mix = (a, p, b) => a.map((x, i) => x * p + b[i] * (1 - p));
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = (rgb) => { const [r, g, b] = rgb.map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
function lab(rgb) {
  const [r, g, b] = rgb.map(lin), f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}
/** How different two colours look (CIEDE2000). About 2 is just visible; Ink's two closest block types are 12 apart. */
function deltaE(c1, c2) {
  const [L1, a1, b1] = lab(c1), [L2, a2, b2] = lab(c2), rad = Math.PI / 180;
  const Cb = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2, G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const ap1 = (1 + G) * a1, ap2 = (1 + G) * a2, Cp1 = Math.hypot(ap1, b1), Cp2 = Math.hypot(ap2, b2);
  const hue = (y, x) => { const v = Math.atan2(y, x) / rad; return v < 0 ? v + 360 : v; }, hp1 = hue(b1, ap1), hp2 = hue(b2, ap2);
  let dh = hp2 - hp1; if (Cp1 * Cp2 === 0) dh = 0; else if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
  const dL = L2 - L1, dC = Cp2 - Cp1, dH = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin(dh * rad / 2), Lb = (L1 + L2) / 2, Cpb = (Cp1 + Cp2) / 2;
  let hb = hp1 + hp2; if (Cp1 * Cp2 !== 0) { if (Math.abs(hp1 - hp2) > 180) hb += hp1 + hp2 < 360 ? 360 : -360; hb /= 2; }
  const T = 1 - 0.17 * Math.cos((hb - 30) * rad) + 0.24 * Math.cos(2 * hb * rad) + 0.32 * Math.cos((3 * hb + 6) * rad) - 0.2 * Math.cos((4 * hb - 63) * rad);
  const SL = 1 + 0.015 * (Lb - 50) ** 2 / Math.sqrt(20 + (Lb - 50) ** 2), SC = 1 + 0.045 * Cpb, SH = 1 + 0.015 * Cpb * T;
  const RT = -2 * Math.sqrt(Cpb ** 7 / (Cpb ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((hb - 275) / 25) ** 2)) * rad);
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}
const hueChroma = (rgb) => { const [, a, b] = lab(rgb); return [(Math.atan2(b, a) * 180 / Math.PI + 360) % 360, Math.hypot(a, b)]; };
const kinds = C.KINDS.map(([k]) => k);
const pctOf = (vars, name) => { const v = resolver(vars)(vars[name]); assert.match(v, /^\d+%$/, `--${name}`); return parseFloat(v) / 100; };
const colour = (vars, name) => { const v = resolver(vars)(vars[name]); assert.match(v, /^#[0-9a-f]{6}$/i, `--${name} = ${v}`); return hex(v); };
const plain = css.replace(/:root(\[data-look="[\w-]+"\])?\{[^}]*\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
/** Every rule's declarations, by its exact selector text (a selector written twice keeps both bodies). */
const RULES = new Map();
for (const m of plain.matchAll(/([^{}]+)\{([^{}]*)\}/g)) { const s = m[1].trim(); RULES.set(s, (RULES.has(s) ? RULES.get(s) + ";" : "") + m[2].trim()); }
const rule = (sel) => { assert.ok(RULES.has(sel), `the rule ${sel}`); return RULES.get(sel); };
/** One declaration's value from a rule, "" when the rule does not set it. */
const decl = (sel, prop) => (new RegExp(`(?:^|;)\\s*${prop}:([^;]+)`).exec(rule(sel)) || [0, ""])[1].trim();
const HIS = ":not(.her):not(.ghost):not(.draft)";   // a card of his that is saved: not Caney's, not a Suggested block, not a new unsaved one
const RING = `.ev${HIS} b::before`, TICK = `.ev.done${HIS} b::before,.day.past .ev${HIS} b::before`;

/** Split at the commas that are not inside brackets. */
const parts = (str) => { const out = []; let d = 0, cur = ""; for (const ch of str) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && !d) { out.push(cur.trim()); cur = ""; } else cur += ch; } out.push(cur.trim()); return out; };
/** A share as the rules write it: 17%, var(--tint), calc(var(--tint) + 4%). */
const share = (expr, vars) => {
  const x = expr.trim(); let m;
  if ((m = /^([\d.]+)%$/.exec(x))) return m[1] / 100;
  if ((m = /^var\(--([\w-]+)\)$/.exec(x))) { assert.ok(m[1] in vars, `--${m[1]}`); return share(vars[m[1]], vars); }
  if ((m = /^calc\((.+) ([+-]) ([\d.]+)%\)$/.exec(x))) return share(m[1], vars) + (m[2] === "+" ? 1 : -1) * m[3] / 100;
  return assert.fail(`not a share: ${expr}`);
};
/** A colour worked out as the browser does it: a hex, a variable, or color-mix(in srgb, a share, b). `c` is the card's own colour (--c). */
const paint = (expr, vars, c) => {
  const x = expr.trim(); let m;
  if (/^#[0-9a-f]{6}$/i.test(x)) return hex(x);
  if (x === "var(--c)") { assert.ok(c, "var(--c) needs the card's colour"); return c; }
  if ((m = /^var\(--([\w-]+)\)$/.exec(x))) { assert.ok(m[1] in vars, `--${m[1]}`); return paint(vars[m[1]], vars, c); }
  if ((m = /^color-mix\(in srgb,(.+)\)$/.exec(x))) {
    const [a, b] = parts(m[1]), am = /^(.*\S) +([\d.]+%|var\(--[\w-]+\)|calc\(.+\))$/.exec(a);
    assert.ok(am && b, `a mix of two colours: ${x}`);
    return mix(paint(am[1], vars, c), share(am[2], vars), paint(b, vars, c));
  }
  return assert.fail(`not a colour this file can work out: ${expr}`);
};
/** The two bands of a striped card: repeating-linear-gradient(135deg, one 0 6px, two 6px 12px). */
const bandsOf = (sel, vars, c) => {
  const m = /^repeating-linear-gradient\((.+)\)$/.exec(decl(sel, "background"));
  assert.ok(m, `${sel} is striped`);
  const [angle, one, two] = parts(m[1]);
  assert.equal(angle, "135deg");
  assert.match(one, / 0 6px$/); assert.match(two, / 6px 12px$/);
  return [one.replace(/ 0 6px$/, ""), two.replace(/ 6px 12px$/, "")].map((x) => paint(x, vars, c));
};
const DONE = ".ev.done:not(.ghost),.day.past .ev:not(.ghost)", DONE_HOVER = ".ev.done:not(.ghost):hover,.day.past .ev:not(.ghost):hover";
const DASH = ".ev.draft,.day.past .ev.draft,.day.past .ev.draft:hover,.ev.ghost";
const STRIPES = [["coming", ".ev.k-commute:not(.ghost)"], ["coming, hovered", ".ev.k-commute:not(.ghost):hover"],
  ["finished", ".ev.done.k-commute:not(.ghost),.day.past .ev.k-commute:not(.ghost)"], ["finished, hovered", ".ev.done.k-commute:not(.ghost):hover,.day.past .ev.k-commute:not(.ghost):hover"]];


/** Every face the page can wear: Ink (the plain :root), the other looks, and the two halves of Studio. Each face has
    the swatch / theme-color data from LOOKS. */
const FACES = C.LOOKS.flatMap((l) => (l.day ? [[l.day.face, l.day], [l.night.face, l.night]] : [[l.id, l]]));
const faceIds = FACES.map(([f]) => f);
const dataOf = (id) => FACES.find(([f]) => f === id)[1];
const rgbaOf = (s) => { const m = /^rgba?\(([^)]*)\)$/.exec(s); assert.ok(m, s); const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return [p.slice(0, 3), p[3] ?? 1]; };
const at = (iso) => Date.parse(iso);
const TOR = "America/Toronto";

test("the looks: Studio first and the default, then Ink, and no other", () => {
  assert.deepEqual(C.LOOKS.map((l) => l.name), ["Studio", "Ink"]);
  assert.equal(C.lookId(null), "studio"); assert.equal(C.lookId("nonsense"), "studio");
  for (const id of ["ink", "studio"]) assert.equal(C.lookId(id), id);
  assert.deepEqual(faceIds, ["studio-day", "studio-night", "ink"]);
  for (const id of faceIds.filter((f) => f !== "ink")) assert.ok(blockOf(id), `no :root[data-look="${id}"] block`);
});

/* Junyan, 2026-11-29 (wf23): "Drop the velget and brass and stage lightsas I don't like them at all." */
test("Stage Lights and Velvet & Brass are gone: not in the Look row, no block of colours, no word of them on the page", () => {
  assert.ok(!C.LOOKS.some((l) => /stage|velvet/i.test(l.id + l.name)), "still in LOOKS");
  assert.ok(!blockOf("stage") && !blockOf("velvet"), "a block of their colours is left in the CSS");
  assert.deepEqual([...css.matchAll(/data-look="([\w-]+)"/g)].map((m) => m[1]), ["studio-day", "studio-night"], "the only look blocks");
  assert.doesNotMatch(html, /Stage Lights|Velvet|data-look="(stage|velvet)"/);
});

test("a device that saved a dropped look opens in Studio, on the first paint too, and the saved word is never put on the page", () => {
  const box = (init) => { const m = new Map(Object.entries(init)); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const noon = at("2026-11-11T12:00:00-05:00"), late = at("2026-11-11T22:00:00-05:00");
  for (const old of ["stage", "velvet"]) {
    assert.equal(C.lookId(old), "studio", `lookId(${old})`);
    /* the hard case: the one-time reset already ran on this device, and he tapped the look after it */
    const s = box({ "cal-look": old, "cal-look-reset": C.LOOK_RESET });
    assert.equal(C.startLook(s), "studio", `saved ${old} after the reset`);
    assert.deepEqual(C.lookFace(C.startLook(s), noon, TOR), { face: "studio-day", theme: "#fffdf9", scheme: "light" }, "the head script's face by day");
    assert.deepEqual(C.lookFace(old, late, TOR), { face: "studio-night", theme: "#262626", scheme: "dark" }, "and by night");
  }
  assert.match(head, /id = CalCore\.startLook\(localStorage\)[^\n]*\n[^\n]*\n\s*var f = CalCore\.lookFace\(id, Date\.now\(\), tz\);\n\s*if \(f\.face\) document\.documentElement\.dataset\.look = f\.face;/, "the head puts on the face lookFace gives, never the saved word");
  assert.match(html, /look: C\.lookId\(store\.get\("cal-look"\)\)/, "the page's own copy of the look goes through lookId too");
  assert.equal(C.LOOK_RESET, "2026-11-11-studio", "no new reset: a saved Ink stays Ink");
});

test("a saved Studio Morning or Studio Evening opens in Studio; Studio Evening is gone", () => {
  assert.equal(C.lookId("morning"), "studio");
  assert.equal(C.lookId("evening"), "studio");
  assert.ok(!C.LOOKS.some((l) => /Evening|Morning/.test(l.name)), "no Studio Evening or Studio Morning in the Look row");
  assert.ok(!blockOf("evening") && !blockOf("morning"), "no old blocks left in the CSS");
  assert.doesNotMatch(html, /Studio Evening/);
});

test("once on every device, the look saved while trying them is forgotten, so it opens in Studio; taps after that stick", () => {
  const box = (init) => { const m = new Map(Object.entries(init)); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  for (const old of ["stage", "velvet", "evening", "morning", "ink", null]) {
    const s = box(old ? { "cal-look": old } : {});
    assert.equal(C.startLook(s), "studio", `saved ${old}`);
    assert.equal(s.getItem("cal-look"), null);
    assert.equal(s.getItem("cal-look-reset"), C.LOOK_RESET);
    s.setItem("cal-look", "ink");
    assert.equal(C.startLook(s), "ink", "his tap after the reset is kept");
    assert.equal(C.startLook(s), "ink", "and kept on every load after");
  }
  const page = html.slice(html.indexOf("</head>"));
  assert.match(page, /store\.set\("cal-look", S\.look\)/, "a tap saves the look, Ink and Studio included");
  assert.match(head, /CalCore\.startLook\(localStorage\)/, "the reset runs in the head, before the first paint");
});

test("a look changes colours only: its block holds nothing but variables, and no look adds a rule of its own", () => {
  for (const id of faceIds.filter((f) => f !== "ink")) {
    const body = blockOf(id).replace(/\/\*[\s\S]*?\*\//g, "").trim();
    for (const decl of body.split(";").map((s) => s.trim()).filter(Boolean)) assert.match(decl, /^(--[\w-]+|color-scheme):/, `${id}: ${decl}`);
    for (const k of Object.keys(varsOf(body))) assert.ok(k in base, `${id} sets --${k}, which Ink does not have`);
  }
  const rules = [...css.matchAll(/([^{}]*data-look[^{}]*)\{([^}]*)\}/g)].map((m) => [m[1].replace(/\/\*[\s\S]*?\*\//g, "").trim(), m[2]]);
  const extra = rules.filter(([sel]) => !/^:root\[data-look="[\w-]+"\]$/.test(sel));
  assert.deepEqual(extra.map(([s]) => s), [], "a look adds a rule beyond its variables");
});

test("no colour is written outside the look variables (black shadows aside)", () => {
  const rules = css.replace(/:root(\[data-look="[\w-]+"\])?\{[^}]*\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.deepEqual(rules.match(/#[0-9a-f]{3,8}\b/gi) || [], [], "a hex colour in a rule");
  assert.doesNotMatch(rules, /rgba?\(\s*255/, "a white rgba in a rule");
  assert.doesNotMatch(rules, /(?<![-\w])white(?![-\w])/);
  const script = html.slice(html.indexOf("<script>", html.indexOf("</style>")));
  assert.doesNotMatch(script, /rgba\(255/, "the page script draws a fixed white");
});

test("big shadows and the pop-up dimmer go through --lift, so the light look can soften them", () => {
  const rules = css.replace(/:root(\[data-look="[\w-]+"\])?\{[^}]*\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(rules, /rgba?\(0[ ,]+0[ ,]+0/, "a fixed black shadow in a rule");
  for (const sel of [".ev.on{", ".modal{", "box-shadow:-20px"]) assert.match(css.slice(css.indexOf(sel)).split("}")[0], /var\(--lift\) calc\(\d+% \* var\(--lift-k\)\)/, sel);
  const day = varsFor("studio-day");
  assert.ok(parseFloat(day["lift-k"]) <= 0.5, "the cream look's shadows are at most half as strong");
  assert.notEqual(day.lift, "#000000", "and warm, not black");
  for (const id of ["ink", "studio-night"]) assert.equal(varsFor(id)["lift-k"], "1", `${id} keeps its shadows`);
});

for (const id of faceIds) {
  const vars = varsFor(id), R = resolver(vars);
  /* One colour (Junyan, 2026-11-28: "Also maybe the number of colours is just too many and a more simple design is better.", then
     "I like the monocolour"; 2026-11-29, "18 yes" to the spec). Every block type of his is the look's own blue; the type is told by its
     icon. The 15 --k-* variables stay (the page and its rules use them) and all point at one variable, --mine, set once in the plain
     :root. No look overrides it, so a look can never bring a second card colour back. */
  test(`${id}: every block type is the one colour, the look's own blue`, () => {
    assert.equal(base.mine, "var(--blue)", "--mine is the look's blue, set once in the plain :root");
    if (id !== "ink") assert.doesNotMatch(blockOf(id), /--mine:|--k-[a-z]+:|--key:/, `${id} overrides the one colour, a type colour or the key gold`);
    /* the blues, as they were before the fold (spec NOTES § 6): the fold moves no palette colour */
    const blues = { ink: "#60a5fa", "studio-day": "#2563c8", "studio-night": "#60a5fa" };
    assert.equal(R(vars.mine).toLowerCase(), blues[id], "--mine");
    const [h, c] = hueChroma(colour(vars, "mine"));
    assert.ok(h > 250 && h < 300 && c > 30, `the one colour reads as blue (hue ${h.toFixed(0)}, chroma ${c.toFixed(0)})`);
    for (const k of kinds) {
      assert.equal(vars["k-" + k], "var(--mine)", `--k-${k} should be the one colour`);
      assert.equal(R(vars["k-" + k]).toLowerCase(), blues[id], `--k-${k}`);
      assert.ok(css.includes(`.k-${k}{--c:var(--k-${k})}`), `.k-${k} still hands its colour to --c (types, icons and saved data do not change)`);
    }
    assert.equal(new Set(kinds.map((k) => R(vars["k-" + k]))).size, 1, "exactly one card colour");
  });

  test(`${id}: the now accent can never be mistaken for the one colour of his events`, () => {
    const now = colour(vars, "now");
    assert.equal(R(vars.accent), R(vars.now), "--accent and --now are one colour");
    for (const k of kinds) {
      const d = deltaE(now, colour(vars, "k-" + k));
      assert.ok(d >= 15, `--k-${k} is too close to the now colour (deltaE ${d.toFixed(1)})`);
    }
    const onAcc = colour(vars, "on-accent");
    assert.ok(contrast(onAcc, now) >= 3, `text on the accent ${contrast(onAcc, now).toFixed(2)}:1`);
    const todayText = colour(vars, "accent-ink"), todayBg = mix(now, 0.12, colour(vars, "bar"));
    assert.ok(contrast(todayText, todayBg) >= 4.5, `Today button ${contrast(todayText, todayBg).toFixed(2)}:1`);
  });

  /* The Todoist look (slice 02): the colours are read from the rules themselves and worked out as the browser mixes them, so a change
     to a rule or to a look's variables is checked, not a copy of the numbers. */
  test(`${id}: his titles and times read at 4.5:1 or better on every card: coming, hovered, finished, dashed`, () => {
    const c = colour(vars, "mine"), P = (sel, prop) => paint(decl(sel, prop), vars, c), bg = colour(vars, "bg"), bar = colour(vars, "bar");
    const title = P(".ev", "color"), time = P(".ev small", "color"), overTitle = P(DONE, "color"), overTime = P(".ev.done small,.day.past .ev small", "color");
    const cards = [["card", P(".ev", "background"), title, time], ["hovered card", P(".ev:hover", "background"), title, time],
      ["finished card", P(DONE, "background"), overTitle, overTime], ["finished card, hovered", P(DONE_HOVER, "background"), overTitle, overTime],
      ["dashed block", P(DASH, "background"), P(DASH, "color"), time], ["dashed block on a past day", P(DASH, "background"), P(DASH, "color"), overTime]];
    for (const [where, fill, t, tm] of cards) {
      assert.ok(contrast(t, fill) >= 4.5, `${where}: title ${contrast(t, fill).toFixed(2)}:1`);
      assert.ok(contrast(tm, fill) >= 4.5, `${where}: time ${contrast(tm, fill).toFixed(2)}:1`);
    }
    assert.ok(contrast(c, P(".ev", "background")) >= 3, `the ring on its card ${contrast(c, P(".ev", "background")).toFixed(2)}:1`);
    assert.ok(contrast(c, P(".ev:hover", "background")) >= 3, `the ring on a hovered card ${contrast(c, P(".ev:hover", "background")).toFixed(2)}:1`);
    const edge = paint(/dashed (.+)$/.exec(decl(DASH, "border"))[1], vars, c);
    assert.ok(contrast(edge, bg) >= 3, `the dashed outline on the page ${contrast(edge, bg).toFixed(2)}:1`);
    for (const t of ["ink", "soft"]) assert.ok(contrast(colour(vars, t), bg) >= 4.5, `--${t} on the background`);
    assert.ok(contrast(colour(vars, "faint"), bar) >= 3.9, "--faint on the bar");
  });

  test(`${id}: a finished card is paler than one still to come, and its tick reads on its circle`, () => {
    const c = colour(vars, "mine"), P = (sel, prop) => paint(decl(sel, prop), vars, c), bg = colour(vars, "bg");
    assert.ok(contrast(P(DONE, "background"), bg) < contrast(P(".ev", "background"), bg), "a finished card sits closer to the page than a coming one");
    /* On cream the two fills sit close (a paler finished fill drew as plain grey, not blue), so the grey title carries it too. */
    const greyer = contrast(P(DONE, "color"), bg) / contrast(P(".ev", "color"), bg);
    assert.ok(greyer <= 0.75, `its title is clearly greyer than a coming one's (${greyer.toFixed(2)} of its contrast)`);
    const blueLeft = deltaE(P(DONE, "background"), paint("var(--chip-done)", vars));
    assert.ok(blueLeft >= 2, `and its fill still carries some of the blue (deltaE ${blueLeft.toFixed(1)} from the plain chip)`);
    assert.ok(contrast(P(TICK, "color"), P(TICK, "background")) >= 3, `the tick on its circle ${contrast(P(TICK, "color"), P(TICK, "background")).toFixed(2)}:1`);
  });

  test(`${id}: the all-day pill and the Month view's all-day chip are the same quiet card, and their titles read at 4.5:1 or better`, () => {
    const c = colour(vars, "mine"), P = (sel, prop) => paint(decl(sel, prop), vars, c);
    for (const sel of [".pill", ".mday .p.ad"]) {
      assert.equal(decl(sel, "background"), decl(".ev", "background"), `${sel}: the card's own fill`);
      assert.equal(decl(sel, "color"), "var(--ink)", `${sel}: the title is the plain ink`);
      assert.doesNotMatch(rule(sel), /inset/, `${sel}: no bar down the left`);
      assert.ok(contrast(P(sel, "color"), P(sel, "background")) >= 4.5, `${sel}: title ${contrast(P(sel, "color"), P(sel, "background")).toFixed(2)}:1`);
    }
  });

  test(`${id}: bars are opaque and the swatch, theme colour and CSS agree`, () => {
    const L = dataOf(id);
    assert.match(R(vars.bar), /^#[0-9a-f]{6}$/i, "--bar is opaque");
    assert.equal(L.theme.toLowerCase(), R(vars.bar).toLowerCase(), "theme-color is the header bar");
    assert.equal(L.bg.toLowerCase(), R(vars.bg).toLowerCase(), "swatch background");
    assert.equal(L.accent.toLowerCase(), R(vars.now).toLowerCase(), "swatch accent");
    assert.equal(L.ink.toLowerCase(), R(vars.ink).toLowerCase(), "swatch ink");
    const scheme = id === "ink" ? /color-scheme:(\w+)\}?\s*$/.exec(css.match(/:root\{([\s\S]*?)\}/)[1])[1] : (/color-scheme:(\w+)/.exec(blockOf(id)) || [0, "dark"])[1];
    assert.equal(L.scheme, scheme, "light or dark, for the form controls and the meta tag");
  });

  test(`${id}: the strip behind the iPhone clock is the header bar's colour, so the top and the header row match`, () => {
    // Junyan, 2026-11-18, iPhone screenshot of the home screen app: the strip behind the clock was a dark brown fading to
    // near black while the header row below it was cream. The strip is now the header colour (or see-through, which shows
    // the body, and the body is --bar).
    const st = R(vars.status);
    if (st === "transparent") return;   // shows the body, pinned to --bar by the next test
    assert.equal(st.toLowerCase(), R(vars.bar).toLowerCase(), "strip colour is the header bar colour");
  });
  test(`${id}: the page behind a see-through strip is the header bar colour`, () => {
    assert.match(css, /\nbody\{background:var\(--bar\);/);
  });
}

test("the past-event rule dims by colour, never by see-through", () => {
  const rules = css.replace(/:root(\[data-look="[\w-]+"\])?\{[^}]*\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(rules, /\.ev\.done\{[^}]*opacity/);
  assert.doesNotMatch(rules, /\.day\.past \.ev[,{][^}]*opacity/);
  assert.equal(rule(DONE), "background:color-mix(in srgb,var(--c) var(--tint-done),var(--chip-done));color:var(--dim-ink)", "a paler chip with less of the colour, and a grey title");
  for (const sel of RULES.keys()) if (/\.ev\b/.test(sel) && !/\.dragging|\.ei\b/.test(sel)) assert.doesNotMatch(RULES.get(sel), /opacity/, `${sel}: a card is never see-through`);
});

test("the top and bottom bars are solid: no blur, no see-through backgrounds, no sky gradient", () => {
  assert.doesNotMatch(css, /backdrop-filter/);
  assert.doesNotMatch(css, /--sky|background-attachment:fixed/);
  for (const sel of [".bar{", ".dhead{", ".corner{"]) {
    const body = css.slice(css.indexOf(sel)).split("}")[0];
    assert.match(body, /background:var\(--bar\)/, `${sel} background`);
  }
});

test("a phone has no New task bar at the bottom; the computer keeps its box (Junyan, 2026-11-12, d1)", () => {
  const phone = css.slice(css.indexOf("@media (max-width:760px){"));
  assert.match(phone.slice(0, phone.indexOf("\n}")), /\.drop\{display:none\}/, "hidden on a phone");
  assert.match(css, /\.drop\{position:fixed;left:calc\(var\(--rail\) \+ 14px\)/, "the computer's box stays bottom left");
  assert.match(phone, /\.sc\{padding-bottom:env\(safe-area-inset-bottom,0px\)\}/, "the hours no longer leave room for the bar");
});

test("the look is put on before the page is drawn, with its theme colour", () => {
  const style = head.indexOf("<style>"), core = head.indexOf('<script src="calendar-core.js'), apply = head.indexOf("startLook");
  assert.ok(core > 0 && core < style, "calendar-core.js loads in the head, before the styles");
  assert.ok(apply > core && apply < style, "the saved look is read in the head");
  const s = head.slice(core, style);
  assert.match(s, /lookFace\(id, Date\.now\(\), tz\)/);
  assert.match(s, /dataset\.look/);
  assert.match(s, /theme-color/);
  assert.match(s, /localStorage\.getItem\("cal-tz"\)/, "the calendar's own time zone picks the city");
  assert.doesNotMatch(html.slice(html.indexOf("</head>")), /<script src="calendar-core\.js/, "loaded once");
  const v = /calendar-core\.js\?v=(\d+)"/.exec(head);
  assert.ok(v && +v[1] >= 14, "the stamp moved on, so a phone does not keep the old core");
});

test("Studio's night half is a neutral charcoal like his picture, with the same coral family as the day half", () => {
  const n = varsFor("studio-night"), d = varsFor("studio-day");
  for (const t of ["bg", "bar", "raise", "ink", "soft"]) { const [, c] = hueChroma(colour(n, t)); assert.ok(c < 1.5, `--${t} has no tint (chroma ${c.toFixed(1)})`); }
  assert.ok(deltaE(colour(n, "bg"), hex("#1c1c1c")) < 3, "page about #1c1c1c");
  assert.ok(deltaE(colour(n, "ink"), hex("#e6e6e6")) < 3, "text about #e6e6e6");
  const [lb] = lab(colour(n, "bg")), [lbar] = lab(colour(n, "bar"));
  assert.ok(lbar - lb >= 2 && lbar - lb <= 8, `the header and bottom bar a touch lifted (L ${lb.toFixed(1)} to ${lbar.toFixed(1)})`);
  const [hd] = hueChroma(colour(d, "now")), [hn] = hueChroma(colour(n, "now"));
  assert.ok(Math.abs(hd - hn) <= 15, `one coral family (hue ${hd.toFixed(0)} by day, ${hn.toFixed(0)} by night)`);
  assert.ok(lab(colour(n, "now"))[0] > lab(colour(d, "now"))[0] + 10, "brighter at night");
  assert.ok(deltaE(colour(n, "bg"), colour(varsFor("ink"), "bg")) >= 4, "night apart from Ink");
});

test("Studio's day half is Studio Morning exactly as PR 125 shipped it", () => {
  const was = { amber: "#9a7d00", orange: "#a35a0a", lime: "#4f9418", emerald: "#14946a", cyan: "#0e8fa3", blue: "#2563c8", indigo: "#6358d0",
    purple: "#9a46c8", pink: "#c7317f", slate: "#5f6f86", sand: "#a1865a", stone: "#857d77", red: "#c42b3c", bg: "#faf6ef", bar: "#fffdf9",
    raise: "#f4eee4", raise2: "#e8dfd1", ink: "#1f1b16", soft: "#5e554a", faint: "#736a5e", now: "#d24a22", "on-accent": "#ffffff",
    "accent-ink": "#b23a17", status: "#fffdf9" };
  const d = varsFor("studio-day");
  for (const [k, v] of Object.entries(was)) assert.equal(resolver(d)(d[k]), v, `--${k}`);
});

test("Studio follows the sun in Toronto: summer and winter, just before and just after sunrise and sunset", () => {
  const fmt = (ms) => new Date(ms).toLocaleTimeString("en-CA", { timeZone: TOR, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  // Published times for Toronto (NRC sunrise/sunset tables), to within 3 minutes.
  const near = (ms, hhmm) => { const [h, m] = fmt(ms).split(":").map(Number), [H, M] = hhmm.split(":").map(Number); return Math.abs(h * 60 + m - (H * 60 + M)) <= 3; };
  for (const [day, rise, set] of [["2026-06-21", "05:36", "21:03"], ["2026-12-21", "07:48", "16:43"], ["2026-11-11", "07:05", "16:56"]]) {
    const s = C.sunTimes(day, C.placeOf(TOR));
    assert.ok(near(s.rise, rise), `${day} sunrise ${fmt(s.rise)}, about ${rise}`);
    assert.ok(near(s.set, set), `${day} sunset ${fmt(s.set)}, about ${set}`);
    const M = 60000;
    assert.equal(C.sunHalf(s.rise - M, TOR), "night", `${day} a minute before sunrise`);
    assert.equal(C.sunHalf(s.rise + M, TOR), "day", `${day} a minute after sunrise`);
    assert.equal(C.sunHalf(s.set - M, TOR), "day", `${day} a minute before sunset`);
    assert.equal(C.sunHalf(s.set + M, TOR), "night", `${day} a minute after sunset`);
  }
  assert.equal(C.sunHalf(at("2026-07-01T04:00:00Z"), TOR), "night", "midnight in summer");
  assert.equal(C.sunHalf(at("2026-01-15T17:00:00Z"), TOR), "day", "noon in winter");
  assert.equal(C.sunHalf(at("2026-06-21T21:00:00-04:00"), TOR), "day", "9 pm on the longest day is still light");
  assert.equal(C.sunHalf(at("2026-12-21T17:00:00-05:00"), TOR), "night", "5 pm on the shortest day is dark");
});

test("the city comes from the calendar's time zone, Toronto when unknown; the same instant can be day in one and night in another", () => {
  assert.deepEqual(C.placeOf("Somewhere/Else"), C.placeOf(TOR));
  assert.deepEqual(C.placeOf("UTC"), C.placeOf(TOR));
  const t = at("2026-11-11T15:00:00Z"); // 10 am in Toronto, 3 pm in London, midnight in Tokyo
  assert.equal(C.sunHalf(t, "Europe/London"), "day");
  assert.equal(C.sunHalf(t, "Asia/Tokyo"), "night");
  assert.equal(C.sunHalf(t, TOR), "day");
});

test("lookFace: Studio wears its day or night half, Ink always the plain page", () => {
  const noon = at("2026-11-11T12:00:00-05:00"), late = at("2026-11-11T22:00:00-05:00");
  assert.deepEqual(C.lookFace("studio", noon, TOR), { face: "studio-day", theme: "#fffdf9", scheme: "light" });
  assert.deepEqual(C.lookFace("studio", late, TOR), { face: "studio-night", theme: "#262626", scheme: "dark" });
  assert.deepEqual(C.lookFace(null, late, TOR), C.lookFace("studio", late, TOR), "no saved look is Studio");
  assert.deepEqual(C.lookFace("evening", noon, TOR), C.lookFace("studio", noon, TOR));
  for (const t of [noon, late]) {
    assert.deepEqual(C.lookFace("ink", t, TOR), { face: null, theme: "#14171e", scheme: "dark" });
  }
});

test("the page flips Studio by itself: on its 30 s timer, when it comes back into view, and on a time zone change", () => {
  const page = html.slice(html.indexOf("</head>"));
  assert.match(page, /setInterval\(\(\) => \{ showLook\(\);/);
  assert.match(page, /visibilitychange", \(\) => \{ if \(!document\.hidden\) showLook\(\); \}/);
  assert.match(page, /t\.id === "tz1"\) \{[^\n]*showLook\(\)/);
  assert.match(page, /function showLook\(\) \{\n  const f = C\.lookFace\(S\.look, Date\.now\(\), S\.tz\)/);
});

test("the Look row: Studio first with a split cream and charcoal swatch, one swatch per look, and a tap saves it", () => {
  assert.match(html, /stGroup\("Look", `<div class="st-card looks" role="group" aria-label="Look">/);   // a card of its own since the Settings cards (li7)
  assert.match(html, /button\[data-look\]/, "the click handler picks up a swatch tap");
  assert.match(html, /lk-chip \$\{l\.day \? "split" : ""\}/);
  assert.match(css, /\.lk-chip\.split\{[^}]*var\(--lk-bg2\)/);
});

/* The tiles drew three bars in three block colours (amber, cyan, pink), from the days when each block type had its own colour.
   Every event of his is the look's blue now, so a tile shows that blue (slice 03, with wf23). */
test("a look tile shows that look's own blue: the tile's blue is the look's --blue, and the old three block colours are gone", () => {
  for (const [id, d] of FACES) {
    const vars = varsFor(id);
    assert.equal(d.blue, resolver(vars)(vars.mine).toLowerCase(), `${id}: the tile's blue is the blue of his events`);
    assert.ok(!("gels" in d), `${id}: the three old block colours are still in LOOKS`);
  }
  assert.doesNotMatch(html, /gels/);
  assert.match(html, /--lk-blue:\$\{a\.blue\};--lk-blue2:\$\{b\.blue\}/, "the tile is handed its day and night blue");
  const bars = css.match(/\.lk-chip i\{[^}]*\}[^\n]*/)[0];
  assert.doesNotMatch(bars, /--lk-[123]\b/, "a bar still takes one of the three old colours");
  assert.match(bars, /var\(--lk-blue\)/); assert.match(bars, /var\(--lk-blue2\)/);
});

test("the page title is heavy and plain: 22 point, weight 700 in the page's own letters, the year as heavy as the month; a phone shows the month alone", () => {
  assert.match(html, /\$\("#title"\)\.innerHTML = `\$\{MON\[mo - 1\]\} <span>\$\{y\}<\/span>`/);
  for (const [prop, want] of [["font-family", "var(--font)"], ["font-size", "22px"], ["font-weight", "700"]]) assert.equal(decl(".bar h1", prop), want, `.bar h1 ${prop}`);
  assert.equal(decl(".bar h1 span", "font-weight"), "700", "the year");
  const phone = css.slice(css.indexOf("@media (max-width:760px)"));
  assert.match(phone, /\.bar h1 span,\.status\{display:none\}/);
});

test("panel labels are in sentence case: 12 point, weight 600, no capitals and no spaced-out letters", () => {
  assert.doesNotMatch(rule(".lbl"), /text-transform|letter-spacing/);
  for (const [prop, want] of [["font-size", "12px"], ["font-weight", "600"], ["color", "var(--soft)"]]) assert.equal(decl(".lbl", prop), want, `.lbl ${prop}`);
  const labels = [...html.matchAll(/class="lbl"[^>]*>([^<$]+)</g)].map((m) => m[1].trim()).filter(Boolean);
  assert.ok(labels.length >= 10, `the page's own labels (${labels.length})`);
  for (const l of labels) assert.ok(/^[A-Z0-9][^A-Z]*([A-Z][a-z]+[^A-Z]*)*$/.test(l) || !/[A-Z]{3,}/.test(l), `"${l}" is written in sentence case`);
});

test("the rest of the page takes the same quieter shapes: corners of 6 on buttons and the view switch, a 13 point day name", () => {
  for (const [sel, prop, want] of [[".seg", "border-radius", "8px"], [".seg button", "border-radius", "6px"], [".seg button[aria-pressed=true]", "font-weight", "600"],
    [".btn", "border-radius", "6px"], ["button.cmr", "border-radius", "6px"], [".dn", "font-size", "13px"], [".day.today .dn b", "border-radius", "5px"], [".wk", "font-size", "12px"]]) assert.equal(decl(sel, prop), want, `${sel} ${prop}`);
});

/* The gold key marks (the studio shift pips beside each day and the keys chip in the day header) were drawn in Studio On-Site's
   colour. The fold would have turned them blue, so they have a variable of their own, --key, holding the same palette colour as
   before (spec: "Key marks keep their gold"). */
test("the gold key marks keep their gold: a variable of their own, the same colour as before the fold in every look, and no other rule takes a single type's colour by name", () => {
  assert.equal(base.key, "var(--orange)", "--key is the palette orange Studio On-Site had");
  const was = { ink: "#fb923c", "studio-day": "#a35a0a", "studio-night": "#fc980c" };   // --k-studio at day-hub main a80b139
  for (const id of faceIds) {
    const vars = varsFor(id);
    assert.equal(resolver(vars)(vars.key).toLowerCase(), was[id], `${id}: the key gold`);
    assert.ok(deltaE(colour(vars, "key"), colour(vars, "mine")) >= 15, `${id}: the key gold is nowhere near the blue`);
  }
  const rules = css.replace(/:root(\[data-look="[\w-]+"\])?\{[^}]*\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(rules.includes(".dn .keys{font-size:10.5px;font-weight:600;background:color-mix(in srgb,var(--key) 18%,var(--bar));color:var(--key);"), "the keys chip");
  assert.ok(rules.includes(".pip{position:absolute;right:2px;width:17px;border:0;padding:0;border-radius:5px;background:color-mix(in srgb,var(--key) 26%,var(--bg));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--key) 45%,transparent);"), "the pip");
  assert.ok(rules.includes(".pip:hover{background:color-mix(in srgb,var(--key) 45%,var(--bg))}"), "the pip, hovered");
  /* every use of a single type's variable, sorted: key marks use --key; what is left is the type's own class, the second time
     zone label (--k-travel) and the commute box (--k-commute), which are blue with the rest */
  const uses = (k) => (rules.match(new RegExp(`[^{}]*\\{[^{}]*var\\(--k-${k}\\)[^{}]*\\}`, "g")) || []).map((r) => r.slice(0, r.indexOf("{")).trim());
  assert.deepEqual(uses("studio"), [".k-studio"], "--k-studio is the type colour only");
  for (const k of kinds.filter((k) => !["studio", "travel", "commute"].includes(k))) assert.deepEqual(uses(k), [".k-" + k], `--k-${k}`);
});

/* Two marks used a type's colour by name and are blue like the rest now: the second time zone's label and the commute box in the side panel.
   On a card the label is blue ink on a blue card, so on his cards it is mixed toward the card's own ink until it reads; the plain rule stays as it
   was, so Caney's card (blue label on the page background today) computes the same as before. */
test("every card variable is used: the old ones (fill, pill, title and time shares, the card glow) went with the old look", () => {
  const used = new Set([...html.matchAll(/var\(--([\w-]+)[,)]/g)].map((m) => m[1]));
  const card = Object.keys(base).filter((n) => /^(ev-|pill-|dim-|chip|tint|card-)/.test(n));
  assert.deepEqual(card.sort(), ["card-time", "chip", "chip-done", "dim-ink", "dim-time", "tint", "tint-done"]);
  for (const name of card) assert.ok(used.has(name), `--${name} is set but nothing reads it`);
  for (const id of faceIds) if (id !== "ink") assert.doesNotMatch(blockOf(id), /--(ev-|pill-|dim-fill|dim-title)/, `${id}: no old card variable`);
});

test("the second time zone label is blue and reads at 4.5:1 or better: in the hour gutter, and on every card of his, coming, hovered, finished, dashed or striped", () => {
  assert.ok(css.includes(".second .hours span{color:var(--k-travel)}"), "the gutter label");
  assert.ok(css.includes(".ev small .z2{display:block;color:var(--k-travel)}"), "the plain card rule is untouched, so Caney's card is too");
  const m = /^color-mix\(in srgb,var\(--k-travel\) (\d+)%,var\(--ink\)\)$/.exec(decl(".ev:not(.her) small .z2", "color"));
  assert.ok(m, "on his cards the label is the blue mixed toward the card's ink");
  assert.ok(m[1] >= 50, `still mostly blue (${m[1]}%)`);
  for (const id of faceIds) {
    const vars = varsFor(id), bg = colour(vars, "bg"), bar = colour(vars, "bar"), blue = colour(vars, "k-travel"), P = (sel, prop) => paint(decl(sel, prop), vars, blue);
    assert.equal(vars["k-travel"], "var(--mine)", `${id}: --k-travel`);
    for (const [where, on] of [["page", bg], ["bar", bar]]) assert.ok(contrast(blue, on) >= 4.5, `${id}: the gutter label on the ${where} ${contrast(blue, on).toFixed(2)}:1`);
    const label = P(".ev:not(.her) small .z2", "color");
    const stripes = STRIPES.flatMap(([name, sel]) => bandsOf(sel, vars, blue).map((col, i) => [`Commute, ${name}, band ${i + 1}`, col]));
    for (const [where, card] of [["card", P(".ev", "background")], ["hovered card", P(".ev:hover", "background")], ["finished card", P(DONE, "background")], ["finished card, hovered", P(DONE_HOVER, "background")], ["dashed block", P(DASH, "background")], ...stripes]) {
      assert.ok(contrast(label, card) >= 4.5, `${id}: the label on a ${where} ${contrast(label, card).toFixed(2)}:1`);
    }
  }
});

test("the commute box in the side panel is blue and reads: the best way badge at 4.5:1, and the box's text on its tint", () => {
  assert.ok(css.includes("padding:10px;background:color-mix(in srgb,var(--k-commute) 8%,var(--bg))}"), "the box tint");
  assert.ok(css.includes("font-weight:700;background:var(--k-commute);color:var(--bg)}"), "the best way badge");
  assert.ok(css.includes(".cmquick{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;border:1px solid var(--k-commute);"), "the quicker way box");
  assert.ok(css.includes("\n.cmbox .lbl,.cmbox .meta{color:var(--soft)}"), "the small labels in the box are --soft: the page's faintest grey does not read on the blue tint");
  for (const id of faceIds) {
    const vars = varsFor(id), bg = colour(vars, "bg"), blue = colour(vars, "k-commute"), tint = mix(blue, 0.08, bg);
    assert.ok(contrast(bg, blue) >= 4.5, `${id}: best way badge ${contrast(bg, blue).toFixed(2)}:1`);
    for (const t of ["ink", "soft"]) assert.ok(contrast(colour(vars, t), tint) >= 4.5, `${id}: --${t} on the box ${contrast(colour(vars, t), tint).toFixed(2)}:1`);
    assert.ok(contrast(blue, bg) >= 3, `${id}: the quicker way outline ${contrast(blue, bg).toFixed(2)}:1`);
  }
});

/* Commute blocks (Junyan, 2026-11-24, d3 "3 yes", mockups Main.dc.html): the Commute card is the striped one.
   Commute is the one colour too (2026-11-29), so its stripes are the only thing that tells it from the card beside it. The two bands of a stripe
   are a step of the card's own colour apart; the step is read from the rule and judged here: 5 deltaE or more on a coming card, 3.5 or more on a
   finished one (paler on purpose). At the old steps (5% and 3%) the blue bands were 2.5 to 3.1 and 1.8 to 2.0 apart: hard to see. */
test("Commute is the one colour and is told by its stripes: the two bands are clearly apart in every look, coming or finished, and his title and time read on both", () => {
  for (const id of faceIds) {
    const vars = varsFor(id), c = colour(vars, "k-commute"), P = (sel, prop) => paint(decl(sel, prop), vars, c);
    assert.equal(vars["k-commute"], "var(--mine)", `${id}: --k-commute`);
    for (const [name, sel] of STRIPES) {
      const [one, two] = bandsOf(sel, vars, c), done = name.startsWith("finished"), apart = done ? 3.5 : 5;
      assert.ok(deltaE(one, two) >= apart, `${id} ${name}: the bands are ${deltaE(one, two).toFixed(1)} deltaE apart, want ${apart}`);
      const title = done ? P(DONE, "color") : P(".ev", "color"), time = done ? P(".ev.done small,.day.past .ev small", "color") : P(".ev small", "color");
      for (const [band, col] of [["darker band", one], ["lighter band", two]]) {
        assert.ok(contrast(title, col) >= 4.5, `${id} ${name}: title on the ${band} ${contrast(title, col).toFixed(2)}:1`);
        assert.ok(contrast(time, col) >= 4.5, `${id} ${name}: time on the ${band} ${contrast(time, col).toFixed(2)}:1`);
      }
    }
    assert.deepEqual(bandsOf(STRIPES[0][1], vars, c)[0], P(".ev", "background"), `${id}: the stronger band is the card's own fill`);
    assert.deepEqual(bandsOf(STRIPES[2][1], vars, c)[0], P(DONE, "background"), `${id}: and a finished Commute's is the finished fill`);
  }
  for (const [, sel] of STRIPES) assert.doesNotMatch(rule(sel), /#[0-9a-f]{3,8}\b|rgba?\(/i, "no fixed colours in the stripes");
});

/* ---------- The Todoist look (one colour, slice 02; Junyan, 2026-11-28: "okay let's continue use todoist as a design inspiration. I love
   it's fonts and design aesthetics"; 2026-11-29: "I like 1 and 2 (dark and cream)") ----------
   His cards are quiet: a soft blue fill on a grey chip, no bar down the left, a small ring before the title. A finished event has a ticked
   circle, a paler fill and a grey title. The ring is only a mark (wf14, "14 A"): the title draws it itself, so there is nothing to press
   or to land on with the keyboard, and a click on it is a click on the card. */

test("his cards have no bar down the left: the card, selected or dragged, draws no inset bar in the card colour", () => {
  for (const sel of [".ev", ".ev.on", ".ev.dragging"]) assert.doesNotMatch(decl(sel, "box-shadow"), /inset/, sel);
});

test("a small ring sits before each title of his: drawn by the title itself in the card colour, so it is a mark and never a button", () => {
  const ring = rule(RING);
  assert.equal(decl(RING, "content"), '""', "an empty mark, drawn by the title's own ::before: not an element, so nothing to focus or press");
  assert.equal(decl(RING, "border-radius"), "50%");
  assert.equal(decl(RING, "border"), "1.5px solid var(--c)", "a ring in the card's own colour");
  assert.equal(decl(RING, "width"), "var(--ring)"); assert.equal(decl(RING, "height"), "var(--ring)");
  assert.equal(decl(`.ev${HIS}`, "--ring"), "13px", "13 wide on a card");
  assert.doesNotMatch(ring, /pointer-events|cursor/, "a click on it falls to the card, like the rest of the title");
  /* the card's markup gains nothing: no ring element, no second button, no tab stop */
  const card = html.slice(html.indexOf('h += `<div class="ev k-${e.k}'), html.indexOf("'<span class=\"h\"></span>'}</div>`;"));
  assert.ok(card.length > 200, "the card's markup in strip()");
  assert.equal((card.match(/tabindex|role="button"/g) || []).length, 2, "one tab stop and one button role: the card");
  assert.doesNotMatch(card, /<button|<input|class="ring/);
});

test("a finished event of his has a ticked circle in place of the ring: filled with the card colour, the tick in the page colour", () => {
  assert.equal(decl(TICK, "content"), '"\\2713\\FE0E"', "a plain text tick (FE0E keeps an iPhone from drawing it as an emoji)");
  assert.equal(decl(TICK, "border"), "0");
  assert.equal(decl(TICK, "background"), "color-mix(in srgb,var(--c) 70%,var(--bg))");
  assert.equal(decl(TICK, "color"), "var(--bg)");
  assert.ok(plain.indexOf(RING + "{") < plain.indexOf(TICK + "{"), "the tick comes after the ring");
});

test("his letter sizes: 13 and 11.5 where a day column is 160 wide or more, today's 12 and 11 where it is closer, and hers never moves", () => {
  assert.equal(decl(".strip:not(.snug) .ev:not(.her)", "font-size"), "13px");
  assert.equal(decl(".strip:not(.snug) .ev:not(.her) small", "font-size"), "11.5px");
  assert.equal(decl(".ev", "font-size"), "12px", "the plain card, which is hers and his close columns, keeps today's size");
  assert.equal(decl(".ev small", "font-size"), "11px");
  assert.equal(decl(".ev b", "font-weight"), "600");
  assert.equal(decl(".ev", "padding"), "4px 7px 4px 9px", "her card keeps the room it has today");
  assert.equal(decl(".ev:not(.her)", "padding-left"), "8px", "his card has no bar, so the same room sits evenly on both sides");
  assert.equal(decl(".ev:not(.her)", "padding-right"), "8px");
  assert.equal(decl(".ev:not(.her)", "border-radius"), "6px");
  for (const sel of RULES.keys()) if (/\.strip\.snug\b/.test(sel) && /\.ev\b/.test(sel)) assert.doesNotMatch(RULES.get(sel), /font-size|padding|line-height/, `${sel}: a close column changes no size of a card, so no title loses room against today`);
});

test("wf20: on a close column a card shows its icon and title and no time line, whoever's card it is; a column with the room keeps the line", () => {
  const off = ".strip.snug .ev small";
  const moving = ".strip.snug .ev.dragging:not(.sm) small";
  assert.equal(rule(moving), "display:block", "the one exception: a card the mouse is moving shows its new time or length while it moves, as on main");
  assert.ok(plain.indexOf(moving + "{") > plain.indexOf(off + "{"), "after the rule it lifts");
  assert.equal(rule(off), "display:none", "one rule for every card: his, Caney's, a Suggested block, a Commute");
  assert.match(rule(".ev small"), /display:block/, "everywhere else the time line shows");
  assert.ok(plain.indexOf(off + "{") > plain.indexOf(".ev small{"), "after the card's own time rule");
  for (const sel of RULES.keys()) {
    if (sel === off || sel === moving || sel === ".ev small" || !/\.ev\b.* small$/.test(sel)) continue;
    assert.doesNotMatch(RULES.get(sel), /display:(?!none)/, `${sel}: no later rule brings a time line back`);
    assert.doesNotMatch(sel, /\.strip\.(narrow|snug|tight)\b/, `${sel}: nothing styles a time line that a close column never shows`);
  }
  for (const sel of RULES.keys()) if (/\.strip\.snug\b/.test(sel) && /\.ei\b/.test(sel)) assert.doesNotMatch(RULES.get(sel), /display:none/, `${sel}: a close column keeps the type icon`);
});

test("a close column (under 160 wide: the phone, the computer's week) shows no ring and no tick: beside the type icon it cost a title its second line", () => {
  const off = `.strip.snug .ev${HIS} b::before`;
  assert.equal(decl(off, "display"), "none");
  assert.ok(plain.indexOf(off + "{") > plain.indexOf(TICK + "{"), "after the ring and the tick, so it wins over both");
});

/* ---------- Caney's events, drawn faded (Junyan, 2026-11-28) ----------
   "Focaccia is going to be a Caney action so it actually should be showing as translucent on my calendar so I don't think it's
   for me. I'm working while she's doing this", then "it's still solid after a save this needs to be implemented.", then, looking at
   the first faded card: "It's needs to be more faded. I tstill looks to me like something in my cal. Also maybe the number of colours
   is just too many and a more simple design is better."
   Look B (Junyan, 2026-11-28, "7 B"): no box, no outline, no fill. Title and time in the faintest grey ink the page has (--faint), no
   icon, and one thin grey line down the left edge for the block's full height (the same grey ink at 55%), so the line still shows how
   long the block is. Never real see-through (the title would wash out), never dashed (that is a Suggested ghost), never striped (a
   Commute), never tinted (an event that is over). Her title may go down to 3:1, not lower. */
test("the selected card wears one ring in the look's accent, outside the card, and keeps its own fill", () => {
  assert.match(decl(".ev.on", "box-shadow"), /^0 0 0 2px var\(--accent\),/);
  assert.doesNotMatch(rule(".ev.on"), /inset|background|var\(--c\)/);
  for (const id of faceIds) {
    const vars = varsFor(id), c = colour(vars, "mine"), accent = paint("var(--accent)", vars), fill = paint(decl(".ev", "background"), vars, c);
    assert.ok(contrast(accent, colour(vars, "bg")) >= 3, `${id}: the accent ring on the page ${contrast(accent, colour(vars, "bg")).toFixed(2)}:1`);
    assert.ok(deltaE(accent, fill) >= 30, `${id}: and it is nothing like the card it circles (deltaE ${deltaE(accent, fill).toFixed(0)})`);
  }
});

test("a Suggested block and a new, unsaved event are a dashed outline in the card colour on the page itself: no fill, no ring, a lighter title, on a past day too", () => {
  assert.equal(rule(DASH), "box-shadow:none;border:1.5px dashed color-mix(in srgb,var(--c) 75%,var(--bg));background:var(--bg);color:var(--ink)");
  assert.equal(decl(".ev.ghost b,.ev.draft b", "font-weight"), "500");
  assert.ok(RING.includes(":not(.ghost):not(.draft)") && TICK.includes(":not(.ghost):not(.draft)"), "the ring and the tick skip both");
  assert.ok(css.indexOf(DASH + "{") > css.indexOf(DONE + "{"), "after the finished rule, so a new event on a past day is dashed");
  assert.ok(css.indexOf(DASH + "{") > css.indexOf(DONE_HOVER + "{") && DASH.includes(".day.past .ev.draft:hover"), "and after the finished rule for a card under the pointer, which it must outweigh");
  assert.equal(rule(".ev.ghost.on"), "box-shadow:0 0 0 2px var(--accent)", "a selected Suggested block wears the accent ring");
  assert.ok(css.indexOf(".ev.ghost.on{") > css.indexOf(DASH + "{"), "after the dashed rule, which clears every shadow");
});

test("the strip under each date: quieter bars in the card colour, a past day's faint by colour, and on today the hours gone washed out with a small accent mark at now", () => {
  const BAR = ".shape i", PAST = ".day.past .shape i", GONE = ".day.today .shape::before", MARK = ".day.today .shape::after";
  for (const sel of [".shape", BAR, PAST, ".day.today .shape", GONE, MARK]) assert.doesNotMatch(rule(sel), /opacity/, `${sel}: never see-through`);
  assert.equal(decl(GONE, "width"), "calc(var(--nowfrac,0) * 100%)", "the wash covers the strip from 6 am to now");
  assert.equal(decl(GONE, "left"), "0");
  const wash = /^color-mix\(in srgb,var\(--bar\) (\d+)%,transparent\)$/.exec(decl(GONE, "background"));
  assert.ok(wash && wash[1] >= 40 && wash[1] <= 80, "a wash of the header's own colour, so the bars under it show faint");
  assert.equal(decl(MARK, "left"), "calc(var(--nowfrac,0) * 100%)", "the mark stands at now");
  assert.equal(decl(MARK, "background"), "var(--accent)");
  assert.equal(decl(MARK, "width"), "2px");
  assert.equal(decl(".day.today .shape", "overflow"), "visible", "so the mark can stand a little taller than the strip");
  for (const id of faceIds) {
    const vars = varsFor(id), c = colour(vars, "mine"), bar = colour(vars, "bar"), on = paint(decl(BAR, "background"), vars, c), past = paint(decl(PAST, "background"), vars, c);
    assert.ok(contrast(on, bar) >= 2.5, `${id}: a bar on the header ${contrast(on, bar).toFixed(2)}:1`);
    assert.ok(contrast(past, bar) < contrast(on, bar) / 1.8, `${id}: a past day's bar is much fainter (${contrast(past, bar).toFixed(2)} against ${contrast(on, bar).toFixed(2)})`);
    assert.ok(contrast(past, bar) >= 1.15, `${id}: and still there ${contrast(past, bar).toFixed(2)}:1`);
    assert.ok(contrast(paint("var(--accent)", vars), bar) >= 3, `${id}: the mark on the header`);
  }
});

test("the Caney calendar is found by its name, like the staff one; her timed and her all-day events are hers (oc2), and a ghost or another calendar never is", () => {
  assert.equal(typeof C.isCaneyCal, "function");
  for (const name of ["Caney", "caney", "Caney's plans"]) assert.equal(C.isCaneyCal({ name }), true, name);
  for (const name of ["Junyan", "Joint Plans", "Staff scheduling", "Community Birthdays", "", undefined]) assert.equal(C.isCaneyCal({ name }), false, String(name));
  assert.equal(C.isCaneyCal(undefined), false);
  assert.equal(C.isCaneyCal({ id: "junyan.boon@gmail.com", name: "?" }), false, "an unknown calendar the page could not name is not Caney's");
  assert.equal(C.isHers({ ghost: false, allDay: false }, { name: "Caney" }), true);
  assert.equal(C.isHers({ ghost: true, allDay: false }, { name: "Caney" }), false, "a Suggested ghost keeps its dashed look");
  /* Junyan, 2026-11-29, 12:19 pm, oc2: "change her all-day event s to match the way her calendar events are on the cal" */
  assert.equal(C.isHers({ ghost: false, allDay: true }, { name: "Caney" }), true, "her all-day event is hers too");
  assert.equal(C.isHers({ ghost: true, allDay: true }, { name: "Caney" }), false, "a Suggested block is still never hers");
  assert.equal(C.isHers({ ghost: false, allDay: true }, { name: "Joint Plans" }), false, "his all-day event is his");
  assert.equal(C.isHers({ ghost: false, allDay: false }, { name: "Junyan" }), false);
});

test("the page draws a Caney card, month chip and list row with the her class, from the event's own calendar", () => {
  assert.match(html, /\bher = C\.isHers\(e, cal\)/, "the card decides from the calendar the event is on");
  assert.match(html, /\$\{her \? "her" : ""\}/);
  /* slice 03 (wf22): the all-day chip, pill and bar take their classes from one helper each, and that helper still asks the calendar;
     since slice 04 (wf38) Month writes only all-day things, so it builds no timed line at all */
  assert.ok(!html.includes('<i></i><span class="t">'), "no month timed line");
  assert.ok(html.includes('cls = (a) => `k-${a.k}${C.isHers(a, calOf(a.calId)) ? " her" : ""}`'), "month all-day chip and bar (oc2)");
  assert.ok(html.includes('`<div class="p ad ${cls(b.ev)}">') && html.includes('`<div class="p ad mbar ${cls(b.ev)}'), "month chip and bar use it");
  assert.ok(html.includes('cls = (a) => `k-${a.k}${a.ghost ? " ghost" : ""}${C.isHers(a, calOf(a.calId)) ? " her" : ""}`'), "all-day pill and bar (oc2)");
  assert.ok(html.includes('`<button class="pill ${cls(b.ev)}"') && html.includes('`<button class="pill adbar ${cls(b.ev)}'), "pill and bar use it");
  assert.match(html, /const rowHTML = \(e, withDay\) => `<button class="row k-\$\{e\.k\}\$\{C\.isHers\(e, calOf\(e\.calId\)\) \? " her" : ""\}"/, "list row");
  assert.doesNotMatch(html, /isCaney[^\n]*127|junyan\.boon@gmail/i, "no guessed id or address in the page");
});

test("Caney's card rule (look B): no box, no outline, no fill, one thin grey left line, no kind colour anywhere, never see-through, dashed or striped, and it wins over done, past and Commute", () => {
  const rules = css.replace(/:root(\[data-look="[\w-]+"\])?\{[^}]*\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
  const card = rules.match(/\.ev\.her:not\(\.ghost\)[^{]*\{([^}]*)\}/);
  assert.ok(card, "a .ev.her:not(.ghost) rule");
  assert.match(card[1], /background:var\(--bg\)/, "no fill: the page background");
  assert.match(card[1], /color:var\(--her-ink\)/);
  assert.match(card[1], /box-shadow:inset 1px 0 0 color-mix\(in srgb,var\(--her-ink\) var\(--her-edge\),transparent\)(;|$)/, "one thin grey line on the left edge and nothing else");
  assert.doesNotMatch(card[1], /inset 0 0 0|0 0 0 1px|border|outline/, "no box and no outline");
  assert.doesNotMatch(card[1], /opacity|dashed|repeating-linear-gradient/);
  for (const sel of [".ev.her:not(.ghost),", ".day.past .ev.her:not(.ghost)", ".ev.done.her:not(.ghost)", ".ev.her:not(.ghost):hover", ".ev.her.on:not(.ghost)", ".ev.k-commute.her:not(.ghost)"]) assert.ok(rules.includes(sel), sel);
  /* no kind colour: none of her rules mentions --c (the type colour), --her-bar or --her-ring, in any state */
  const hers = rules.split("\n").filter((l) => /\.(ev|p|row)\.her\b/.test(l)).join("\n");
  assert.ok(hers.length > 0);
  assert.doesNotMatch(hers, /var\(--c\)|--her-bar|--her-ring|--her-fill|--her-title|var\(--k-/, "no kind colour on her card, chip or row");
  assert.doesNotMatch(rules, /\.ev\.her[^{]*\{[^}]*opacity/, "no see-through anywhere on her card");
  assert.match(rules, /\.ev\.her \.ei\{display:none\}/, "the kind icon is dropped");
  /* it must come after the done, past and Commute rules, so it wins at equal weight */
  const at_ = (s) => rules.indexOf(s);
  for (const earlier of [".ev.done:not(.ghost),.day.past .ev:not(.ghost){", ".ev.done.k-commute:not(.ghost),.day.past .ev.k-commute:not(.ghost){"]) assert.ok(at_(earlier) >= 0 && at_(earlier) < at_(".ev.her:not(.ghost),"), earlier);
  /* hovered: a faint grey wash, no colour, the line stays */
  const hov = rules.match(/\.ev\.her:not\(\.ghost\):hover[^{]*\{([^}]*)\}/)[1];
  assert.match(hov, /background:color-mix\(in srgb,var\(--her-ink\) var\(--her-hover\),var\(--bg\)\)/);
  /* dragged: the left line (2px) and the lift shadow, still no box */
  const drag = rules.match(/\.ev\.her\.dragging:not\(\.ghost\)\{([^}]*)\}/);
  assert.ok(drag, "a dragged card of hers keeps its lift shadow");
  assert.match(drag[1], /inset 2px 0 0 color-mix\(in srgb,var\(--her-ink\) var\(--her-on\),transparent\)/);
  assert.match(drag[1], /var\(--lift\) calc\(50% \* var\(--lift-k\)\)/);
  assert.doesNotMatch(drag[1], /inset 0 0 0|0 0 0 [12]px/, "no box while dragged");
  /* selected: he must still see which one he tapped, with no colour: a stronger grey line, a grey wash, the lift shadow, no ring box */
  const on = rules.match(/\.ev\.her\.on:not\(\.ghost\)\{([^}]*)\}/)[1];
  assert.match(on, /background:color-mix\(in srgb,var\(--her-ink\) var\(--her-sel\),var\(--bg\)\)/, "a grey wash marks the tapped card");
  assert.match(on, /inset 2px 0 0 color-mix\(in srgb,var\(--her-ink\) var\(--her-on\),transparent\)/, "a 2px grey line");
  assert.match(on, /var\(--lift\) calc\(45% \* var\(--lift-k\)\)/);
  assert.doesNotMatch(on, /inset 0 0 0|0 0 0 [12]px/, "no ring box when selected");
  /* an earlier-today or past-day card of hers, and a Commute of hers, shows the same selected and dragged marks: a rule at higher weight (.day.past .ev.her.on) must not lose to the plain past rule */
  for (const st of ["on", "dragging"]) for (const pre of [".day.past .ev.her.", ".ev.done.her.", ".ev.k-commute.her.", ".day.past .ev.k-commute.her.", ".ev.done.k-commute.her."]) assert.ok(rules.includes(`${pre}${st}:not(.ghost)`), `${pre}${st}`);
});

for (const id of faceIds) {
  const vars = varsFor(id);
  test(`${id}: Caney's card is grey ink on the page background: her ink is the page's faintest ink, and her title and time read at 3:1 or better, on the card, hovered and selected`, () => {
    assert.equal(vars["her-ink"], "var(--faint)", "the faintest grey ink the page already has");
    const bg = colour(vars, "bg"), ink = colour(vars, "her-ink"), edge = pctOf(vars, "her-edge"), hover = pctOf(vars, "her-hover"), sel = pctOf(vars, "her-sel"), on = pctOf(vars, "her-on");
    assert.ok(edge >= 0.45 && edge <= 0.65 && on > edge && on <= 0.8 && hover <= 0.1 && sel > hover && sel <= 0.16, `edge ${edge}, selected line ${on}, hover ${hover}, selected wash ${sel}`);
    for (const [where, card] of [["card", bg], ["hovered", mix(ink, hover, bg)], ["selected", mix(ink, sel, bg)]]) {
      assert.ok(contrast(ink, card) >= 3, `her ${where}: title and time ${contrast(ink, card).toFixed(2)}:1`);
    }
    assert.ok(contrast(ink, bg) < contrast(colour(vars, "soft"), bg), "fainter than the soft ink a done card uses");
    /* grey: the ink has no more colour than the page's own faint ink (it IS that ink), and it never takes a type's colour */
    for (const k of kinds) assert.ok(deltaE(ink, colour(vars, "k-" + k)) >= 8, `${k}: her ink is not any type colour`);
  });
}

test("oc2: Caney's all-day pill and Month all-day chip take her look: her grey ink, the thin grey line, no fill, no blue and no ring, in every look", () => {
  const line = "inset 1px 0 0 color-mix(in srgb,var(--her-ink) var(--her-edge),transparent)";
  assert.equal(decl(".ev.her:not(.ghost),.ev.done.her:not(.ghost),.day.past .ev.her:not(.ghost),.ev.k-commute.her:not(.ghost),.ev.done.k-commute.her:not(.ghost),.day.past .ev.k-commute.her:not(.ghost)", "box-shadow"), line, "her card's own line");
  for (const [sel, his] of [[".pill.her", ".pill"], [".mday .p.ad.her", ".mday .p.ad"]]) {
    assert.equal(decl(sel, "color"), "var(--her-ink)", `${sel}: her grey ink`);
    assert.equal(decl(sel, "background"), "none", `${sel}: no fill`);
    assert.equal(decl(sel, "box-shadow"), line, `${sel}: the same thin grey line as her card`);
    assert.doesNotMatch(rule(sel), /var\(--c\)|var\(--k-|var\(--mine\)|opacity|dashed/, `${sel}: never the blue, see-through or dashed`);
    assert.ok(css.indexOf(sel + "{") > css.indexOf(his + "{"), `${sel} comes after ${his}, so it wins`);
  }
  for (const id of faceIds) {
    const vars = varsFor(id), ink = paint("var(--her-ink)", vars);
    for (const on of ["bar", "bg"]) assert.ok(contrast(ink, colour(vars, on)) >= 3, `${id}: her all-day title on --${on} ${contrast(ink, colour(vars, on)).toFixed(2)}:1`);
  }
});

test("Caney's month chip and list row are quiet too: title in her grey ink (the list row a grey dot too), never a type colour or see-through", () => {
  const rules = css.replace(/:root(\[data-look="[\w-]+"\])?\{[^}]*\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
  /* Month writes only all-day chips since wf38: her chip's grey ink is on the chip rule itself, and no rule is left for a timed line of hers or its dot */
  assert.match(rules, /\.mday \.p\.ad\.her\{[^}]*color:var\(--her-ink\)/);
  assert.doesNotMatch(rules, /\.mday \.p\.her( i)?\{/);
  assert.match(rules, /\.row\.her span\{[^}]*color:var\(--her-ink\)/);
  assert.match(rules, /\.row\.her i\{[^}]*background:color-mix\(in srgb,var\(--her-ink\) var\(--her-line\),var\(--bg\)\)/);
  assert.doesNotMatch(rules, /\.(p|row)\.her[^{]*\{[^}]*opacity/);
});
