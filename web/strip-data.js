// News Forum: number and date formatting shared by the pages, and the data strip's items (pure logic, no DOM).
// Loaded first; also a Node module so tests/js/strip-data.test.js can check it (tests/test_js.py runs it).

// $177.1M / −$41.2M; a word joiner keeps the sign on the number's line
function fmtUsd(v, sign = false) {
  if (v === null || v === undefined) return "–";
  const a = Math.abs(v);
  const [d, unit] = a >= 1e9 ? [1e9, "B"] : a >= 1e6 ? [1e6, "M"] : a >= 1e3 ? [1e3, "K"] : [1, ""];
  const s = `$${(a / d).toFixed(unit === "B" || unit === "" ? 2 : 1)}${unit}`;
  return v < 0 ? `−⁠${s}` : sign && v > 0 ? `+⁠${s}` : s;
}

// "2026-12-09" -> "9 Dec"
function fmtDay(iso) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

// The Bangkok date of a moment, as YYYY-MM-DD
function bangkokDay(d = new Date()) {
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
}

const STRIP_DEFS = [
  { id: "gold", label: "Gold bar TH", short: "Gold", view: "goldth", key: "gold" },
  { id: "thb", label: "USD/THB", short: "THB", view: "currency", key: "gold" },   // opens the currency page
  { id: "fng", label: "Fear & Greed", short: "F&G", view: "prices", key: "fng", anchor: "#fng" },   // its panel, below the prices
  { id: "etf", label: "BTC ETF flow", short: "ETF", view: "etf", key: "etf" },
  { id: "fed", label: "Next Fed", short: "Fed", view: "fedwatch", key: "fed" },
];

const signCls = (v) => (v > 0 ? "up" : v < 0 ? "dn" : "");
const sentence = (s) => (s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : "");

const THB_TIP = "Baht per dollar in the Gold Traders Association's latest price (the Currency to THB page shows the interbank rate)";

// USD/THB from the gold rounds (newest first): the newest rate, and its move against the newest round at
// least an hour older. A just-published round can arrive without a rate; those are skipped.
function thbFigures(rounds) {
  const rated = rounds.filter((r) => typeof r.thb === "number");
  if (!rated.length) return { value: "–", tip: THB_TIP };
  const now = rated[0], hourAgo = Date.parse(now.time) - 60 * 60 * 1000;
  const then = rated.find((r) => Date.parse(r.time) <= hourAgo);
  if (!then) return { value: now.thb.toFixed(2), tip: `${THB_TIP}. No rate from an hour earlier yet today.` };
  const diff = Math.round((now.thb - then.thb) * 100) / 100;
  return { value: now.thb.toFixed(2), delta: `${diff > 0 ? "▲" : diff < 0 ? "▼" : ""}${Math.abs(diff).toFixed(2)}`,
    cls: signCls(diff), tip: `${THB_TIP}. vs ${then.time.slice(11, 16)}: ${then.thb.toFixed(2)}` };
}

// One item's figures from its endpoint's answer: {value, delta, cls, date, tip}
function stripFigures(id, a, today) {
  if (id === "gold" || id === "thb") {
    const g = a.latest, day = bangkokDay(new Date(g.time));
    const date = day === today ? "" : fmtDay(day);
    if (id === "thb") return { ...thbFigures(a.rounds || []), date };
    const ch = g.change_today || 0;
    return { value: g.bar_sell.toLocaleString("en-US"), delta: ch ? `${ch > 0 ? "▲" : "▼"}${Math.abs(ch).toLocaleString("en-US")}` : "",
      cls: signCls(ch), date, tip: "Gold bar, shop selling price (baht per baht-weight)" };
  }
  if (id === "fng") {
    const c = a.current;
    return { value: String(c.value), delta: sentence(c.label), cls: c.value <= 46 ? "dn" : c.value >= 55 ? "up" : "",
      date: c.date === today ? "" : fmtDay(c.date), tip: "Crypto Fear & Greed Index, 0–100" };
  }
  if (id === "etf") {
    if (a.needs_key) return { value: "Set up", tip: "BTC ETF needs a free SoSoValue API key" };
    const t = a.totals;
    return { value: fmtUsd(t.net_inflow, true), cls: signCls(t.net_inflow), date: fmtDay(t.date),
      tip: `All US spot Bitcoin ETFs, net inflow on ${fmtDay(t.date)}` };
  }
  return fedFigures(a.next, a.errors);   // fed
}

