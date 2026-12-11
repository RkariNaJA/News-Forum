// The shared answer cache in web/strip.js (marketAnswer), with a fake api() and clock; no DOM.
const test = require("node:test");
const assert = require("node:assert/strict");

let now = 0;
Date.now = () => now;
let calls = 0;
global.api = async () => { calls++; now += 2000; return { n: calls }; };   // each answer takes 2 s to arrive
const { marketAnswer } = require("../../web/strip.js");

test("an answer is reused for 5 minutes counted from when it was asked for, then fetched again", async () => {
  calls = 0; now = 0;
  await marketAnswer("/api/goldth");
  now = 299000; await marketAnswer("/api/goldth");
  assert.equal(calls, 1, "reused inside the 5 minutes");
  now = 300000; await marketAnswer("/api/goldth");
  assert.equal(calls, 2, "the 5-minute check fetches again (the request started at 0, not when it arrived at 2 s)");
});

test("a page's fresh answer still arrives when drawing the strip fails (no DOM here)", async () => {
  calls = 0; now = 1e7;
  const d = await marketAnswer("/api/etf", 0);
  assert.deepEqual(d, { n: 1 });
});
