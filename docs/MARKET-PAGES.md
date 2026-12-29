# News Forum — Market Pages

> The eight market pages in the sidebar (on a phone, under the **Markets** tab): Summary, BTC ETF, FedWatch, Crypto Prices (with
> the Fear & Greed panel), Stock Prices, Gold TH Price, Currency to THB and Economic Calendar. Everything else (setup, the news side, settings, the API,
> tests) is in the [developer guide](DEVELOPER-GUIDE.md); past changes are in the
> [changelog](CHANGELOG.md).

All eight are entries in `PRICE_PAGES` (`web/prices.js`) and use `view` values the API doesn't have, so
they hide the story list and toolbar. A page with its own `section` and `mount` (Summary, BTC ETF, FedWatch, Gold TH Price, Economic Calendar) draws
itself; the others embed TradingView's widget in `#prices`.

---

## 1. Where the pages are listed

- **Sidebar** (`#side-nav` in `index.html`, 900px wide and up). The eight pages are grouped: Overview
  (Summary), Crypto (Crypto Prices, BTC ETF), Markets (Stock Prices, Gold TH Price, Currency to THB) and
  Macro (FedWatch, Economic Calendar), above the seven news sections. Each is a `<button data-view title>`
  whose `.nav-label` is the page's name; `selectTab` sets `aria-current="page"` on the open one and copies
  its name into the page header (`#page-title`). Each page's loader writes a freshness line into
  `#page-sub` with `setPageSub(view, text)`, which ignores an answer for a page that is no longer open.
- **Shrinking the sidebar.** The button in front of the logo (`#side-toggle`, or the `[` key) shrinks it to a
  60px strip of icons (`.app.side-collapsed`); every item has an icon (`.nav-ic`) and a `title` naming it.
  The choice is kept in `localStorage` (`sideHidden`).
- **Back arrow and history.** `selectTab` adds a history entry per page (`#view`); `#page-back` (shown once
  there is somewhere to go back to), the browser's Back and a swipe go back. The logo opens Today.
- **Phone** (under 900px). The sidebar is hidden; the tab bar (`#tabbar`) has Summary · Markets · News ·
  Saved. **Markets** reopens the last market page used (`localStorage` `lastMarket`, BTC ETF the first
  time), and a sideways chip row (`#market-chips`) lists all eight.
- **Data strip** (`#strip`, every page). `strip.js` fetches `/api/goldth`, `/api/feargreed`, `/api/etf` and
  `/api/fedwatch` every 5 minutes while the app is visible and shows Gold bar TH, USD/THB, Fear & Greed,
  BTC ETF flow and Next Fed (the decision's Bangkok date: 19:00 UTC on the 27th shows as 28 Jan, as on
  FedWatch); the text and the date rules (a figure that isn't today's shows its date) are in
  `strip-data.js`, tested by `tests/js/strip-data.test.js`. *Markets at a glance* beside the news shows the
  same five plus **Oil (USOIL)** below Gold bar TH (opens Stock Prices) and **DXY** below USD/THB (opens Currency
  to THB), both from `/api/quotes` (`glanceItems`). DXY is Yahoo `DX-Y.NYB`, the ICE US Dollar Index; it is on no
  page and not in the sliding bar. `marketAnswer(url)` keeps one answer per URL
  for 5 minutes, and Summary reads through it, so the two never fetch the same thing twice.
- **Sliding prices** (same bar). After the five figures come `CRYPTO` and the 14 coins, then `STOCKS`, gold, oil, the
  Nasdaq 100 and S&P 500 and the 15 stocks, from `GET /api/quotes` (`news/quotes.py`): one Binance request for the coins (`ticker/tradingDay`,
  change since 00:00 UTC like the Crypto Prices page; if Binance refuses the batch because one pair is unknown
  or delisted, one request per coin, so only that coin drops out), Yahoo's chart API for the rest (8 at once; oil `CL=F` and the indices `NQ=F` / `ES=F` are futures, so they can differ a little from the page's
  price; gold is Binance's PAXG token, which follows spot gold, with its change counted from 22:00 UTC, 5 pm New
  York, like the page; Yahoo's `GC=F` futures only if Binance fails), reused 60 s, kept through a failure. A symbol that fails is left out; if all fail, only the five
  figures show, standing still. `quotes.py` mirrors the symbols in `PRICE_PAGES`, and
  `tests/test_quotes.py` fails if they drift apart. The bar is two copies of the content in `.strip-track`,
  slid by half its width at about 40 px/s (`--ticker-duration`); it pauses on hover, keyboard focus and
  touch, and with *reduce motion* it stands still and scrolls by hand. New prices refill the items in
  place, so the slide never jumps back.
