// News Forum: Summary's My holdings card. What you own (kept by the server in its database: /api/holdings), valued
// in baht from the answers the page already loads: /api/quotes for coins and stocks, /api/goldth for Thai gold and
// the baht rate. Loaded after strip.js and goldth.js and before summary.js (which lists the card); uses app.js's
// $, el and api, strip.js's marketAnswer and QUOTES_URL, goldth.js's fmtBaht and summary.js's helpers at run time.
// holdingsValue() is also a Node module for tests/js/holdings.test.js. Text goes in with textContent only.

// The assets you can hold, in news/holdings.py's order (tests/test_holdings.py checks they match).
// group: where the price is in /api/quotes ("crypto" / "stocks"), or "thgold" for the association's bar price.
const HOLDING_ASSETS = [
  { id: "THGOLD", name: "Thai gold bar", group: "thgold", unit: "baht-weight" },
  { id: "BTC", name: "Bitcoin", group: "crypto" }, { id: "ETH", name: "Ethereum", group: "crypto" },
  { id: "BNB", name: "BNB", group: "crypto" }, { id: "SOL", name: "Solana", group: "crypto" },
  { id: "XRP", name: "XRP", group: "crypto" }, { id: "DOGE", name: "Dogecoin", group: "crypto" },
  { id: "ADA", name: "Cardano", group: "crypto" }, { id: "TRX", name: "TRON", group: "crypto" },
  { id: "LTC", name: "Litecoin", group: "crypto" }, { id: "AVAX", name: "Avalanche", group: "crypto" },
  { id: "LINK", name: "Chainlink", group: "crypto" }, { id: "DOT", name: "Polkadot", group: "crypto" },
  { id: "OP", name: "Optimism", group: "crypto" }, { id: "ARB", name: "Arbitrum", group: "crypto" },
  { id: "ANT", name: "Anthropic", group: "stocks" }, { id: "AAPL", name: "Apple", group: "stocks" },
  { id: "MSFT", name: "Microsoft", group: "stocks" }, { id: "NVDA", name: "Nvidia", group: "stocks" },
  { id: "GOOGL", name: "Alphabet (Google)", group: "stocks" }, { id: "AMZN", name: "Amazon", group: "stocks" },
  { id: "META", name: "Meta", group: "stocks" }, { id: "TSLA", name: "Tesla", group: "stocks" },
  { id: "AVGO", name: "Broadcom", group: "stocks" }, { id: "TSM", name: "TSMC", group: "stocks" },
  { id: "AMD", name: "AMD", group: "stocks" }, { id: "ORCL", name: "Oracle", group: "stocks" },
  { id: "NFLX", name: "Netflix", group: "stocks" }, { id: "ASML", name: "ASML", group: "stocks" },
  { id: "INTC", name: "Intel", group: "stocks" },
];
const HOLDING_GROUPS = [["thgold", "Thai gold"], ["crypto", "Crypto"], ["stocks", "US stocks"]];

// Baht per dollar: the association's newest rate, as the top bar's USD/THB (rounds are newest first)
function bahtRate(goldth) {
  const r = ((goldth && goldth.rounds) || []).find((x) => typeof x.thb === "number");
  return r ? r.thb : null;
}

// holdings: [{asset, amount}]; quotes: /api/quotes (or {error}); goldth: /api/goldth (or {error});
// today: the Bangkok date (YYYY-MM-DD). Each row's value and today's change in baht, null where no price came back.
// Coins and stocks: price × amount × the baht rate, and their change (since 00:00 UTC for coins, the previous close
// for stocks) the same way. Thai gold: the bar's buy-back price (what a shop pays you) and its change since the
// day's first announcement, 0 before today's first one.
function holdingsValue(holdings, quotes, goldth, today) {
  const rate = bahtRate(goldth), g = goldth && goldth.latest;
  const rows = holdings.map(({ asset, amount }) => {
    const a = HOLDING_ASSETS.find((x) => x.id === asset) || { id: asset, name: asset, group: "" };
    let value = null, change = null;
    if (a.group === "thgold") {
      if (g && typeof g.bar_buy === "number") {
        value = g.bar_buy * amount;
        change = (String(g.time).slice(0, 10) === today && typeof g.change_today === "number" ? g.change_today : 0) * amount;
      }
    } else {
      const q = quotes && Array.isArray(quotes[a.group]) ? quotes[a.group].find((x) => x.symbol === a.id) : null;
      if (q && rate) { value = q.price * amount * rate; change = q.change * amount * rate; }
    }
    return { asset: a.id, name: a.name, unit: a.unit || "", amount, value, change };
  });
  const priced = rows.filter((r) => r.value !== null);
  const total = priced.reduce((s, r) => s + r.value, 0), change = priced.reduce((s, r) => s + r.change, 0);
  const before = total - change;
  return { rows, total, change, pct: before > 0 ? change / before * 100 : 0, rate, missing: rows.length - priced.length };
}

