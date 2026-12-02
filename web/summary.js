// News Forum Summary page: today's figures from four market pages on one screen (Gold TH Price, the Crypto
// Fear & Greed Index, FedWatch and BTC ETF). It reads the same /api/... answers as those pages.
// Loaded after goldth.js, feargreed.js, fedwatch.js and etf.js, whose formatters it reuses, and before
// prices.js (which lists it as a page) and app.js; uses app.js's $, el, api and selectTab at run time.
// All text goes in with textContent, never innerHTML.
const SUMMARY_RELOAD_MS = 5 * 60 * 1000;   // the gold page re-checks this often too
const SUMMARY_CARDS = [
  { id: "gold", view: "goldth", page: "Gold TH Price", title: "Thai gold", url: "/api/goldth", render: summaryGold },
  { id: "fng", view: "prices", page: "Crypto Prices", title: "Crypto Fear & Greed", url: "/api/feargreed", render: summaryFng },
  { id: "fed", view: "fedwatch", page: "FedWatch", title: "Fed funds rate", url: "/api/fedwatch", render: summaryFed },
  { id: "etf", view: "etf", page: "BTC ETF", title: "US spot Bitcoin ETFs", url: "/api/etf", render: summaryEtf },
];
let summaryLoadedAt = 0;
let summaryTimer = null;

const bangkokDay = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });   // YYYY-MM-DD

function mountSummary(force = false) {
  if (!summaryTimer) summaryTimer = setInterval(() => {   // keep it fresh while the page is open
    if ($("#summary").hidden) { clearInterval(summaryTimer); summaryTimer = null; } else mountSummary();
  }, 60 * 1000);
  $("#sum-date").textContent = new Date().toLocaleDateString(undefined,
    { timeZone: "Asia/Bangkok", weekday: "long", day: "numeric", month: "long", year: "numeric" });
  if (!$("#sum-cards").children.length) $("#sum-cards").replaceChildren(...SUMMARY_CARDS.map(summaryShell));
  if (!force && Date.now() - summaryLoadedAt < SUMMARY_RELOAD_MS) return;
  summaryLoadedAt = Date.now();
  for (const c of SUMMARY_CARDS) loadSummaryCard(c);   // each card fills in as its answer comes back
}

function summaryShell(c) {
  const card = el("article", "fw-card sum-card");
  const head = el("div", "sum-head");
  const open = el("button", "btn ghost sum-open", "Open →");
  open.type = "button";
  open.title = `Open the ${c.page} page`;
  open.setAttribute("aria-label", `Open the ${c.page} page`);
  open.addEventListener("click", () => { selectTab(c.view); scrollTo(0, 0); });
  head.append(el("h3", "fw-heading", c.title), open);
  const body = el("div", "sum-body");
  body.id = `sum-${c.id}`;
  body.append(el("p", "muted", "Loading…"));
  card.append(head, body);
  return card;
}

async function loadSummaryCard(c) {
  let nodes;
  try {
    nodes = c.render(await api(c.url));
  } catch (e) {
    nodes = [summaryError(e.message)];
    summaryLoadedAt = 0;   // try again on the next minute's check
  }
  $(`#sum-${c.id}`).replaceChildren(...nodes);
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
    rows.push(["Most likely next", `${moveLabel(top.move_bp)} · ${(top.prob * 100).toFixed(0)}%`]);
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
