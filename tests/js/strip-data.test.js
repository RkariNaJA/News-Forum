// The data strip's formatting rules (web/strip-data.js), run with `node --test tests/js/` (tests/test_js.py).
// Fixtures are the live answers of 2026-12-11.
const test = require("node:test");
const assert = require("node:assert/strict");
const { stripItems, glanceItems, fmtDay, fmtUsd, bangkokDay } = require("../../web/strip-data.js");

const T = "2026-12-11";
const gold = (day) => ({ latest: { time: `${day}T09:35:00+07:00`, bar_sell: 58900, change_today: -1650 },
                         rounds: [{ time: `${day}T09:35:00+07:00`, thb: 34.05 }] });
const by = (items) => Object.fromEntries(items.map((i) => [i.id, i]));

test("items come in the approved order", () =>
  assert.deepEqual(stripItems({}, T).map((i) => i.id), ["gold", "thb", "fng", "etf", "fed"]));

test("each item names the page it opens", () =>
  assert.deepEqual(stripItems({}, T).map((i) => i.view), ["goldth", "currency", "prices", "etf", "fedwatch"]));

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

test("Next Fed is the Bangkok date of the decision (19:00 UTC on the 27th is 2:00 AM on the 28th)", () => {
  const f = by(stripItems({ fed: { next: { date: "2027-01-27", decision: "2027-01-27T19:00:00+00:00" } } }, T)).fed;
  assert.equal(f.value, "28 Jan");
  assert.equal(f.tip, "Next FOMC rate decision, 28 Jan 02:00 Bangkok");
});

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

// ---- the sliding bar's prices (/api/quotes) ----
const { fmtPrice, fmtChangePct, tickerItems } = require("../../web/strip-data.js");
const Q = (symbol, price, pct, name = symbol) => ({ symbol, name, price, change: 0, pct });

test("fmtPrice: commas over 1,000, 2 decimals, 4 significant digits under 1", () => {
  assert.equal(fmtPrice(46811.05), "46,811.05");
  assert.equal(fmtPrice(231.5), "231.50");
  assert.equal(fmtPrice(0.0612), "0.06120");
  assert.equal(fmtPrice(0.7805), "0.7805");
});

test("fmtChangePct: sign and 2 decimals", () => {
  assert.equal(fmtChangePct(-0.2345), "−0.23%");
  assert.equal(fmtChangePct(1.2), "+1.20%");
  assert.equal(fmtChangePct(0), "0.00%");
});

test("tickerItems: nothing while loading or when every price failed", () => {
  assert.deepEqual(tickerItems(undefined), []);
  assert.deepEqual(tickerItems({ error: "x", crypto: [], stocks: [] }), []);
});

test("tickerItems: CRYPTO then STOCKS, each price opening its page", () => {
  const items = tickerItems({ crypto: [Q("BTC", 46811.05, -0.23, "Bitcoin"), Q("ETH", 1453.6, 0.3)],
    stocks: [Q("Gold", 3652.4, 0), Q("AAPL", 231.5, 1.2)], failed: [] });
  assert.deepEqual(items.map((i) => i.kind === "group" ? i.text : i.label), ["CRYPTO", "BTC", "ETH", "STOCKS", "Gold", "AAPL"]);
  const btc = items[1];
  assert.deepEqual(btc, { kind: "price", id: "crypto:BTC", label: "BTC", value: "46,811.05", delta: "−0.23%", cls: "dn",
    view: "prices", tip: "Bitcoin" });
  assert.equal(items[2].cls, "up"); assert.equal(items[4].cls, ""); assert.equal(items[5].view, "stocks");
  assert.equal(items[3].id, "g:stocks");
});

test("tickerItems: a group with no prices has no label; a stale answer still shows", () => {
  const items = tickerItems({ crypto: [Q("BTC", 1, 1)], stocks: [], failed: ["AAPL"], error: "Yahoo down" });
  assert.deepEqual(items.map((i) => i.id), ["g:crypto", "crypto:BTC"]);
});

const { keepQuotes } = require("../../web/strip-data.js");
test("keepQuotes: a failed poll keeps the prices already on screen", () => {
  const good = { crypto: [Q("BTC", 1, 1)], stocks: [], failed: [] };
  assert.equal(keepQuotes(good, { error: "Failed to fetch" }), good);
  assert.deepEqual(keepQuotes(undefined, { error: "x" }), { error: "x" });           // nothing to keep yet
  const fresh = { crypto: [Q("ETH", 2, 2)], stocks: [], failed: [] };
  assert.equal(keepQuotes(good, fresh), fresh);
});

