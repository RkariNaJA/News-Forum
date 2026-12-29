# News Forum — Changelog

> Newest last. The [developer guide](DEVELOPER-GUIDE.md) describes the app as it is now.

- **2026-11-16**: First version. 18 feeds across 4 sections. Tabs, read/save, search, source
  filter, source status, dark mode. Undated feeds get spread timestamps. README and developer guide
  added.
- **2026-11-16**: Starts at Windows login from a Startup shortcut (`pythonw`, `--no-browser`). Only
  one copy runs at a time, and windowless output goes to `data/news-forum.log`.
- **2026-11-16**: Reader view. Clicking a card opens a pop-up with the full story, extracted with
  trafilatura and cached, falling back to the feed text. Feeds now keep author, tags and full feed
  text, and older databases are migrated automatically.
- **2026-11-16**: New **Crypto & Investing** tab (`markets` category, amber tag) with 6 feeds: CoinDesk,
  Cointelegraph, Decrypt, CNBC Markets, CNBC Investing and Guardian Money. 24 feeds in total. A story already
  stored from another feed (e.g. the main CNBC feed) keeps its first tab.
- **2026-11-16**: Key-word highlights in the pop-up. Distinctive words and names (TF-IDF, no AI) get a
  marker stroke, and money and percent figures are bold and underlined. There's a *Key words* row and
  a **Highlights** switch. A headline repeated as the first paragraph is now removed.
- **2026-11-16**: Highlights changed from key words to key sentences, at the user's request: 1 to 3 of
  the story's most important sentences get a marker. `news/keywords.py` became `news/highlights.py`;
  the word marks, money/percent marks and the *Key words* row are gone.
- **2026-11-16**: New **Crypto Prices** tab: TradingView's *Market Quotes* widget, prices only (no
  chart), 12 coins in USD. Then moved, at the user's request, from the tab bar to a **Crypto Prices**
  button at the top right, next to Refresh. Optimism (`BINANCE:OPUSDT`) and Arbitrum (`BINANCE:ARBUSDT`) added: 14 coins.
- **2026-11-16**: New **Stock Prices** button next to Crypto Prices: the same price-only widget for 14
  US-listed tech stocks. Both pages now share one `PRICE_PAGES` table in `app.js`. Gold
  (`OANDA:XAUUSD`, live, not delayed) added as the first row of Stock Prices.
- **2026-11-16**: News kept for 4 days instead of 30, at the user's request ("too much"). `KEEP_DAYS`
  is 4, and the refresh skips stories older than that before storing. The first run removed 172
  stories (749 → 577). Then lowered to 3 days, also at the user's request.
- **2026-11-20**: The **Tech & Science** tab became **AI**: its 4 feeds were replaced by 5 AI-only
  feeds (The Verge AI, Ars Technica AI, MIT Tech Review AI, Guardian AI, Wired AI), 25 feeds in total.
  The category key stays `tech`. Unsaved stories from the old feeds were deleted from the database.
- **2026-11-20**: The selected tab is highlighted (tinted background, bold accent text, thicker
  underline). The page and its assets are served with `Cache-Control: no-cache`, and `index.html`
  versions its CSS/JS links, so changes show on a normal refresh.
- **2026-11-20**: Feed-health dot in the masthead, and *Source status* lists problem feeds first. The
  tagline's source count is now live. Keyboard shortcuts (`keys.js`, `?` for help). Anthropic
  (`NASDAQ:ANT`) added to Stock Prices. The price code moved from `app.js` to `prices.js` to keep
  files under 500 lines.
