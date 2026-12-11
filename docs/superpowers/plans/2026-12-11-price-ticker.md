# Sliding Price Bar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the data strip into a right-to-left sliding ticker: the five figures, then all 14 coins, then
gold and the 15 stocks, with prices from a new `/api/quotes` endpoint.

**Architecture:** New `news/quotes.py` fetches Binance (one batch call) and Yahoo (parallel chart calls),
behind a 60 s cache like the other data classes, served at `GET /api/quotes`. On the page, pure formatting
goes in `web/strip-data.js` (Node-tested), and the sliding track and in-place updates go in `web/strip.js`
with CSS in `web/css/shell.css`.

**Tech Stack:** Python 3.13, FastAPI, httpx (`MockTransport` in tests), `concurrent.futures`; vanilla JS,
CSS animations, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-11-price-ticker-design.md`

## Global Constraints

- Text via `textContent`/`el()` only, never `innerHTML`. Files under 500 lines. No npm.
- Cache-bust every `web/` asset with `?v=28`.
- Crypto: Binance `https://api.binance.com/api/v3/ticker/24hr?symbols=[...]`, a single request.
- Stocks: Yahoo `https://query1.finance.yahoo.com/v8/finance/chart/{symbol}` (`range=1d&interval=1d`), at
  most 8 at once. Gold is `GC=F`.
- Reuse answers for 60 s. After a failure, wait 30 s before asking again, and keep the last good prices.
- Slide speed is about 40 px/s, right to left. Pause on hover, keyboard focus and touch. With
  `prefers-reduced-motion: reduce` there is no motion.
- Number format: 1,000 or more → `46,811.05`; 1 to 1,000 → `231.50`; under 1 → 4 significant digits
  (`0.06120`). Percent → `+1.20%` / `−0.23%` / `0.00%`.
- **Work in a git worktree.** The live app on :8770 serves `web/` from the main checkout. The preview
  server runs on :8771 (as in the previous plan: copy `data/news.db` and `.env` into the worktree; they are
  git-ignored).

## Review Focus

1. **Binance or Yahoo is down, or one Yahoo symbol is delisted.** The other prices still slide, and if
   everything fails only the five figures show, with no error text in the bar. Pinned in Task 1 tests,
   checked in Task 3.
2. **The 60 s refresh lands mid-slide.** The track doesn't jump back to the start, and a focused price
   keeps focus. Checked in Task 3.
3. **Reduced motion on.** Nothing moves; the strip scrolls sideways by hand. Checked in Task 3.
4. **The phone at 390 px.** The page never widens, and the tab bar and header controls are unaffected.
   Checked in Task 3.
5. **A coin added to the Crypto Prices page later.** A test fails until `quotes.py` has it. Pinned in
   Task 1.

---

### Task 0: Worktree

- [ ] Create worktree `.claude/worktrees/price-ticker` on new branch `price-ticker`. Copy this plan and the
  spec in, and commit them. Run `python -m pytest -q --ignore=tests/test_feeds_live.py --ignore=tests/test_price_rows_live.py`.
  Expected: `282 passed, 1 skipped`.

### Task 1: `news/quotes.py` and `GET /api/quotes`

**Files:** Create `news/quotes.py` and `tests/test_quotes.py`. Modify `news/server.py`
(`create_app(..., quotes: Quotes | None = None)` and the route).

**Interfaces (produces):**
- `CRYPTO: tuple[tuple[str, str], ...]`, as (TradingView symbol, short label), in Crypto Prices order,
  e.g. `("BINANCE:BTCUSDT", "BTC")`. The Binance symbol is the part after the colon.
- `STOCKS: tuple[tuple[str, str, str], ...]`, as (TradingView symbol, Yahoo symbol, short label), in Stock
  Prices order, e.g. `("OANDA:XAUUSD", "GC=F", "Gold")`, `("NASDAQ:AAPL", "AAPL", "AAPL")`.
- `fetch(client: httpx.Client) -> dict`. Returns
  `{"crypto": [Quote], "stocks": [Quote], "failed": [label]}`, where
  `Quote = {"symbol": label, "name": display name from prices.js, "price": float, "change": float, "pct": float}`.
  A symbol whose reply is bad is left out and its label goes in `failed`. Raise `QuotesError` only when no
  quote at all could be read.
