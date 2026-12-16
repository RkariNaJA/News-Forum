// News Forum story extras that need no page: which prices a headline mentions (the price chips), the words a
// followed topic matches (the highlights), folding the same story from several outlets into one card, and what
// Listen says.
// Loaded before news.js; also a Node module for tests/js/story-data.test.js. No DOM here.

// A headline's assets, in the order the quote answer (/api/quotes) names them: group "crypto" / "stocks" / "dxy"
// and its label there; tv is the TradingView symbol the chart pop-up opens (DXY's is the one the free chart
// widget shows, as on Currency to THB). Fed has no price: its chip shows the next meeting and opens FedWatch.
// Words that are often something else are matched in capitals only (Apple, Meta, Intel) or with exceptions;
// Avalanche and Tron only with a crypto word in the same headline (before or after), Optimism only as a network name.
const CRYPTO_WORD = String.raw`\b(?:[Cc]rypto\w*|[Tt]okens?|[Cc]oins?|[Bb]lockchains?|DeFi|[Aa]ltcoins?|[Ss]tablecoins?|ETFs?)\b`;
const withCrypto = (word) => new RegExp(String.raw`\b${word}\b(?=.*${CRYPTO_WORD})|(?<=${CRYPTO_WORD}.*)\b${word}\b`);
const STORY_ASSETS = [
  { re: /\b(?:bitcoin|btc)\b/i, group: "crypto", sym: "BTC", tv: "BINANCE:BTCUSDT", name: "Bitcoin" },
  { re: /\b(?:ether|ethereum)\b/i, group: "crypto", sym: "ETH", tv: "BINANCE:ETHUSDT", name: "Ethereum" },
  { re: /\bBNB\b/, group: "crypto", sym: "BNB", tv: "BINANCE:BNBUSDT", name: "BNB" },
  { re: /\bsolana\b/i, group: "crypto", sym: "SOL", tv: "BINANCE:SOLUSDT", name: "Solana" },
  { re: /\b(?:XRP|Ripple)\b/, group: "crypto", sym: "XRP", tv: "BINANCE:XRPUSDT", name: "XRP" },
  { re: /\bdogecoin\b/i, group: "crypto", sym: "DOGE", tv: "BINANCE:DOGEUSDT", name: "Dogecoin" },
  { re: /\bcardano\b/i, group: "crypto", sym: "ADA", tv: "BINANCE:ADAUSDT", name: "Cardano" },
  { re: new RegExp(String.raw`\b(?:TRON|TRX)\b|${withCrypto("Tron").source}`), group: "crypto", sym: "TRX", tv: "BINANCE:TRXUSDT", name: "TRON" },
  { re: /\blitecoin\b/i, group: "crypto", sym: "LTC", tv: "BINANCE:LTCUSDT", name: "Litecoin" },
  { re: new RegExp(String.raw`\bAVAX\b|${withCrypto("Avalanche").source}`), group: "crypto", sym: "AVAX", tv: "BINANCE:AVAXUSDT", name: "Avalanche" },
  { re: /\bchainlink\b/i, group: "crypto", sym: "LINK", tv: "BINANCE:LINKUSDT", name: "Chainlink" },
  { re: /\bpolkadot\b/i, group: "crypto", sym: "DOT", tv: "BINANCE:DOTUSDT", name: "Polkadot" },
  { re: /\b(?:Optimism(?= (?:network|[Mm]ainnet|Foundation|Collective|Superchain|token|blockchain))|OP Mainnet|Superchain)\b/, group: "crypto", sym: "OP", tv: "BINANCE:OPUSDT", name: "Optimism" },
  { re: /\b(?:[Aa]rbitrum|ARB)\b/, group: "crypto", sym: "ARB", tv: "BINANCE:ARBUSDT", name: "Arbitrum" },
  { re: /\bgold\b(?! (?:medal|medals|medallist|coast|cup))/i, group: "stocks", sym: "Gold", tv: "OANDA:XAUUSD", name: "Gold (XAU/USD)" },
  { re: /(?<!(?:palm|olive|cooking|vegetable|essential|snake) )\b(?:oil|crude)\b/i, group: "stocks", sym: "Oil", tv: "TVC:USOIL", name: "Crude oil (WTI)" },
  { re: /\bnasdaq\b/i, group: "stocks", sym: "NDX", tv: "FOREXCOM:NSXUSD", name: "Nasdaq 100" },
  { re: /\b(?:S&P(?: 500)?|Wall Street)(?!\w)/i, group: "stocks", sym: "SPX", tv: "FOREXCOM:SPXUSD", name: "S&P 500" },
  { re: /\bAnthropic\b/, group: "stocks", sym: "ANT", tv: "NASDAQ:ANT", name: "Anthropic" },
  { re: /\bApple\b/, group: "stocks", sym: "AAPL", tv: "NASDAQ:AAPL", name: "Apple" },
  { re: /\bMicrosoft\b/i, group: "stocks", sym: "MSFT", tv: "NASDAQ:MSFT", name: "Microsoft" },
  { re: /\bnvidia\b/i, group: "stocks", sym: "NVDA", tv: "NASDAQ:NVDA", name: "Nvidia" },
  { re: /\b(?:Alphabet|Google)\b/, group: "stocks", sym: "GOOGL", tv: "NASDAQ:GOOGL", name: "Alphabet (Google)" },
  { re: /\bAmazon\b(?! (?:rainforest|river|basin|forest|jungle))/, group: "stocks", sym: "AMZN", tv: "NASDAQ:AMZN", name: "Amazon" },
  { re: /\bMeta\b/, group: "stocks", sym: "META", tv: "NASDAQ:META", name: "Meta" },
  { re: /\btesla\b/i, group: "stocks", sym: "TSLA", tv: "NASDAQ:TSLA", name: "Tesla" },
  { re: /\bbroadcom\b/i, group: "stocks", sym: "AVGO", tv: "NASDAQ:AVGO", name: "Broadcom" },
  { re: /\bTSMC\b/, group: "stocks", sym: "TSM", tv: "NYSE:TSM", name: "TSMC" },
  { re: /\bAMD\b/, group: "stocks", sym: "AMD", tv: "NASDAQ:AMD", name: "AMD" },
  { re: /\bOracle\b/, group: "stocks", sym: "ORCL", tv: "NYSE:ORCL", name: "Oracle" },
  { re: /\bnetflix\b/i, group: "stocks", sym: "NFLX", tv: "NASDAQ:NFLX", name: "Netflix" },
  { re: /\bASML\b/, group: "stocks", sym: "ASML", tv: "NASDAQ:ASML", name: "ASML" },
  { re: /\bIntel\b/, group: "stocks", sym: "INTC", tv: "NASDAQ:INTC", name: "Intel" },
  { re: /\b(?:DXY|dollar index|greenback|U\.?S\.? dollar)\b/i, group: "dxy", sym: "DXY", tv: "CAPITALCOM:DXY", name: "US Dollar Index" },
  { re: /\b(?:Fed|Federal Reserve|FOMC|Powell)\b/, group: "fed", sym: "Fed", name: "Federal Reserve" },
];
const MAX_CHIPS = 3;

