# Sliding price bar

Date: 2026-12-11 · Status: draft for approval · Builds on `2026-12-11-terminal-redesign-design.md`

## Why

The owner wants the data strip at the top of every page to slide sideways like a stock ticker, showing
every crypto and stock price the app has, not just the five figures.

## Decisions the owner made

- **Our own sliding bar**, not TradingView's Ticker Tape box. It matches the redesign, keeps the five
  figures and opens our own pages. Prices come from the server.
- Built on a new branch and merged when it's ready.

## Approaches considered

| | What | Verdict |
|---|---|---|
| **A. Own endpoint + own bar** | The server fetches Binance and Yahoo (the same sources the Telegram message uses) and the page draws the bar | **Chosen**: matching look, five figures kept, clicks open our pages |
| B. TradingView Ticker Tape widget | Paste TradingView's ready-made scrolling box | Rejected: its own look, can't hold the five figures, clicks go to TradingView |

## The design

**What slides, in order** (my calls, which the owner can correct):

1. The five figures as they are now: Gold bar TH · USD/THB · Fear & Greed · BTC ETF flow · Next Fed.
2. A small `CRYPTO` label, then the 14 coins on the Crypto Prices page, in that page's order:
   `BTC 46,811.05 −0.23%`.
3. A small `STOCKS` label, then gold and the 15 stocks on the Stock Prices page: `Gold 3,652.40 +0.4%`,
   `AAPL 231.50 +1.2%`.

The change is in green or red. Each price opens its page (Crypto Prices or Stock Prices), and each of the
five figures still opens its own page.

**Data: `GET /api/quotes`** (new `news/quotes.py`):

- Crypto: one Binance request for all 14 pairs (`/api/v3/ticker/24hr?symbols=[...]`). The price and the
  24-hour change are the same Binance/USDT data the Crypto Prices page shows.
- Stocks: Yahoo's chart API, the same call `telegram.py` makes, for the 15 stocks plus gold (`GC=F`, gold
  futures). Requests run in parallel, up to 8 at once. The change is since the previous close, like the
  Stock Prices page. Outside US hours that is the last session's change.
- The answer is reused for 60 seconds. After a failure, the server waits 30 seconds before asking again,
  and the last good prices are kept.
- A symbol that fails is left out of the bar; the others still show. If everything fails, the bar shows
  only the five figures.
- One list of symbols lives in `quotes.py`, mapped from the TradingView names in `web/prices.js`. A test
  checks the two lists match, so a coin added to the page can't be forgotten in the bar.
- `telegram.py` is unchanged, apart from sharing its Yahoo/number helpers if that's tidy (the builder
  decides).

**Motion:**

- The content slides right to left at about 40 px per second in a seamless loop, using a CSS transform
  over two copies of the content. It's smooth and uses little power.
- It pauses while the mouse is over it, while it has keyboard focus, and while a finger is on it (phone).
- If the system asks for reduced motion, it doesn't slide. It becomes the sideways-scrollable strip it is
  today.
- The page asks for new prices every 60 seconds while visible. The figures update in place, so the slide
  doesn't jump back to the start and keyboard focus isn't lost (this also fixes the deferred
  "focus lost on redraw" minor).
- The controls on the right (Updated, health, Refresh, theme) stay fixed. Only the figures slide.
- Phone: the same, with the short labels (Gold, THB, F&G, ETF, Fed) and the coin/stock tickers.

**Number format:** at least 1,000 shows 2 decimals with commas (46,811.05); 1 to 1,000 shows 2 decimals;
under 1 shows 4 significant digits (0.06120). Percentages show 2 decimals with a sign.

## Not in scope

- No change to the five figures' rules, the Telegram message, or the TradingView price pages.
- No real-time streaming. A 60-second refresh is enough for a glance bar.

## Testing

- `tests/test_quotes.py` uses a fake HTTP client: Binance batch parsing, Yahoo parsing, one failing symbol
  left out, the 60-second reuse and 30-second retry, and the endpoint's shape.
- A parity test: every symbol in `PRICE_PAGES.prices` and `.stocks` in `web/prices.js` is in `quotes.py`.
- `tests/js/`: price formatting and building the slide items (labels, order, colours, failed symbols left
  out).
- Browser: sliding on desktop and phone in both themes, pause on hover, reduced motion is static, clicks
  open the right pages, and nothing pushes the page wider than the screen.