- `←`/`→` and the number keys cycle the seven news sections only (`NEWS_VIEWS` in `app.js`).

## 2. Crypto Prices, Stock Prices and Currency to THB

- **Crypto Prices** and **Stock Prices** (`view = "prices"` / `"stocks"`, page-only; the API has no such
  views). Each is an item in the sidebar and the phone's market chips (§1). Both hide the list and toolbar and embed TradingView's free
  *Market Quotes* widget (`s3.tradingview.com/external-embedding/embed-widget-market-quotes.js`), which
  renders an iframe that updates itself. TradingView has no public price API, so the widget is the
  supported way. Each page is an entry in `PRICE_PAGES` in `prices.js`: its group name, note text
  and `symbols` as `EXCHANGE:TICKER` names (crypto: Binance USDT pairs; stocks: `NASDAQ:`/`NYSE:`, with spot
  gold `OANDA:XAUUSD` first, crude oil `TVC:USOIL` (WTI) second, then the Nasdaq 100 `FOREXCOM:NSXUSD` and S&P 500
  `FOREXCOM:SPXUSD`, then Anthropic `NASDAQ:ANT`, listed 2026-11-19). The official `NASDAQ:NDX`, `SP:SPX`, `CBOE:SPX`,
  `TVC:NDX` and `TVC:SPX` show no data in the free widget (checked 2026-12-11); FOREX.com's near-24-hour prices do).
- **Currency to THB** (`view = "currency"`) is the same kind of
  page with four rows: `FX_IDC:USDTHB`, `JPYTHB`, `EURTHB` and `GBPTHB` (TradingView's default feed for
  these pairs, the interbank rate; `OANDA:USDTHB` also exists). The yen is per 1 yen (about 0.2 baht);
  Thai banks quote per 100, which the page's note says. The entry also has `chart: "CAPITALCOM:DXY"` (Capital.com's
  US Dollar Index; `TVC:DXY` and `ICEUS:DX1!` say "This symbol isn't available here" in the free widget, checked 2026-12-15), so
  `mountPrices` puts the US Dollar Index (DXY) *Advanced Chart*
  (daily candles, built by `chartWidget()`, the same function the day-chart pop-up uses) in `#prices-chart`
  under the table. Other pages hide and empty `#prices-chart`. The FX change is since the previous daily
  close (the widget shows a *Prev* column).
  Check a new symbol on tradingview.com first: `BINANCE:TONUSDT` showed "No data". Stock prices are
  delayed in the free widget (a small **D** after the price). The widget is rebuilt when the page or the
  theme changes, because its colours are fixed at creation. Opening a price page still refreshes the
  tab counts.
- **Day chart pop-up.** The quotes table is a cross-origin iframe, so the page can't see clicks inside
  it (they would open a TradingView tab; the widget's `largeChartUrl` option only changes which page
  that new tab shows). `rowButtons()` lays one transparent `<button class="quote-row">` over each row
  instead, at the offsets in `QUOTE_ROW` (`top: 52`, `height: 35.8` px, measured on 2026-11-20 and the
  same at 390 px and 1280 px widths). A click calls `openChart()`, which fills `#chart-dialog` with
  TradingView's *Advanced Chart* widget (`embed-widget-advanced-chart.js`, `interval: "D"`, candles,
  current theme, symbol change off). Closing the dialog (✕, Esc, backdrop) empties it, which stops the
  chart. The buttons are focusable, so Tab + Enter works too.

## 3. Crypto Fear & Greed Index