// The decision's date where the reader is: 19:00 UTC on the 27th is 2:00 AM on the 28th in Bangkok,
// as the FedWatch page says. Without a decision time, the meeting's US date.
function fedFigures(next, errors = {}) {
  if (!next) {   // the server answered, but the Fed's calendar couldn't be read: say why
    return { value: "–", tip: `Next Fed meeting unknown: ${errors.calendar || "no upcoming meeting in the answer"}` };
  }
  if (!next.decision) return { value: fmtDay(next.date), tip: "Next FOMC rate decision" };
  const at = new Date(next.decision), day = fmtDay(bangkokDay(at));
  const time = at.toLocaleTimeString("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" });
  return { value: day, tip: `Next FOMC rate decision, ${day} ${time} Bangkok` };
}

// The five strip items. answers: {gold, fng, etf, fed}, each an endpoint's JSON, {error} or undefined (loading).
function stripItems(answers, today) {
  return STRIP_DEFS.map(({ id, label, short, view, key, anchor = "" }) => {
    const base = { id, label, short, view, anchor, value: "…", delta: "", cls: "", date: "", tip: "Loading…" };
    const a = answers[key];
    if (a === undefined) return base;
    const failed = a.error && !(id === "etf" && a.needs_key);
    if (failed) return { ...base, value: "–", tip: a.error };
    try {
      return { ...base, ...stripFigures(id, a, today) };
    } catch {
      return { ...base, value: "–", tip: "No figure in the answer" };   // an answer without the expected fields
    }
  });
}

// ---- the sliding bar's prices (/api/quotes) ----
// 46,811.05 / 231.50 / 0.06120: two decimals from 1 up, four significant digits below 1
function fmtPrice(v) {
  return v >= 1 ? v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : v.toPrecision(4);
}

// +1.20% / −0.23% / 0.00% (etf.js has its own fmtPct, for ratios)
function fmtChangePct(p) {
  const r = Math.round(p * 100) / 100;
  return `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(2)}%`;
}

const TICKER_GROUPS = [["crypto", "CRYPTO", "prices"], ["stocks", "STOCKS", "stocks"]];

// The slide's price items: a group label, then its prices; empty while loading or if nothing could be read
function tickerItems(answer) {
  if (!answer) return [];
  const out = [];
  for (const [key, text, view] of TICKER_GROUPS) {
    const quotes = Array.isArray(answer[key]) ? answer[key] : [];
    if (!quotes.length) continue;
    out.push({ kind: "group", id: `g:${key}`, text, view });
    for (const q of quotes) {
      out.push({ kind: "price", id: `${key}:${q.symbol}`, label: q.symbol, value: fmtPrice(q.price),
        delta: fmtChangePct(q.pct), cls: signCls(Math.round(q.pct * 100)), view, tip: q.name });
    }
  }
  return out;
}

// One glance row from an /api/quotes quote: q is the quote, null/undefined if missing; quotes undefined = loading
function quoteItem(id, label, view, q, quotes, unit) {
  const item = { id, label, short: label, view, anchor: "", value: "…", delta: "", cls: "", date: "", tip: "Loading…" };
  if (q) return { ...item, value: fmtPrice(q.price), delta: fmtChangePct(q.pct), cls: signCls(Math.round(q.pct * 100)),
    tip: `${q.name}${unit}; change since the previous close` };
  if (quotes) return { ...item, value: "–", tip: quotes.error || `${label} couldn't be read just now` };
  return item;
}

// Markets at a glance: the five figures, with oil (from /api/quotes) below Gold bar TH and the US Dollar Index
// below USD/THB. The top bar keeps the five; its STOCKS group already shows oil.
// quotes: the /api/quotes answer, {error} or undefined (loading).
function glanceItems(answers, quotes, today) {
  const oil = quoteItem("oil", "Oil (USOIL)", "stocks", quotes && (quotes.stocks || []).find((s) => s.symbol === "Oil"),
    quotes, ", US dollars");
  const dxy = quoteItem("dxy", "DXY", "currency", quotes && quotes.dxy, quotes, "");   // opens Currency to THB
  const [gold, thb, ...rest] = stripItems(answers, today);
  return [gold, oil, thb, dxy, ...rest];
}