test("USD/THB uses the newest round that has a rate (the newest can arrive without one)", () => {
  const g = gold(T);
  g.rounds = [{ time: `${T}T11:38:00+07:00`, thb: null }, { time: `${T}T11:19:00+07:00`, thb: 34.03 }];
  assert.equal(by(stripItems({ gold: g }, T)).thb.value, "34.03");
  g.rounds = [{ time: `${T}T11:38:00+07:00`, thb: null }];
  assert.equal(by(stripItems({ gold: g }, T)).thb.value, "–");
});

test("Fear & Greed opens Crypto Prices at its panel; the others open their page at the top", () =>
  assert.deepEqual(stripItems({}, T).map((i) => i.anchor || ""), ["", "", "#fng", "", ""]));

// ---- USD/THB against the rate about an hour earlier ----
const goldRounds = (rows) => ({ latest: { time: `${T}T11:44:00+07:00`, bar_sell: 58900, change_today: 0 },
  rounds: rows.map(([hhmm, thb]) => ({ time: `${T}T${hhmm}:00+07:00`, thb })) });

test("USD/THB: up against the newest round at least an hour older", () => {
  const i = by(stripItems({ gold: goldRounds([["11:44", 34.04], ["11:19", 34.03], ["10:44", 34.02], ["10:13", 33.99]]) }, T)).thb;
  assert.equal(i.value, "34.04"); assert.equal(i.delta, "▲0.02"); assert.equal(i.cls, "up");
  assert.match(i.tip, /vs 10:44: 34\.02/);
});

test("USD/THB: down, unchanged, and no arrow when nothing is an hour old yet", () => {
  assert.equal(by(stripItems({ gold: goldRounds([["11:44", 34.00], ["10:40", 34.03]]) }, T)).thb.delta, "▼0.03");
  assert.equal(by(stripItems({ gold: goldRounds([["11:44", 34.00], ["10:40", 34.03]]) }, T)).thb.cls, "dn");
  const same = by(stripItems({ gold: goldRounds([["11:44", 34.00], ["10:40", 34.00]]) }, T)).thb;
  assert.equal(same.delta, "0.00"); assert.equal(same.cls, "");
  const early = by(stripItems({ gold: goldRounds([["09:20", 34.00], ["09:01", 33.98]]) }, T)).thb;
  assert.equal(early.delta, ""); assert.match(early.tip, /no rate from an hour earlier/i);
});

test("USD/THB: the newest round without a rate is skipped for both ends", () => {
  const i = by(stripItems({ gold: goldRounds([["11:44", null], ["11:19", 34.03], ["10:13", 34.01]]) }, T)).thb;
  assert.equal(i.value, "34.03"); assert.equal(i.delta, "▲0.02");
});

// ---- Markets at a glance: the five figures plus oil (from /api/quotes) right below Gold bar TH ----
const oilQuotes = { stocks: [{ symbol: "Gold", name: "Gold futures", price: 4210.5, change: 12, pct: 0.29 },
                             { symbol: "Oil", name: "Crude oil futures", price: 79.28, change: -2.63, pct: -3.211 }] };

test("glance: oil sits right below Gold bar TH and opens Stock Prices", () => {
  const items = glanceItems({}, oilQuotes, T);
  assert.deepEqual(items.map((i) => i.id), ["gold", "oil", "thb", "dxy", "fng", "etf", "fed"]);
  const oil = by(items).oil;
  assert.equal(oil.label, "Oil (USOIL)"); assert.equal(oil.view, "stocks");
  assert.equal(oil.value, "79.28"); assert.equal(oil.delta, "−3.21%"); assert.equal(oil.cls, "dn");
});

test("glance: oil loading, failed, or missing from the answer", () => {
  assert.equal(by(glanceItems({}, undefined, T)).oil.value, "…");
  const failed = by(glanceItems({}, { error: "timeout" }, T)).oil;
  assert.equal(failed.value, "–"); assert.equal(failed.tip, "timeout");
  assert.equal(by(glanceItems({}, { stocks: oilQuotes.stocks.slice(0, 1), failed: ["Oil"] }, T)).oil.value, "–");
});

test("the top bar's figures stay the five, without oil", () =>
  assert.deepEqual(stripItems({}, T).map((i) => i.id), ["gold", "thb", "fng", "etf", "fed"]));

test("glance: DXY sits right below USD/THB and opens Currency to THB", () => {
  const dxy = by(glanceItems({}, { ...oilQuotes, dxy: { symbol: "DXY", name: "US Dollar Index", price: 105.577, change: -0.093, pct: -0.088 } }, T)).dxy;
  assert.equal(dxy.label, "DXY"); assert.equal(dxy.view, "currency");
  assert.equal(dxy.value, "105.58"); assert.equal(dxy.delta, "−0.09%"); assert.equal(dxy.cls, "dn");
  assert.equal(by(glanceItems({}, undefined, T)).dxy.value, "…");
  assert.equal(by(glanceItems({}, { ...oilQuotes, dxy: null, failed: ["DXY"] }, T)).dxy.value, "–");
  assert.equal(by(glanceItems({}, { error: "timeout" }, T)).dxy.tip, "timeout");
});

