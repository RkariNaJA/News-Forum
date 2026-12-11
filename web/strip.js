// News Forum data strip: Gold bar TH, USD/THB, Fear & Greed, BTC ETF flow and Next Fed along the top of every
// page, and the same figures as "Markets at a glance" beside the news. The items' text comes from
// strip-data.js. Loaded after strip-data.js and before summary.js; uses app.js's $, el, api and selectTab at run time.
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

function openFromStrip(e, view) {
  e.preventDefault();
  selectTab(view);
  scrollTo(0, 0);
}

// The value and its change, coloured green / red on the change if there is one, else on the value
function stripFigure(i) {
  const out = [el("b", `val${i.delta ? "" : ` ${i.cls}`}`.trimEnd(), i.value)];
  if (i.delta) out.push(el("span", `delta ${i.cls}`.trimEnd(), i.delta));
  if (i.date) out.push(el("span", "date", i.date));
  return out;
}

function stripNode(i) {
  const a = el("a", "strip-item");
  a.href = "#";
  a.title = i.tip;
  const lbl = el("span", "lbl");
  lbl.append(el("span", "full", i.label), el("span", "short", i.short));
  a.append(lbl, ...stripFigure(i));
  a.addEventListener("click", (e) => openFromStrip(e, i.view));
  return a;
}

function renderGlance(box) {
  box.replaceChildren(...stripItems(stripAnswers, bangkokDay()).map((i) => {
    const row = el("a", "glance-row");
    row.href = "#";
    row.title = i.tip;
    const fig = el("span", "glance-fig");
    fig.append(...stripFigure(i));
    row.append(el("span", "lbl", i.label), fig);
    row.addEventListener("click", (e) => openFromStrip(e, i.view));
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
  $("#strip-items").replaceChildren(...stripItems(stripAnswers, bangkokDay()).map(stripNode));
  markStripOverflow();
  const glance = $("#glance-list");
  if (glance) { renderGlance(glance); renderGlanceFlows(); }
}

function loadStrip() {
  for (const [key, url] of Object.entries(STRIP_URLS)) {
    marketAnswer(url)
      .then((d) => { stripAnswers[key] = d; }, (e) => { stripAnswers[key] = { error: String(e.message).slice(0, 160) }; })
      .finally(renderStrip);
  }
}

function mountStrip() {
  addEventListener("resize", markStripOverflow);
  $("#strip-items").addEventListener("scroll", markStripOverflow, { passive: true });
  renderStrip();
  loadStrip();
  setInterval(() => { if (!document.hidden) loadStrip(); }, STRIP_RELOAD_MS);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loadStrip(); });
}

if (typeof module === "object") module.exports = { marketAnswer };   // for tests/js/strip.test.js
