# News Forum

**25 international news feeds and a set of market pages in one quiet, newspaper-style page on your own PC.**

<p>
  <img src="https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white" alt="Python 3.13">
  <img src="https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white" alt="FastAPI">
  <img src="https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white" alt="SQLite">
  <img src="https://img.shields.io/badge/JavaScript-vanilla-F7DF1E?logo=javascript&logoColor=black" alt="Vanilla JavaScript">
  <img src="https://img.shields.io/badge/RSS-25%20feeds-FFA500?logo=rss&logoColor=white" alt="RSS: 25 feeds">
  <img src="https://img.shields.io/badge/tests-passing-2EA44F?logo=pytest&logoColor=white" alt="tests: passing">
  <img src="https://img.shields.io/badge/runs-localhost%20only-555555" alt="runs on localhost only">
</p>

It collects world, business, crypto and investing, Asia and AI news from public RSS feeds, and adds live
market pages. It runs only on `127.0.0.1`, keeps what you have read and saved in a local SQLite file, and
needs no account or paid service.

<p align="center">
  <img src="Pic/today.png" alt="The Today page in the dark theme: sidebar of pages with Following, the data strip along the top, stories with New tags and a count of new stories in the header, a Bitcoin story with its price chip and a For you box, and a Markets at a glance column" width="900">
</p>

## What it does

- Every source goes into one list, with one sidebar item per section. A story carried by two feeds shows once.
- A bar along the top of every page slides through Thai gold, USD/THB, Fear & Greed, the BTC ETF flow and the next
  Fed meeting (each dated when the figure isn't today's), then every coin and stock on the price pages. Prices come
  from Binance and Yahoo and refresh each minute. The bar pauses under the mouse or a finger, and clicking an item
  opens its page.