// The assets a headline mentions, in the order they appear in it, at most MAX_CHIPS
function storyAssets(title) {
  const found = [];
  for (const a of STORY_ASSETS) {
    const m = a.re.exec(title || "");
    if (m) found.push([m.index, a]);
  }
  return found.sort((x, y) => x[0] - y[0]).slice(0, MAX_CHIPS).map(([, a]) => a);
}

// ---- your holdings in a headline: the news card's "For you" box ----
// held: the asset ids in My holdings (web/holdings.js HOLDING_ASSETS). They are the chips' syms, except Thai gold
// bars, which the gold chip stands for. Every held asset the headline names, in its order, each once (no chip cap).
const HELD_ID = { Gold: "THGOLD" };
const HELD_LABEL = { THGOLD: "Thai gold" };

function heldAssets(title, held) {
  if (!held || !held.size) return [];
  const found = [];
  for (const a of STORY_ASSETS) {
    const id = HELD_ID[a.sym] || a.sym;
    const m = held.has(id) ? a.re.exec(title || "") : null;
    if (m) found.push([m.index, HELD_LABEL[id] || id]);
  }
  return found.sort((x, y) => x[0] - y[0]).map(([, label]) => label);
}

// The asset's quote in an /api/quotes answer, or null
function assetQuote(asset, quotes) {
  if (!quotes || asset.group === "fed") return null;
  if (asset.group === "dxy") return quotes.dxy || null;
  return (quotes[asset.group] || []).find((q) => q.symbol === asset.sym) || null;
}

