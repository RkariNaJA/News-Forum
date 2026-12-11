// News Forum front end. All article text is inserted with textContent (never innerHTML).
const $ = (s) => document.querySelector(s);
const state = { view: "today", articles: [], source: "", day: "", hideRead: false, q: "" };
const NEWS_VIEWS = ["today", "world", "business", "markets", "asia", "tech", "saved"];   // sidebar order = shortcuts 1-7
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
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json();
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

// Small line icons for the story buttons (SVG path data; drawn with feargreed.js's svg())
const ICONS = {
  star: "M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z",
  read: "M4 12.5l5 5L20 6.5",
  unread: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
};

function iconButton(cls, path, label, title) {
  const b = el("button", `icon-act ${cls}`);
  b.type = "button";
  b.title = title;
  b.setAttribute("aria-label", title.replace(/ \(\w\)$/, ""));
  const icon = svg("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2,
    "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" });
  icon.append(svg("path", { d: path }));
  b.append(icon, el("span", null, label));
  return b;
}

function card(a) {
  const c = el("article", "card" + (a.is_read ? " read" : ""));
  c.dataset.id = a.id;   // lets the keyboard shortcuts find a story's card again after a re-render
  const body = el("div", "card-body");

  const meta = el("div", "meta");
  if (state.view === "today" || state.view === "saved") meta.append(el("span", `tag ${a.category}`, CATEGORY_LABEL[a.category]), el("span", null, "·"));
  meta.append(el("span", "src", a.source), el("span", null, "·"), el("time", null, timeAgo(a.published)));
  meta.lastChild.dateTime = a.published;

  const h = el("h2", "headline");
  const link = el("a", null, a.title);
  const href = safeUrl(a.link);
  if (href) { link.href = href; link.target = "_blank"; link.rel = "noopener noreferrer"; }
  link.addEventListener("click", () => { if (!a.is_read) setFlag(a, "read", true); });
  h.append(link);

  body.append(meta, h);
  if (a.summary) body.append(el("p", "summary", a.summary));

  const actions = el("div", "actions");
  const star = iconButton("star" + (a.saved ? " on" : ""), ICONS.star, a.saved ? "Saved" : "Save",
    a.saved ? "Remove from Saved (s)" : "Save this story (s)");
  star.addEventListener("click", () => setFlag(a, "saved", !a.saved));
  const read = iconButton("readmark", a.is_read ? ICONS.unread : ICONS.read, a.is_read ? "Unread" : "Read",
    a.is_read ? "Mark as unread (m)" : "Mark as read (m)");
  read.addEventListener("click", () => setFlag(a, "read", !a.is_read));
  actions.append(star, read);
  meta.append(actions);   // at the right end of the source / time line
  c.append(body);

  const img = safeUrl(a.image);
  if (img) {
    const t = el("img", "thumb");
    t.loading = "lazy"; t.alt = ""; t.referrerPolicy = "no-referrer"; t.src = img;
    t.addEventListener("error", () => t.remove());
    c.append(t);
  }

  // Clicking the card (anywhere except the headline link or a button) opens the reader pop-up.
  c.tabIndex = 0;
  c.setAttribute("aria-label", `${a.title}. Press Enter for details`);
  c.addEventListener("click", (e) => { if (!e.target.closest("a, button")) openReader(a); });
  c.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target === c) openReader(a); });
  return c;
}

function visible() {
  return state.articles.filter((a) =>
    (!state.hideRead || !a.is_read) && (!state.source || a.source === state.source)
    && (!state.day || dayLabel(a.published).toLowerCase() === state.day));   // same days as the headings
}

function render() {
  const list = $("#list");
  list.replaceChildren();
  const items = visible();
  let lastDay = null;
  for (const a of items) {
    const day = dayLabel(a.published);
    if (state.view !== "today" && day !== lastDay) { list.append(el("div", "day-label", day)); lastDay = day; }
    list.append(card(a));
  }
  state.shown = { count: items.length, sources: new Set(items.map((x) => x.source)).size };
  renderNewsSub();
  const empty = $("#empty");
  empty.hidden = items.length > 0;
  if (!items.length) {
    empty.textContent = state.view === "saved" ? "Nothing saved yet. Use ☆ Save on a story to keep it here."
      : state.q ? "No headlines match your search."
      : state.day && state.articles.length ? `No stories from ${state.day} here.`
      : state.hideRead && state.articles.length ? "You're all caught up." : "No news here yet. Try Refresh.";
  }
}