- **Crypto Fear & Greed Index** (`#fng`, in the `#prices` section under the note) shows on Crypto Prices
  only: `mountPrices` unhides it and calls `mountFearGreed()` (`feargreed.js`). It reads
  `GET /api/feargreed` (reused for an hour in the page): today's value and label, a 0-100 scale in the
  five bands alternative.me uses (0-25 Extreme Fear, 26-46 Fear, 47-54 Neutral, 55-75 Greed, 76-100
  Extreme Greed), yesterday / last week / last month, and an SVG line chart with the bands behind it, a
  crosshair and a tooltip. The range (30D, 90D, 1Y, All) is kept in `localStorage` (`fngRange`), and the
  chart redraws when its box resizes. Fear is `--accent` (red), greed is `--greed-strong`, a teal-leaning
  green (`#008c70` light, `#10a896` dark): the site's `--business` green sat too close to the red for
  deuteranopes (OKLab Delta E 6.7 against a target of 8), the new ones measure 11.6 and 9.7. Every colour
  also has its label beside it.

## 4. FedWatch

- **FedWatch** (`data-view="fedwatch"` in the sidebar) is also a `PRICE_PAGES` entry, but with its own
  `section` (`#fedwatch`) and a `mount` function (`mountFedWatch` in `fedwatch.js`) instead of a
  TradingView table. It reads `GET /api/fedwatch` (reused for 5 minutes in the page), shows the next
  decision in ET and in the PC's time, a days/hours/min/sec countdown that ticks only while the page is
  on screen, the odds as one bar per outcome (one colour, every bar labelled, hover text), and the later
  meetings. When the countdown reaches zero it fetches again, which moves it on to the next meeting.

### How the odds are worked out (`news/fedwatch.py`)

CME's FedWatch page sends `frame-ancestors` with a list of partner sites, and the QuikStrike tool inside
it refuses requests without a CME referrer, so neither can be embedded. The odds use CME's published
method instead:

1. **Meetings** come from the Fed's calendar page (`parse_calendar`): the last day of each meeting, 2:00
   pm ET (`zoneinfo`, so summer time is right; Windows needs the `tzdata` package). Notation votes are
   skipped; "Apr/May 30-1" ends in May; a `*` means new projections.
2. **Today's target range** and effective rate (EFFR) come from the New York Fed's API.
3. **Futures**: `ZQ` + month code + year (`ZQZ26` = December 2026), from Yahoo's chart API as
   `ZQZ26.CBT`. Each settles on 100 minus the month's average EFFR.
4. **Rates around the meeting** (`meeting_rates`): with `N` days in the month and the decision on day
   `d`, the old rate holds `d` days and the new one `N - d`. If the month before has no meeting, its
   contract gives the start rate and the meeting month gives the end rate; else, if the month after has
   no meeting, it gives the end rate; else today's EFFR is the start. A decision on the month's last day
   takes its end rate from the next month. The month before is used only until it ends: a contract stops
   trading with its month and Yahoo then answers 404 (`ZQX26` on 9 Dec 2026), so from the 1st of the
   meeting month on the rule skips straight to the month after, or today's EFFR.
5. **Odds** (`outcome_odds`): the move in 25 bp steps is split between the two nearest whole steps
   (-0.78 steps = 78 % a 25 bp cut, 22 % no change), labelled as target ranges from today's.

Answers are cached in memory: the calendar for 24 h, the rate for 3 h, quotes for 10 minutes. If a
source fails, its last good answer is used; with none, the page names the missing part and shows the
rest. On 23 Nov 2026 it gave 9 Dec: 90 % a 25 bp hike to 4.00-4.25 % (ZQX26 96.12, ZQZ26 95.96), and
the curve agreed (Jan 4.135 %, Feb 4.27 %). CME's own page couldn't be fetched to compare.

## 5. BTC ETF

