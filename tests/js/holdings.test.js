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