test("Next Fed: when the Fed's calendar couldn't be read, the tooltip gives the reason", () => {
  const f = by(stripItems({ fed: { next: null, errors: { calendar: "Couldn't reach federalreserve.gov (timed out)" } } }, T)).fed;
  assert.equal(f.value, "–");
  assert.equal(f.tip, "Next Fed meeting unknown: Couldn't reach federalreserve.gov (timed out)");
  const none = by(stripItems({ fed: { next: null, errors: {} } }, T)).fed;
  assert.equal(none.value, "–"); assert.equal(none.tip, "Next Fed meeting unknown: no upcoming meeting in the answer");
});

// ---- Summary: Thai gold against world gold, and the market picks ----
const { goldVsWorld, goldLean, marketPicks } = require("../../web/strip-data.js");

// Two rounds of 2026-12-14, newest first, as /api/goldth gave them
const round = (n, time, buy, sell, spot, thb) => ({ round: n, time: `2026-12-14T${time}:00+07:00`, bar_buy: buy, bar_sell: sell, spot, thb });
const goldDay = { latest: { round: 17 }, rounds: [round(17, "15:45", 59450, 59650, 3691.5, 34.12), round(3, "09:25", 59650, 59850, 3716, 34)] };

test("world gold: the association's spot and baht rate for one baht-weight, against the middle of bar buy and sell", () => {
  const w = goldVsWorld(goldDay);
  assert.equal(w.round, 17); assert.equal(w.mid, 59550); assert.equal(w.world, 59570);
  assert.equal(w.premium, -20); assert.equal(w.low, -20); assert.equal(w.high, -5); assert.equal(w.rounds, 2);
  assert.ok(Math.abs(w.pct + 0.034) < 0.001);
});

test("world gold: a newest round without spot or rate falls back to the one before; none at all is null", () => {
  const fresh = { ...goldDay, rounds: [{ ...goldDay.rounds[0], round: 18, spot: null, thb: null }, ...goldDay.rounds] };
  assert.equal(goldVsWorld(fresh).round, 17);
  assert.equal(goldVsWorld({ latest: { round: 1 }, rounds: [{ ...goldDay.rounds[0], spot: null }] }), null);
  assert.equal(goldVsWorld({ latest: null, rounds: [] }), null);
});

test("world gold: under 50 baht either way is in line (the association's step)", () => {
  assert.equal(goldLean(-20), "in line with"); assert.equal(goldLean(49), "in line with");
  assert.equal(goldLean(50), "above"); assert.equal(goldLean(-120), "below");
});

const q = (symbol, price, pct, name = symbol) => ({ symbol, name, price, change: 0, pct });
const quotes = {
  crypto: [q("BTC", 47083.92, -1.09), q("ETH", 1475.67, 0.4), q("ARB", 0.1029, 4.25, "Arbitrum (ARB)"), q("SOL", 57.44, -5.5)],
  stocks: [q("Gold", 3675.21, -0.81), q("Oil", 77.99, 1.02), q("SPX", 7111.25, 0.6), q("NDX", 26459.5, 0.52),
           q("AVGO", 350.8, 8.72, "Broadcom"), q("AAPL", 338.65, -0.81)],
};

test("market picks: the headline prices in order, with change and colour", () => {
  const { picks } = marketPicks(quotes);
  assert.deepEqual(picks.map((r) => r.label), ["Bitcoin", "Ethereum", "Gold", "Oil (WTI)", "S&P 500", "Nasdaq 100"]);
  assert.deepEqual(picks[0], { label: "Bitcoin", value: "47,083.92", delta: "−1.09%", cls: "dn" });
  assert.equal(picks[1].cls, "up");
});

test("market picks: the biggest move either way among the prices not shown, by symbol", () => {
  const { movers } = marketPicks(quotes);
  assert.deepEqual(movers.map((r) => [r.label, r.value, r.delta, r.tip]),
    [["Top crypto move", "SOL", "−5.50%", "SOL"], ["Top stock move", "AVGO", "+8.72%", "Broadcom"]]);
});

test("market picks: a missing price is left out; no answer gives nothing", () => {
  const some = marketPicks({ crypto: [q("BTC", 1, 0)], stocks: [] });
  assert.deepEqual(some.picks.map((r) => r.label), ["Bitcoin"]); assert.deepEqual(some.movers, []);
  assert.deepEqual(marketPicks({ error: "timeout" }), { picks: [], movers: [] });
});