- `class Quotes(get=fetch, clock=time.time)` with `snapshot() -> {"crypto", "stocks", "failed", "error": str|None, "as_of": iso|None}`.
  It follows the `BtcEtf.snapshot` pattern: reuse for `TTL = 60`, after a failure wait `RETRY_AFTER = 30`,
  keep the last good answer, and use a lock.
- Route: `GET /api/quotes` returns `quotes.snapshot()`.

- [ ] **Step 1: Failing tests** in `tests/test_quotes.py`, using `httpx.MockTransport`:
  - `test_binance_batch_one_request`: one request to `/api/v3/ticker/24hr` whose `symbols` param lists all
    14 pairs in order. The parsed BTC entry has `price`, `change` and `pct` from `lastPrice`,
    `priceChange` and `priceChangePercent`.
  - `test_yahoo_change_since_previous_close`: `regularMarketPrice=110`, `chartPreviousClose=100` gives
    `change 10`, `pct 10.0`.
  - `test_failed_symbol_left_out_others_kept`: Yahoo 404s for `INTC`. `INTC` is missing from `stocks` and
    `failed == ["INTC"]`, while the rest are present.
  - `test_everything_failing_raises`: all requests fail, so `QuotesError` is raised.
  - `test_snapshot_reuses_60s_retries_after_30s_and_keeps_last_good`: with a fake clock, a second
    `snapshot()` at t=59 doesn't call `get`, and at t=60 it does. When that call fails, the old quotes are
    returned with `error` set. At t=89 there is no new call, and at t=90 `get` is called again.
  - `test_endpoint_shape`: `create_app(..., quotes=Quotes(get=lambda c: {...}))`, then GET `/api/quotes`
    returns 200 with the keys `crypto`, `stocks`, `failed`, `error`, `as_of`.
  - `test_symbols_match_the_price_pages`: parse the `BINANCE:`/`NASDAQ:`/`NYSE:`/`OANDA:` symbols from
    `PRICE_PAGES.prices.symbols` and `.stocks.symbols` in `web/prices.js`. They must equal the TradingView
    symbols in `CRYPTO` and `STOCKS`, in the same order.