- **2026-11-20**: Clicking a row on Crypto Prices or Stock Prices opens a day chart (daily candles,
  TradingView's Advanced Chart widget) in a pop-up instead of a new TradingView tab.
- **2026-11-20**: Full-text check of the AI feeds ([guide §3](DEVELOPER-GUIDE.md#3-reader-view-the-pop-up)). Ars Technica AI (0/3, site refuses the reader)
  replaced by The Decoder (3/3). Still 25 feeds.
- **2026-11-20**: `pytest --live` runs a browser check of the price-row buttons against TradingView's
  real widget (`tests/test_price_rows_live.py`, Playwright + Edge). A plain `pytest` skips it.
- **2026-11-20**: News kept for **today and yesterday** only, at the user's request ("too much").
  `KEEP_DAYS` is now 2 and counts calendar days from local midnight (`store.keep_cutoff`) instead of a
  rolling window, so there's no part-day third heading. The first run removed 507 stories (1,147 → 650
  stored; unread World 484 → 287). The window test now uses stories one minute either side of the
  cutoff, so it can't fail around midnight.
- **2026-11-20**: Auto-refresh every 2 hours while the page is open, at the user's request. New stories
  wait behind a "n new stories · Show" bar instead of redrawing the list mid-read.
- **2026-11-23**: Undated feeds capped at their 15 newest entries (Nikkei Asia had 50 of 239 stored
  stories). Trimmed links are remembered for 14 days in `pruned_links`, so a feed that still lists them
  can't bring them back as new. The server now answers only to `127.0.0.1` / `localhost` and refuses
  `POST`s from other sites (`Origin` ≠ `Host`). 64 tests.
- **2026-11-23**: Save / Mark read replies now carry the tab counts, and the badges use the new
  `GET /api/counts`, so a click no longer reloads up to 400 stories. The reader looks up a host name
  before fetching and refuses it if any address it points to is local (a public name set to
  `127.0.0.1` used to get through). Leftover "3-day" wording fixed. 71 tests.
- **2026-11-23**: **FedWatch** button, left of Crypto Prices, at the user's request: a countdown to the
  next FOMC decision and a bar chart of the futures-implied odds, with the later meetings. CME's tool
  can't be embedded, so `news/fedwatch.py` applies CME's method to CBOT 30-Day Fed Funds futures, with
  the Fed's calendar and the New York Fed's target range; `GET /api/fedwatch`; `tzdata` added to
  `requirements.txt`. The live chart-pop-up test now waits for the dialog's `close` event (it fires on a
  later task): that was the occasional live-test failure noted on 2026-11-20 (it failed 2 of 5 runs
  before the fix, passed 10 of 10 after). Page files now `?v=7`. 83 tests.
- **2026-11-23**: **Crypto Fear & Greed Index** under the Crypto Prices table, at the user's request:
  today's value on a 0-100 scale, yesterday / last week / last month, and a history chart (30D to All,
  from Feb 2018) with a hover readout. TradingView has no such symbol, so `news/feargreed.py` reads
  alternative.me's free API; `GET /api/feargreed`. New `--greed-strong` colour, checked with the
  palette validator for colour-blind separation. Page files now `?v=8`. 91 tests.
- **2026-11-23**: **BTC ETF** button, left of FedWatch, at the user's request: the US spot Bitcoin ETFs
  in a table like CoinGlass's (fee, price, premium / discount, daily and total net inflow, net assets,
  value traded) with the day's totals. CoinGlass's table comes from a private API, so at the user's
  choice `news/etf.py` reads SoSoValue's API with a free key (`SOSOVALUE_API_KEY` in `.env`,
  git-ignored, or the environment); `GET /api/etf`. `selectTab` now shows any page's own section generically.
  Checked in the browser against faked data only, as no key was set up yet. Page files `?v=10`. 101 tests.
- **2026-11-23**: the four market page buttons (BTC ETF, FedWatch, Crypto Prices, Stock Prices) left the
  masthead, which had grown crowded (three rows on a phone), into one **Markets ▾** drop-down at the top
  right, at the user's request (hidden until wanted). A fold-out group at the end of the tab row was tried
  first; the user preferred the top right. The SoSoValue key now lives in `.env` (`SOSOVALUE_API_KEY=`,
  git-ignored) instead of `data/sosovalue.key`. Page files `?v=12`.
- **2026-11-23**: BTC ETF checked on real data (fee units confirmed). An empty column is hidden;
  a refresh stops at the first refusal (`EtfAbort`) and one with most funds missing counts as a failure,
  so the last complete table stays. Page files `?v=13`. 104 tests.
