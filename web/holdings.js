// News Forum: Summary's My holdings card. What you own (kept by the server in its database: /api/holdings), valued
// in baht from the answers the page already loads: /api/quotes for coins and stocks, /api/goldth for Thai gold and
// the baht rate. Loaded after strip.js and goldth.js and before summary.js (which lists the card); uses app.js's
// $, el and api, strip.js's marketAnswer and QUOTES_URL, goldth.js's fmtBaht, summary.js's helpers and summaryFolds,
// and news.js's setHeld at run time. With a password in .env the server locks the card (news/holdlock.py; below).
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

// holdings: [{asset, amount, paid}] (paid: total baht, or null); quotes: /api/quotes (or {error}); goldth: /api/goldth (or {error});
// today: the Bangkok date (YYYY-MM-DD). Each row's value and today's change in baht, null where no price came back.
// Coins and stocks: price × amount × the baht rate, and their change (since 00:00 UTC for coins, the previous close
// for stocks) the same way. Thai gold: the bar's buy-back price (what a shop pays you) and its change since the
// day's first announcement, 0 before today's first one. Since bought: value − paid, and that as a % of paid, for the
// rows with both; the total's gain adds up those rows (paidCount of count).
function holdingsValue(holdings, quotes, goldth, today) {
  const rate = bahtRate(goldth), g = goldth && goldth.latest;
  const rows = holdings.map(({ asset, amount, paid = null }) => {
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
    const gain = value !== null && paid ? value - paid : null;
    return { asset: a.id, name: a.name, unit: a.unit || "", amount, value, change,
      paid: paid || null, gain, gainPct: gain === null ? null : gain / paid * 100 };
  });
  const priced = rows.filter((r) => r.value !== null);
  const total = priced.reduce((s, r) => s + r.value, 0), change = priced.reduce((s, r) => s + r.change, 0);
  const before = total - change;
  const bought = rows.filter((r) => r.gain !== null);
  const gain = bought.reduce((s, r) => s + r.gain, 0), paid = bought.reduce((s, r) => s + r.paid, 0);
  return { rows, total, change, pct: before > 0 ? change / before * 100 : 0, rate, missing: rows.length - priced.length,
    gain, gainPct: paid > 0 ? gain / paid * 100 : 0, paidCount: bought.length, count: rows.length };
}

// How holdingsValue(...)'s total splits between HOLDING_GROUPS, biggest first: [{group, label, value, pct}].
// Rows without a price are left out, as the total leaves them out; a group with nothing in it isn't listed.
function holdingsSplit(v) {
  const groupOf = (id) => (HOLDING_ASSETS.find((a) => a.id === id) || {}).group;
  return HOLDING_GROUPS.map(([group, label]) => ({ group, label,
    value: v.rows.filter((r) => r.value !== null && groupOf(r.asset) === group).reduce((s, r) => s + r.value, 0) }))
    .filter((g) => g.value > 0)
    .map((g) => ({ ...g, pct: v.total > 0 ? g.value / v.total * 100 : 0 }))
    .sort((a, b) => b.value - a.value);
}

const splitPct = (pct) => (pct > 0 && pct < 1 ? "<1%" : `${Math.round(pct)}%`);

if (typeof module === "object") module.exports = { HOLDING_ASSETS, bahtRate, holdingsValue, holdingsSplit, splitPct };

// ---- the card (browser only) ----
async function loadHoldings() {
  holdIdleCheck();   // an idle page drops its pass before the minute's refresh can send it
  const soft = (p) => p.catch((e) => ({ error: e.message }));   // one price source down leaves the others shown
  const sent = holdPass;
  const [h, quotes, goldth, hist] = await Promise.all([holdApi("/api/holdings"),
    soft(marketAnswer(QUOTES_URL, 60 * 1000)), soft(marketAnswer("/api/goldth")), soft(holdApi("/api/holdings/history"))]);
  if (holdPass !== sent) return loadHoldings();   // unlocked or locked while this was on its way: ask again
  if (h.locked) holdPass = null;   // the server dropped the pass (unused 5 minutes, or a restart)
  setHeld(h.holdings);             // news.js: the "For you" boxes, none while locked
  return { holdings: h.holdings, locked: h.locked, quotes, goldth, history: hist.days || [] };
}

// ---- the lock (news/holdlock.py): with HOLDINGS_PASSWORD in .env the server sends no holdings until the password.
// Its pass lives only in holdPass, so a reload locks; folding the card, or 5 minutes without a tap, key or scroll
// on the page, locks it too. ----
const HOLD_IDLE_MS = 5 * 60 * 1000;
let holdPass = null;
let holdTouched = 0;
let holdWatching = false;

