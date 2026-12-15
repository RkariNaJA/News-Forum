// Price chips, topic highlights and folding (web/story-data.js), run with `node --test tests/js/` (tests/test_js.py).
const test = require("node:test");
const assert = require("node:assert/strict");
const { storyAssets, heldAssets, assetQuote, topicRegex, topicParts, foldStories, storySources } = require("../../web/story-data.js");

const syms = (title) => storyAssets(title).map((a) => a.sym);

test("assets come in headline order, at most three", () => {
  assert.deepEqual(syms("Nvidia and Bitcoin rise as the Fed holds"), ["NVDA", "BTC", "Fed"]);
  assert.deepEqual(syms("Bitcoin, ether, gold and oil all fall"), ["BTC", "ETH", "Gold"]);
  assert.deepEqual(syms("Rain in Bangkok"), []);
});

test("words that are often something else are left alone", () => {
  assert.deepEqual(syms("Olympic gold medal for Thailand"), []);
  assert.deepEqual(syms("Palm oil exports grow"), []);
  assert.deepEqual(syms("Indigenous leader of the Amazon rainforest dies"), []);
  assert.deepEqual(syms("An apple a day; meta jokes; the federal budget; fed up"), []);
  assert.deepEqual(syms("Crude prices and the Amazon cloud"), ["Oil", "AMZN"]);
});

test("index, dollar and Fed names", () => {
  assert.deepEqual(syms("Wall Street slips; S&P 500 down"), ["SPX"]);
  assert.deepEqual(syms("The US dollar index climbs"), ["DXY"]);
  assert.deepEqual(syms("Powell says the Federal Reserve can wait"), ["Fed"]);
});

test("a chip's quote comes from its group in /api/quotes", () => {
  const quotes = { crypto: [{ symbol: "BTC", pct: -1.1 }], stocks: [{ symbol: "NVDA", pct: 2 }], dxy: { symbol: "DXY", pct: 0.1 } };
  const [btc, nvda, fed] = storyAssets("Bitcoin, Nvidia and the Fed");
  assert.equal(assetQuote(btc, quotes).pct, -1.1);
  assert.equal(assetQuote(nvda, quotes).pct, 2);
  assert.equal(assetQuote(fed, quotes), null);
  assert.equal(assetQuote(storyAssets("dollar index")[0], quotes).pct, 0.1);
  assert.equal(assetQuote(btc, undefined), null);
  assert.equal(assetQuote(btc, { error: "timeout" }), null);
});

test("topics match whole words in any case, longest first", () => {
  const re = topicRegex(["Fed", "Thailand", "S&P 500"]);
  assert.deepEqual(topicParts("The Fed's call and Federal law", re),
    [["The ", false], ["Fed", true], ["'s call and Federal law", false]]);
  assert.deepEqual(topicParts("THAILAND and the S&P 500", re),
    [["THAILAND", true], [" and the ", false], ["S&P 500", true]]);
  assert.deepEqual(topicParts("Thailanders", re), [["Thailanders", false]]);
});

test("curly apostrophes match straight ones, and the text keeps its own", () => {
  assert.deepEqual(topicParts("Xi’s visit", topicRegex(["Xi's"])), [["Xi’s", true], [" visit", false]]);
});

test("no topics: the text in one plain part", () => {
  assert.equal(topicRegex([]), null);
  assert.deepEqual(topicParts("Hello", null), [["Hello", false]]);
});

test("the same story from other outlets folds into the first card shown", () => {
  const list = [
    { id: 3, source: "CNA", also: [{ id: 1, source: "NPR" }, { id: 2, source: "BBC Asia" }] },
    { id: 9, source: "DW", also: [] },
    { id: 1, source: "NPR", also: [{ id: 3, source: "CNA" }, { id: 2, source: "BBC Asia" }] },
    { id: 7, source: "NPR", also: [{ id: 8, source: "The Guardian" }] },   // its partner isn't in this list
  ];
  assert.deepEqual(foldStories(list).map((a) => a.id), [3, 9, 7]);
  assert.deepEqual(storySources(list[0]), ["CNA", "NPR", "BBC Asia"]);
  assert.deepEqual(storySources({ source: "NPR", also: [{ source: "NPR" }, { source: "DW" }] }), ["NPR", "DW"]);
});

test("listen: outlet, headline, then the key sentences", () => {
  const { listenParts } = require("../../web/story-data.js");
  const a = { source: "BBC World", title: "Quake hits China", summary: "A blurb." };
  assert.deepEqual(listenParts(a, ["First key sentence.", "Second one."]),
    ["BBC World", "Quake hits China", "First key sentence.", "Second one."]);
});

test("listen: no key sentence falls back to the blurb, then to nothing", () => {
  const { listenParts } = require("../../web/story-data.js");
  assert.deepEqual(listenParts({ source: "CNA", title: "Short", summary: "Only a blurb." }, []),
    ["CNA", "Short", "Only a blurb."]);
  assert.deepEqual(listenParts({ source: "CNA", title: "Short", summary: "" }, undefined), ["CNA", "Short"]);
});

test("listen: a photo credit at the end of a sentence is not read out", () => {
  const { listenParts } = require("../../web/story-data.js");
  assert.deepEqual(listenParts({ source: "Nikkei Asia", title: "T" }, ["Unrest grows in the capital. © Getty Images"]),
    ["Nikkei Asia", "T", "Unrest grows in the capital."]);
});

test("the four coins that are also ordinary words count only next to a crypto word", () => {
  assert.deepEqual(syms("Avalanche buries ski resort in the Alps"), []);
  assert.deepEqual(syms("Avalanche token jumps as crypto rebounds"), ["AVAX"]);
  assert.deepEqual(syms("Crypto funds pile into Avalanche"), ["AVAX"]);
  assert.deepEqual(syms("AVAX slides 8%"), ["AVAX"]);
  assert.deepEqual(syms("Optimism returns to markets"), []);
  assert.deepEqual(syms("Optimism network upgrade lifts its token"), ["OP"]);
  assert.deepEqual(syms("Arbitrum DAO votes on a new budget"), ["ARB"]);
  assert.deepEqual(syms("Justin Sun's TRON adds a stablecoin"), ["TRX"]);
  assert.deepEqual(syms("Tron: Ares tops the box office"), []);
});

test("held assets a headline names, all of them, in headline order", () => {
  assert.deepEqual(heldAssets("Nvidia, Apple, Meta and Bitcoin rally", new Set(["BTC"])), ["BTC"]);   // 4th: no chip, still named
  assert.deepEqual(heldAssets("Bitcoin and Nvidia slide", new Set(["NVDA", "BTC"])), ["BTC", "NVDA"]);
  assert.deepEqual(heldAssets("Gold hits a record as the dollar slips", new Set(["THGOLD"])), ["Thai gold"]);
  assert.deepEqual(heldAssets("Olympic gold medal for Thailand", new Set(["THGOLD"])), []);
  assert.deepEqual(heldAssets("Bitcoin falls", new Set()), []);
  assert.deepEqual(heldAssets("Bitcoin falls; BTC at $45K", new Set(["BTC"])), ["BTC"]);   // once
  assert.deepEqual(heldAssets("The Fed holds; Wall Street slips", new Set(["BTC"])), []);
});