- **2026-11-23**: The developer guide (614 lines, over the project's 500-line rule) split in three:
  the guide, [`MARKET-PAGES.md`](MARKET-PAGES.md) (the Markets menu pages, their caveats and the
  FedWatch method) and this changelog. Two bullets that had ended up under the FedWatch heading (the
  day-chart pop-up and keyboard shortcuts) went back where they belong. BTC ETF gets a **daily net
  inflow** bar chart from the daily totals it already downloaded. Page files `?v=15`.
- **2026-11-24**: The four Guardian feeds stopped loading: the Guardian now answers 403 to a
  `Mozilla/...` User-Agent sent from a non-browser client (curl with the same UA still got 200). The
  feed User-Agent is now plain `NewsForum/1.0 (personal RSS reader)`; checked against all 25 feeds,
  only the Guardian's changed (403 → 200). The reader keeps its Chrome User-Agent but retries a 403
  once with the plain one, so Guardian articles open in full again.
- **2026-11-24**: Feed errors are short plain messages that say what went wrong ("Refused by the site
  (403)", "Feed moved or removed (404)", "Timed out", "Couldn't connect (network or firewall)"...)
  instead of raw httpx text, and the raw text goes to the log. The refresh banner groups feeds by
  reason instead of saying "Couldn't reach" for everything, and says to check the internet
  connection when every feed fails. `requirements.txt` pins exact versions (plus Starlette, which the
  test client depends on). Page files `?v=16`.
- **2026-11-24**: Telegram price messages, at the user's request: BTC, ETH and gold (price, change,
  % change) sent to the user's bot daily at 08:30, 10:30, 12:30, 14:30, 16:30 and 17:30, from a
  timer inside the running app (`news/telegram.py`). BTC/ETH from Binance, gold from Yahoo gold
  futures with Binance PAXG as the fallback. `TELEGRAM_BOT_TOKEN=` and `TELEGRAM_CHAT_ID=`
  placeholders added to `.env`; `--send-prices` sends one now to test them.
- **2026-11-24**: After the final review, a zero, negative, NaN or infinite price no longer drops the
  whole message: gold falls back to PAXG, and a bad BTC/ETH number makes just that line
  `unavailable`. An error in one pass of the Telegram timer (e.g. the log file) no longer stops it for
  the session. Setup: the first chat ID tried was the bot's own ID (the token's prefix), so the README
  now says to use your user ID (@userinfobot). New bots then got `429 Too Many Requests: retry after 32`
  after a ~33 s hang, shown as "Timed out", even with a revoked token, a second new bot and mobile
  data. This was a Telegram-side problem with new bots since 23 Nov (tdlib/telegram-bot-api #1105–#1115).
  Worked around by using the user's existing, working bot, and the first message was sent.
- **2026-11-24**: ADA (`ADAUSDT`) and OP (`OPUSDT`) added to the Telegram message, at the user's
  request. Prices under $1 show 4 decimals (OP moved $0.0001 in a day; 2 decimals showed `+0.00`). The
  source note now reads "Crypto: 24h change (Binance)".
- **2026-11-24**: Telegram sends wait 40 s instead of 15, so Telegram's ~33 s hold before a 429 shows
  as "Too Many Requests" instead of "Timed out". The logged status names missing prices and why, and why
  gold came from PAXG. New `tests/test_feeds_live.py` (`--live`, internet only): one test per feed
  through the real client, with one retry after 3 s. Its first run caught a one-off failure of MIT Tech
  Review AI, hence the retry. With the old browser User-Agent it fails all four Guardian feeds.
- **2026-11-24**: Telegram: a restart inside a slot's 10 minutes no longer sends that slot again. The
  last slot sent is kept in `data/telegram-sent.txt` (git-ignored with `data/*.txt` and `data/*.tmp`),
  written via a temp file. A missing, garbled or unwritable file never blocks a send. The bot token's
  shape is checked before it goes into Telegram's URL: a control character used to raise httpx's
  `InvalidURL` (not caught, so `--send-prices` crashed), and `123:a/../x` would have posted to another
  address. Now both read `Failed: TELEGRAM_BOT_TOKEN in .env looks wrong…`. 17 new tests (191 total).
- **2026-11-26**: New **Gold TH Price** page, last in the Markets menu, at the user's request: Thai gold
  prices (Gold Traders Association, 96.5 %, baht per baht-weight) from ทองคำราคา.com. Four cards (bar and
  ornament, sell and buy back), today's change and the change since the last announcement, and a table of
  today's announcements with the spot price and baht rate. The site has no API, so `news/goldth.py` reads
  its home page with `HTMLParser` (no new package), cached 5 minutes; `GET /api/goldth`. 10 new tests
  (one `--live`).
- **2026-11-26**: New **Currency to THB** page, last in the Markets menu, at the user's request: TradingView's
  quote rows for USD, JPY, EUR and GBP against the baht (`FX_IDC:USDTHB`, `JPYTHB`, `EURTHB`, `GBPTHB`) with a
  large daily USD to THB chart under them (a new `chart` option in `PRICE_PAGES`; `openChart` and the page
  share `chartWidget()`). `pytest --live` checks its row buttons too.
- **2026-11-26**: README shortened from 195 to 86 lines, at the user's request: a short feature list, one
  table for the tabs and one for the market pages, and links to the guides for the details. The three
  16 Nov screenshots were replaced by nine current ones (`Pic/`: Today, reader, and every market page),
  taken from a throwaway copy of the app. The Telegram setup steps moved to the developer guide.
- **2026-11-26**: New **Economic Calendar** page, last in the Markets menu, at the user's request:
  TradingView's free *Economic Calendar* widget (the data of tradingview.com/economic-calendar), all
  importance levels, 21 countries including Thailand, times in the PC's time zone. Its own `#calendar`
  section and `mountCalendar()` in `prices.js`; no server change. Its screenshot
  (`Pic/economic-calendar.png`) is in the README.
- **2026-11-26**: Two guards, at the user's request. (1) `tests/test_market_pages_listed.py`: a market page
  missing from the menu, the README (table row, screenshot) or the docs now fails a test that names each
  place (the docs had been missed twice). (2) A *Restart News Forum* banner: `GET /api/version` says whether
  `news/*.py` changed since the server started; the page checks it each minute and also treats a 404 as
  an old server (the Gold TH Price 404 came from an app still running yesterday's code). The developer
  guide's front-end section also had stale facts fixed (seven scripts, `?v=22`). 14 new tests (214 total).
- **2026-11-30**: The Economic Calendar's three number columns get **Actual / Forecast / Previous** headings,
  at the user's request. The widget is a cross-origin frame, so `calendarHeads()` lays them over the empty
  right of its top bar, lined up by CSS from the widget's measured column edges; hidden below 700px, where
  the widget labels each value itself. Checked in the browser at 740 to 1400px. Page files `?v=23`.
- **2026-11-30**: The reader pop-up moved from `app.js` (495 lines, near the 500-line limit) to a new
  `web/reader.js` (134 lines), unchanged apart from its button wiring now living in `initReader()`.
  `app.js` is 367 lines. `reader.js` loads before `app.js`, whose `init()` calls it. Page files `?v=24`.
- **2026-11-30**: Dependencies upgraded to clear the test warnings, at the user's request: Starlette 1.10.0,
  uvicorn 0.55.0 (no longer uses the deprecated `websockets.legacy` API), httpx 0.29.0, trafilatura 2.4.0,
  pytest 9.2.0, tzdata 2026.6, and new pins for `httpx2` 2.16.2 (Starlette's test client now wants it) and
  `anyio` 4.16.0 (older ones warn under pytest 9.2). FastAPI stays at 0.141.1, the last release before it
  required `opentelemetry-api>=1.44`, which conflicts with other packages that pin 1.42.1. Tried first in a
  throwaway venv; 247 tests pass with `--live` and no warnings.
- **2026-12-01**: Open it on your phone through Tailscale, at the user's request. Vercel was looked at
  first, but serverless hosting doesn't fit a local SQLite file and a background Telegram thread.
  `ALLOWED_HOSTS` gains `*.ts.net`, so `tailscale serve --bg 8770` can pass on requests from your other
  devices at `https://<pc>.<tailnet>.ts.net`; the server still listens only on `127.0.0.1`. New test: a
  Tailscale name is answered and its writes are allowed. 215 tests (offline). See the developer guide's
  _Open it on your phone_.
- **2026-12-01**: Phone fixes, at the user's request. The _Restart News Forum_ banner no longer shows by
  mistake: `/api/version` compared each `.py` file's modification time, so `git switch` to a branch and back
  (same code, new times) looked like a code change; it now compares a hash of each file's contents. New test
  for that. On screens up to 560px the masthead shows the date, then the status line, then Markets, Refresh
  and the theme button on one row (they had wrapped onto two uneven rows); the Markets menu opens from the
  left edge so it stays on screen. `index.html` wraps `#updated` and `#health` in a `.status` span. Checked in
  the browser at 430px and 1200px. Page files `?v=25`. 216 tests (offline).
- **2026-12-02**: New **Summary** page, first in the Markets menu: today's figures from Gold TH Price, the
  Crypto Fear & Greed Index, FedWatch and BTC ETF in four cards, each with an **Open →** button to its full
  page. "Today" is the Bangkok date; the ETF card shows the newest settled US trading day. Crypto, Stock and
  Currency prices and the Economic Calendar are left off at the user's request. New `web/summary.js`, no
  server change. Page files `?v=26`. Checked in the browser at 390px and 1280px, light and dark. 217 tests (offline).
- **2026-12-04**: Two fixes from the log, at the user's request. A Telegram price message that fails (the
  24 Nov 12:30 one was lost to a single time-out) is now tried again 2 minutes later, up to 3 sends, while
  the slot's 10-minute window lasts; `data/telegram-sent.txt` is written once a slot is finished, so a
  restart after a failed try still retries. The iPhone asked for `/apple-touch-icon.png` and got 404s: there
  is now a 180px `web/apple-touch-icon.png` (the favicon's "N"), linked from the page and also served at
  `/apple-touch-icon.png` and `/apple-touch-icon-precomposed.png`. 224 tests (offline).
- **2026-12-09**: FedWatch fix, reported by the user: the page showed no odds and "Couldn't reach
  query1.finance.yahoo.com (HTTPStatusError)". The 9 Dec meeting was anchored on November's contract
  (`ZQX26`), which stopped trading when November ended; Yahoo answers 404 "symbol may be delisted" for it.
  From the 1st of a meeting month the previous month is no longer used: the next month (if it has no
  meeting) or today's EFFR gives the start rate. Live result: 98.6 % a 25 bp hike, from `ZQZ26` alone.
- **2026-12-09**: NVDA added to the Telegram price message, at the user's request, as its own row just
  above GOLD. It comes from Yahoo's chart API (change since the previous close; during Thai daytime that
  is the last US session's), with no fallback: if Yahoo fails, NVDA shows `unavailable` and the rest
  still send. New `STOCKS` list in `news/telegram.py`; gold now uses the same Yahoo fetch.
- **2026-12-11**: Redesign in a "market terminal" look, at the user's request (they felt the old
  newspaper-style page looked like a prototype). A sidebar lists every page, replacing the big masthead,
  the section tabs and the **Markets ▾** drop-down; under 900px it becomes a bottom tab bar (Summary ·
  Markets · News · Saved) with sideways chip rows. A data strip on every page shows Gold bar TH, USD/THB,
  Fear & Greed, the BTC ETF flow and the next Fed meeting, with a figure's date whenever it isn't today's
  (`strip-data.js`, tested with `node --test` through `tests/test_js.py`); Summary, the strip and the
  market pages share one answer per endpoint. Each page header says how fresh its data is, and the BTC ETF
  chart says its newest day is on the right, after the user misread its first label as the last update.
  Dark is now the default and the system setting is no longer followed; the light theme keeps the old
  cream colours, with the muted grey darkened from `#8a847a` to `#6f695f` to pass WCAG AA
  (`tests/test_ui_css.py`). `style.css` is split into `web/css/` (base, shell, news, pages); figures use
  JetBrains Mono, and Newsreader is kept only for the reader's article text. News is one column of rows
  with a *Markets at a glance* column beside it. The footer and its `feeds.json` note are gone; Source
  status and Keyboard shortcuts sit at the bottom of the sidebar (on a phone, at the bottom of Summary).
  Assets moved to `?v=27`.
- **2026-12-11**: The data strip slides, at the user's request: after the five figures come every coin
  (Binance, one request) and gold plus every stock (Yahoo) from the Crypto and Stock Prices pages, from the
  new `GET /api/quotes` (`news/quotes.py`, reused 60 s; `tests/test_quotes.py` keeps its symbols in step with
  `web/prices.js`). About 40 px/s, right to left, pausing on hover, focus and touch; still with *reduce
  motion*; prices update in place so the slide never restarts. Assets moved to `?v=28`.
- **2026-12-11**: New colours at the user's request: dark #01010D background with #6331FB (accent) and #88F9CD
  (second accent, and the "up" colour); light #E9E5D6 with #2589D8 and #FF783D. The light accent is used
  exactly as chosen although it is 2.95:1 on the background (a documented exception in `test_ui_css.py`); the
  orange is deepened to #D9531B for the Saved star so it passes 3:1.
- **2026-12-11**: The left menu can shrink to a 60px strip of icons, at the user's request: a button in front of
  the logo (`#side-toggle`) or the `[` key, remembered between visits. Every sidebar item now has an icon and a
  tooltip; `[` is listed in Keyboard shortcuts.
- **2026-12-11**: Wide screens: the page's column grows to 1600px (was 1240px, left-aligned, which left a blank
  band on the right of a full-screen 1920px window) and is centred beyond that; the market pages and Summary
  use the full column, and the glance column widens a little. USD/THB in the strip now uses the newest gold
  round that has a rate (a just-published round can arrive without one, which showed "–"). Clicking USD/THB in the strip or *Markets at a glance*
  now opens Currency to THB (was Gold TH Price, where the rate comes from).
- **2026-12-11**: At the user's request: page titles are bigger (26px, 22px on a phone); a back arrow at the right
  end of the page header returns to the previous page. Each page is a browser history entry (`#view` in the address, via
  `history.pushState`), so the browser's Back button and the iPhone's swipe-back work too, and a link such as
  `#goldth` opens that page. Clicking the NewsForum logo opens Today. Fear & Greed in the strip or *Markets at
  a glance* opens Crypto Prices scrolled to its panel.
- **2026-12-11**: USD/THB in the strip and *Markets at a glance* shows its move against the rate about an hour
  earlier (the newest gold round at least 60 minutes older): ▲ green / ▼ red, with the compared time and rate in
  the tooltip; no arrow until a round an hour old exists that day.
- **2026-12-11**: The sliding bar's crypto change now counts from the start of the day (UTC), from Binance's
  `ticker/tradingDay`, so it matches the Crypto Prices page; it was a rolling 24 h. Telegram keeps its 24 h change.
- **2026-12-11**: Crude oil (WTI, `TVC:USOIL`) on Stock Prices, right below gold; the sliding bar's STOCKS group
  has it too (Yahoo `CL=F` futures). *Markets at a glance* shows **Oil (USOIL)** below Gold bar TH and opens Stock
  Prices; the top bar's five figures are unchanged. Assets `?v=29`.
- **2026-12-11**: *Markets at a glance* shows **DXY** (ICE US Dollar Index, Yahoo `DX-Y.NYB`) below USD/THB, with its
  change since the previous close; it opens Currency to THB. `/api/quotes` gains `dxy` (null if it failed); it is on
  no page and not in the sliding bar. Assets `?v=30`.
- **2026-12-11**: The Nasdaq 100 and S&P 500 on Stock Prices, after gold and oil (`FOREXCOM:NSXUSD` / `FOREXCOM:SPXUSD`;
  the official index symbols show no data in the free widget). The sliding bar's STOCKS group has them as NDX and SPX
  (Yahoo E-mini futures `NQ=F` / `ES=F`). Assets `?v=31`.
- **2026-12-11**: Fixes and polish:
  - One unknown or delisted coin no longer empties the price bar's CRYPTO group: when Binance refuses the batch,
    each coin is asked for on its own and only the bad one drops out.
  - Next Fed in the strip and Markets at a glance is the decision's Bangkok date (28 Jan, 2:00 AM), matching
    FedWatch; it was the US date (27 Jan).
  - The Telegram price message's crypto (and PAXG gold) change is since 00:00 UTC (`ticker/tradingDay`), like
    the app; it was 24 h.
  - Phone header: title, back and tools share one row and the subtitle gets the full width below (it wrapped to
    three lines); the source health shows its dot only, with the text in its tooltip and for screen readers.
  - README screenshots retaken (oil, DXY, Nasdaq 100, S&P 500). Assets `?v=32`.
- **2026-12-11**: When the Fed's calendar can't be read, Next Fed (strip and Markets at a glance) shows "–" with the
  reason in its tooltip ("Next Fed meeting unknown: …"), like the other figures; it said "No figure in the answer".
  Assets `?v=33`.
- **2026-12-11**: Source status and Keyboard shortcuts close on a click outside the box (on the dimmed page), like
  the reader and chart pop-ups; a click on the box's edge or a text selection dragged out of it keeps it open.
  Assets `?v=34`.
- **2026-12-11**: Source status is a summary instead of a 25-row table: one line ("All 25 sources OK · fetched 15 min
  ago"), the failing sources with their reasons, then each section's sources as small labels with their story counts.
  About 550px tall on a PC (was about 950) and it fits an iPhone screen (was about 2,000px). Assets `?v=35`.
- **2026-12-11**: The story list sits on a raised panel like the Markets at a glance cards (paper surface, border,
  rounded corners), and a story row tints under the pointer, so the news pages have depth instead of one flat
  block. Phones keep the full-width list. README `today.png` retaken. Assets `?v=36`. Design:
  `docs/superpowers/specs/2026-12-11-news-list-panel-design.md`.
- **2026-12-11**: A day filter (All days / Today / Yesterday) next to All sources on the news pages, by the same
  local-midnight rule as the day headings; it combines with the source filter and Hide read, and Mark all as read
  marks only what is shown. On a phone the two dropdowns share a row. Assets `?v=37`.
- **2026-12-11**: A faint diagonal grid (diamonds about 90px across) behind everything, mint in dark and blue in
  light (`--grid`), fixed to the window and fading toward the bottom; the panels and cards stay solid, so it shows
  only in the gaps. Fainter on phones. README screenshots retaken (all but the reader). Assets `?v=38`.
- **2026-12-11**: Gold in the sliding bar and Markets at a glance comes from Binance's PAXG (follows spot gold), with
  its change counted from 5 pm New York like the Stock Prices page. Yahoo's `GC=F` futures series sat about 1.4%
  above spot and, on the day it moved to the next contract, mixed two months: it showed −1.8% while gold was up
  0.8%. Yahoo stays as the fallback.
- **2026-12-11**: Feed health, the Source status pop-up and the click-outside helper moved from `app.js` to a new
  `web/status.js` (loaded just before `app.js`), so `app.js` is back to 425 lines, well under the 500-line limit. No
  visible change. Assets `?v=39`.
- **2026-12-14**: Three new cards on **Summary**. **Thai gold vs world gold** shows the association's bar price
  (middle of buy and sell) against world gold at the association's own spot price and baht rate, for one
  baht-weight of 96.5% gold: the premium or discount in baht and percent and the day's range (PAXG was not used: it
  sat about 0.5% below that spot). **Markets** lists Bitcoin, Ethereum, gold, oil, S&P 500 and Nasdaq 100 with their
  change, and the biggest crypto and stock moves among the rest; it refreshes every minute. **Latest headlines**,
  across the full width, has the 6 newest stories (a click opens the reader) and the unread count. Assets `?v=40`.
- **2026-12-14**: Summary's headlines card is now **Crypto & AI headlines**: the 4 newest stories of the Crypto &
  Investing tab and of the AI tab side by side (one column on a phone), each column headed by its unread count and
  opening its tab. Assets `?v=41`.
- **2026-12-14**: On Summary, the Fed card's "Most likely next" is green for a hike and red for a cut, and the Thai gold vs
  world gold figure and its percent are green above world gold and red below. Assets `?v=42`.
- **2026-12-14**: Summary's Markets card is now **US Dollar Index (DXY)** only: the index, its change since the previous
  close in percent and points (green up, red down), refreshed every minute; Open → goes to Currency to THB. The
  market-picks code and its tests are gone. Assets `?v=43`.
- **2026-12-15**: The chart under Currency to THB is now the **US Dollar Index** (`CAPITALCOM:DXY`, daily candles) instead of
  USD to THB (`TVC:DXY` is not available in the free widget); clicking a row still opens that pair's day chart. Assets `?v=44`.
- **2026-12-15**: The story list (cards, filters, tab counts, read / saved flags) and Refresh with its 2-hour
  auto-refresh moved from `app.js` to a new `web/news.js` (loaded after `reader.js`, before `status.js`), so
  `app.js` is 215 lines instead of 425. No change in behaviour. Assets `?v=45`.
- **2026-12-15**: Dependencies updated at the user's request: uvicorn 0.57.0, httpx2 2.18.1 (and, installed by
  trafilatura, lxml 6.2.1 and lxml_html_clean 0.4.7). FastAPI stays on 0.141.1 (see `requirements.txt`). All tests,
  the live ones too, pass with no warnings.