- **BTC ETF** (`data-view="etf"`, under Crypto in the sidebar) is a `PRICE_PAGES` entry with its own `section` (`#etf`) and
  `mount` (`mountEtf` in `etf.js`), like FedWatch; `selectTab` shows the section of whichever such page is
  open and hides the rest. It reads `GET /api/etf` (reused for 10 minutes in the page; at once again if
  the last try had no key or failed): four cards with the day's totals and a table of the funds, largest
  first. Ratios from the server (fee, premium / discount) are shown as percents. Inflows are coloured
  (`--greed-strong` in, `--accent` out) and always carry a + or − sign, so colour is never the only cue.
  A fund with no figures this time is listed with dashes and named in the note above. A column with no
  figures for any fund is hidden (SoSoValue sent no premium / discount at all on 23 Nov 2026, so that
  column is off until it does: class `no-prem` on the table). SoSoValue publishes the funds' figures for a day before
  the all-fund total (on Tue 15 Dec 2026 the funds had Mon 14 Dec while the total still ended on Fri 11 Dec). When the
  funds' newest day is after the totals' (`etfTotalsBehind()`, tested in `tests/js/etf.test.js`), a note under the
  four cards (`#etf-lag`) says that day's total isn't out yet and the figures are the older day's. With no key, the
  `#etf-setup` card gives the steps, with the `.env` file's full path.
- **Daily net inflow chart** (`#etf-flows-card`, between the totals and the table): one bar per trading
  day for all the funds together, from the `history` that `/api/etf` already carries (SoSoValue's
  daily totals: about the last 20 trading days, as its API keeps one month), so it costs no extra
  request. Bars grow from a zero line: up and `--greed-strong` for money in, down and `--accent` for
  money out (the pair checked for colour-blind separation for the Fear & Greed chart), 2 px apart, with
  4 px rounded ends away from the line. The y axis gets round steps (`niceStep`: 1, 2, 2.5 or 5 × a power
  of ten). Hovering a day (a full-height invisible target per bar) outlines its bar and shows the date
  and the signed amount; the note above gives the period's total, and the chart's `aria-label` names
  the biggest inflow and outflow. It redraws when its box resizes. Drawing uses `svg()` from
  `feargreed.js` and the F&G chart's grid, axis and tooltip classes.

## 6. Gold TH Price

- **Gold TH Price** (`data-view="goldth"`, under Markets in the sidebar) is a `PRICE_PAGES` entry with its own
  `section` (`#goldth`) and `mount` (`mountGoldTh` in `goldth.js`), like BTC ETF, whose cards
  (`.etf-stat`) and table (`.etf-table`) it reuses. It reads `GET /api/goldth` (reused for 5 minutes in
  the page, and re-checked every minute while the page is open, so a new announcement shows within about
  5 minutes): four cards (bar and ornament, sell and buy back), today's change and the change since the
  last announcement, and a table of today's announcements, newest first. Up is `--greed-strong` with +,
  down `--accent` with −. Times are shown in Bangkok time whatever the PC's zone.
- **Where the prices come from (`news/goldth.py`).** ทองคำราคา.com (`xn--42cah7d0cxcvbbb9x.com`) has no
  API, so `parse` reads its home page with the standard library's `HTMLParser`: the table inside
  `div.divgta` is the latest announcement (bar and ornament buy / sell, today's change, the change since
  the last one, the Thai date, time and round number), and `table.pdtable` lists today's rounds (time,
  round, bar buy / sell, ornament tax base / sell, gold spot in USD/oz, baht per dollar, change). Changes
  in the table carry no minus sign; the arrow image (`img-down`) gives the direction. Years are Buddhist
  era (2569 = 2026). The table is updated a little after the box, so when the box has a newer round it is
  put on top, with no spot price or baht rate (shown as dashes). Prices are baht per baht-weight
  (15.244 g) of 96.5 % gold.

## 7. Economic Calendar