// A news page's header line: what's listed, and how fresh the news is (also the phone's only freshness sign)
function renderNewsSub() {
  if (state.view in PRICE_PAGES || !state.shown) return;   // a market page writes its own line
  const { count: n, sources: m } = state.shown;
  const what = state.view === "saved" ? `${n} saved ${n === 1 ? "story" : "stories"}`
    : state.q ? `${n} ${n === 1 ? "match" : "matches"} for “${state.q}”`
    : `${n} ${n === 1 ? "story" : "stories"} from ${m} source${m === 1 ? "" : "s"}`;
  const t = store("lastRefresh");
  setPageSub(state.view, t ? `${what} · updated ${timeAgo(t)}` : what);
}

function renderSources() {
  const sel = $("#source");
  const names = [...new Set(state.articles.map((a) => a.source))].sort();
  if (state.source && !names.includes(state.source)) state.source = "";
  sel.replaceChildren(el("option", null, "All sources"));
  sel.firstChild.value = "";
  for (const n of names) { const o = el("option", null, n); o.value = n; sel.append(o); }
  sel.value = state.source;
}

function renderCounts(counts) {
  document.querySelectorAll("#side-nav [data-view], #news-chips [data-view]").forEach((b) => {
    const badge = b.querySelector(".count");     // every news item has one; market items don't
    const n = counts[b.dataset.view] || 0;
    if (badge) badge.textContent = n ? String(n) : "";
  });
}

async function loadCounts() {
  renderCounts(await api("/api/counts"));
}

async function load() {
  $("#new-bar").hidden = true;                  // the list is about to show everything there is
  newSinceShown = 0;
  if (state.view in PRICE_PAGES) { await loadCounts(); return; }   // no stories on a price page
  const view = state.view, q = state.q;
  const params = new URLSearchParams({ view });
  if (q) params.set("q", q);
  const data = await api(`/api/articles?${params}`);
  if (state.view !== view || state.q !== q) return;   // another page or search was opened meanwhile
  state.articles = data.articles;
  renderCounts(data.counts);
  renderSources();
  render();
}

async function setFlag(a, which, value) {
  const field = which === "read" ? "is_read" : "saved";
  a[field] = value ? 1 : 0;
  render();
  try {
    const r = await api(`/api/articles/${a.id}/${which}`, { method: "POST", body: { value } });
    renderCounts(r.counts);   // the reply carries the new tab counts: no need to reload the list
  } catch (e) { console.error(e); }
}

// ---- refresh: on page open, the Refresh button, and every 2 hours while the page stays open ----
const AUTO_REFRESH_MS = 2 * 60 * 60 * 1000;
let lastRefreshAt = Date.now();   // in memory, so a blocked localStorage can't cause a refresh every minute
let refreshing = false;
let newSinceShown = 0;            // stories fetched by auto-refreshes and not yet shown in the list

// auto = true: fetch in the background and leave the list alone; a bar offers the new stories instead.
async function refresh(force, auto = false) {
  if (refreshing) return;
  refreshing = true;
  lastRefreshAt = Date.now();
  const btn = $("#refresh");
  btn.disabled = true; btn.classList.add("spinning"); btn.setAttribute("aria-busy", "true");
  try {
    const r = await api(`/api/refresh?force=${force}`, { method: "POST" });
    const alert = $("#feed-alert");
    alert.textContent = refreshAlert(r);
    alert.hidden = !alert.textContent;
    store("lastRefresh", new Date().toISOString());
    if (auto && r.new) newSinceShown += r.new;
  } catch (e) {
    $("#feed-alert").hidden = false;
    $("#feed-alert").textContent = "Refresh failed: " + e.message;
  } finally {
    btn.disabled = false; btn.classList.remove("spinning"); btn.removeAttribute("aria-busy");
    refreshing = false;
    showUpdated();
    checkHealth();
    if (auto) { await loadCounts(); showNewBar(); } else await load();
  }
}

// Feeds that failed for the same reason share one line: "The Guardian, Guardian AI: Refused by the site (403)".
function refreshAlert(r) {
  const errs = Object.entries(r.errors || {});
  if (!errs.length) return "";
  const byReason = {};
  for (const [name, msg] of errs) (byReason[msg] ||= []).push(name);
  if (errs.length > 1 && errs.length === r.fetched)
    return `No source could be updated (${Object.keys(byReason).join("; ")}). Check the internet connection.`;
  const parts = Object.entries(byReason).map(([msg, names]) => `${names.join(", ")}: ${msg}`);
  return `Couldn't update ${parts.join(" · ")}. Other sources are fine.`;
}