- **2026-12-15**: Three news features, at the user's request:
  - **Price chips**: a headline naming something the app prices (coins, gold, oil, Nasdaq 100, S&P 500, the US tech
    stocks, the US Dollar Index) or the Fed gets up to 3 chips with today's change; a click opens the day chart (the
    Fed's opens FedWatch). New `web/story-data.js` (Node-tested).
  - **One card per story**: new `news/clusters.py` matches the same event at different outlets by headline words
    (3+ shared, 40%+ overlap, within 36 h; 27 groups among 532 stories on the day). `/api/articles` gives each story
    `also`; the page folds the copies into the first card, with "N sources · also …" links. Reading it reads the copies.
  - **Following**: followed topics stored in a new `topics` table (`GET/POST /api/topics`, `POST /api/topics/remove`),
    a Following section (shortcut 8) with a topics bar, and the words highlighted on every card.
  Assets `?v=46`.
- **2026-12-15**: **My holdings** on Summary, at the user's request: enter what you own (the 14 coins, the 15 US
  stocks, Thai gold bar in baht-weight) and the first card shows its value in baht and today's gain or loss, every
  minute. Coins and stocks at the gold association's baht rate, Thai gold at its buy-back price. Amounts in a new
  `holdings` table (`/api/holdings`, `news/holdings.py`); valued in the page (`web/holdings.js`, Node-tested). Assets `?v=47`.
