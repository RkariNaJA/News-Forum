// News Forum front end. All article text is inserted with textContent (never innerHTML).
const $ = (s) => document.querySelector(s);
const state = { view: "today", articles: [], source: "", day: "", hideRead: false, q: "", topics: [] };
const NEWS_VIEWS = ["today", "world", "business", "markets", "asia", "tech", "saved", "following"];   // sidebar order = shortcuts 1-8
const PHONE = matchMedia("(max-width: 899px)");
const CATEGORY_LABEL = {
  world: "World", business: "Business", markets: "Crypto & Investing", asia: "Asia", tech: "AI",
};

function store(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch { return null; }
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (res.status === 401) location.href = "/login";   // signed out of the public address
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json();
}

// Log out shows only at the public address: this PC itself needs no sign-in
for (const b of document.querySelectorAll("[data-logout]")) {
  b.hidden = ["127.0.0.1", "localhost"].includes(location.hostname);
  b.addEventListener("click", async () => {
    try { await api("/logout", { method: "POST" }); location.href = "/login"; }
    catch { b.textContent = "Couldn't log out, try again"; }
  });
}

function timeAgo(iso) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function dayLabel(iso) {
  const d = new Date(iso), today = new Date();
  const yest = new Date(); yest.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yest.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function safeUrl(u) {
  try { const p = new URL(u); return p.protocol === "http:" || p.protocol === "https:" ? p.href : null; }
  catch { return null; }
}

// The story list, its counts and Refresh are in news.js.

// Feed health, Source status and closeOnBackdrop are in status.js.

// The page header's second line (freshness and source). Ignored if another page was opened meanwhile.
function setPageSub(view, text) {
  if (state.view === view) $("#page-sub").textContent = text;
}

function tabFor(view) {
  return view === "summary" || view === "saved" ? view : view in PRICE_PAGES ? "markets" : "news";
}

function markCurrent(nodes, isCurrent) {
  nodes.forEach((n) => (isCurrent(n) ? n.setAttribute("aria-current", "page") : n.removeAttribute("aria-current")));
}

// Page history: each page opened is a browser history entry (#view), so the back arrow, the browser's Back
// button and the iPhone's swipe-back all step back through the pages. navIndex counts entries this visit.
let navIndex = 0;
const isView = (v) => [...NEWS_VIEWS, ...Object.keys(PRICE_PAGES)].includes(v);

function selectTab(view, { fromHistory = false, replace = false } = {}) {
  if (!fromHistory) {
    if (replace) history.replaceState({ view, i: navIndex }, "", `#${view}`);
    else if (view !== state.view) { navIndex++; history.pushState({ view, i: navIndex }, "", `#${view}`); }
  }
  $("#page-back").hidden = navIndex <= 0;
  state.view = view;
  store("view", view);
  const prices = view in PRICE_PAGES;
  if (view !== "summary" && view !== "saved") store(prices ? "lastMarket" : "lastNews", view);
  markCurrent(document.querySelectorAll("#side-nav [data-view], .chips [data-view]"), (b) => b.dataset.view === view);
  markCurrent(document.querySelectorAll("#tabbar [data-tab]"), (b) => b.dataset.tab === tabFor(view));
  const label = $(`#side-nav [data-view="${view}"] .nav-label`)?.textContent || "";
  $("#page-title").textContent = label;
  $("#page-sub").textContent = "";
  state.shown = null;   // the last page's story count; the new page's load() fills it in
  document.title = label ? `${label} · News Forum` : "News Forum";
  $("#market-chips").hidden = !prices;
  $("#news-chips").hidden = prices || view === "saved";
  $(".chips:not([hidden]) [aria-current]")?.scrollIntoView({ inline: "center", block: "nearest" });
  for (const id of [".news-layout", ".toolbar"]) $(id).hidden = prices;
  $("#topics-bar").hidden = view !== "following";
  if (prices) $("#empty").hidden = true;
  $("#prices").hidden = !prices || Boolean(PRICE_PAGES[view].section);
  for (const [v, page] of Object.entries(PRICE_PAGES)) if (page.section) $(page.section).hidden = v !== view;
  if (prices) mountPrices(view);
  load();
}

// Phone tab bar: Markets and News reopen the last page used in that group.
const TAB_TARGET = {
  summary: () => "summary",
  markets: () => (store("lastMarket") in PRICE_PAGES ? store("lastMarket") : "etf"),
  news: () => (NEWS_VIEWS.includes(store("lastNews")) ? store("lastNews") : "today"),
  saved: () => "saved",
};

// The left menu shrinks to a strip of icons (the button in front of the logo, or [) to give the page more
// width; hover an icon for its name. The choice is remembered. Phones have no sidebar.
function setSideHidden(hidden) {
  $(".app").classList.toggle("side-collapsed", hidden);
  const b = $("#side-toggle"), what = hidden ? "Expand the menu" : "Shrink the menu to icons";
  b.setAttribute("aria-expanded", String(!hidden));
  b.setAttribute("aria-label", what);
  b.title = `${what} ([)`;
  store("sideHidden", hidden ? "1" : "0");
  if (typeof sizeTicker === "function") sizeTicker();   // the strip got wider or narrower
}

// Updated / health / Refresh / theme sit at the end of the strip, or in the page header on a phone.
function placeTools() {
  (PHONE.matches ? $(".page-head") : $("#strip")).append($(".strip-tools"));
}

function applyTheme(t) {
  document.documentElement.dataset.theme = t === "light" ? "light" : "dark";   // dark unless light was chosen
  if (state.view in PRICE_PAGES) mountPrices(state.view);  // the widget has its own light/dark colours
}

// ---- restart warning: the server runs the Python code it started with, while the page files are read
// fresh on every load. After a code change the page can be newer than the server (a new page then gets a 404).
async function checkVersion() {
  let stale;
  try {
    const r = await fetch("/api/version", { cache: "no-store" });
    if (r.status === 404) stale = true;            // a server from before /api/version existed
    else if (!r.ok) return;
    else stale = (await r.json()).stale === true;
  } catch { return; }                              // server not reachable: other messages cover that
  $("#restart-alert").hidden = !stale;
}

function init() {
  applyTheme(store("theme"));
  state.hideRead = store("hideRead") === "1";
  $("#hide-read").checked = state.hideRead;

  document.querySelectorAll("#side-nav [data-view], .chips [data-view]").forEach((b) =>
    b.addEventListener("click", () => selectTab(b.dataset.view)));
  document.querySelectorAll("#tabbar [data-tab]").forEach((b) => b.addEventListener("click", () => {
    selectTab(TAB_TARGET[b.dataset.tab]());
    scrollTo(0, 0);
  }));
  placeTools();
  PHONE.addEventListener("change", placeTools);
  setSideHidden(store("sideHidden") === "1");
  $("#side-toggle").addEventListener("click", () => setSideHidden(!$(".app").classList.contains("side-collapsed")));
  mountStrip();
  $("#refresh").addEventListener("click", () => refresh(true));
  $("#theme").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    applyTheme(next); store("theme", next);
  });
  $("#hide-read").addEventListener("change", (e) => { state.hideRead = e.target.checked; store("hideRead", state.hideRead ? "1" : "0"); render(); });
  $("#source").addEventListener("change", (e) => { state.source = e.target.value; render(); });
  $("#day").addEventListener("change", (e) => { state.day = e.target.value; render(); });
  let timer;
  $("#search").addEventListener("input", (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => { state.q = e.target.value.trim(); load(); }, 250);
  });
  $("#read-all").addEventListener("click", async () => {
    const ids = visible().filter((a) => !a.is_read).map((a) => a.id);
    if (!ids.length) return;
    await api("/api/articles/read-all", { method: "POST", body: { ids } });
    await load();
  });
  $("#show-status").addEventListener("click", showStatus);
  $('#sum-links [data-open="status"]').addEventListener("click", showStatus);   // the phone's way to them
  $('#sum-links [data-open="keys"]').addEventListener("click", () => $("#keys-dialog").showModal());
  $("#health").addEventListener("click", showStatus);
  closeOnBackdrop($("#status-dialog"));
  closeOnBackdrop($("#keys-dialog"));
  initReader();
  initTopics();
  initHeld();
  initSeen();   // news.js: before the first list, so its New tags are right
  setInterval(() => { showUpdated(); autoRefreshIfDue(); checkVersion(); }, 60000);   // checked each minute, so it catches up after sleep
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { autoRefreshIfDue(); checkVersion(); } });
  $("#new-bar-show").addEventListener("click", async () => {
    await load();
    scrollTo({ top: 0, behavior: "smooth" });
  });

  // a #view in the address opens that page (a bookmark or a link); otherwise the last page used
  const fromHash = location.hash.slice(1), saved = store("view");
  selectTab(isView(fromHash) ? fromHash : isView(saved) ? saved : "today", { replace: true });
  addEventListener("popstate", (e) => {
    const v = (e.state && e.state.view) || location.hash.slice(1);
    if (!isView(v)) return;
    navIndex = e.state && Number.isInteger(e.state.i) ? e.state.i : navIndex;
    selectTab(v, { fromHistory: true });
    scrollTo(0, 0);
  });
  $("#page-back").addEventListener("click", () => history.back());
  $(".side-logo").addEventListener("click", (e) => { e.preventDefault(); selectTab("today"); scrollTo(0, 0); });
  showUpdated();
  refresh(false); // fetch only sources older than 30 minutes
  checkVersion();
}

init();