- **Economic Calendar** (`view = "calendar"`, last in the sidebar's Macro group) is a `PRICE_PAGES`
  entry with its own `section` (`#calendar`) and `mount` (`mountCalendar` in `prices.js`). It embeds
  TradingView's free *Economic Calendar* widget
  (`s3.tradingview.com/external-embedding/embed-widget-events.js`), the same data as
  [tradingview.com/economic-calendar](https://www.tradingview.com/economic-calendar/), in `#calendar-widget`
  (`.calendar-box`, `min(760px, 80vh)` high; the widget scrolls inside it). No server call and no key.
- The widget is built with every importance level (`importanceFilter: "-1,0,1"`) and the countries in
  `CALENDAR_COUNTRIES` (US, euro area, UK, Germany, France, Italy, Japan, China, Korea, India, Indonesia,
  Thailand, Australia, Canada, Brazil, Mexico, South Africa, Turkey, Saudi Arabia, Russia, Argentina). The
  viewer can narrow both with the widget's own flag and bars buttons. It opens at the current time (a line
  under the last event out), shows times in the PC's time zone, and counts down to the next release. Its three number columns
  (actual, forecast, previous) have no headings, and the widget is a cross-origin frame, so `calendarHeads()`
  lays "Actual / Forecast / Previous" labels (`.calendar-heads`) over the empty right side of its 38px top bar.
  `css/pages.css` lines them up with the columns as measured from the widget (they end 1/3 + 4px, 1/6 + 4px and 8px
  from its right edge at every width) and hides them when the box is narrower than 700px, where the widget
  switches to a stacked layout that labels each value itself ("Actual", "Forecast", "Prior").
- Like the price widgets it is rebuilt only when the theme changes (`calendarShown`).

## 8. Summary

- **My holdings** (`holdings.js`, the first card, full width): what you own, valued in baht every minute. The
  amounts are the server's (`holdings` table; `GET /api/holdings`, `POST /api/holdings` `{asset, amount, paid?}` to set one,
  `POST /api/holdings/remove` `{asset}`); the assets are `news/holdings.py`'s `ASSETS`: Thai gold bar (`THGOLD`, in
  baht-weight), the 14 coins and the 15 US stocks, the same list as `HOLDING_ASSETS` in `holdings.js`
  (`tests/test_holdings.py` checks). `holdingsValue()` prices coins and stocks from `/api/quotes` times the gold
  association's newest baht rate (the top bar's USD/THB), and Thai gold at the bar's buy-back price; today's change is
  the quote's change (since 00:00 UTC for coins, the previous close for stocks) or the bar's `change_today` (0 before
  the day's first announcement). A row without a price shows "–" and is left out of the total. The card draws
  itself in place, so its form keeps what you typed through the minute's refresh. **Since bought:** an optional total
  baht paid per asset (`paid`, NULL when not given; saving a new amount without it keeps the old one). Rows with it
  get a *Since bought* column (value − paid, and % of paid), and the total gets a line adding those rows up, with
  "N of M holdings" when not every row has one. A row without a price right now has no gain and stays out of that line.
  The gain is in baht, so it includes the dollar's move against the baht.
  **Hiding the amounts:** the eye next to *Total value* turns every baht figure and amount on the card into `฿••••`
  and `••`; the percentages stay. It is kept per browser (localStorage `holdings-hidden`) and redraws the card from
  its last answer without fetching.
  **Minimising:** the arrow at the card's top right (`summaryFold` in summary.js, for a card with `foldable`) folds it
  down to the Total value line, hiding the since-bought line, the rows, the note and the form; kept per browser
  (localStorage `sum-fold-holdings`), and the minute's redraw keeps it folded.
  **Allocation bar** (`holdingsSplit` / `splitView` in holdings.js): under the since-bought line, one coloured part
  per group (Thai gold, Crypto, US stocks), as wide as its share of the total, biggest first, with a legend of rounded percentages ("<1%" for a sliver). Rows without a price are left out, as the total
  leaves them out. Percentages only, so the eye leaves it as it is; folded or locked it isn't shown.
  **History** (`news/history.py`, `web/holdings-history.js`): the server saves the card's total once per Bangkok day
  in `holdings_history` (day, value, paid), whether or not the page is open or locked. On Vercel it is saved when the card is
  opened instead (`follow_visits`), so only on days it is. On a PC a thread started by `__main__`
  reads it a minute after start and every 30 minutes after, valuing the holdings as holdings.js does from the same
  cached `/api/quotes` and `/api/goldth` answers, and replaces the day's row, so the last reading stands as the day's
  close. Saving or removing a holding also takes a reading at once (`changed`), so the chart's paid figure matches the
  card. Nothing is saved while any holding has no price (no false dips), or with no holdings. `paid` is the total
  paid, or NULL unless every holding has one. The card draws it under the totals, from the second day: the value line
  and a dashed paid line (a jump in both is buying more; value alone is the market), x by date so days the app was off
  are bridged, the change since the first day, low and high, and the day under the pointer. The height fits the value
  line, with an eighth of its range spare above and below, and a dot on each day up to 31 days. The paid line widens
  that range when it is close, up to twice the value's own height; farther off it isn't drawn and the legend says
  "Paid ฿… (above the chart)" or "below", so a paid total far from today's value can't squash the value line flat.
  The eye masks its baht figures; folded or locked it isn't shown, and `GET /api/holdings/history` answers
  `{"days": [], "locked": true}`.
  **The lock** (`news/holdlock.py`): with `HOLDINGS_PASSWORD=` in `.env` (or the environment), `GET /api/holdings`
  answers `{"holdings": [], "locked": true}` and saving or removing is refused, so a new tab on `/api/holdings` shows
  nothing either. The card draws folded with *🔒 Locked* and an Unlock button; Unlock, the arrow and the eye open a
  small password box. The right password gives the page a pass, kept only in memory and sent as `X-Holdings-Pass`.
  It locks again when the card is folded, on a reload, and after 5 minutes with no tap, key or scroll (the page
  checks every 15 s and when it comes back into view); the server also drops a pass unused for 5 minutes. After
  5 wrong passwords every try, the right one too, is refused for 60 s. The "For you" boxes show only while unlocked.
  Relocking clears the card and the "For you" boxes at once, before any request, so nothing stays on screen while a
  phone reconnects or when the network is down. No password in `.env`: no lock. If `.env` can't be read for a moment
  (an editor saving it, a rename), the lock keeps the password it last read: it fails closed. A `.env` that is missing
  when the app starts means no lock. On a locked card the eye only unlocks: the hide-the-amounts setting stays as it
  was. Every `/api/holdings...` answer carries `Cache-Control: no-store`, so no browser or proxy keeps a copy.
- **Summary** (`view = "summary"`, first in the sidebar) is a `PRICE_PAGES` entry with
  its own `section` (`#summary`, class `sum-page`) and `mount` (`mountSummary` in `summary.js`). It puts the
  day's figures from the market pages on one screen, one card each, and the newest crypto and AI headlines. It reads the
  same endpoints they do, so it needs no server code: **Thai gold** (`/api/goldth`: bar sell price, today's
  change, buy back, ornament sell and how many announcements so far), **Thai gold vs world gold** (below),
  **US Dollar Index (DXY)** (`/api/quotes`' `dxy`, from Yahoo `DX-Y.NYB`: the index, its change since the
  previous close in percent and points, green when the dollar is up; **Open →** goes to Currency to THB), **Crypto Fear & Greed** (`/api/feargreed`: today's reading and label,
  yesterday's and the change), **Fed funds rate** (`/api/fedwatch`: today's target range, the effective
  rate, the most likely outcome at the next meeting and when it is, in the PC's time) and **US spot Bitcoin
  ETFs** (`/api/etf`: the daily net inflow, net assets and value traded), then **Crypto & AI headlines** across
  the full width: two columns, the 4 newest stories of the Crypto & Investing tab (`/api/articles?view=markets`)
  and of the AI tab (`view=tech`), each headed by its unread count. A story opens in the reader pop-up and is
  marked read; a column's heading opens its tab, so this card has no **Open →**.
- **Thai gold vs world gold** works out world gold's price for one baht-weight of bar gold (15.244 g of 96.5%
  gold, so 0.47295 troy ounces of fine gold) from the **association's own** spot price and baht rate in its
  newest round that has both, and takes it from the middle of the association's bar buy and sell. The answer is
  the Thai premium (+) or discount (−) in baht and percent, with the day's lowest and highest. Under 50 baht
  either way counts as in line, because the association moves in 50-baht steps; on 2026-12-14 every round was
  within −฿5 to −฿34. It doesn't use the live PAXG price from `/api/quotes`: PAXG traded about 0.5% (some
  ฿320) below the association's spot that day, which would have shown a premium that wasn't there. The
  maths is `goldVsWorld` in `strip-data.js`, tested in `tests/js/strip-data.test.js`.