function holdApi(path, options = {}) {
  const headers = { "Content-Type": "application/json" };
  if (holdPass) headers["X-Holdings-Pass"] = holdPass;
  return api(path, { ...options, headers });
}

const holdError = (e) => String(e.message).replace(/^\d+ /, "").replace(/^\{"detail":"(.*)"\}$/, "$1");

function holdWatch() {   // started at the first unlock
  holdTouched = Date.now();
  if (holdWatching) return;
  holdWatching = true;
  for (const ev of ["pointerdown", "keydown", "scroll", "touchstart"]) {
    addEventListener(ev, () => { holdTouched = Date.now(); }, { passive: true, capture: true });
  }
  setInterval(holdIdleCheck, 15 * 1000);
  document.addEventListener("visibilitychange", holdIdleCheck);   // a phone coming back after a while
}

function holdIdleCheck() {
  if (holdPass && Date.now() - holdTouched > HOLD_IDLE_MS) holdRelock();
}

// Summary's arrow, folding (and the idle check): fold, drop the pass, redraw from the server's answer.
// With a pass, the card and the "For you" boxes are cleared at once, before any request: a phone coming back after
// 5 minutes may wait seconds for the network (or get no answer at all), and nothing may show meanwhile.
function holdRelock() {
  const token = holdPass;
  holdPass = null;
  summaryFolds.holdings?.(true);
  if (token) {
    lastHoldings = { ...(lastHoldings || {}), holdings: [], history: [], locked: true };
    summaryHoldings(lastHoldings);
    setHeld([]);   // news.js
    api("/api/holdings/lock", { method: "POST",   // not waited for: without the pass the next answer is locked anyway
      headers: { "Content-Type": "application/json", "X-Holdings-Pass": token } }).catch(() => {});
  }
  loadSummaryCard(SUMMARY_CARDS.find((c) => c.id === "holdings"));
}

// Summary's arrow, unfolding: a locked card asks for the password first; false (Cancel) keeps it folded
function holdUnfold() {
  return lastHoldings && lastHoldings.locked ? holdAsk() : Promise.resolve(true);
}

// The small password box. Resolves true once unlocked (the card redrawn with everything), false on Cancel
function holdAsk() {
  return new Promise((resolve) => {
    const box = el("dialog", "hold-lock");
    const form = el("form");
    const input = el("input", "hold-pw");
    Object.assign(input, { type: "password", required: true, autocomplete: "off" });
    input.setAttribute("aria-label", "Password");
    const msg = el("p", "hold-msg");
    msg.setAttribute("role", "alert");
    const cancel = el("button", "btn ghost", "Cancel");
    cancel.type = "button";
    const ok = el("button", "btn", "Unlock");
    ok.type = "submit";
    const buttons = el("div", "hold-lock-buttons");
    buttons.append(cancel, ok);
    form.append(el("h3", "fw-heading", "🔒 My holdings is locked"),
      el("p", "muted", "Type the password to see your amounts."), input, msg, buttons);
    box.append(form);
    let done = false;
    const finish = (opened) => {
      if (done) return;
      done = true;
      box.close();
      box.remove();
      resolve(opened);
    };
    cancel.addEventListener("click", () => finish(false));
    box.addEventListener("cancel", (e) => { e.preventDefault(); finish(false); });   // Esc
    box.addEventListener("click", (e) => { if (e.target === box) finish(false); });   // a tap outside the box
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      ok.disabled = true;
      msg.textContent = "";
      try {
        const r = await holdApi("/api/holdings/unlock", { method: "POST", body: { password: input.value } });
        holdPass = r.pass;
        if (holdPass) holdWatch();
        setHeld(r.holdings);
        if (lastHoldings) summaryHoldings({ ...lastHoldings, holdings: r.holdings, locked: false });
        finish(true);
        loadSummaryCard(SUMMARY_CARDS.find((c) => c.id === "holdings"));   // and its history, which needs the pass
      } catch (err) {
        msg.textContent = holdError(err);
        input.value = "";
        ok.disabled = false;
        input.focus();
      }
    });
    document.body.append(box);
    box.showModal();
    input.focus();
  });
}

