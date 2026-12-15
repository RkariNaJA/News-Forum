// News Forum data strip: Gold bar TH, USD/THB, Fear & Greed, BTC ETF flow and Next Fed, then every crypto and
// stock price (/api/quotes), sliding along the top of every page; and the five figures plus oil as "Markets
// at a glance" beside the news. The items' text comes from strip-data.js. Loaded after strip-data.js and before summary.js; uses app.js's $, el, api and selectTab at run time.
const STRIP_RELOAD_MS = 5 * 60 * 1000;   // Summary and the gold page re-check this often too
const STRIP_URLS = { gold: "/api/goldth", fng: "/api/feargreed", etf: "/api/etf", fed: "/api/fedwatch" };
const marketCache = new Map();           // url -> {at, data} once answered, {at, pending} while asking
const stripAnswers = {};                 // gold / fng / etf / fed -> the answer, or {error}

// One answer per URL, shared by the strip, Summary and the market pages (which pass maxAgeMs 0 for a fresh one): reused for maxAgeMs, and callers that ask while a
// request is out get the same request. A failure is not kept, so the next call asks again.
function marketAnswer(url, maxAgeMs = STRIP_RELOAD_MS) {
  const hit = marketCache.get(url);
  if (hit && hit.pending) return hit.pending;
  if (hit && Date.now() - hit.at < maxAgeMs) return Promise.resolve(hit.data);
  const asked = Date.now();   // age counts from the request, so a 5-minute check always finds it due
  const pending = api(url).then(
    (data) => {
      marketCache.set(url, { at: asked, data });
      const key = Object.keys(STRIP_URLS).find((k) => STRIP_URLS[k] === url);
      if (key) {   // a page's fresh figures update the strip too; a drawing problem must not fail the page's load
        stripAnswers[key] = data;
        try { renderStrip(); } catch (e) { console.error(e); }
      }
      return data;
    },
    (e) => { marketCache.delete(url); throw e; });
  marketCache.set(url, { at: asked, pending });
  return pending;
}

// Open a figure's page; with an anchor (Fear & Greed's panel sits below the crypto prices), scroll to it
function openFromStrip(e, view, anchor = "") {
  e.preventDefault();
  selectTab(view);
  if (!anchor) { scrollTo(0, 0); return; }
  let tries = 0;
  const go = () => {   // the page may still be laying out; try for up to 2 s
    const t = $(anchor);
    if (t && !t.closest("[hidden]") && t.offsetHeight) t.scrollIntoView({ block: "start" });
    else if (tries++ < 20) setTimeout(go, 100);
  };
  requestAnimationFrame(go);
}

// The value and its change, coloured green / red on the change if there is one, else on the value
function stripFigure(i) {
  const out = [el("b", `val${i.delta ? "" : ` ${i.cls}`}`.trimEnd(), i.value)];
  if (i.delta) out.push(el("span", `delta ${i.cls}`.trimEnd(), i.delta));
  if (i.date) out.push(el("span", "date", i.date));
  return out;
}

// ---- the sliding bar: the five figures, then every crypto and stock price (/api/quotes) ----
const QUOTES_URL = "/api/quotes";
const QUOTES_RELOAD_MS = 60 * 1000;   // the server reuses Binance / Yahoo answers for 60 s too
const TICKER_SPEED = 40;              // px a second
let quotesAnswer;                     // /api/quotes, {error} when it failed, undefined while loading
const tickerNodes = new Map();        // entry id -> [node in the first copy, node in the second]
let tickerIds = "";

// The bar's entries in order: the five figures (stripItems), then the price groups (tickerItems)
function stripEntries() {
  const figures = stripItems(stripAnswers, bangkokDay()).map((i) => ({ ...i, kind: "figure", id: `f:${i.id}` }));
  return [...figures, ...tickerItems(quotesAnswer)];
}

// A figure / price link's insides; refilled in place on each update, so the link (and its focus) stays
function fillNode(node, e) {
  if (e.kind === "group") { node.textContent = e.text; return; }
  node.title = e.tip;
  const lbl = el("span", "lbl");
  if (e.kind === "figure") lbl.append(el("span", "full", e.label), el("span", "short", e.short));
  else lbl.textContent = e.label;
  node.replaceChildren(lbl, ...stripFigure(e));
}

function makeNode(e) {
  if (e.kind === "group") return el("span", "strip-group", e.text);
  const a = el("a", `strip-item${e.kind === "price" ? " price" : ""}`);
  a.href = "#";
  a.addEventListener("click", (ev) => openFromStrip(ev, e.view, e.anchor));
  fillNode(a, e);
  return a;
}

const REDUCED_MOTION = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };

// How far through its loop the slide is (0-1), and putting a (new) slide back at that point
function tickerProgress(track) {
  const a = track && track.getAnimations()[0];
  return a ? a.effect.getComputedTiming().progress || 0 : 0;
}

function setTickerProgress(track, progress) {
  const a = track.getAnimations()[0];
  if (a && progress) a.currentTime = progress * a.effect.getComputedTiming().duration;
}

