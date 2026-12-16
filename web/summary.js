// News Forum Summary page: your holdings in baht (holdings.js), today's figures from the market pages on one screen (Gold TH Price and how it
// compares with world gold, the US Dollar Index, the Crypto Fear & Greed Index, FedWatch, BTC ETF) and the newest
// Crypto & Investing and AI headlines. It reads the same /api/... answers as those pages.
// Loaded after strip-data.js, strip.js, goldth.js, feargreed.js, fedwatch.js and etf.js, whose formatters it
// reuses, and before prices.js (which lists it as a page), reader.js and app.js; uses app.js's $, el, api,
// timeAgo and selectTab and reader.js's openReader at run time. All text goes in with textContent, never innerHTML.
const SUMMARY_RELOAD_MS = 5 * 60 * 1000;   // the gold page re-checks this often too
const SUMMARY_PRICES_MS = 60 * 1000;       // DXY: the server reuses Yahoo's answer for 60 s
const SUMMARY_HEADLINES = 4;            // a column
const SUMMARY_NEWS = [["markets", "Crypto & Investing"], ["tech", "AI"]];   // news tabs: view, label
const SUMMARY_CARDS = [
  { id: "holdings", title: "My holdings", wide: true, every: SUMMARY_PRICES_MS, load: loadHoldings,   // holdings.js
    render: summaryHoldings, foldable: true,   // the arrow folds it down to its Total value line
    unfold: holdUnfold, fold: holdRelock },     // locked, unfolding asks for the password; folding locks it again
  { id: "gold", view: "goldth", page: "Gold TH Price", title: "Thai gold", url: "/api/goldth", render: summaryGold },
  { id: "world", view: "goldth", page: "Gold TH Price", title: "Thai gold vs world gold", url: "/api/goldth", render: summaryWorld },
  { id: "dxy", view: "currency", page: "Currency to THB", title: "US Dollar Index (DXY)", url: "/api/quotes",
    every: SUMMARY_PRICES_MS, render: summaryDxy },
  { id: "fng", view: "prices", page: "Crypto Prices", title: "Crypto Fear & Greed", url: "/api/feargreed", render: summaryFng },
  { id: "fed", view: "fedwatch", page: "FedWatch", title: "Fed funds rate", url: "/api/fedwatch", render: summaryFed },
  { id: "etf", view: "etf", page: "BTC ETF", title: "US spot Bitcoin ETFs", url: "/api/etf", render: summaryEtf },
  { id: "news", title: "Crypto & AI headlines", wide: true, render: summaryNews,   // each column opens its own tab
    load: () => Promise.all(SUMMARY_NEWS.map(([view]) => api(`/api/articles?view=${view}`))) },
];
let summaryTimer = null;


function mountSummary(force = false) {
  if (!summaryTimer) summaryTimer = setInterval(() => {   // keep it fresh while the page is open
    if ($("#summary").hidden) { clearInterval(summaryTimer); summaryTimer = null; } else mountSummary();
  }, 60 * 1000);
  setPageSub("summary", new Date().toLocaleDateString(undefined,
    { timeZone: "Asia/Bangkok", weekday: "long", day: "numeric", month: "long", year: "numeric" }));
  if (!$("#sum-cards").children.length) $("#sum-cards").replaceChildren(...SUMMARY_CARDS.map(summaryShell));
  for (const c of SUMMARY_CARDS) {   // each card fills in as its answer comes back, and reloads on its own clock
    if (force || Date.now() - (c.loadedAt || 0) >= (c.every || SUMMARY_RELOAD_MS)) loadSummaryCard(c);
  }
}

function summaryShell(c) {
  const card = el("article", `fw-card sum-card${c.wide ? " sum-wide" : ""}`);
  const head = el("div", "sum-head");
  head.append(el("h3", "fw-heading", c.title));
  if (c.view) head.append(summaryOpen(c.view, c.page, "btn ghost sum-open", "Open →"));
  if (c.foldable) head.append(summaryFold(card, c));
  const body = el("div", "sum-body");
  body.id = `sum-${c.id}`;
  body.append(el("p", "muted", "Loading…"));
  card.append(head, body);
  return card;
}

// The arrow of a foldable card: folded, the card keeps only its first figure (css/pages.css .sum-card.folded).
// Kept per browser, as "sum-fold-<id>"; the class is on the card, so the minute's redraw keeps it.
// c.unfold: resolves false to stay folded (holdings.js asks for the password); c.fold: called after folding.
const summaryFolds = {};   // card id -> set(folded), so holdings.js can fold a card that locks
function summaryFold(card, c) {
  const key = `sum-fold-${c.id}`;
  const b = el("button", "btn icon sum-fold");
  b.type = "button";
  const icon = svg("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2",
    "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" });
  icon.append(svg("path", { d: "M6 9l6 6 6-6" }));
  b.append(icon);
  const set = (folded) => {
    store(key, folded ? "1" : "0");
    card.classList.toggle("folded", folded);
    b.setAttribute("aria-expanded", String(!folded));
    b.title = folded ? `Show all of ${c.title}` : `Minimise ${c.title}`;
    b.setAttribute("aria-label", b.title);
  };
  summaryFolds[c.id] = set;
  set(store(key) === "1");
  b.addEventListener("click", async () => {
    const folded = !card.classList.contains("folded");
    if (!folded && c.unfold && !(await c.unfold())) return;
    set(folded);
    if (folded && c.fold) c.fold();
  });
  return b;
}