if (typeof module === "object") module.exports = { HOLDING_ASSETS, bahtRate, holdingsValue };

// ---- the card (browser only) ----
async function loadHoldings() {
  const soft = (p) => p.catch((e) => ({ error: e.message }));   // one price source down leaves the others shown
  const [h, quotes, goldth] = await Promise.all([api("/api/holdings"), soft(marketAnswer(QUOTES_URL, 60 * 1000)),
    soft(marketAnswer("/api/goldth"))]);
  return { holdings: h.holdings, quotes, goldth };
}

const wholeBaht = (v) => `฿${fmtBaht(Math.round(v))}`;
const fmtAmount = (v) => v.toLocaleString("en-US", { maximumFractionDigits: 8 });

// Drawn in place (returns null), so the form and anything half typed in it survive the minute's refresh
function summaryHoldings(d) {
  const box = $("#sum-holdings");
  let view = box.querySelector(".hold-view");
  if (!view || !box.querySelector(".hold-form")) {
    view = el("div", "hold-view");
    box.replaceChildren(view, holdingForm());
  }
  view.replaceChildren(...holdingsView(d));
  return null;
}

function holdingsView({ holdings, quotes, goldth }) {
  if (!holdings.length) {
    return [sumNote("Add what you own below (coins, US stocks or Thai gold bar) to see its value in baht, "
      + "updated every minute. It is kept only in the database on this PC.")];
  }
  const v = holdingsValue(holdings, quotes, goldth, bangkokDay());
  const cls = goldClass(Math.round(v.change));
  const pct = `${v.pct > 0 ? "+" : v.pct < 0 ? "−" : ""}${Math.abs(v.pct).toFixed(2)}%`;
  const out = [sumBig("Total value", wholeBaht(v.total), "", el("span", cls || "muted", `${signedBaht(Math.round(v.change))} (${pct}) today`))];
  const table = el("div", "hold-table");
  for (const r of v.rows) {
    const row = el("div", "hold-row");
    const name = el("span", "hold-name");
    name.append(el("b", null, r.name), el("span", "muted", ` ${fmtAmount(r.amount)}${r.unit ? ` ${r.unit}` : ` ${r.asset}`}`));
    const x = el("button", "topic-x", "×");
    x.type = "button";
    x.title = `Remove ${r.name}`;
    x.setAttribute("aria-label", `Remove ${r.name}`);
    x.addEventListener("click", () => changeHolding("/api/holdings/remove", { asset: r.asset }));
    row.append(name,
      el("strong", null, r.value === null ? "–" : wholeBaht(r.value)),
      el("span", r.change === null ? "muted" : goldClass(Math.round(r.change)) || "muted", r.change === null ? "no price" : signedBaht(Math.round(r.change))),
      x);
    table.append(row);
  }
  out.push(table);
  out.push(sumNote((v.rate ? `Coins and stocks at the gold association's ${v.rate.toFixed(2)} baht per dollar; ` : "No baht rate yet, so coins and stocks show no value; ")
    + "Thai gold at its buy-back price. Today: coins since 07:00, stocks since the previous US close, gold since the day's first price."
    + (v.missing ? ` ${v.missing} without a price right now; the total leaves ${v.missing === 1 ? "it" : "them"} out.` : "")));
  return out;
}

function holdingForm() {
  const form = el("form", "hold-form topic-form");
  const pick = el("select", "hold-asset");
  pick.setAttribute("aria-label", "Asset");
  for (const [group, label] of HOLDING_GROUPS) {
    const og = el("optgroup");
    og.label = label;
    for (const a of HOLDING_ASSETS.filter((x) => x.group === group)) {
      const o = el("option", null, a.group === "thgold" ? `${a.name} (baht-weight)` : `${a.name} (${a.id})`);
      o.value = a.id;
      og.append(o);
    }
    pick.append(og);
  }
  const amount = el("input", "hold-amount");
  Object.assign(amount, { type: "number", min: "0", step: "any", placeholder: "Amount", required: true });
  amount.setAttribute("aria-label", "Amount you own");
  const save = el("button", "btn", "Save");
  save.type = "submit";
  const msg = el("p", "topic-msg hold-msg");
  msg.setAttribute("role", "status");
  form.append(pick, amount, save, msg);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (await changeHolding("/api/holdings", { asset: pick.value, amount: Number(amount.value) })) amount.value = "";
  });
  return form;
}

// Save or remove one, then redraw the card; the same asset again replaces its amount
async function changeHolding(path, body) {
  const msg = $("#sum-holdings .hold-msg");
  try {
    await api(path, { method: "POST", body });
    if (msg) msg.textContent = "";
    loadSummaryCard(SUMMARY_CARDS.find((c) => c.id === "holdings"));
    return true;
  } catch (e) {
    if (msg) msg.textContent = String(e.message).replace(/^\d+ /, "").replace(/^\{"detail":"(.*)"\}$/, "$1");
    return false;
  }
}
