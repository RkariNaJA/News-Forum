# News Forum

**25 international news feeds and a set of market pages in one quiet, newspaper-style page, on your own PC or free on the web.**

<p>
  <img src="https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white" alt="Python 3.13">
  <img src="https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white" alt="FastAPI">
  <img src="https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white" alt="SQLite">
  <img src="https://img.shields.io/badge/JavaScript-vanilla-F7DF1E?logo=javascript&logoColor=black" alt="Vanilla JavaScript">
  <img src="https://img.shields.io/badge/RSS-25%20feeds-FFA500?logo=rss&logoColor=white" alt="RSS: 25 feeds">
  <img src="https://img.shields.io/badge/tests-passing-2EA44F?logo=pytest&logoColor=white" alt="tests: passing">
  <img src="https://img.shields.io/badge/runs-on%20your%20PC-555555" alt="runs on your PC">
  <img src="https://img.shields.io/badge/or%20on-Vercel%20%2B%20Turso-000000?logo=vercel&logoColor=white" alt="or on Vercel with Turso">
</p>

It collects world, business, crypto and investing, Asia and AI news from public RSS feeds, and adds live
market pages. It runs on your PC, keeps what you have read and saved in a local SQLite file, and needs no
paid service. To use it elsewhere, open your PC's copy from any browser behind a sign-in, or put a copy on Vercel for
free, which works with the PC off.

<p align="center">
  <img src="Pic/today.png" alt="The Today page in the dark theme: sidebar of pages with Following, the data strip along the top, stories with New tags and a count of new stories in the header, a Bitcoin story with its price chip and a For you box, and a Markets at a glance column" width="900">
</p>

## What it does

- **One news list.** 25 sources in six sections (table below). The same story from several outlets becomes one card
  ("3 sources"). It keeps today's and yesterday's stories and refreshes every 2 hours.
- **Catch up fast.** Stories that arrived since your last visit carry a **New** tag. Read stories fade, each section
  shows its unread count, and ☆ keeps a story in Saved. Search, or filter by source or day.
- **Following.** Follow words like "Nvidia" or "Thailand": they're highlighted on every card, and the Following section
  collects their stories.
- **Read or listen.** A card opens the whole story in a clean pop-up with its 1 to 3 key sentences highlighted (no AI).
  ▶ reads it aloud in a voice that runs on your PC, so it's private and works offline.
- **Prices next to the news.** A bar along the top slides through Thai gold, USD/THB, Fear & Greed, the BTC ETF flow,
  the next Fed meeting and every coin and stock. A headline about Bitcoin, Nvidia, gold, oil or the Fed shows today's
  move; click it for the day chart.
- **My holdings.** Your coins, US stocks and Thai gold in baht: today's change, the gain since you bought, how it
  splits between them, a daily History chart, and a "For you" box on news about what you hold. It stays on your PC
  (or in your own online database, for a copy on Vercel), and `HOLDINGS_PASSWORD=` in `.env` locks it behind a password.
- **Fits the way you read.** Dark and light themes, a tab bar on a phone, keyboard shortcuts (`?` lists them), and a
  status line that says which feeds are down and why.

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
| <img src="Pic/following.png" alt="Following: the topics Bitcoin, Nvidia and G20 highlighted in the stories, a G20 story carried by 3 sources, and an Nvidia price chip" width="440"><br><sub><b>Following</b> with price chips and a story from 3 sources</sub> | <img src="Pic/sign-in.png" alt="The sign-in page in the dark theme: a 3D crystal over a podium with coins and clouds in a night sky on the left, the username and password card on the right" width="440"><br><sub><b>Sign-in page</b>, for visitors from outside this PC, and for everyone on Vercel</sub> |

## Running it

```bat
py -3.13 -m pip install -r requirements-pc.txt
py -3.13 -m piper.download_voices --download-dir data/voices en_US-lessac-medium
"Start News Forum.bat"
```

The second line downloads Listen's natural voice (about 60 MB, once); skip it and Listen uses the browser's voice.

