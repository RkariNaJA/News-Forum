// News Forum story list: the cards, filters, tab counts, read / saved flags and Refresh (with the 2-hour
// auto-refresh and its "new stories" bar). Loaded after reader.js and before status.js and app.js; uses
// app.js's $, el, api, store, state, timeAgo, dayLabel, safeUrl, CATEGORY_LABEL and setPageSub at run time.
// All article text is inserted with textContent (never innerHTML).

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