// Locked: the card folded, with nothing in it but the lock, an Unlock button and the eye (which asks too)
function holdLockedView() {
  const open = el("button", "btn ghost hold-unlock", "Unlock");
  open.type = "button";
  open.addEventListener("click", async () => { if (await holdAsk()) summaryFolds.holdings?.(false); });
  const big = sumBig("Total value", "🔒 Locked", "muted", open);
  big.querySelector(".fw-kicker").append(holdEye(true));
  const view = el("div", "hold-view");
  view.append(big);
  return view;
}

const wholeBaht = (v) => `฿${fmtBaht(Math.round(v))}`;
const fmtAmount = (v) => v.toLocaleString("en-US", { maximumFractionDigits: 8 });
const signedPct = (v, digits) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(digits)}%`;

// ---- hiding the amounts: the eye next to Total value. Every baht figure and amount on the card shows as ฿•••• / ••;
// the percentages stay. Kept per browser, so the phone and the PC can differ. ----
const HOLD_EYE = { show: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z", off: "M4 4l16 16" };
let lastHoldings = null;   // the card's last answer, so the eye redraws it without fetching

const holdingsHidden = () => store("holdings-hidden") === "1";
const maskBaht = (s) => (holdingsHidden() ? s.replace(/฿[\d,.]+/g, "฿••••") : s);
const maskAmount = (v) => (holdingsHidden() ? "••" : fmtAmount(v));

function holdEye(locked = false) {
  const hidden = locked || holdingsHidden();
  const b = el("button", "hold-eye");
  b.type = "button";
  b.title = locked ? "Unlock to show amounts" : hidden ? "Show amounts" : "Hide amounts";
  b.setAttribute("aria-label", b.title);
  b.setAttribute("aria-pressed", String(hidden));
  const icon = svg("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2",
    "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" });
  icon.append(svg("path", { d: HOLD_EYE.show }), svg("circle", { cx: "12", cy: "12", r: "3" }));
  if (hidden) icon.append(svg("path", { d: HOLD_EYE.off }));
  b.append(icon);
  b.addEventListener("click", async () => {
    if (locked) {   // locked, the eye only unlocks: your hide-the-amounts setting stays as it was
      if (await holdAsk()) $("#sum-holdings .hold-eye")?.focus();
      return;
    }
    store("holdings-hidden", hidden ? "0" : "1");
    if (lastHoldings) summaryHoldings(lastHoldings);
    $("#sum-holdings .hold-eye")?.focus();
  });
  return b;
}

// Drawn in place (returns null), so the form and anything half typed in it survive the minute's refresh
function summaryHoldings(d) {
  lastHoldings = d;
  const box = $("#sum-holdings");
  if (d.locked) {
    summaryFolds.holdings?.(true);
    box.replaceChildren(holdLockedView());
    return null;
  }
  let view = box.querySelector(".hold-view");
  if (!view || !box.querySelector(".hold-form")) {
    view = el("div", "hold-view");
    box.replaceChildren(view, holdingForm());
  }
  view.replaceChildren(...holdingsView(d));
  return null;
}

function holdingsView(d) {
  const { holdings, quotes, goldth } = d;
  if (!holdings.length) {
    return [sumNote("Add what you own below (coins, US stocks or Thai gold bar) to see its value in baht, "
      + "updated every minute. It is kept only in the database on this PC.")];
  }
  const v = holdingsValue(holdings, quotes, goldth, bangkokDay());
  const cls = goldClass(Math.round(v.change));
  const out = [sumBig("Total value", maskBaht(wholeBaht(v.total)), "",
    el("span", cls || "muted", `${maskBaht(signedBaht(Math.round(v.change)))} (${signedPct(v.pct, 2)}) today`))];
  out[0].querySelector(".fw-kicker").append(holdEye());
  if (v.paidCount) {
    out.push(el("p", `hold-since ${goldClass(Math.round(v.gain)) || "muted"}`,
      `${maskBaht(signedBaht(Math.round(v.gain)))} (${signedPct(v.gainPct, 2)}) since bought`
      + (v.paidCount < v.count ? ` · ${v.paidCount} of ${v.count} holdings` : "")));
  }
  const split = splitView(v);
  if (split) out.push(split);
  const history = historyView(d.history);   // holdings-history.js
  if (history) out.push(history);
  const anyPaid = v.rows.some((r) => r.paid);
  const table = el("div", anyPaid ? "hold-table paid" : "hold-table");
  if (anyPaid) {
    const head = el("div", "hold-row hold-head");
    head.append(el("span", "hold-name", ""), el("span", null, "Value"), el("span", null, "Today"),
      el("span", null, "Since bought"), el("span"));
    table.append(head);
  }
  for (const r of v.rows) {
    const row = el("div", "hold-row");
    const name = el("span", "hold-name");
    name.append(el("b", null, r.name), el("span", "muted", ` ${maskAmount(r.amount)}${r.unit ? ` ${r.unit}` : ` ${r.asset}`}`
      + (r.paid ? ` · paid ${maskBaht(wholeBaht(r.paid))}` : "")));
    const x = el("button", "topic-x", "×");
    x.type = "button";
    x.title = `Remove ${r.name}`;
    x.setAttribute("aria-label", `Remove ${r.name}`);
    x.addEventListener("click", () => changeHolding("/api/holdings/remove", { asset: r.asset }));
    row.append(name,
      el("strong", null, r.value === null ? "–" : maskBaht(wholeBaht(r.value))),
      el("span", r.change === null ? "muted" : goldClass(Math.round(r.change)) || "muted", r.change === null ? "no price" : maskBaht(signedBaht(Math.round(r.change)))),
      ...(anyPaid ? [sinceCell(r)] : []),
      x);
    table.append(row);
  }
  out.push(table);
  out.push(sumNote((v.rate ? `Coins and stocks at the gold association's ${v.rate.toFixed(2)} baht per dollar; ` : "No baht rate yet, so coins and stocks show no value; ")
    + "Thai gold at its buy-back price. Today: coins since 07:00, stocks since the previous US close, gold since the day's first price."
    + (v.missing ? ` ${v.missing} without a price right now; the total leaves ${v.missing === 1 ? "it" : "them"} out.` : "")
    + (anyPaid ? " Since bought: what it is worth now minus what you paid." : "")));
  return out;
}