- **Only today.** "Today" is the Bangkok date. If the gold site has no announcement for today yet, the card
  says so and names the last one instead of showing old prices as today's. BTC ETF flows settle a day late
  (T+1), so that card shows the newest US trading day and says which. The Fear & Greed reading is
  alternative.me's for the UTC day (it updates at 07:00 Bangkok time).
- Each card fills in as soon as its own answer arrives and shows its own error, so one slow or failing
  source doesn't hold up the others. Each card keeps its own clock: DXY is fetched again every minute
  (the server reuses the price answers for 60 s), the rest every 5 minutes, while the page is open (checked
  once a minute, like Gold TH Price), and a card that failed is fetched again on the next check. **Open →**
  on a card goes to its full page (Fear & Greed goes to Crypto Prices). It reuses the four pages'
  formatters (`fmtBaht`, `fngZone`, `fmtRange`, `fmtUsd` and so on), so it loads after their scripts.
- The section's class is `sum-page`, not `summary`: `.summary` is the story-card summary style, which
  clips to three lines.
- Currency to THB and the Economic Calendar are not on it, by choice: they are TradingView frames, so the
  page can't read their numbers, and the server has no source for them. (The DXY card's figure comes
  from the server's own `/api/quotes`, the one behind the sliding bar, not from the price pages' frames.)

