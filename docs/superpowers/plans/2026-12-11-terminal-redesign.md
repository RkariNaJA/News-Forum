# Terminal Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give News Forum the approved "market terminal" look. That means a dark-by-default app shell with a
sidebar, a five-item data strip, page headers that show how fresh the data is, and a phone tab bar. Every
page is restyled and no feature is lost.

**Architecture:** Restyle the existing vanilla front end in `web/` in place. The FastAPI server, its API and
the data logic in each page script stay unchanged. New pure-logic code (the strip's formatting) lives in a
file that works both as a browser script and as a Node module, so `node --test` can check it. Pytest runs
those Node tests and the text-level checks of the page markup.

**Tech Stack:** Plain HTML/CSS/JS (classic `<script>` globals, no build), FastAPI static serving, pytest, and
Node 24's built-in `node --test` (no npm packages). Visual checks use the Playwright MCP browser.

**Spec:** `docs/superpowers/specs/2026-12-11-terminal-redesign-design.md` (read it in full first; this plan
does not repeat its tables)

## Global Constraints

- No framework, bundler or npm dependency. Plain HTML, CSS and JS only.
- All text is inserted with `textContent` or `el()`, never `innerHTML`.
- Every file stays under 500 lines.
- Cache-bust every `web/` script and stylesheet link with `?v=27`.
- Dark is the default. The light theme uses today's light colours. A saved `localStorage` theme wins, and
  `prefers-color-scheme` is no longer used.
- Dark colours: bg `#0b0e13`, panels `#11161d`, borders `#1d242e`, sidebar/strip `#0f1319`, text `#e8edf3` /
  `#9aa5b3` / `#7d8896` (muted raised from the spec's `#6b7685` to pass AA on `#0b0e13`), accent `#3b82f6`,
  up `#22c55e`, down `#f05252`.
- Light colours: bg `#f7f4ee`, panels `#fffdf8`, borders `#ded8cc`, sidebar/strip `#f4ede1`, text `#1d1b18` /
  `#57524a` / `#8a847a`, accent `#a3271f`, up `#0b7a52`, down `#a3271f`.
- Fonts: Inter for the interface. Figures use JetBrains Mono 400/500, loaded from Google Fonts in the same
  `<link>` as Inter. Newsreader is used only in the reader's article text.
- The strip shows exactly these items, in this order: Gold bar TH, USD/THB, Fear & Greed, BTC ETF flow,
  Next Fed.
- The phone breakpoint is `max-width: 899px`: no sidebar, bottom tab bar Summary · Markets · News · Saved,
  padded by `env(safe-area-inset-bottom)`.
- Every keyboard shortcut in today's `#keys-dialog` keeps working.
- **Work in a git worktree.** The owner's live app on port 8770 serves `web/` straight from the main
  checkout, so editing there would change their phone app mid-work.

## Review Focus

1. **One data source fails** (SoSoValue down, gold site slow). Only that strip item shows `–`; the other
   four still render, and the page itself shows the reason. Pinned in Task 1's tests and checked in Task 4.
2. **A long headline, or a story with no summary or image, on a 390 px screen.** Nothing pushes the page
   wider than the screen; only the marked tables scroll sideways. Checked by the overflow check in Tasks 5,
   6 and 8.
3. **An owner who already has a saved view or theme** in `localStorage` from the old app (`view=goldth`,
   `theme=light`). It opens on that page, with the right sidebar item, tab and chip highlighted, in that
   theme. Checked in Task 3.
4. **No ETF API key.** The strip shows `Set up`, linking to the BTC ETF page, which shows the restyled setup
   card. Pinned in Task 1's tests, checked in Task 6.
5. **Switching theme while a TradingView page is open.** The widget is re-drawn in the new theme, and the
   last item of a long list is not hidden behind the phone tab bar. Checked in Tasks 3 and 6.

**Preview server** (used by every visual check). Run it once from the worktree, in the background:

```bash
mkdir -p data && cp "<main checkout>/data/news.db" data/news.db   # a copy: the preview never writes the live DB
cp "<main checkout>/.env" .env                                    # ETF key; git-ignored. create_app sends no Telegram
python -c "import uvicorn; from news.server import create_app; from news import config; uvicorn.run(create_app(config.FEEDS_PATH, config.DB_PATH), host='127.0.0.1', port=8771)"
```

Pages: `http://127.0.0.1:8771/`.

**Overflow check** (evaluate in the browser at 390×844 on each page):
`() => document.documentElement.scrollWidth <= innerWidth + 1`. Expected: `true`.

---

### Task 0: Worktree

- [ ] **Step 1:** Create a worktree on a new branch `redesign-terminal` under `.claude/worktrees/redesign-terminal`
  (superpowers:using-git-worktrees). Copy the spec and this plan into it if they aren't committed yet.
- [ ] **Step 2:** Run `python -m pytest -q --ignore=tests/test_feeds_live.py --ignore=tests/test_price_rows_live.py`.
  Expected: `231 passed, 1 skipped`.

### Task 1: Strip data logic (pure, Node-tested)

**Files:**
- Create: `web/strip-data.js`
- Create: `tests/js/strip-data.test.js`
- Create: `tests/test_js.py`
- Modify: `web/etf.js:11-17` (remove `fmtUsd`; it moves to `strip-data.js`)
- Modify: `web/index.html` (load `/static/strip-data.js?v=27` before `etf.js`)

**Interfaces:**
- Produces (browser globals, and `module.exports` when `typeof module === "object"`):
  - `fmtUsd(v: number|null, sign = false): string`. Moved verbatim from `etf.js`, so etf.js and summary.js
    keep working unchanged.
  - `fmtDay(iso: "YYYY-MM-DD"): string`. Returns `"9 Dec"` (en-GB, day numeric, month short, formatted at
    `T12:00:00Z`).
  - `stripItems(answers: {gold?, fng?, etf?, fed?}, today: "YYYY-MM-DD"): StripItem[]`. Each answer is the
    endpoint's JSON, or `{error: string}`, or `undefined` while still loading. The `today` argument is the
    Bangkok date.
  - `StripItem = {id: "gold"|"thb"|"fng"|"etf"|"fed", label, short, value, delta, cls: "up"|"dn"|"", date, view, tip}`.
    Labels and short labels: `Gold bar TH`/`Gold`, `USD/THB`/`THB`, `Fear & Greed`/`F&G`,
    `BTC ETF flow`/`ETF`, `Next Fed`/`Fed`. The `view` field is `goldth`, `goldth`, `prices`, `etf`,
    `fedwatch` respectively. `date` is `""` when the figure is from today.

- [ ] **Step 1: Write the failing tests** in `tests/js/strip-data.test.js` (`node:test` + `node:assert/strict`,
  `require("../../web/strip-data.js")`). Use these fixtures, taken from the live answers of 2026-12-11:

```js
const T = "2026-12-11";
const gold = (day) => ({ latest: { time: `${day}T09:35:00+07:00`, bar_sell: 58900, change_today: -1650 },
                         rounds: [{ time: `${day}T09:35:00+07:00`, thb: 34.05 }] });
const by = (items) => Object.fromEntries(items.map((i) => [i.id, i]));

test("items come in the approved order", () =>
  assert.deepEqual(stripItems({}, T).map((i) => i.id), ["gold", "thb", "fng", "etf", "fed"]));
test("gold today: value, red change, no date", () => {
  const g = by(stripItems({ gold: gold(T) }, T)).gold;
  assert.equal(g.value, "58,900"); assert.equal(g.delta, "▼1,650"); assert.equal(g.cls, "dn"); assert.equal(g.date, ""); });
test("gold from yesterday shows its date, and USD/THB follows it", () => {
  const i = by(stripItems({ gold: gold("2026-12-10") }, T));
  assert.equal(i.gold.date, "10 Dec"); assert.equal(i.thb.value, "34.05"); assert.equal(i.thb.date, "10 Dec"); });
test("ETF flow always shows its trading day", () => {
  const e = by(stripItems({ etf: { totals: { date: "2026-12-09", net_inflow: 177114317.85 } } }, T)).etf;
  assert.equal(e.value, "+⁠$177.1M"); assert.equal(e.cls, "up"); assert.equal(e.date, "9 Dec"); });
test("no ETF key reads Set up", () =>
  assert.equal(by(stripItems({ etf: { needs_key: true, totals: null } }, T)).etf.value, "Set up"));
test("Fear & Greed: label in sentence case, red in fear, date only when stale", () => {
  const f = by(stripItems({ fng: { current: { date: T, value: 5, label: "Extreme Fear" } } }, T)).fng;
  assert.equal(f.value, "5"); assert.equal(f.delta, "Extreme fear"); assert.equal(f.cls, "dn"); assert.equal(f.date, "");
  assert.equal(by(stripItems({ fng: { current: { date: "2026-12-10", value: 60, label: "Greed" } } }, T)).fng.cls, "up"); });
test("next Fed meeting as a short date", () =>
  assert.equal(by(stripItems({ fed: { next: { date: "2027-01-27" } } }, T)).fed.value, "27 Jan"));
test("a failed source shows a dash with the reason; the others are unaffected", () => {
  const i = by(stripItems({ fed: { error: "timeout" }, gold: gold(T) }, T));
  assert.equal(i.fed.value, "–"); assert.equal(i.fed.tip, "timeout"); assert.equal(i.gold.value, "58,900"); });
test("an ETF answer with an error and no totals is a failure too", () =>
  assert.equal(by(stripItems({ etf: { error: "SoSoValue said: busy", totals: null } }, T)).etf.value, "–"));
test("still loading shows an ellipsis", () => assert.equal(by(stripItems({}, T)).gold.value, "…"));
```

  Fear & Greed colour bands, from `FNG_ZONES` in `feargreed.js`: up to 46 is `dn`, 55 and above is `up`,
  anything in between is `""`. Gold `change_today` of 0 or null gives `delta: ""` and `cls: ""`.

- [ ] **Step 2:** Write `tests/test_js.py`, a single test that skips when `shutil.which("node")` is `None`.
  Otherwise it runs `node --test tests/js/` from the repo root and asserts return code 0, printing stdout on
  failure.
- [ ] **Step 3:** Run `python -m pytest tests/test_js.py -q`. Expected: FAIL (module not found).
- [ ] **Step 4:** Implement `web/strip-data.js` with the interfaces above. Move `fmtUsd` out of `etf.js`
  unchanged. Add the `<script>` tag before `etf.js` in `index.html`.
- [ ] **Step 5:** Run the full suite (Task 0 command plus `tests/test_js.py`). Expected: all pass. Load the
  preview's BTC ETF and Summary pages: the figures are unchanged.
- [ ] **Step 6: Commit:** `git add web/strip-data.js web/etf.js web/index.html tests/js tests/test_js.py`, then
  `git commit -m "Add the data strip's formatting logic, tested with node --test"`

### Task 2: Split the CSS and switch to the new colours

**Files:**
- Delete: `web/style.css`
- Create: `web/css/base.css` (colour tokens, reset, type, buttons, panels `.fw-card`, alerts),
  `web/css/news.css` (list, cards, toolbar, reader, dialogs), `web/css/pages.css` (all market pages).
  `web/css/shell.css` is created empty here and filled in Task 3.
- Modify: `web/index.html` (four stylesheet links `?v=27`; add JetBrains Mono 400;500 to the fonts link),
  `web/app.js` (`applyTheme`, the theme button handler), `web/prices.js:51-54` (`currentTheme`)
- Modify: `tests/test_server.py:155` (`/static/style.css` becomes `/static/css/base.css`)
- Create: `tests/test_ui_css.py`

**Interfaces:**
- Produces: CSS custom properties. Keep today's names so existing rules keep working: `--bg --paper --ink
  --ink-soft --muted --rule --accent --accent-soft --star --world --business --asia --tech --markets
  --greed-strong --hl --serif --sans`. Add `--side` (sidebar/strip), `--up`, `--down`, `--mono`. The
  defaults on `:root` are dark; the light values go on `:root[data-theme="light"]`. Values are in Global
  Constraints. Other dark values: `--accent-soft #17202c`, `--star #e8b23a`, `--hl rgba(234,179,8,.38)`,
  `--greed-strong #10a896`, and the section colours from today's dark set.
- Produces: `currentTheme(): "dark"|"light"`, which returns `document.documentElement.dataset.theme || "dark"`.

- [ ] **Step 1: Write the failing tests** in `tests/test_ui_css.py`:
  - `test_css_files_exist_and_stay_under_500_lines`: each of `web/css/{base,shell,news,pages}.css` exists
    and has fewer than 500 lines. `web/style.css` does not exist.
  - `test_no_system_theme_query`: no file in `web/css/` contains `prefers-color-scheme`.
  - `test_dark_is_default_and_light_keeps_todays_colours`: the `:root {` block of `base.css` contains
    `--bg: #0b0e13` and `--accent: #3b82f6`. The `:root[data-theme="light"] {` block contains
    `--bg: #f7f4ee`, `--paper: #fffdf8` and `--accent: #a3271f`.
  - `test_every_asset_link_is_version_27`: every `?v=` in `web/index.html` is `?v=27`.
  - `test_text_colours_pass_aa`: for each theme, parse `--ink`, `--ink-soft` and `--muted` and check each
    against both `--bg` and `--paper`. Use the WCAG relative-luminance contrast ratio, and require ≥ 4.5.
    Today's light `--muted #8a847a` on `#f7f4ee` is about 3.4:1 and will fail. Darken it within the same hue
    until it passes, for example toward `#6f695f`. Note any shade change in the CHANGELOG (Task 8).
- [ ] **Step 2:** Run `python -m pytest tests/test_ui_css.py tests/test_server.py -q`. Expected: FAIL.
- [ ] **Step 3:** Move every rule from `style.css` into the three files by area, with no visual change.
  Replace the token blocks with the new dark/light sets. Delete the `@media (prefers-color-scheme)` block.
  Replace hard-coded greens and reds for up and down with `var(--up)` and `var(--down)`.
  In `base.css`, restyle buttons and panels as the spec's Look section describes:
  - spacing on a 4/8/12/16/24 px scale;
  - panels with an 8 px radius, a 1 px `--rule` border and 10–12 px padding;
  - `.btn` (secondary), `.btn.primary` (accent fill) and `.btn.ghost`;
  - `.btn.icon` 32 px square;
  - figures in `.num`, stat values and the strip use `var(--mono)`.
- [ ] **Step 4:** Theme logic. With no saved theme, `applyTheme` sets `data-theme="dark"`. The button flips
  between `dark` and `light` from the current `data-theme` and saves the choice. `currentTheme()` changes
  as in Interfaces.
- [ ] **Step 5:** Run the full suite. Expected: all pass. Then open the preview with `localStorage` cleared:
  the app is dark (old layout, new colours). Switching to light shows today's cream look, and it survives a
  reload.
- [ ] **Step 6: Commit:** "Split style.css into four files; dark by default with the new colours"

### Task 3: App shell (sidebar, page header, tab bar, chips)

**Files:**
- Modify: `web/index.html` (replace `<header class="masthead">`, `<nav class="tabs">`, the Markets menu and the
  `<footer>` with the shell below), `web/app.js` (`selectTab`, `renderCounts`, `init`), `web/keys.js:3`
- Fill: `web/css/shell.css`
- Create: `tests/test_ui_shell.py`
- Modify: `tests/test_market_pages_listed.py` (`menu_labels` reads `id="side-nav"`. Drop the
  "Markets button's title" check, since that button is gone, and add that every sidebar market button has a
  non-empty `title`.)

**Markup contract** (the ids later tasks and tests rely on):
- `<aside class="side"><nav id="side-nav">` with one `<button data-view="…" title="…"><span class="nav-label">Label</span></button>`
  per page, grouped as in the spec's sidebar table, with the group headings as `<p class="side-group">`.
  The labels are today's Markets menu labels and news tab labels (news buttons keep `<span class="count">`),
  with Source status (`id="show-status"`) and Keyboard shortcuts (`id="show-keys"`) at the bottom.
- `<div id="strip" class="strip">`. It stays empty here and Task 4 fills it. `#updated`, `#health`,
  `#refresh` and `#theme` move to its right end inside `<div class="strip-tools">`. `#theme` becomes an
  inline-SVG sun/moon icon button with `aria-label`.
- `<header class="page-head"><h1 id="page-title"></h1><p id="page-sub"></p></header>`, then
  `<div id="market-chips" class="chips">` and `<div id="news-chips" class="chips">` (the chips are
  `<button data-view>` copies, phone only), then the existing alerts, `#list`, and all `<section>`s
  unchanged.
- `<nav id="tabbar" class="tabbar">` with four `<button data-tab="summary|markets|news|saved">`, each with an
  inline-SVG icon and a label.

**Interfaces:**
- Produces in `app.js`:
  - `NEWS_VIEWS = ["today","world","business","markets","asia","tech","saved"]`.
  - `setPageSub(view: string, text: string): void`. It sets `#page-sub` only when `state.view === view`, so
    a late answer can't overwrite another page's line.
  - `selectTab(view)` keeps its signature. It also sets `#page-title` from the sidebar button's
    `.nav-label`, clears `#page-sub`, and sets `aria-current="page"` on the matching sidebar button and chip
    (removing it from the rest). It marks the tab bar button: `summary`, `saved`, `markets` for any other
    `PRICE_PAGES` view, `news` for any other news view. It shows `#market-chips` on market pages and
    `#news-chips` on news views except Saved. It saves `store("lastMarket")` or `store("lastNews")`.
  - Tab bar clicks: summary goes to `selectTab("summary")`; markets to `store("lastMarket") || "etf"`; news
    to `store("lastNews") || "today"`; saved to `selectTab("saved")`.
  - `placeTools(): void`, run at start and on `matchMedia("(max-width: 899px)")` change. It moves the
    `.strip-tools` node (`#updated`, `#health`, `#refresh`, `#theme`) to the right end of `.page-head` on
    the phone, and back to the end of `#strip` on desktop. That keeps one copy of each control, so the ids
    stay unique.
- `keys.js`: `TAB_ORDER = NEWS_VIEWS`.
- Removed: `setMarketsOpen`, `#markets-toggle`, `#market-tabs`, `.tabs`, the footer, `#today-date`,
  `#tagline`.

- [ ] **Step 1: Write the failing tests** in `tests/test_ui_shell.py` (read `web/index.html` as text, using
  `re`):
  - `test_sidebar_lists_every_page_once`: the `data-view` values inside `id="side-nav"` are exactly
    `PRICE_PAGES` keys (parse them as `test_market_pages_listed.price_pages()` does) plus `NEWS_VIEWS`, each
    once.
  - `test_news_items_in_shortcut_order`: the news `data-view`s appear in the order `today, world, business,
    markets, asia, tech, saved`.
  - `test_tabbar_has_four_tabs`: `data-tab` values inside `id="tabbar"` are `summary, markets, news, saved`.
  - `test_shell_ids_present`: `id="strip"`, `id="page-title"`, `id="page-sub"`, `id="market-chips"` and
    `id="news-chips"` each appear once.
  - `test_old_header_and_developer_text_gone`: none of `class="masthead"`, `id="market-tabs"`,
    `feeds.json`, `◐` appear.
- [ ] **Step 2:** Run `python -m pytest tests/test_ui_shell.py tests/test_market_pages_listed.py -q`.
  Expected: FAIL.
- [ ] **Step 3:** Build the markup, the `app.js` and `keys.js` changes, and `shell.css`: a sticky 180 px
  sidebar at ≥ 900 px, and at < 900 px no sidebar and a fixed tab bar. `body` gets
  `padding-bottom: calc(64px + env(safe-area-inset-bottom))` so the last list item clears the tab bar. Chip
  rows scroll sideways. `renderCounts` writes into `#side-nav` and `#news-chips` `.count`s.
- [ ] **Step 4:** Run the full suite. Expected: all pass.
- [ ] **Step 5:** Browser check at 1440×900 and 390×844 in both themes:
  - Every sidebar item, chip and tab opens its page with the right highlight.
  - Press `1`–`7` and `←` `→` on a news page: the sections move.
  - Set `localStorage` `view=goldth` and `theme=light`, then reload: it opens Gold TH Price, in light, with
    Gold TH highlighted in the sidebar and Markets in the tab bar.
  - Scroll to the bottom of Today at 390 px: the last story sits above the tab bar.
  - At 390 px, Updated, Refresh, theme and (when a feed is down) the health warning sit in the page header,
    and `#page-sub` wraps below the title. Widen to 1440 px: they move back to the strip.
  - Switch theme on Crypto Prices: the TradingView table re-draws in the new theme.
- [ ] **Step 6: Commit:** "New app shell: sidebar, page header, phone tab bar and chips"

### Task 4: Data strip and shared market answers

**Files:**
- Create: `web/strip.js` (load after `strip-data.js` and before `summary.js`)
- Modify: `web/summary.js` (`loadSummaryCard` uses `marketAnswer`), `web/css/shell.css` (strip styles),
  `web/index.html` (script tag)

**Interfaces:**
- Consumes: `stripItems`, `fmtDay` (Task 1); `selectTab`, `api` (app.js); `bangkokDay` (summary.js, which is
  loaded after strip.js, so call it at run time only, or move it into `strip-data.js`).
- Produces:
  - `marketAnswer(url: string, maxAgeMs = 300000): Promise<object>`. One in-memory answer per URL, and
    concurrent callers share a single in-flight request. A failed request rejects and is not cached.
  - `mountStrip(): void`. `init()` calls it once. It renders and fetches the four endpoints with
    `marketAnswer`, re-renders as each one arrives, re-checks every 5 minutes while
    `!document.hidden`, and re-checks on `visibilitychange`.
  - `renderGlance(box: Element): void`. It draws the same five items as a vertical list into `box`, used by
    Task 5.
- Each strip item is `<a class="strip-item {cls}" href="#" data-view="{view}" title="{tip}">`. A click calls
  `selectTab(view)`. Inside it: `<span class="lbl">` (the full label, plus a `short` copy shown under 900
  px), `<b>` value, the delta, and `<span class="date">` when `date` is set. A rejected answer becomes
  `{error: e.message}` before `stripItems` is called.

- [ ] **Step 1:** Extend `tests/test_ui_shell.py`: `test_strip_script_loaded_in_order` asserts that in
  `index.html` the script order is `strip-data.js`, then `strip.js`, then `summary.js`, then `app.js`. Run
  it. Expected: FAIL.
- [ ] **Step 2:** Implement `strip.js`, the summary change and the strip CSS (mono figures, fade at the
  right edge, scrolling sideways under 900 px).
- [ ] **Step 3:** Run the full suite. Expected: all pass.
- [ ] **Step 4:** Browser check:
  - The strip reads `Gold bar TH 58,900 ▼1,650 · USD/THB 34.05 · Fear & Greed 5 Extreme fear · BTC ETF flow +$177.1M 9 Dec · Next Fed 27 Jan`
    (live values may differ, but the ETF item carries its date).
  - Each item opens its page.
  - Opening Summary sends no second `/api/etf` request within 5 minutes (check `browser_network_requests`).
  - Block `/api/etf` (`browser_run_code_unsafe` with `page.route`) and reload: only the ETF item shows `–`.
- [ ] **Step 5: Commit:** "Add the data strip; Summary and the strip share market answers"

### Task 5: News pages

**Files:**
- Modify: `web/app.js` (`card()`, toolbar placement, page-sub for news), `web/index.html` (toolbar moves under
  the page header; add `<aside id="glance" class="glance">` beside `#list` with a "Markets at a glance"
  panel and a small ETF flow panel), `web/css/news.css`

**Interfaces:**
- Consumes: `renderGlance` (Task 4), `setPageSub` (Task 3), `marketAnswer("/api/etf")` for the mini chart's
  `history`.
- On news views, the page sub reads `"{n} stories from {m} sources"`. `n` is that view's count and `m` is
  the number of sources in `#source`.

- [ ] **Step 1:** Extend `tests/test_ui_shell.py`: `test_news_glance_column` asserts `id="glance"` exists
  and `id="search"`, `id="source"`, `id="hide-read"` and `id="read-all"` still exist. Run it. Expected:
  FAIL.
- [ ] **Step 2:** Restyle the story rows as the spec's News sections bullet describes. Save and read/unread
  become icon buttons with `aria-label` and `title`, keeping their current behaviour and the `s`/`m`
  shortcuts. Thumbnails sit on the right. Read stories are dimmed. Wrap long headlines (`overflow-wrap:
  anywhere`). The glance column is hidden below 1200 px. The new-stories bar, feed alert and empty state are
  panels.
- [ ] **Step 3:** Run the full suite. Expected: all pass.
- [ ] **Step 4:** Browser check:
  - Today, World, Saved and a search at 1440 and 390 px, both themes.
  - The overflow check returns `true` at 390 px.
  - `j`/`k`, `Enter` (opens the reader), `o`, `s`, `m` and `/` all work.
- [ ] **Step 5: Commit:** "Restyle the news pages and add Markets at a glance"

### Task 6: Market pages

**Files:**
- Modify: `web/summary.js`, `web/etf.js`, `web/fedwatch.js`, `web/goldth.js`, `web/feargreed.js`,
  `web/prices.js`, `web/index.html` (the sections' inner markup only), `web/css/pages.css`

**Interfaces:**
- Consumes: `setPageSub`, `fmtDay`.
- Page sub lines (set when the data arrives):
  - Summary: the long Bangkok date (moves from `#sum-date`).
  - BTC ETF: `Totals {fmtDay(totals.date)} close · funds {fmtDay(newest fund date)} · SoSoValue`.
  - FedWatch: `Next decision {date in Bangkok time} · CME FedWatch method`.
  - Gold TH Price: `Round {round}, {HH:MM} Bangkok · Gold Traders Association`.
  - Crypto Prices, Stock Prices, Currency to THB: `Live from TradingView`.
  - Economic Calendar: `TradingView Economic Calendar`.

- [ ] **Step 1:** Extend `tests/test_ui_shell.py`: `test_etf_chart_marks_newest_day` asserts `etf.js`
  contains the text `newest on the right`. Run it. Expected: FAIL.
- [ ] **Step 2:** Restyle each page as the spec's Pages section describes:
  - **Summary:** 2×2 grid, one column on the phone. Under 900 px, Summary ends with a row of two buttons:
    "Source status" (calls `showStatus`) and "Keyboard shortcuts" (opens `#keys-dialog`). This is the
    phone's way to reach them.
  - **Stat tiles** (ETF, Gold): 4 per row on desktop, 2 per row on the phone.
  - **BTC ETF:** stat tiles. The flow note reads `Last {n} trading days · newest on the right ({fmtDay(last)})`
    and the right-most axis label is bold. All 10 table columns stay.
  - **FedWatch:** hero countdown panel.
  - **Gold TH Price:** tiles and the announcements table.
  - **Fear & Greed:** panel on Crypto Prices.
  - **TradingView widgets:** inside panels.
  - **Wide tables** (`.etf-scroll`): scroll sideways with a right-edge fade, and the first column is
    `position: sticky; left: 0` on the panel background.
  - **The ETF setup card** keeps its steps, restyled.
- [ ] **Step 3:** Run the full suite. Expected: all pass.
- [ ] **Step 4:** Browser check:
  - All 8 market pages at 1440 and 390 px, both themes. The overflow check returns `true` at 390 px, and
    the ETF and Gold tables scroll inside their panels with the first column fixed.
  - Temporarily rename the preview's `.env` and reload BTC ETF: the setup card shows, and the strip says
    `Set up`. Restore the file.
- [ ] **Step 5: Commit:** "Restyle the market pages; the ETF chart marks its newest day"

### Task 7: Dialogs and alerts

**Files:**
- Modify: `web/css/news.css` (reader, status, keys and chart dialogs), `web/css/base.css` (alerts),
  `web/reader.js` only if markup classes must change

- [ ] **Step 1:** Restyle the dialogs:
  - All dialogs are panels on a dimmed `::backdrop`. The reader is full-screen below 900 px, and its article
    text uses `var(--serif)`.
  - Close buttons are 32 px icon buttons.
  - The restart and feed alerts are panel banners under the strip.
- [ ] **Step 2:** Run the full suite. Expected: all pass.
- [ ] **Step 3:** Browser check, both themes, 1440 and 390 px:
  - The reader works: highlights toggle, `j`/`k`, `s`, `o`, and `Esc` closes it.
  - Source status (sidebar, plus the health warning in the strip) works, Keyboard shortcuts (`?`) work, and
    a price row click opens the chart dialog.
- [ ] **Step 4: Commit:** "Restyle the reader, dialogs and alerts"

### Task 8: Docs, screenshots and final check

**Files:**
- Modify: `README.md`, `docs/MARKET-PAGES.md`, `docs/DEVELOPER-GUIDE.md`, `docs/Diagram Flow.md`,
  `docs/CHANGELOG.md`
- Replace: `Pic/*.png` (the same file names, retaken in the dark theme at 1440 px. Retake `today.png` as
  the hero.)

- [ ] **Step 1:** Replace "Markets menu" / "drop-down" wording with the sidebar (desktop) and Markets tab
  (phone). Describe the strip and the light/dark switch. Keep every `| **Label** |` row, `<b>Label</b>`
  caption and section heading that `test_market_pages_listed.py` requires. Update the README tests badge
  to the real passing count. Add a CHANGELOG entry dated 2026-12-11.
- [ ] **Step 2:** Retake the screenshots from the preview with Playwright. Delete
  `.playwright-mcp/` leftovers in the worktree.
- [ ] **Step 3:** Run the full suite plus the live tests:
  `python -m pytest -q`. Expected: all pass (live tests may skip offline).
- [ ] **Step 4:** Final pass over the spec's Verification list:
  - every page at 1440 and 390 px in both themes, with the overflow check `true`;
  - the up/down colours and section colours checked for contrast against the panel colour in both themes
    (≥ 3:1 for large figures, ≥ 4.5:1 for small text), and adjusted within their hue if needed;
  - all shortcuts in `#keys-dialog`;
  - stop the preview server, which is the only process this plan started.
- [ ] **Step 5: Commit:** "Docs and screenshots for the terminal redesign"
- [ ] **Step 6:** Hand over with superpowers:finishing-a-development-branch. Merging into `main` updates
  the owner's live app on its next page load (no server restart is needed, because only `web/` and docs
  changed). Ask the owner before merging.