// ---- followed topics: whole words or phrases, any case; curly apostrophes count as straight ones ----
// The same rule as news/topics.py, so the highlighted words are the ones that put a story under Following.
const plainText = (s) => String(s).replace(/’/g, "'");

function topicRegex(topics) {
  if (!topics || !topics.length) return null;
  const alts = [...topics].sort((a, b) => b.length - a.length)
    .map((t) => plainText(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  return new RegExp(`(?<![\\p{L}\\p{N}_])(?:${alts})(?![\\p{L}\\p{N}_])`, "giu");
}

// The text cut into [piece, isTopic] parts, for drawing the matches highlighted; one plain part if none match
function topicParts(text, re) {
  const s = String(text ?? "");
  if (!re) return [[s, false]];
  const out = [];
  let at = 0;
  for (const m of plainText(s).matchAll(re)) {   // plainText keeps every index: one character for one
    if (m.index > at) out.push([s.slice(at, m.index), false]);
    out.push([s.slice(m.index, m.index + m[0].length), true]);
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push([s.slice(at), false]);
  return out.length ? out : [[s, false]];
}

// ---- the same story from several outlets: one card ----
// articles: the list as shown, newest first; each has also = the same story at other outlets (from the server).
// The first copy shown keeps its card; later copies in the list are left out. Returns the articles kept.
function foldStories(articles) {
  const hidden = new Set(), out = [];
  for (const a of articles) {
    if (hidden.has(a.id)) continue;
    for (const o of a.also || []) hidden.add(o.id);
    out.push(a);
  }
  return out;
}

// The outlets carrying a story, its own first, each once
function storySources(a) {
  return [...new Set([a.source, ...(a.also || []).map((o) => o.source)])];
}

// ---- "New since you last looked" (news.js): per device, kept in localStorage ----
const SEEN_GAP_MS = 10 * 60 * 1000;   // away longer than this ends a visit; a quick look at another app doesn't

// Where this visit's "new" starts: until = when the page was last hidden or closed, from = the start already used by
// the visit before that (both ISO times or null), now in ms. Back within SEEN_GAP_MS: the same visit, same start.
// The first visit on a device: now, so nothing is tagged.
function visitStart(until, from, now) {
  if (!until || Number.isNaN(Date.parse(until))) return new Date(now).toISOString();
  if (now - Date.parse(until) < SEEN_GAP_MS && from && !Number.isNaN(Date.parse(from))) return from;
  return until;
}

// A story is new when the app fetched it after `since`, it isn't read, and no outlet's copy of it came earlier
// (that one you have seen). Times are compared as times: the server writes +00:00, the page Z.
function isNewStory(a, since) {
  const t = Date.parse(since);
  const after = (x) => Boolean(x.fetched) && Date.parse(x.fetched) > t;
  return Boolean(since) && !a.is_read && after(a) && (a.also || []).every((o) => !o.fetched || after(o));
}

// ---- Listen: what is spoken for a story (listen.js says it) ----
// The outlet, the headline, then the story's key sentences (the reader's highlights); without any, the feed's blurb.
// A photo credit caught at the end of a sentence ("… instability. © Getty Images") is not read out.
function listenParts(a, highlights) {
  const body = highlights && highlights.length ? highlights : [a.summary];
  return [a.source, a.title, ...body].map((x) => String(x ?? "").replace(/\s*©[^.!?]*$/, "").trim()).filter(Boolean);
}

if (typeof module === "object") {
  module.exports = { STORY_ASSETS, storyAssets, heldAssets, assetQuote, topicRegex, topicParts, foldStories, storySources, listenParts,
    SEEN_GAP_MS, visitStart, isNewStory };
}
