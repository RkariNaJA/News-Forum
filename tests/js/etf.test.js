// BTC ETF page (web/etf.js): when the funds' figures are a day ahead of the all-fund totals, run with
// `node --test tests/js/` (tests/test_js.py).
const test = require("node:test");
const assert = require("node:assert/strict");
const { etfTotalsBehind } = require("../../web/etf.js");

const funds = (...dates) => dates.map((date) => ({ date }));

test("the funds' newest day when the totals are older", () => {
  assert.equal(etfTotalsBehind({ date: "2026-12-11" }, funds("2026-12-14", "2026-12-14", null)), "2026-12-14");
  assert.equal(etfTotalsBehind({ date: "2026-12-11" }, funds("2026-12-11", "2026-12-14")), "2026-12-14");
});

test("nothing when the totals have caught up, or there is nothing to compare", () => {
  assert.equal(etfTotalsBehind({ date: "2026-12-14" }, funds("2026-12-14")), null);
  assert.equal(etfTotalsBehind({ date: "2026-12-14" }, funds("2026-12-11")), null);   // funds older: not this note
  assert.equal(etfTotalsBehind(null, funds("2026-12-14")), null);
  assert.equal(etfTotalsBehind({ date: "2026-12-11" }, []), null);
  assert.equal(etfTotalsBehind({ date: "2026-12-11" }, funds(null)), null);
});