// Two identical runs side by side; sliding the track by half its width loops without a jump. A rebuild
// (a symbol failed or came back) carries on from the same point instead of starting over.
function buildTicker(entries) {
  const focused = [...tickerNodes].find(([, nodes]) => nodes[0] === document.activeElement)?.[0];
  const progress = tickerProgress($("#strip-items .strip-track"));
  tickerNodes.clear();
  const run = el("div", "strip-run"), copy = el("div", "strip-run");
  copy.setAttribute("aria-hidden", "true");
  for (const e of entries) {
    const a = makeNode(e), b = makeNode(e);
    if (b.tagName === "A") b.tabIndex = -1;   // the copy is for the eye only
    run.append(a);
    copy.append(b);
    tickerNodes.set(e.id, [a, b]);
  }
  const track = el("div", "strip-track");
  track.append(run, copy);
  $("#strip-items").replaceChildren(track);
  if (focused && tickerNodes.has(focused)) tickerNodes.get(focused)[0].focus();
  sizeTicker();
  setTickerProgress(track, progress);
}

// Speed from the content's width; when it all fits, it stands still (no repeated copy on screen)
function sizeTicker() {
  const box = $("#strip-items"), track = box.querySelector(".strip-track");
  if (!track) return;
  const w = track.firstChild.getBoundingClientRect().width;
  box.classList.toggle("static", w <= box.clientWidth);
  const secs = Math.max(20, w / TICKER_SPEED), old = parseFloat(track.style.getPropertyValue("--ticker-duration"));
  if (!(Math.abs(secs - old) < 0.5)) {   // a new speed keeps the slide where it is
    const progress = tickerProgress(track);
    track.style.setProperty("--ticker-duration", `${secs.toFixed(1)}s`);
    setTickerProgress(track, progress);
  }
  markStripOverflow();
}

function renderGlance(box) {
  box.replaceChildren(...glanceItems(stripAnswers, quotesAnswer, bangkokDay()).map((i) => {
    const row = el("a", "glance-row");
    row.href = "#";
    row.title = i.tip;
    const fig = el("span", "glance-fig");
    fig.append(...stripFigure(i));
    row.append(el("span", "lbl", i.label), fig);
    row.addEventListener("click", (e) => openFromStrip(e, i.view, i.anchor));
    return row;
  }));
}

// The glance column's mini chart: the last 20 days of all-fund net inflow, newest on the right
function renderGlanceFlows() {
  const box = $("#glance-flows"), hist = (stripAnswers.etf && stripAnswers.etf.history || []).slice(-20);
  box.closest(".fw-card").hidden = !hist.length;
  if (!hist.length) return;
  const max = Math.max(...hist.map(([, v]) => Math.abs(v))) || 1;
  box.replaceChildren(...hist.map(([, v]) => {
    const bar = el("i", v >= 0 ? "up" : "dn");
    bar.style.height = `${Math.max(2, (Math.abs(v) / max) * 50)}%`;
    return bar;
  }));
  $("#glance-flows-note").textContent = `Last ${hist.length} trading days · newest on the right (${fmtDay(hist[hist.length - 1][0])})`;
}

// Fade the strip's right edge only when some of it is out of view
function markStripOverflow() {
  const box = $("#strip-items");
  box.classList.toggle("more", box.scrollWidth > box.clientWidth + 1 && box.scrollLeft + box.clientWidth < box.scrollWidth - 1);
}

function renderStrip() {
  const entries = stripEntries(), ids = entries.map((e) => e.id).join("|");
  if (ids !== tickerIds) {   // a different set of items (first load, quotes arrived, a symbol failed)
    tickerIds = ids;
    buildTicker(entries);
  } else {
    for (const e of entries) for (const node of tickerNodes.get(e.id)) fillNode(node, e);
    sizeTicker();   // the text grew or shrank (e.g. "…" became a figure): slide or stand still accordingly
  }
  const glance = $("#glance-list");
  if (glance) { renderGlance(glance); renderGlanceFlows(); }
  if (typeof updatePriceChips === "function") updatePriceChips();   // news.js: the cards' price chips
}

function loadStrip() {
  for (const [key, url] of Object.entries(STRIP_URLS)) {
    marketAnswer(url)
      .then((d) => { stripAnswers[key] = d; }, (e) => { stripAnswers[key] = { error: String(e.message).slice(0, 160) }; })
      .finally(renderStrip);
  }
}

function loadQuotes() {
  return marketAnswer(QUOTES_URL, QUOTES_RELOAD_MS)
    .then((d) => d, (e) => ({ error: String(e.message).slice(0, 160) }))
    .then((d) => { quotesAnswer = keepQuotes(quotesAnswer, d); })
    .finally(renderStrip);
}

function mountStrip() {
  addEventListener("resize", sizeTicker);
  const box = $("#strip-items");   // a finger on the bar pauses it, and it carries on 2 s after
  let resume;
  box.addEventListener("touchstart", () => { clearTimeout(resume); box.classList.add("touching"); }, { passive: true });
  const release = () => { resume = setTimeout(() => box.classList.remove("touching"), 2000); };
  box.addEventListener("touchend", release);
  box.addEventListener("touchcancel", release);
  // Tabbing through the links scrolls the box; once focus leaves, put it back so the loop has no gap
  box.addEventListener("focusout", (e) => {
    if (!REDUCED_MOTION.matches && !box.contains(e.relatedTarget)) box.scrollLeft = 0;
  });
  document.fonts?.ready.then(sizeTicker);   // the web fonts change the content's width
  loadQuotes();
  setInterval(() => { if (!document.hidden) loadQuotes(); }, QUOTES_RELOAD_MS);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loadQuotes(); });
  box.addEventListener("scroll", markStripOverflow, { passive: true });   // reduced motion: scrolled by hand
  renderStrip();
  loadStrip();
  setInterval(() => { if (!document.hidden) loadStrip(); }, STRIP_RELOAD_MS);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loadStrip(); });
}

if (typeof module === "object") module.exports = { marketAnswer };   // for tests/js/strip.test.js