- **2026-12-15**: **Listen**, at the user's request: a ▶ button on each card and in the reader pop-up (and `l`) reads
  out the outlet, the headline and the story's key sentences with the browser's own voice: private, free, works
  offline. One story at a time; finishing marks it read. New `web/listen.js`; `listenParts` in `web/story-data.js`.
  Assets `?v=48`.
- **2026-12-15**: Listen speaks with a **natural voice made on this PC** (the browser's Windows voices, David and Zira,
  were robotic): Piper (`piper-tts` 1.9.1, open source, offline) in new `news/voice.py`, voice `en_US-lessac-medium`
  in `data/voices/` (git-ignored; `NEWS_VOICE` picks another). `GET /api/voice`, `GET /api/articles/{id}/listen` (a
  WAV; the last 30 kept). The page plays it, and falls back to the browser's voice without it. Assets `?v=49`.
- **2026-12-15**: Tab counts match the cards. A story carried by several outlets is one card, and the unread
  number next to each section now counts it once too (it stays unread while any outlet's copy is). Before,
  each outlet's copy counted, so World could say 308 over 278 cards.
- **2026-12-15**: My holdings can take what you paid: an optional total in baht per asset (new `paid` column, added to
  old databases at start). Rows with it show the gain or loss since bought, in baht and %, and the total adds those up
  ("3 of 4 holdings" when not all have one). Updating an amount without paid keeps the old figure. Summary screenshot
  retaken with made-up amounts. The Since bought header lines up with its numbers (px column widths). Assets `?v=51`.
- **2026-12-15**: BTC ETF: when SoSoValue already has a newer day's fund figures than its all-fund total (Tuesday
  mornings: funds for Monday, total still Friday), a note under the totals says "14 Dec's total isn't out yet, so
  these figures are from 11 Dec" and that it fills in by itself. Assets `?v=52`.
