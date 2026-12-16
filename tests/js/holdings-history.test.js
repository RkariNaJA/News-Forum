// My holdings' History chart (web/holdings-history.js), run with `node --test tests/js/` (tests/test_js.py).
const test = require("node:test");
const assert = require("node:assert/strict");
const { historyPaths } = require("../../web/holdings-history.js");

const days = [
  { day: "2026-12-01", value: 100, paid: 90 },
  { day: "2026-12-02", value: 120, paid: 90 },
  { day: "2026-12-05", value: 80, paid: 110 },   // the app was off on the 3rd and 4th
];

test("x follows the date, so days the app was off keep their room", () => {
  const p = historyPaths(days, 400, 100);
  assert.equal(p.x(days[0]), 0);
  assert.equal(p.x(days[1]), 100);
  assert.equal(p.x(days[2]), 400);
});

test("y runs from the lowest to the highest figure of either line", () => {
  const p = historyPaths(days, 400, 100);
  assert.equal(p.min, 80);
  assert.equal(p.max, 120);
  assert.equal(p.value, "M0.0,50.0L100.0,0.0L400.0,100.0");
  assert.equal(p.paid, "M0.0,75.0L100.0,75.0L400.0,25.0");
});

test("no paid figure on any day: no paid line; a day without one breaks it", () => {
  assert.equal(historyPaths(days.map((d) => ({ ...d, paid: null })), 400, 100).paid, null);
  const gap = historyPaths([days[0], { ...days[1], paid: null }, days[2]], 400, 100).paid;
  assert.equal((gap.match(/M/g) || []).length, 2);
});

test("a flat history sits in the middle instead of dividing by zero", () => {
  const p = historyPaths([{ day: "2026-12-01", value: 500, paid: null }, { day: "2026-12-02", value: 500, paid: null }],
    400, 100);
  assert.equal(p.value, "M0.0,50.0L400.0,50.0");
});