## 9. Caveats

- **BTC ETF figures come from SoSoValue, not CoinGlass.** CoinGlass fills its page from a private API.
  SoSoValue's docs don't state the units of `sponsor_fee` and `prem_dsc`; they are ratios (0.0025 =
  0.25 %): ✅ checked on real data, IBIT's fee 0.0025. Some figures are SoSoValue's own: FBTC's fee comes
  as 0, and `prem_dsc` was empty for every fund. Flows and net assets settle a day late (T+1).
- **A BTC ETF refresh is all or nothing when SoSoValue refuses.** No connection, a refused key or the
  rate limit (`EtfAbort`) stops the refresh at once, without asking for the remaining funds, and so does
  a refresh where more than half the funds came back without figures. Then the last complete table stays
  on the page and the next try waits `RETRY_AFTER`. One fund with a bad answer is listed with dashes.
- **FedWatch odds are worked out here, not taken from CME.** They follow CME's method but use delayed
  Yahoo quotes and today's EFFR, so they can differ a little from CME's page. Yahoo's chart API is
  unofficial and could change; then the page says the futures are missing and still shows the
  countdown. If the Fed redesigns its calendar page, `parse_calendar` finds no meetings and says so.
- **Gold TH Price reads a web page, not an API.** If ทองคำราคา.com changes its layout, `parse` raises
  `GoldThError` ("the page has changed") and the page says so; the last good answer is kept while the
  server runs. `pytest --live` checks the real page (`test_live_site_still_parses`). The figures are the
  site's copy of the association's announcements, so they can trail the association by a few minutes.
- **The price-row buttons assume TradingView's layout.** If TradingView changes the Market Quotes row
  height or header, clicks can land on the wrong row. The chart pop-up's title names the symbol, so this
  shows at once, and `pytest --live` ([developer guide §9](DEVELOPER-GUIDE.md#9-tests)) checks it directly; re-measure and update `QUOTE_ROW` in
  `prices.js`.
- **A TradingView widget that can't load shows a note, not a blank box.** `tvWidget` in `prices.js` swaps in
  `tvFallback` (a short note and an *Open on TradingView* link) when the widget's script fails or hasn't drawn its
  iframe after `TV_WAIT` (20 s); opening the page again retries. A frame that loads but shows TradingView's own
  error (a symbol "not available") is inside their iframe, so the page can't see it and shows it as it is.
  `pytest --live` checks the note with TradingView blocked.
- **The Economic Calendar is TradingView's widget as it is.** Its layout, filters and wording come from
  TradingView and can change without notice; the page only chooses the countries, importance and theme.