This opens <http://127.0.0.1:8770>. To start it at Windows login without a window, and for the
optional settings in `.env` (the BTC ETF key, Telegram price messages), see the
[developer guide](docs/DEVELOPER-GUIDE.md#1-setup). To add or remove a news source, edit
[`feeds.json`](feeds.json) and restart.

> It needs internet for the feeds and market data. It listens only on `127.0.0.1`, so this PC needs no login and other
> devices can't reach it unless you turn on Tailscale (below), which asks for one.

## Opening it from other devices

| Way | PC must be on? | Who can reach it | Your data is |
|---|---|---|---|
| [Tailscale, private](#your-own-phone-or-pc-private) | Yes | Only your own devices | On your PC |
| [Tailscale, public address](#any-browser-public-address) | Yes | Anyone, up to the sign-in page | On your PC |
| [Vercel](#with-the-pc-off-vercel-free) | **No** | Anyone, up to the sign-in page | In your online database (Turso) |

### Your own phone or PC (private)

Open it on your phone, from anywhere, through [Tailscale](https://tailscale.com) (free Personal plan).
It stays private: only devices signed in to your own Tailscale account can reach it.

1. Install Tailscale on the PC and the phone, and sign in to both with the same account.
2. On the PC, run `tailscale serve --bg 8770`. The first time, open the link it prints to enable
   Serve, then run it again. It prints the address, `https://<pc>.<tailnet>.ts.net`.
3. On the phone, with Tailscale switched on, open that address.

### Any browser (public address)

Nothing to install on the other device, but anyone can reach the sign-in page, so use a strong password.

1. Install Tailscale on the PC and sign in.
2. Run `tailscale funnel --bg 8770`. The first time, open the link it prints to enable Funnel, then run it again.
   It prints the address, and stays on after a restart.
3. Open that address anywhere. To take it offline: `tailscale funnel --https=443 off`.

### With the PC off (Vercel, free)

The app runs on [Vercel](https://vercel.com) and its data is in [Turso](https://turso.tech), both on their free plans.

1. In Turso, create a database in Tokyo and a read and write token. Put both in `.env` as `TURSO_DATABASE_URL=` and
   `TURSO_AUTH_TOKEN=`.
2. Run `py -3.13 scripts/copy_to_turso.py` to copy this PC's holdings, history and stories there.
3. In Vercel, import this repo, add the settings as environment variables, and set the production branch to `hosting`.

The full steps, and what to do when it doesn't work, are in the
[developer guide](docs/DEVELOPER-GUIDE.md#run-it-on-vercel-free-works-with-the-pc-off).

It has everything except the Telegram price messages and Listen's natural voice (Listen uses the browser's), and the
History chart gets a point only on days you open My holdings. After the copy, the PC and the web copy keep separate data.

### The sign-in (every way)

Put `SITE_USERNAME=` and `SITE_PASSWORD=` (12 characters or more) in `.env`, or in Vercel's environment variables. Until
both are set, every other device is refused. This PC itself needs no sign-in; on Vercel everyone does. The page has an animated 3D scene and follows the theme last picked on that
device. **Log out** is at the bottom of the sidebar, or under Summary on a phone.

With Tailscale, the PC must be on, with News Forum running. Details are in the developer guide:
[your phone](docs/DEVELOPER-GUIDE.md#open-it-on-your-phone-tailscale),
[any browser](docs/DEVELOPER-GUIDE.md#open-it-from-any-browser-public-address).

## Documentation

- [Developer guide](docs/DEVELOPER-GUIDE.md): setup, how it works, settings, API, tests, file tree
- [Market pages](docs/MARKET-PAGES.md): how each market page gets and shows its data
- [Diagram Flow](docs/Diagram%20Flow.md): pictures of how the parts connect
- [Running on a home PC](docs/Running-On-Home.md): setting it up on another computer
- [Running on your phone](docs/DEVELOPER-GUIDE.md#open-it-on-your-phone-tailscale): opening it from your phone through Tailscale
- [Public address](docs/DEVELOPER-GUIDE.md#open-it-from-any-browser-public-address): opening it from any browser, behind a sign-in
- [Vercel](docs/DEVELOPER-GUIDE.md#run-it-on-vercel-free-works-with-the-pc-off): a free copy on the web that works with the PC off
- [Changelog](docs/CHANGELOG.md): what changed, and when