- **2026-12-15**: TradingView boxes no longer stay blank when the widget can't load. If its script is refused
  (offline, a content blocker) or hasn't drawn its frame after 20 seconds, the box says so and links to the same
  thing on tradingview.com: the price table, the chart under Currency to THB, the day chart pop-up and the
  Economic Calendar. Opening the page again tries again. Assets `?v=53`.
- **2026-12-15**: News cards whose headline names something in My holdings get a "★ For you · you hold BTC" box after
  the price chips; it opens Summary. New chip rules for TRON, Avalanche, Optimism and Arbitrum (Avalanche and Tron
  only with a crypto word, Optimism only as a network name). My holdings has an eye next to Total value that hides
  every baht figure and amount on the card, remembered per browser. Assets `?v=54`.
- **2026-12-15**: My holdings has an arrow at its top right that minimises the card to its Total value line,
  remembered per browser. Assets `?v=55`.
- **2026-12-16**: My holdings can be locked with a password: `HOLDINGS_PASSWORD=` in `.env`. Locked, the server sends
  no holdings (and refuses changes), the card shows *🔒 Locked*, and Unlock, the arrow or the eye ask for the
  password. It locks again on folding, reload, or 5 minutes without activity; 5 wrong tries mean a 60 s wait. "For you"
  boxes show only while unlocked. `news/holdlock.py`. Assets `?v=56`.