function showNewBar() {
  if (!newSinceShown || state.view in PRICE_PAGES) return;
  $("#new-bar-text").textContent = `${newSinceShown} new stor${newSinceShown > 1 ? "ies" : "y"} since this list was loaded`;
  $("#new-bar").hidden = false;
}

function autoRefreshIfDue() {
  if (Date.now() - lastRefreshAt >= AUTO_REFRESH_MS) refresh(false, true);
}

function showUpdated() {
  const t = store("lastRefresh");
  $("#updated").textContent = t ? `Updated ${timeAgo(t)}` : "";
  renderNewsSub();
}

// ---- feed health: a feed is a problem when its last fetch failed or brought back no stories ----
function feedProblem(f) {
  if (f.error) return f.last_ok ? `${f.error} (last worked ${timeAgo(f.last_ok)})` : f.error;
  if (f.last_fetch && !f.last_count) return "Feed returned no stories";
  return null;
}

let feedList = [];

async function checkHealth() {
  try { feedList = (await api("/api/status")).feeds; } catch (e) { console.error(e); return; }
  const bad = feedList.filter(feedProblem).length;
  const h = $("#health");
  h.hidden = false;
  h.classList.toggle("bad", bad > 0);
  const label = bad ? `${bad} source${bad > 1 ? "s" : ""} down` : `${feedList.length} sources OK`;
  h.replaceChildren("● ", el("span", "health-label", label));   // a phone shows the dot only
  h.setAttribute("aria-label", label);
  h.title = `${label}. ` + (bad ? "Some feeds failed on the last refresh. Click for details." : "Every feed worked on the last refresh");
}

// Close a pop-up when a click starts and ends outside its box (on the dimmed page). The dialog's own padding
// counts as inside, and a text selection dragged out of the box doesn't close it.
function closeOnBackdrop(dialog) {
  const outside = (e) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let downOutside = false;
  dialog.addEventListener("pointerdown", (e) => { downOutside = e.target === dialog && outside(e); });
  dialog.addEventListener("click", (e) => {
    if (downOutside && e.target === dialog && outside(e)) dialog.close();
    downOutside = false;
  });
}

// Source status: one summary line, the failing sources with their reasons, then each section's sources as
// small labels (dot, name, stories) instead of a 25-row table; a label's tooltip has its last fetch.
async function showStatus() {
  await checkHealth();
  const rows = feedList.map((f) => ({ f, problem: feedProblem(f) }));
  const bad = rows.filter((r) => r.problem), newest = rows.map((r) => r.f.last_fetch).filter(Boolean).sort().pop();
  $("#status-summary").textContent = (bad.length ? `${bad.length} of ${rows.length} sources down` : `All ${rows.length} sources OK`)
    + (newest ? ` · fetched ${timeAgo(newest)}` : " · not fetched yet");
  $("#status-problems").hidden = !bad.length;
  $("#status-problems").replaceChildren(...bad.map(({ f, problem }) => {
    const li = el("li", "bad", `● ${f.name}`);
    li.append(el("span", "muted", ` · ${CATEGORY_LABEL[f.category]}: `), el("span", null, problem));
    return li;
  }));
  $("#status-groups").replaceChildren(...Object.keys(CATEGORY_LABEL).map((cat) => {
    const feeds = rows.filter((r) => r.f.category === cat);
    if (!feeds.length) return "";
    const sec = el("section", "status-group");
    const h = el("h3", null, CATEGORY_LABEL[cat]);
    h.append(el("span", "muted", ` ${feeds.length - feeds.filter((r) => r.problem).length}/${feeds.length} OK`));
    const list = el("div", "src-list");
    for (const { f, problem } of feeds) {
      const chip = el("span", `src ${problem ? "bad" : f.last_fetch ? "ok" : "muted"}`, "● ");
      chip.append(el("span", "src-name", f.name), el("span", "src-n", String(f.last_count ?? 0)));
      chip.title = `${f.name} · ${problem || (f.last_fetch ? "OK" : "not fetched yet")}`
        + (f.last_fetch ? ` · last fetch ${timeAgo(f.last_fetch)} · ${f.last_count ?? 0} stories` : "");
      list.append(chip);
    }
    sec.append(h, list);
    return sec;
  }));
  if (!$("#status-dialog").open) $("#status-dialog").showModal();
}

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
const isView = (v) => ["today", "saved", ...Object.keys(PRICE_PAGES), ...Object.keys(CATEGORY_LABEL)].includes(v);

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