// The allocation bar: one coloured part per group, as wide as its share of the total, and a legend under it.
// Percentages only, so the eye has nothing to hide here.
function splitView(v) {
  const parts = holdingsSplit(v);
  if (!parts.length) return null;
  const text = parts.map((p) => `${p.label} ${splitPct(p.pct)}`).join(" · ");
  const bar = el("div", "hold-split-bar");
  bar.setAttribute("role", "img");
  bar.setAttribute("aria-label", `How your total splits: ${text}`);
  for (const p of parts) {
    const seg = el("span", `hold-seg ${p.group}`);
    seg.style.width = `${p.pct}%`;
    seg.title = `${p.label}: ${splitPct(p.pct)}`;
    bar.append(seg);
  }
  const legend = el("div", "hold-split-legend");
  for (const p of parts) {
    const item = el("span");
    item.append(el("i", `hold-dot ${p.group}`), `${p.label} `, el("b", null, splitPct(p.pct)));
    legend.append(item);
  }
  const box = el("div", "hold-split");
  box.append(bar, legend);
  return box;
}

// A row's gain since bought, for the column shown once any row has a paid figure; empty for a row without one
function sinceCell(r) {
  if (!r.paid) return el("span", "hold-gain muted", "");
  if (r.gain === null) return el("span", "hold-gain muted", "–");
  return el("span", `hold-gain ${goldClass(Math.round(r.gain)) || "muted"}`,
    `${maskBaht(signedBaht(Math.round(r.gain)))} (${signedPct(r.gainPct, 1)})`);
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
  const paid = el("input", "hold-amount hold-paid");
  Object.assign(paid, { type: "number", min: "0", step: "any", placeholder: "Paid ฿ (optional)" });
  paid.setAttribute("aria-label", "Total paid in baht (optional; left empty keeps what you entered before)");
  const save = el("button", "btn", "Save");
  save.type = "submit";
  const msg = el("p", "topic-msg hold-msg");
  msg.setAttribute("role", "status");
  form.append(pick, amount, paid, save, msg);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = { asset: pick.value, amount: Number(amount.value) };
    if (paid.value !== "") body.paid = Number(paid.value);
    if (await changeHolding("/api/holdings", body)) { amount.value = ""; paid.value = ""; }
  });
  return form;
}

// Save or remove one, then redraw the card; the same asset again replaces its amount (and its paid, when given)
async function changeHolding(path, body) {
  const msg = $("#sum-holdings .hold-msg");
  try {
    const r = await holdApi(path, { method: "POST", body });
    setHeld(r.holdings);   // news.js: the "For you" boxes on the news cards follow
    if (msg) msg.textContent = "";
    loadSummaryCard(SUMMARY_CARDS.find((c) => c.id === "holdings"));
    return true;
  } catch (e) {
    if (msg) msg.textContent = holdError(e);
    return false;
  }
}