- **2026-12-16**: My holdings has a History chart: the server saves the total value (and the total paid) once a day,
  every 30 minutes replacing the day's reading, whether the page is open or not, and skips any reading where a
  holding has no price. The card draws the value line and a dashed paid line from the second day, behind the lock.
  `news/history.py`, `web/holdings-history.js`, `GET /api/holdings/history`. Assets `?v=57`.
- **2026-12-16**: News cards fetched since your last visit carry a **New** tag, and the header counts them
  ("4 new since 09:48"). Per device; a visit ends after 10 minutes away; reading a story removes its tag, and a story
  already seen at another outlet isn't new. `/api/articles` now gives each story's `fetched`. Assets `?v=58`.
- **2026-12-16**: My holdings has an allocation bar under the total: how it splits between Thai gold, crypto and US
  stocks, with a percentage legend. Stocks are orange in the light theme, whose accent is blue like crypto's. Assets
  `?v=59`.
- **2026-12-16**: Fixes from an independent review of the lock. Relocking (fold, or 5 minutes idle) now clears the
  card's amounts and the "For you" boxes at once, before waiting for the server, so nothing stays on screen while a
  phone reconnects or when the network is down. An unreadable `.env` no longer turns the lock off: the last password
  read stays in force. Assets `?v=60`.
