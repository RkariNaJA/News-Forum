// The data strip's formatting rules (web/strip-data.js), run with `node --test tests/js/` (tests/test_js.py).
// Fixtures are the live answers of 2026-12-11.
const test = require("node:test");
const assert = require("node:assert/strict");
const { stripItems, fmtDay, fmtUsd, bangkokDay } = require("../../web/strip-data.js");

const T = "2026-12-11";
const gold = (day) => ({ latest: { time: `${day}T09:35:00+07:00`, bar_sell: 58900, change_today: -1650 },
                         rounds: [{ time: `${day}T09:35:00+07:00`, thb: 34.05 }] });
const by = (items) => Object.fromEntries(items.map((i) => [i.id, i]));

test("items come in the approved order", () =>
  assert.deepEqual(stripItems({}, T).map((i) => i.id), ["gold", "thb", "fng", "etf", "fed"]));

test("each item names the page it opens", () =>
  assert.deepEqual(stripItems({}, T).map((i) => i.view), ["goldth", "goldth", "prices", "etf", "fedwatch"]));

test("gold today: value, red change, no date", () => {
  const g = by(stripItems({ gold: gold(T) }, T)).gold;
  assert.equal(g.value, "58,900"); assert.equal(g.delta, "▼1,650"); assert.equal(g.cls, "dn"); assert.equal(g.date, "");
});

test("gold with no change has no arrow", () => {
  const a = gold(T); a.latest.change_today = 0;
  const g = by(stripItems({ gold: a }, T)).gold;
  assert.equal(g.delta, ""); assert.equal(g.cls, "");
});

test("gold from yesterday shows its date, and USD/THB follows it", () => {
  const i = by(stripItems({ gold: gold("2026-12-10") }, T));
  assert.equal(i.gold.date, "10 Dec"); assert.equal(i.thb.value, "34.05"); assert.equal(i.thb.date, "10 Dec");
});

test("ETF flow always shows its trading day", () => {
  const e = by(stripItems({ etf: { totals: { date: "2026-12-09", net_inflow: 177114317.85 } } }, T)).etf;
  assert.equal(e.value, "+⁠$177.1M"); assert.equal(e.cls, "up"); assert.equal(e.date, "9 Dec");
});

test("no ETF key reads Set up", () =>
  assert.equal(by(stripItems({ etf: { needs_key: true, totals: null } }, T)).etf.value, "Set up"));

test("Fear & Greed: label in sentence case, red in fear, date only when stale", () => {
  const f = by(stripItems({ fng: { current: { date: T, value: 5, label: "Extreme Fear" } } }, T)).fng;
  assert.equal(f.value, "5"); assert.equal(f.delta, "Extreme fear"); assert.equal(f.cls, "dn"); assert.equal(f.date, "");
  const g = by(stripItems({ fng: { current: { date: "2026-12-10", value: 60, label: "Greed" } } }, T)).fng;
  assert.equal(g.cls, "up"); assert.equal(g.date, "10 Dec");
  assert.equal(by(stripItems({ fng: { current: { date: T, value: 50, label: "Neutral" } } }, T)).fng.cls, "");
});

test("next Fed meeting as a short date", () =>
  assert.equal(by(stripItems({ fed: { next: { date: "2027-01-27" } } }, T)).fed.value, "27 Jan"));

test("a failed source shows a dash with the reason; the others are unaffected", () => {
  const i = by(stripItems({ fed: { error: "timeout" }, gold: gold(T) }, T));
  assert.equal(i.fed.value, "–"); assert.equal(i.fed.tip, "timeout"); assert.equal(i.gold.value, "58,900");
});

test("an ETF answer with an error and no totals is a failure too", () =>
  assert.equal(by(stripItems({ etf: { error: "SoSoValue said: busy", totals: null } }, T)).etf.value, "–"));

test("still loading shows an ellipsis", () => assert.equal(by(stripItems({}, T)).gold.value, "…"));

test("fmtDay and fmtUsd", () => {
  assert.equal(fmtDay("2026-12-09"), "9 Dec");
  assert.equal(fmtUsd(-41.2e6, true), "−⁠$41.2M");
  assert.equal(fmtUsd(null), "–");
});

test("bangkokDay is the Bangkok date", () =>
  assert.equal(bangkokDay(new Date("2026-12-10T18:30:00Z")), "2026-12-11"));