function summaryOpen(view, page, cls, text) {
  const open = el("button", cls, text);
  open.type = "button";
  open.title = `Open the ${page} page`;
  open.setAttribute("aria-label", `Open the ${page} page`);
  open.addEventListener("click", () => { selectTab(view); scrollTo(0, 0); });
  return open;
}

async function loadSummaryCard(c) {
  c.loadedAt = Date.now();
  let nodes;
  try {   // market answers are shared with the data strip (strip.js); the news lists are the server's own
    nodes = c.render(await (c.load ? c.load() : marketAnswer(c.url, c.every || SUMMARY_RELOAD_MS)));
  } catch (e) {
    nodes = [summaryError(e.message)];
    c.loadedAt = 0;   // try again on the next minute's check
  }
  if (nodes) $(`#sum-${c.id}`).replaceChildren(...nodes);   // null: the card drew itself in place (holdings.js)
}

// ---- building blocks: one big figure, a row of label / value pairs, a small note ----
function sumBig(label, value, cls = "", extra = null) {
  const box = el("div", "sum-big");
  const line = el("div", "sum-big-line");
  line.append(el("strong", cls, value));
  if (extra) line.append(extra);
  box.append(el("span", "fw-kicker", label), line);
  return box;
}

function sumList(rows) {
  const ul = el("ul", "fng-compare sum-list");
  ul.append(...rows.filter(Boolean).map(([name, value, cls]) => {
    const li = el("li");
    li.append(el("span", "muted", name), el("strong", cls || null, value));
    return li;
  }));
  return ul;
}

const sumNote = (text) => el("p", "muted sum-note", text);
const summaryError = (msg) => el("p", "alert", `Couldn't load this: ${msg || "no figures came back"}.`);

// ---- the four cards ----
function summaryGold(d) {
  if (!d.latest) return [summaryError(d.error)];
  const g = d.latest, today = bangkokDay();
  const isToday = bangkokDay(new Date(g.time)) === today;
  const at = goldTime(g.time, { hour: "2-digit", minute: "2-digit" });
  if (!isToday) {
    return [sumNote(`No announcement yet today. The last one was ${goldTime(g.time,
      { weekday: "short", day: "numeric", month: "short" })}, ${at}: gold bar sell ฿${fmtBaht(g.bar_sell)}.`)];
  }
  const n = Math.max(1, d.rounds.filter((r) => bangkokDay(new Date(r.time)) === today).length);
  return [
    sumBig("Gold bar · sell", `฿${fmtBaht(g.bar_sell)}`),
    sumList([
      g.change_today !== null && ["Today", `${fmtChange(g.change_today)} baht`, goldClass(g.change_today)],
      ["Buy back", `฿${fmtBaht(g.bar_buy)}`],
      ["Ornament · sell", `฿${fmtBaht(g.ornament_sell)}`],
    ]),
    sumNote(`${n} announcement${n === 1 ? "" : "s"} today; the latest, #${g.round}, at ${at} Bangkok time.`),
  ];
}

const signedBaht = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}฿${fmtBaht(Math.abs(v))}`;

function summaryWorld(d) {
  if (!d.latest) return [summaryError(d.error)];
  const w = goldVsWorld(d);
  if (!w) return [sumNote("No announcement today carries its spot price and baht rate yet.")];
  const lean = goldLean(w.premium);
  const when = bangkokDay(new Date(w.time)) === bangkokDay() ? goldTime(w.time, { hour: "2-digit", minute: "2-digit" })
    : goldTime(w.time, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return [
    sumBig("Thai price − world price", signedBaht(w.premium), goldClass(w.premium),   // green above, red below
      el("span", goldClass(w.premium) || "muted", `${w.pct > 0 ? "+" : w.pct < 0 ? "−" : ""}${Math.abs(w.pct).toFixed(2)}%`)),
    sumList([
      ["World gold", `$${fmtBaht(w.spot)}/oz`],
      ["Baht rate", w.thb.toFixed(2)],
      ["World price", `฿${fmtBaht(w.world)}`],
      ["Thai price (mid)", `฿${fmtBaht(w.mid)}`],
      w.rounds > 1 && ["Today", w.low === w.high ? signedBaht(w.low) : `${signedBaht(w.low)} to ${signedBaht(w.high)}`],
    ]),
    sumNote(`At #${w.round} (${when}) Thai bar gold was `
      + (lean === "in line with" ? "in line with world gold (prices move in 50-baht steps). "
        : `${signedBaht(Math.abs(w.premium)).slice(1)} ${lean} world gold. `)
      + "World price: the association's spot × baht rate for one baht-weight, 15.244 g of 96.5% gold."),
  ];
}