- **2026-12-16**: Unlocking My holdings with the eye no longer switches the hide-the-amounts setting off. The
  holdings answers (`/api/holdings`, `/history`, `/unlock`, `/lock`) carry `Cache-Control: no-store`. Assets `?v=61`.
- **2026-12-17**: My holdings' History chart fits its height to the value line, with a little room above and below,
  so a day's rise or fall fills the chart. Before, the scale also stretched to the paid total, and with paid far above
  the value the value line lay flat along the bottom edge. The paid line is drawn only when it is close enough to fit
  in up to twice the value's height; otherwise the legend gives it as "Paid ฿… (above the chart)" or "below". Each day
  has a dot, up to 31 days. Assets `?v=63`.
- **2026-12-17**: My holdings' password box and pass moved from `web/holdings.js` (406 lines, close to the 500-line
  limit) to a new `web/holdings-lock.js`, loaded between holdings.js and summary.js. The code is unchanged. Browsers
  asking for `/favicon.ico` now get the home-screen PNG instead of a 404. Assets `?v=64`.
- **2026-12-27**: News Forum can have a public address, through `tailscale funnel`, behind a sign-in: `SITE_USERNAME=` and
  `SITE_PASSWORD=` (12 characters or more) in `.env`. Until both are filled in, outside visitors are refused. This also
  applies to `tailscale serve`; the PC itself needs no sign-in. 5 wrong tries mean a 5 minute wait for that visitor.
  Log out is in the sidebar and under Summary. `news/sitelogin.py`, `web/login.html`.
  Assets `?v=65`.
- **2026-12-27**: The sign-in page has an animated 3D scene in the app's colours (a crystal over podium steps, coins,
  clouds) on the left and a glass sign-in card on the right; on a phone the scene is above the card. Behind them is a sky
  instead of the app's diagonal grid, which looked busy there: night to purple in dark, blue to peach in light. The scene
  doesn't follow the mouse, at the user's request, and stands still with "reduce motion" on. `web/login/scene.js`, drawn
  with a trimmed copy of three.js. New README picture.
- **2026-12-30**: Fix: after a holding was saved or removed, the History chart kept the old value and paid total for up
  to 30 minutes. An edit now takes the day's reading at once (`HoldingsHistory.changed`).
- **2026-12-30**: Can run on a host, so it works with the PC off: a `Dockerfile`, `NEWS_PUBLIC_HOST` (everyone signs in)
  and `NEWS_DATA_DIR`. Coin prices now come from `data-api.binance.vision`, Binance's address for public market data.
- **2026-12-30**: Can run on Vercel, free and with the PC off (`app.py`, `vercel.json`, `news/hosted.py`): the data goes to
  Turso, an online database (`news/turso.py`, `scripts/copy_to_turso.py`), the sign-in is a signed cookie, and the
  holdings history is saved when the card is opened. No Telegram messages or natural voice there. `requirements.txt` is
  now only what the app needs; on a PC install `requirements-pc.txt`.
- **2026-12-30**: Live on Vercel. README, developer guide (set-up steps, updating, a table of what can go wrong), diagrams
  and the other docs now cover it.
