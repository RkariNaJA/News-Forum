// My holdings' History chart (web/holdings-history.js), run with `node --test tests/js/` (tests/test_js.py).
const test = require("node:test");
const assert = require("node:assert/strict");
const { historyPaths } = require("../../web/holdings-history.js");

const days = [
  { day: "2026-12-01", value: 120, paid: 130 },
  { day: "2026-12-02", value: 200, paid: 130 },
  { day: "2026-12-05", value: 120, paid: 190 },   // the app was off on the 3rd and 4th
];

test("x follows the date, so days the app was off keep their room", () => {
  const p = historyPaths(days, 400, 100);
  assert.equal(p.x(days[0]), 0);
  assert.equal(p.x(days[1]), 100);
  assert.equal(p.x(days[2]), 400);
});

test("y fits the value line with an eighth of its range spare above and below; low and high are the value's", () => {
  const p = historyPaths(days, 400, 100);   // 120 to 200, so the chart runs from 110 to 210
  assert.equal(p.min, 120);
  assert.equal(p.max, 200);
  assert.equal(p.value, "M0.0,90.0L100.0,10.0L400.0,90.0");
  assert.equal(p.paid, "M0.0,80.0L100.0,80.0L400.0,20.0");   // inside that range, so drawn as it is
  assert.equal(p.paidOff, null);
});

test("a paid line just outside widens the chart, up to twice the value's own height", () => {
  const p = historyPaths([{ day: "2026-12-01", value: 100, paid: 230 }, { day: "2026-12-02", value: 180, paid: 230 }],
    400, 100);   // 90 to 190 for the value alone; with paid, 90 to 240
  assert.equal(p.paidOff, null);
  assert.equal(p.value, "M0.0,93.3L400.0,40.0");
  assert.equal(p.paid, "M0.0,6.7L400.0,6.7");
});

test("a paid line far from the value isn't drawn, so it can't flatten the value line; paidOff says where it is", () => {
  const far = [{ day: "2026-12-16", value: 372577, paid: 601000 }, { day: "2026-12-17", value: 377161, paid: 601000 }];
  const p = historyPaths(far, 400, 100);
  assert.equal(p.paid, null);
  assert.equal(p.paidOff, "above");
  assert.equal(p.value, "M0.0,90.0L400.0,10.0");
  assert.equal(historyPaths(far.map((d) => ({ ...d, paid: 100000 })), 400, 100).paidOff, "below");
});

test("no paid figure on any day: no paid line; a day without one breaks it", () => {
  const none = historyPaths(days.map((d) => ({ ...d, paid: null })), 400, 100);
  assert.equal(none.paid, null);
  assert.equal(none.paidOff, null);
  const gap = historyPaths([days[0], { ...days[1], paid: null }, days[2]], 400, 100).paid;
  assert.equal((gap.match(/M/g) || []).length, 2);
});

test("a flat history sits in the middle instead of dividing by zero", () => {
  const p = historyPaths([{ day: "2026-12-01", value: 500, paid: null }, { day: "2026-12-02", value: 500, paid: null }],
    400, 100);
  assert.equal(p.value, "M0.0,50.0L400.0,50.0");
});

test("a dot on each day up to a month of days, none after", () => {
  assert.equal(historyPaths(days, 400, 100).dots, "M0.0,90.0h0M100.0,10.0h0M400.0,90.0h0");
  const month = Array.from({ length: 32 }, (_, i) => ({ day: `2027-01-${String(i + 1).padStart(2, "0")}`, value: i }));
  month[31].day = "2027-02-01";
  assert.equal(historyPaths(month.slice(0, 31), 400, 100).dots.match(/M/g).length, 31);
  assert.equal(historyPaths(month, 400, 100).dots, null);
});