function summaryDxy(d) {
  const x = d.dxy;
  if (!x) return [summaryError(d.error || "the US Dollar Index couldn't be read just now")];
  const cls = goldClass(Math.round(x.pct * 100));   // green when the dollar is up, red when down
  const pts = Math.round(x.change * 1000) / 1000;
  return [
    sumBig("US dollar against six currencies", fmtPrice(x.price), "", el("span", cls || "muted", fmtChangePct(x.pct))),
    sumList([["Change", `${pts > 0 ? "+" : pts < 0 ? "−" : ""}${Math.abs(pts).toFixed(3)} points`, cls]]),
    sumNote("ICE's index of the dollar against the euro, yen, pound, Canadian dollar, Swedish krona and Swiss franc. "
      + "Change since the previous close; above 100 means a stronger dollar than in 1973."),
  ];
}

// answers: one /api/articles answer per SUMMARY_NEWS tab, in that order
function summaryNews(answers) {
  const cols = SUMMARY_NEWS.map(([view, label], i) => {
    const d = answers[i], col = el("section", "sum-news-col");
    const unread = d.counts ? d.counts[view] || 0 : null;
    col.append(summaryOpen(view, label, "sum-news-head", `${label}${unread ? ` · ${unread} unread` : ""} →`));
    const list = d.articles.slice(0, SUMMARY_HEADLINES);
    if (!list.length) { col.append(sumNote("No stories yet. Refresh fetches the feeds.")); return col; }
    const ul = el("ul", "sum-news");
    ul.append(...list.map((a) => {
      const b = el("button", `sum-story${a.is_read ? " read" : ""}`);
      b.type = "button";
      b.append(el("span", "sum-story-title", a.title), el("span", "muted", `${a.source} · ${timeAgo(a.published)}`));
      b.addEventListener("click", () => { b.classList.add("read"); openReader(a); });
      const li = el("li");
      li.append(b);
      return li;
    }));
    col.append(ul);
    return col;
  });
  const grid = el("div", "sum-news-cols");
  grid.append(...cols);
  return [grid, sumNote("The newest stories of each tab. Click one to read it here; a heading opens its tab.")];
}

function summaryFng(d) {
  if (!d.current) return [summaryError(d.error)];
  const cur = d.current, zone = fngZone(cur.value);
  const prev = d.history.length > 1 ? d.history[d.history.length - 2][1] : null;
  const diff = prev === null ? null : cur.value - prev;
  return [
    sumBig("Today's reading", String(cur.value), "", el("span", `fng-label ${zone.cls}`, cur.label)),
    sumList([
      prev !== null && ["Yesterday", `${prev} · ${fngZone(prev).label}`],
      diff !== null && ["Change", diff === 0 ? "0" : `${diff > 0 ? "+" : "−"}${Math.abs(diff)}`],
    ]),
    sumNote(`0 = extreme fear, 100 = extreme greed. Reading for ${fngDate(cur.date)}`
      + (d.next_update ? `; next update ${timeUntil(d.next_update)}.` : ".")),
  ];
}

function summaryFed(d) {
  const problems = Object.values(d.errors || {});
  if (!d.target && !d.next) return [summaryError(problems.join("; "))];
  const out = [];
  if (d.target) out.push(sumBig("Target range today", fmtRange(d.target.low, d.target.high)));
  const rows = [];
  if (d.target) rows.push(["Effective rate", `${d.target.effr.toFixed(2)}%`]);
  if (d.odds) {
    const top = d.odds.outcomes.reduce((a, b) => (b.prob > a.prob ? b : a));
    rows.push(["Most likely next", `${moveLabel(top.move_bp)} · ${(top.prob * 100).toFixed(0)}%`,
      goldClass(top.move_bp)]);   // green for a hike, red for a cut
  }
  out.push(sumList(rows));
  if (d.next) out.push(sumNote(`Next decision ${fedWhen(d.next.decision)} your time (${fedUntil(d.next.decision)}).`));
  if (problems.length) out.push(sumNote(`Some data is missing: ${problems.join("; ")}.`));
  return out;
}

function fedUntil(iso) {
  const ms = new Date(iso) - Date.now();
  if (ms <= 0) return "due now";
  const days = Math.floor(ms / 86400000), hours = Math.floor(ms / 3600000);
  return days ? `in ${days} day${days === 1 ? "" : "s"}` : `in ${hours} h`;
}

function summaryEtf(d) {
  if (d.needs_key) return [sumNote("Needs a free SoSoValue API key. Open the BTC ETF page for the steps.")];
  if (!d.totals) return [summaryError(d.error)];
  const t = d.totals;
  return [
    sumBig("Daily net inflow", fmtUsd(t.net_inflow, true), flowClass(t.net_inflow)),
    sumList([
      ["Net assets", fmtUsd(t.net_assets)],
      ["Value traded", fmtUsd(t.value_traded)],
    ]),
    sumNote(`US trading day ${etfDay(t.date)}. Flows settle a day late, so this is the newest day there is.`),
  ];
}
