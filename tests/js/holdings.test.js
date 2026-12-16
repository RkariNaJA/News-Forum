// My holdings valued in baht (web/holdings.js), run with `node --test tests/js/` (tests/test_js.py).
const test = require("node:test");
const assert = require("node:assert/strict");
const { bahtRate, holdingsValue } = require("../../web/holdings.js");

const T = "2026-12-15";
const goldth = { latest: { time: `${T}T10:11:00+07:00`, bar_buy: 59250, bar_sell: 59450, change_today: -100 },
                 rounds: [{ time: `${T}T10:11:00+07:00`, thb: null }, { time: `${T}T09:30:00+07:00`, thb: 34 }] };
const quotes = { crypto: [{ symbol: "BTC", price: 45000, change: -500 }], stocks: [{ symbol: "NVDA", price: 150, change: 3 }] };

test("the baht rate is the newest round that carries one", () => {
  assert.equal(bahtRate(goldth), 34);
  assert.equal(bahtRate({ rounds: [{ thb: null }] }), null);
  assert.equal(bahtRate(undefined), null);
});

test("coins, stocks and Thai gold in baht, with today's change", () => {
  const v = holdingsValue([{ asset: "BTC", amount: 0.05 }, { asset: "THGOLD", amount: 2 }, { asset: "NVDA", amount: 10 }],
    quotes, goldth, T);
  assert.deepEqual(v.rows.map((r) => [r.asset, r.value, r.change]),
    [["BTC", 76500, -850], ["THGOLD", 118500, -200], ["NVDA", 51000, 1020]]);
  assert.equal(v.total, 246000);
  assert.equal(v.change, -30);
  assert.equal(Math.round(v.pct * 10000) / 10000, Math.round(-30 / 246030 * 100 * 10000) / 10000);
  assert.equal(v.missing, 0);
});

test("gold's change counts only once today's first price is out", () => {
  const v = holdingsValue([{ asset: "THGOLD", amount: 1 }], quotes, goldth, "2026-12-16");
  assert.deepEqual([v.rows[0].value, v.rows[0].change], [59250, 0]);
});

test("a missing price leaves that row out of the total", () => {
  const v = holdingsValue([{ asset: "BTC", amount: 1 }, { asset: "THGOLD", amount: 1 }], { error: "timeout" }, goldth, T);
  assert.equal(v.rows[0].value, null);
  assert.equal(v.total, 59250);
  assert.equal(v.missing, 1);
  const noRate = holdingsValue([{ asset: "NVDA", amount: 1 }], quotes, { rounds: [] }, T);
  assert.equal(noRate.rows[0].value, null);
  assert.equal(noRate.pct, 0);
});

test("gain since bought per row and in total", () => {
  const v = holdingsValue([{ asset: "BTC", amount: 0.05, paid: 70000 }, { asset: "NVDA", amount: 10, paid: null }],
    quotes, goldth, T);
  assert.deepEqual(v.rows.map((r) => [r.asset, r.paid, r.gain]), [["BTC", 70000, 6500], ["NVDA", null, null]]);
  assert.equal(Math.round(v.rows[0].gainPct * 10000) / 10000, 9.2857);
  assert.equal(v.rows[1].gainPct, null);
  assert.deepEqual([v.gain, v.paidCount, v.count], [6500, 1, 2]);
  assert.equal(Math.round(v.gainPct * 10000) / 10000, 9.2857);
});

test("no price right now means no gain, and the total gain leaves it out", () => {
  const v = holdingsValue([{ asset: "BTC", amount: 1, paid: 1000000 }, { asset: "THGOLD", amount: 1, paid: 50000 }],
    { error: "timeout" }, goldth, T);
  assert.equal(v.rows[0].gain, null);
  assert.deepEqual([v.gain, v.paidCount, v.count], [9250, 1, 2]);
  assert.equal(Math.round(v.gainPct * 100) / 100, 18.5);
  const none = holdingsValue([{ asset: "BTC", amount: 1 }], quotes, goldth, T);
  assert.deepEqual([none.rows[0].paid, none.rows[0].gain, none.gain, none.gainPct, none.paidCount], [null, null, 0, 0, 0]);
});

// ---- the allocation bar ----
const { holdingsSplit, splitPct } = require("../../web/holdings.js");

test("the split adds each group's priced rows, biggest first, as shares of the total", () => {
  const v = { total: 1000, rows: [
    { asset: "BTC", value: 500 }, { asset: "ETH", value: 100 }, { asset: "THGOLD", value: 300 },
    { asset: "NVDA", value: 100 }, { asset: "AAPL", value: null },   // no price: left out, as the total does
  ] };
  assert.deepEqual(holdingsSplit(v).map((g) => [g.group, g.value, g.pct]),
    [["crypto", 600, 60], ["thgold", 300, 30], ["stocks", 100, 10]]);
});

test("a group with nothing priced isn't listed; one group is the whole bar", () => {
  assert.deepEqual(holdingsSplit({ total: 50, rows: [{ asset: "SOL", value: 50 }] }).map((g) => [g.label, g.pct]),
    [["Crypto", 100]]);
  assert.deepEqual(holdingsSplit({ total: 0, rows: [{ asset: "SOL", value: null }] }), []);
});

test("shares print rounded, and a sliver as <1%", () => {
  assert.deepEqual([splitPct(63.6), splitPct(0.4), splitPct(0), splitPct(100)], ["64%", "<1%", "0%", "100%"]);
});