// The quotes to show after a poll: a failed poll (no network for a moment) keeps the prices already shown
function keepQuotes(prev, next) {
  const has = (a) => a && ((a.crypto && a.crypto.length) || (a.stocks && a.stocks.length));
  return next && next.error && !has(next) && has(prev) ? prev : next;
}

// ---- Summary: Thai gold against world gold, and the market picks ----
// One baht-weight of Thai bar gold (15.244 g at 96.5%) holds this many troy ounces (31.1034768 g) of fine gold
const BAHT_WEIGHT_OZ = 15.244 * 0.965 / 31.1034768;
const worldBaht = (usdOz, thb) => usdOz * thb * BAHT_WEIGHT_OZ;
const midOf = (r) => (r.bar_buy + r.bar_sell) / 2;

// The association's bar price (the middle of its buy and sell) against world gold at the spot price and baht
// rate it announced with: the newest round that carries both. Uses the association's own spot, not PAXG, which
// trades a little apart from spot (0.5% below on 2026-12-14). premium above 0: Thai gold dearer than world gold.
// low / high: the smallest and largest premium of the day's priced rounds. null without a priced round.
function goldVsWorld(goldth) {
  const priced = ((goldth && goldth.rounds) || []).filter((r) => typeof r.spot === "number" && typeof r.thb === "number");
  if (!priced.length) return null;
  const premiumOf = (r) => Math.round(midOf(r) - worldBaht(r.spot, r.thb));
  const r = priced[0], all = priced.map(premiumOf);
  return { round: r.round, time: r.time, spot: r.spot, thb: r.thb, mid: midOf(r), world: Math.round(worldBaht(r.spot, r.thb)),
    premium: all[0], pct: all[0] / worldBaht(r.spot, r.thb) * 100, low: Math.min(...all), high: Math.max(...all), rounds: all.length };
}

// The association rounds to 50-baht steps, so a premium under 50 either way is world gold's price
const goldLean = (premium) => (Math.abs(premium) < 50 ? "in line with" : premium > 0 ? "above" : "below");

const MARKET_PICKS = [["crypto", "BTC", "Bitcoin"], ["crypto", "ETH", "Ethereum"], ["stocks", "Gold", "Gold"],
  ["stocks", "Oil", "Oil (WTI)"], ["stocks", "SPX", "S&P 500"], ["stocks", "NDX", "Nasdaq 100"]];

// The Summary's market rows from /api/quotes: a few headline prices, then the biggest mover of each group.
// Each row {label, value, delta, cls}; a missing symbol is left out.
function marketPicks(quotes) {
  const row = (label, q) => ({ label, value: fmtPrice(q.price), delta: fmtChangePct(q.pct), cls: signCls(Math.round(q.pct * 100)) });
  const find = (group, sym) => ((quotes && quotes[group]) || []).find((q) => q.symbol === sym);
  const picks = MARKET_PICKS.map(([group, sym, label]) => [find(group, sym), label]).filter(([q]) => q).map(([q, l]) => row(l, q));
  const shown = new Set(MARKET_PICKS.map(([, sym]) => sym));
  const movers = [["crypto", "Top crypto move"], ["stocks", "Top stock move"]].map(([group, label]) => {
    const rest = ((quotes && quotes[group]) || []).filter((q) => !shown.has(q.symbol));
    if (!rest.length) return null;
    const top = rest.reduce((a, b) => (Math.abs(b.pct) > Math.abs(a.pct) ? b : a));
    return { ...row(label, top), value: top.symbol, tip: top.name };
  }).filter(Boolean);
  return { picks, movers };
}

if (typeof module === "object") {
  module.exports = { fmtUsd, fmtDay, bangkokDay, stripItems, glanceItems, fmtPrice, fmtChangePct, tickerItems, keepQuotes,
    goldVsWorld, goldLean, marketPicks };
}