- The page is dark by default, near-black with purple and mint (#01010D, #6331FB, #88F9CD). The sun / moon button
  switches to a light theme of warm cream with blue and orange (#E9E5D6, #2589D8, #FF783D) and remembers your choice.
  Both have a faint diagonal grid behind the panels.
- The button in front of the logo (or `[`) shrinks the left menu to a strip of icons, leaving more room to read.
- On a screen under 900px wide, such as a phone, the sidebar becomes a tab bar at the bottom (Summary · Markets · News · Saved).
- Read stories fade, each section shows its unread count, and starred stories stay in Saved.
- Stories that arrived since your last visit carry a **New** tag, and the header says how many ("4 new since 09:48").
  Each device remembers its own last visit; stepping away for under 10 minutes doesn't count as leaving.
- It keeps only today's and yesterday's stories, and fetches again every 2 hours while open.
- A headline about Bitcoin, Nvidia, gold, oil or the Fed carries a chip with today's move. Click the chip for the day chart.
- When several outlets report the same event, it gets one card that says "3 sources" and links to the others.
- **My holdings.** Enter what you own (coins, US stocks, Thai gold bar) and Summary shows its value in baht and today's gain or loss,
  updated every minute. Add what you paid in baht to see your gain or loss since you bought. The eye next to the
  total hides the amounts. News cards whose headline names something you hold get a "For you" box. The amounts stay
  in the database on your PC. A coloured bar under the total shows how it splits between crypto, Thai gold and US
  stocks (for example Crypto 65% · Thai gold 24% · US stocks 11%). A History chart under it shows how the value moved,
  one point a day, next to
  what you had paid, so buying more shows as a jump in both lines. Put `HOLDINGS_PASSWORD=` in `.env` and the card stays locked until you type that
  password; it locks again when you fold it, reload, or leave the page alone for 5 minutes.
- **Listen.** The ▶ button on a card (or `l`) reads out the outlet, the headline and the key sentences. The voice is Piper, an
  open-source voice that runs on your PC, so listening is private and free and works without internet. Without the
  voice file, it uses the browser's own voice.
- **Following.** Follow words like "Nvidia" or "Thailand" and they are highlighted on every card, while the Following section
  collects their stories.
- You can search headlines, pick one source, or show only today's or yesterday's stories.
- **Reader pop-up.** Click a card to read the whole story in a pop-up without ads or banners. Its 1 to 3 key sentences are highlighted;
  your PC picks them itself, without AI.
- If a feed breaks, the rest of the page still works. The top right says "25 sources OK", or lists which feeds are
  down and why.
- On the keyboard, `←` `→` change section, `j` `k` move between stories, `Enter` opens one, `s` saves, `l` listens,
  `/` searches and `?` shows every key.

| Section | Sources |
|---|---|
| **Today** | Everything from the last 24 hours, newest first |
| **World** | BBC World · Al Jazeera · DW · The Guardian · NPR · France 24 |
| **Business** | BBC Business · CNBC · Guardian Business |
| **Crypto & Investing** | CoinDesk · Cointelegraph · Decrypt · CNBC Markets · CNBC Investing · Guardian Money |
| **Asia** | CNA · Nikkei Asia · Bangkok Post · The Diplomat · BBC Asia |
| **AI** | The Verge AI · The Decoder · MIT Tech Review AI · Guardian AI · Wired AI |
| **Saved** | Stories you starred |
| **Following** | Stories that mention the topics you follow |

## Market pages (sidebar on a computer, Markets tab on a phone)

| Page | What it shows | Data from |
|---|---|---|
| **Summary** | What you own in baht (My holdings), today's figures from Gold TH Price (and how it compares with world gold), the US Dollar Index, Fear & Greed, FedWatch and BTC ETF, and the newest crypto and AI headlines, on one page | those pages' sources, the news feeds, and the amounts you enter |
| **BTC ETF** | US spot Bitcoin ETFs: flows, net assets and prices, with a daily net-inflow chart | SoSoValue (free key) |
| **FedWatch** | Countdown to the next Fed rate decision and the market's odds for each outcome | Fed, NY Fed, CBOT futures |
| **Crypto Prices** | 14 coins, plus the Crypto Fear & Greed Index and its history | TradingView, alternative.me |
| **Stock Prices** | Gold (XAU/USD), crude oil (WTI), Nasdaq 100, S&P 500 and 15 US tech stocks | TradingView |
| **Gold TH Price** | Thai gold bar and ornament prices and every announcement today | ทองคำราคา.com |
| **Currency to THB** | USD, JPY, EUR and GBP to Thai baht, with a US Dollar Index (DXY) chart | TradingView |
| **Economic Calendar** | Upcoming economic events and data releases: actual, forecast and previous figures | TradingView |

Click any TradingView price row for its day chart. More in [MARKET-PAGES.md](docs/MARKET-PAGES.md).

## Screenshots

| | |
|---|---|
| <img src="Pic/reader.png" alt="Reader pop-up with the key sentence highlighted" width="440"><br><sub><b>Reader pop-up</b> with a highlighted key sentence</sub> | <img src="Pic/btc-etf.png" alt="BTC ETF page: totals, daily net inflow chart and fund table" width="440"><br><sub><b>BTC ETF</b></sub> |
| <img src="Pic/fedwatch.png" alt="FedWatch page: countdown to the next FOMC decision and rate odds" width="440"><br><sub><b>FedWatch</b></sub> | <img src="Pic/crypto-prices.png" alt="Crypto Prices: live price table for 14 coins" width="440"><br><sub><b>Crypto Prices</b></sub> |
| <img src="Pic/fear-greed.png" alt="Crypto Fear and Greed Index with its 90-day chart" width="440"><br><sub><b>Fear &amp; Greed Index</b> (on Crypto Prices)</sub> | <img src="Pic/stock-prices.png" alt="Stock Prices: gold, crude oil, Nasdaq 100, S&amp;P 500 and US tech stocks" width="440"><br><sub><b>Stock Prices</b></sub> |
| <img src="Pic/gold-th-price.png" alt="Gold TH Price: Thai gold price cards and today's announcements" width="440"><br><sub><b>Gold TH Price</b></sub> | <img src="Pic/currency-to-thb.png" alt="Currency to THB: four rates and a US Dollar Index (DXY) chart" width="440"><br><sub><b>Currency to THB</b></sub> |
| <img src="Pic/economic-calendar.png" alt="Economic Calendar: upcoming economic events with actual, forecast and previous figures" width="440"><br><sub><b>Economic Calendar</b></sub> | <img src="Pic/summary.png" alt="Summary page: My holdings in baht with made-up amounts, the eye and the minimise arrow, the gain since bought, the allocation bar (Crypto 65%, Thai gold 24%, US stocks 11%), a History chart of a month of made-up values with the paid line, the holdings table, then the Thai gold cards" width="440"><br><sub><b>Summary</b></sub> |
| <img src="Pic/following.png" alt="Following: the topics Bitcoin, Nvidia and G20 highlighted in the stories, a G20 story carried by 3 sources, and an Nvidia price chip" width="440"><br><sub><b>Following</b> with price chips and a story from 3 sources</sub> | |

## Running it

```bat
py -3.13 -m pip install -r requirements.txt
py -3.13 -m piper.download_voices --download-dir data/voices en_US-lessac-medium
"Start News Forum.bat"
```

The second line downloads Listen's natural voice (about 60 MB, once); skip it and Listen uses the browser's voice.

This opens <http://127.0.0.1:8770>. To start it at Windows login without a window, and for the
optional settings in `.env` (the BTC ETF key, Telegram price messages), see the
[developer guide](docs/DEVELOPER-GUIDE.md#1-setup). To add or remove a news source, edit
[`feeds.json`](feeds.json) and restart.

> It needs internet for the feeds and market data. There is no login because it listens only on `127.0.0.1`,
> so other devices can't reach it unless you add your own phone or PC through Tailscale (below).

## Running on your phone

Open it on your phone, from anywhere, through [Tailscale](https://tailscale.com) (free Personal plan).
It stays private: only devices signed in to your own Tailscale account can reach it.

1. Install Tailscale on the PC and the phone, and sign in to both with the same account.
2. On the PC, run `tailscale serve --bg 8770`. The first time, open the link it prints to enable
   Serve, then run it again. It prints the address, `https://<pc>.<tailnet>.ts.net`.
3. On the phone, with Tailscale switched on, open that address.

The PC must be on, with News Forum running. Details are in the
[developer guide](docs/DEVELOPER-GUIDE.md#open-it-on-your-phone-tailscale).

## Documentation

- [Developer guide](docs/DEVELOPER-GUIDE.md): setup, how it works, settings, API, tests, file tree
- [Market pages](docs/MARKET-PAGES.md): how each market page gets and shows its data
- [Diagram Flow](docs/Diagram%20Flow.md): pictures of how the parts connect
- [Running on a home PC](docs/Running-On-Home.md): setting it up on another computer
- [Running on your phone](docs/DEVELOPER-GUIDE.md#open-it-on-your-phone-tailscale): opening it from your phone through Tailscale
- [Changelog](docs/CHANGELOG.md): what changed, and when