- [ ] **Step 2:** Run `python -m pytest tests/test_quotes.py -q`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement. Yahoo calls go through `ThreadPoolExecutor(max_workers=8)` sharing one
  `httpx.Client` (which is thread-safe). Reuse `telegram._num` for number checks (import it, or move it to
  a shared spot without changing telegram's behaviour). Name the client with a generic `User-Agent`.
- [ ] **Step 4:** Run the full suite. Expected: all pass. Then
  `curl -s http://127.0.0.1:8771/api/quotes | python -c "import sys,json; d=json.load(sys.stdin); print(len(d['crypto']), len(d['stocks']), d['failed'])"`.
  Expected: `14 16 []`.
- [ ] **Step 5: Commit:** "Add /api/quotes: every crypto and stock price from Binance and Yahoo"

### Task 2: Ticker items and price formatting (pure)

**Files:** Modify `web/strip-data.js`, `tests/js/strip-data.test.js`

**Interfaces (produces):**
- `fmtPrice(v: number): string` and `fmtPct(p: number): string`, following Global Constraints. Note that
  `etf.js` already has a `fmtPct` for ratios. Name the new one `fmtChangePct` to avoid the clash.
- `tickerItems(answer): TickerItem[]`. Given `/api/quotes`, or `undefined` / `{error}` with no quotes, it
  returns `[]`. Otherwise it returns a `{kind: "group", id: "g:crypto", text: "CRYPTO", view: "prices"}`
  marker, then
  `{kind: "price", id: "crypto:BTC", label: "BTC", value: "46,811.05", delta: "−0.23%", cls: "dn", view: "prices", tip: "Bitcoin"}`
  for each coin, then the same for `STOCKS` (`view: "stocks"`). A group with no quotes is omitted.
  Stale answers that carry `error` but still have quotes are shown normally.

- [ ] **Step 1: Failing tests:**
  - `fmtPrice`: `46811.05` → `"46,811.05"`, `231.5` → `"231.50"`, `0.0612` → `"0.06120"`,
    `0.7805` → `"0.7805"`.
  - `fmtChangePct`: `-0.2345` → `"−0.23%"`, `1.2` → `"+1.20%"`, `0` → `"0.00%"`.
  - `tickerItems`: gives `[]` for `undefined` and for `{error: "x", crypto: [], stocks: []}`. Labels come
    in order with group markers first. `cls` is up, dn or `""`. An empty `stocks` omits the STOCKS marker.
- [ ] **Step 2:** `python -m pytest tests/test_js.py -q`. Expected: FAIL.
- [ ] **Step 3:** Implement. Export the new functions in `module.exports`.
- [ ] **Step 4:** Run the full suite. Expected: all pass.
- [ ] **Step 5: Commit:** "Format ticker prices and build the slide items"

### Task 3: The sliding track

**Files:** Modify `web/strip.js`, `web/css/shell.css`, `web/index.html` (`?v=28`), and
`tests/test_ui_shell.py` / `tests/test_ui_css.py` (version 28).

**Interfaces:**
- Consumes: `tickerItems`, `stripItems`, `marketAnswer` (Task 2 and existing).
- Markup built by JS inside `#strip-items`:
  `<div class="strip-track"><div class="strip-run">…items…</div><div class="strip-run" aria-hidden="true">…same items, links tabindex="-1"…</div></div>`.
  A group marker is `<span class="strip-group">CRYPTO</span>`. A price is the same `<a class="strip-item">`
  shape as the five figures (`lbl`, `val`, `delta`).
- `renderStrip()` keeps a `Map(id → [node, copyNode])`. If the list of ids is unchanged, it updates text
  and classes in place. Otherwise it rebuilds. After a build it sets `--ticker-duration` on the track to
  `runWidth / 40` seconds.
- `/api/quotes` joins `STRIP_URLS`-style loading, using `marketAnswer("/api/quotes", 60000)`, re-checked
  every 60 s while visible. It is not added to `stripItems`.
- CSS:
  - `.strip-track { display: flex; width: max-content; animation: ticker var(--ticker-duration) linear infinite; }`
  - `@keyframes ticker { to { transform: translateX(-50%); } }`
  - Pause via `.strip-items:hover .strip-track`, `.strip-items:focus-within .strip-track`, and a
    `.touching` class (set on `touchstart`, cleared 2 s after `touchend`), all with
    `animation-play-state: paused`.
  - Fade both edges while sliding.
  - `@media (prefers-reduced-motion: reduce)`: no animation, hide the second run, and keep today's
    sideways scroll with the right-edge fade.

- [ ] **Step 1: Failing test:** extend `test_ui_css.py` with `test_ticker_respects_reduced_motion`. It
  asserts that `shell.css` has a `prefers-reduced-motion: reduce` block mentioning `.strip-track` with
  `animation: none`. Update the version tests to 28. Run them. Expected: FAIL.
- [ ] **Step 2:** Implement the strip.js and CSS changes, and bump `?v=28`.
- [ ] **Step 3:** Run the full suite. Expected: all pass.
- [ ] **Step 4:** Browser check on :8771, at 1440 and 390 px, in both themes:
  - The bar slides right to left and loops without a jump.
  - Hovering pauses it.
  - A price click opens Crypto or Stock Prices, and the five figures still open their pages.
  - Calling `loadQuotes()` mid-slide doesn't reset `getAnimations()[0].currentTime` to 0, and a focused
    price keeps focus.
  - `page.emulateMedia({ reducedMotion: "reduce" })` stops the motion (`getAnimations().length === 0`).
  - Routing `/api/quotes` to 500 leaves the five figures sliding alone.
  - The overflow check passes on all 15 pages at 390 px.
- [ ] **Step 5: Commit:** "Slide the data strip with every crypto and stock price"

### Task 4: Docs

**Files:** `README.md`, `docs/MARKET-PAGES.md` (§1, the data strip), `docs/DEVELOPER-GUIDE.md` (API list
and the `quotes.py` module), `docs/Diagram Flow.md` (§5: `/api/quotes` with Binance and Yahoo),
`docs/CHANGELOG.md`, and the README test badge. Retake `Pic/today.png`.

- [ ] Update each doc. Then run `python -m pytest -q`. Expected: all pass. Commit: "Docs for the sliding
  price bar".
- [ ] Final whole-branch review (fresh reviewer), fix pass, then superpowers:finishing-a-development-branch.
  Ask the owner before merging.
