# News Forum — Developer Guide

> The landing page is [`../README.md`](../README.md). This guide is for whoever runs, edits or
> debugs the app: setup, internals, every setting, the API, the schema and the caveats. The market
> pages (Summary, BTC ETF, FedWatch, Crypto / Stock Prices, Fear & Greed, Gold TH Price, Currency to THB, Economic Calendar) are in
> [`MARKET-PAGES.md`](MARKET-PAGES.md), and the history of changes in [`CHANGELOG.md`](CHANGELOG.md).

---

## 1. Setup

Requirements: Windows with the `py` launcher and Python 3.13, and internet access.

```bat
cd "News Forum"
py -3.13 -m pip install -r requirements-pc.txt  :: exact pinned versions of fastapi, uvicorn, httpx, feedparser, trafilatura, piper-tts, pytest
py -3.13 -m piper.download_voices --download-dir data/voices en_US-lessac-medium   :: Listen's voice, ~60 MB, once
"Start News Forum.bat"                          :: = py -3.13 -m news
```

Listen's natural voice ([`news/voice.py`](../news/voice.py)) is Piper, run on this PC. The voice file stays in
`data/voices/` (git-ignored). To use another voice, download it the same way (for example `en_US-ryan-medium`, a man,
or `en_GB-alba-medium`, British) and put `NEWS_VOICE=en_US-ryan-medium` in `.env`, then restart. Without Piper or the
file, `/api/voice` says not ready and Listen uses the browser's own voice.

`python -m news` ([`news/__main__.py`](../news/__main__.py)) builds the app, opens the browser
after one second and runs uvicorn on `127.0.0.1:8770`. To skip the browser, pass `--no-browser` or
set `NEWS_NO_BROWSER=1`.

If port 8770 is already in use, a launch does not start a second server. With `--no-browser` it just
exits. Without it, it opens the browser on the copy that's already running. Under `pythonw.exe`
there is no console, so output is appended to `data/news-forum.log`. Once that file passes 1 MB it
is renamed to `news-forum.log.old` and a new one starts.

### Start at Windows login

A shortcut named **`News Forum.lnk`** in the Startup folder (`Win+R` → `shell:startup`) starts the
server at login, with no window and no browser tab:

| Shortcut field | Value                                                                         |
| -------------- | ----------------------------------------------------------------------------- |
| Target         | `…\Python313\pythonw.exe`                                                     |
| Arguments      | `-m news --no-browser`                                                        |
| Start in       | the `News Forum` folder (required: Python finds the `news` package from here) |

This copies the existing `Outlook Mail Watcher.lnk`. A Startup shortcut is used rather than a
Task Scheduler job, because scheduled jobs on this machine get sandboxed. Bookmark
<http://127.0.0.1:8770>.

- **Stop it.** Running `Start News Forum.bat` won't stop it. Use this PowerShell command, which
  matches News Forum only (the mail watcher is also a `pythonw.exe`):
  ```powershell
  Get-CimInstance Win32_Process -Filter "Name='pythonw.exe'" | ? CommandLine -like '*-m news*' | % { Stop-Process -Id $_.ProcessId }
  ```
  From Git Bash (for example `!` in Claude Code), wrap it and escape `$_`, or bash replaces it first:
  ```bash
  powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='pythonw.exe'\" | ? CommandLine -like '*-m news*' | % { Stop-Process -Id \$_.ProcessId }"
  ```
- **Start it again by hand** (hidden, no window): double-click `News Forum.lnk` in `shell:startup`.
  `Start News Forum.bat` also works, but runs it in a console window that must stay open.
- **Restart after changing the Python code** (`news/*.py`, e.g. after a `git pull`): stop it as above,
  then start it again (the shortcut, or sign in again). The server reads its Python code only at start, so
  until then a new endpoint answers 404; the page notices and shows a _Restart News Forum_ banner (§7).
  Page files (`web/`) need no restart, only a page reload.
- **Turn off autostart.** Delete `News Forum.lnk` from `shell:startup`.
- **Something looks wrong.** Check `data/news-forum.log`.

- The shortcut is in your Windows Startup folder:
  **C:\Users\chayodom.k\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\Startup\News Forum.lnk**

The database `data/news.db` is created on first start. Deleting it is safe: the next page load
refetches everything (you lose read/saved marks).

### Open it on your phone (Tailscale)

Tailscale (free Personal plan) puts your devices on a private network. `tailscale serve` passes requests
from them to the server, which still listens only on `127.0.0.1`, so nothing is opened to the LAN or the
internet.

1. Install Tailscale on the PC and the phone, and sign in to both with the same account.
2. On the PC, run `tailscale serve --bg 8770`. The first time, it prints a link to enable Serve (and
   HTTPS) for your tailnet: open it, enable, and run the command again. It prints the address,
   `https://<pc>.<tailnet>.ts.net`, and keeps serving across restarts.
3. On the phone, with Tailscale switched on, open that address (Safari: _Share → Add to Home Screen_)
   and sign in with `SITE_USERNAME` and `SITE_PASSWORD` from `.env` (next section).
   The home-screen icon is `web/apple-touch-icon.png` (180 px, the favicon's "N"), linked from the page
   and also served at `/apple-touch-icon.png`, where iOS looks by default, and at `/favicon.ico`, which browsers ask for.

The server answers that name because `ALLOWED_HOSTS` includes `*.ts.net` (§4). Serve passes on the
original `Host`, and the page's `Origin` matches it, so saving and refreshing work too. The PC must be
on and awake. Turn it off with `tailscale serve --https=443 off`. To test the address from Windows
PowerShell 5.1, first run `[Net.ServicePointManager]::SecurityProtocol = 'Tls12'`, or the TLS handshake
fails.

### Open it from any browser (public address)

`tailscale funnel` gives the app an address anyone can open, so visitors must sign in first
([`news/sitelogin.py`](../news/sitelogin.py)).

1. Fill in `SITE_USERNAME=` and `SITE_PASSWORD=` in `.env`: 12 characters or more, and used nowhere else.
   Until both are set, outside visitors get a "Sign-in isn't set up" page. No restart is needed.
2. Run `tailscale funnel --bg 8770`. The first time, it prints a link to enable Funnel: open it, enable, and run
   the command again. It prints the address, `https://<pc>.<tailnet>.ts.net`, and stays on across restarts. A new
   address can take a few minutes to work.
3. Keep News Forum running, best with the Startup shortcut above. Closing the `.bat` window stops it.

| The address shows | Why |
| --- | --- |
| "Sign-in isn't set up" (503) | `SITE_USERNAME` or `SITE_PASSWORD` is empty, or the password is under 12 characters |
| 502 | News Forum isn't running on the PC |
| Nothing at all | The PC is off or asleep, Funnel is off, or the new address isn't in DNS yet |

The sign-in covers every page and API route, and `tailscale serve` too; only this PC's own browser skips it. A
session ends after 7 days unused, on Log out, on a restart, or when the username or password changes. After 5 wrong
tries a visitor waits 5 minutes. The address works only while the PC is on, awake and running News Forum. Turn it off
with `tailscale funnel --https=443 off`.

The password is in `.env` as plain text. Git ignores that file, but a project folder inside OneDrive (or another synced
folder) is copied to that account too, so protect the account with two-step verification.

### Run it on a host (works with the PC off)

The [`Dockerfile`](../Dockerfile) builds News Forum for a host that runs containers all the time and gives them a
persistent disk, such as [Northflank](https://northflank.com). It needs one instance, a volume mounted at `/data` (the
database), and port 8770 public over HTTP. The time zone is Bangkok (`TZ`). Set these as the host's runtime variables,
never in the repo:

| Variable | Value |
| --- | --- |
| `NEWS_PUBLIC_HOST` | The address's host name, without `https://`; several with commas. Without it the server can't be reached |
| `SITE_USERNAME`, `SITE_PASSWORD` | The sign-in, 12 characters or more. On a host every visitor needs it: nobody counts as "this PC" |
| `HOLDINGS_PASSWORD`, `SOSOVALUE_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | As in `.env`, all optional |

Give the Telegram pair to one running copy only, or every price message arrives twice. The holdings and these secrets are
then stored on the host. The two copies don't share data: what you save on one doesn't show on the other.

### Run it on Vercel (free, works with the PC off)

Vercel starts [`app.py`](../app.py) when someone visits and stops it afterwards, and keeps no files or memory. So there
([`news/hosted.py`](../news/hosted.py)):

- **The data is in [Turso](https://turso.tech)**, an online database that speaks SQLite's SQL
  ([`news/turso.py`](../news/turso.py)). `Store` is the same; only what it opens differs.
- **The sign-in is a signed cookie** that lasts 7 days. Every visitor needs it. Changing the username, the password or the
  Turso token ends every session; Log out clears the browser's cookie. Wrong tries and My holdings' passes are in Turso.
- **My holdings' history** is saved when the card is opened (at most every 5 minutes) and on every change, not by a timer:
  a day you don't open it has no point.
- **Left out:** Telegram messages, and Listen's natural voice (Listen uses the browser's).

Set-up:

1. In Turso, create a database in **AWS AP NorthEast (Tokyo)**, next to `hnd1` in [`vercel.json`](../vercel.json). For
   another region change both: each page needs many short trips between the two. Create a token that can read and write.
2. Put `TURSO_DATABASE_URL=` and `TURSO_AUTH_TOKEN=` in `.env` and run `py -3.13 scripts/copy_to_turso.py` to copy this
   PC's data. It only reads the PC's file, compares both sides, and stops if the online one already has your data
   (`--replace` overwrites it). The PC itself keeps using its file, so the two copies go their own ways from then on.
3. In Vercel, import the GitHub repo and add these environment variables, turned on for Production:
   `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `SITE_USERNAME`, `SITE_PASSWORD`, `HOLDINGS_PASSWORD`, and
   `SOSOVALUE_API_KEY` if you have one. With your own domain, also `NEWS_PUBLIC_HOST` (the default is `*.vercel.app`).
   Paste each value by itself, without quotes: in a `.env` pasted whole, a `#` can cut off the rest of the value.
4. Set the production branch to `hosting` (Settings → Environments → Production), since `main` may not have these files.
   The first deploy, if it built `main`, fails; that does no harm.
5. Open the address under Domains on the project's Overview page. Don't guess it: `news-forum.vercel.app` is someone
   else's site, with a login page of its own.

**Updating it.** A push to `hosting` builds and publishes it in about a minute. A changed environment variable works only
after a new deploy: Deployments → ⋯ on the newest one → Redeploy. A new deploy doesn't sign anyone out.

| What you see | Why |
| --- | --- |
| The build fails | It built `main` (step 4). Redeploy on that one builds `main` again: push to `hosting` instead |
| "Wrong username or password", with the right ones | Vercel's value differs from `.env`, often cut at a `#`. Enter it again, then redeploy |
| "Too many wrong tries" | 5 wrong in a row from one address: wait 5 minutes |
| "Sign-in isn't set up" (503) | `SITE_USERNAME` or `SITE_PASSWORD` is missing, or the password is under 12 characters |
| Vercel asks for its own login | That address is for previews. Use the one under Domains |
| A 500 error on every page | The app couldn't start: a `TURSO_` variable is missing or wrong. Vercel's Logs page says which |

**What is where.** The holdings, history and stories are in your Turso account, and the passwords and keys in Vercel's
settings. The GitHub repo is public, so neither may ever be committed. Whoever has the Turso token can read and change
the data: if it leaks, make a new one in Turso, put it in Vercel and `.env`, and redeploy.

Vercel installs `requirements.txt`; `requirements-pc.txt` adds Listen's voice and the tests for a PC.

### Telegram price messages

**Setting it up (optional).** Create a bot with @BotFather and paste its token after
`TELEGRAM_BOT_TOKEN=` in `.env`. Open the bot and press **Start** (a bot can only message you after you
message it). For `TELEGRAM_CHAT_ID=`, use **your own user ID**: message @userinfobot, or take the
`"chat":{"id": ...}` number from `https://api.telegram.org/bot<token>/getUpdates`. It is the same for
every bot. Not the digits before the colon in the token: that's the bot's own ID, and Telegram can't
deliver to it. Test it with `py -3.13 -m news --send-prices`. Until both are filled in, nothing is sent.
One bot can serve several of your apps, since this one only sends.

[`news/telegram.py`](../news/telegram.py) sends BTC, ETH, ADA, OP, NVDA and gold (price, change, % change) to
a Telegram chat every day at `SLOTS` = 08:30, 10:30, 12:30, 14:30, 16:30 and 17:30, PC time.
`PriceNotifier` is a daemon thread started by `__main__` just before uvicorn (never by `create_app`, so
tests don't start it). It checks the clock every 30 s; a slot seen more than `GRACE_MINUTES` (10) late
(PC off or asleep) is skipped, and each slot is sent once, also across a restart: the last slot
finished with is kept in `data/telegram-sent.txt` (missing or garbled means none sent). A failed send
(a time-out, say) is tried again `RETRY_MINUTES` (2) after that try began, up to `MAX_TRIES` (3) sends,
while the slot's 10 minutes last; a malformed token isn't retried. A time-out after Telegram had in fact
taken the message can, rarely, send it twice. The coins
(`COINS`) come from Binance's `ticker/tradingDay` with `timeZone=0` (change since 00:00 UTC, as in the app's
price bar; prices under $1 get 4 decimals); the stocks
(`STOCKS`, now NVDA, listed between the coins and gold) from Yahoo's chart API (change since the previous
close; outside US hours, the last session's); gold from Yahoo's `GC=F` chart (gold futures, change since the previous close), else Binance `PAXGUSDT`, which
the message then names. To add a coin, add `("NAME", "<SYMBOL>USDT")` to `COINS` (names up to 4 letters
keep the columns lined up) and restart the app; a stock is `("NAME", "<Yahoo symbol>")` in `STOCKS`. A price that fails, or comes back zero, negative, NaN
or infinite, shows as `unavailable` (gold tries PAXG first). An error in one pass of the timer never
stops it. Each send is logged as `Telegram prices <slot>: <status>`; the status names any price that
was unavailable and why, and why gold came from PAXG. `py -3.13 -m news --send-prices`
sends one message now and exits, even while the app runs. The bot token is part of Telegram's URL, so
`send` first checks its shape (`TOKEN_RE`) and replaces it with `***` in every error.

**If sends fail.** `Telegram refused the message: Bad Request: chat not found` (or `Forbidden`) means
the chat ID is wrong, e.g. the bot's own ID (the digits before the token's colon), or the bot was never
started; `TELEGRAM_BOT_TOKEN in .env looks wrong` means a stray space, quote or character in the token.
Telegram may hold a request ~33 s before answering `429 Too Many Requests`, so `send` waits
`SEND_TIMEOUT` (40 s) to show it rather than `Timed out`. From 23 Nov 2026 it answered every call from
_new_ bots this way (tdlib/telegram-bot-api #1105–#1115); bots already in use worked. Fix: reuse one.

## 2. How a refresh works

1. On load, [`web/app.js`](../web/app.js) calls `POST /api/refresh` (not forced). The **Refresh**
   button calls it with `force=true`. While the page stays open, an **auto-refresh** calls it (not
   forced) once `AUTO_REFRESH_MS` (2 h) has passed since the last refresh of any kind (§7).
2. [`server.py`](../news/server.py) re-reads `feeds.json` (so edits take effect without code
   changes, though a restart is the documented way) and picks the feeds whose `last_fetch` is older
   than `STALE_MINUTES`, or all of them when forced.
3. A non-blocking lock allows one refresh at a time. A second caller gets `{"busy": true}` straight
   away instead of starting a duplicate fetch.
4. [`feeds.fetch_all`](../news/feeds.py) shares one `httpx.Client` (20 s timeout, redirects on,
   plain `NewsForum/1.0` User-Agent, never a `Mozilla/...` one, which the Guardian refuses) across
   8 worker threads. Each feed returns `(articles, error)`. HTTP errors, empty feeds and even parser
   exceptions become an error for that feed only. `describe_error` makes it a short plain message
   that says what to fix: "Refused by the site (403)", "Feed moved or removed (404)", "Timed out",
   "Couldn't connect (network or firewall)", "No readable stories in the feed (its format may have
   changed)" and so on. The raw exception goes to the log. The refresh banner groups feeds by
   message, and when every feed fails it says to check the internet connection.
5. `parse_feed` turns each entry into an article:
   - **link**: must be `http(s)` with a host, or the entry is dropped. Lower-cases the host, removes
     the fragment and any query parameter starting with `utm_`, `at_`, `ito`, `cmpid`, `taid` or
     `__source`.
   - **title / summary**: HTML tags stripped, entities unescaped, whitespace collapsed. The summary
     is cut at 320 characters on a word boundary. Entries without a title are dropped.
   - **published**: `published_parsed`, else `updated_parsed`, as UTC, **capped at now** so a feed
     with future dates can't pin itself to the top. If neither exists, the entry gets
     `now − n × 20 min`, where _n_ counts the undated entries so far (see §8). Only the first
     `UNDATED_MAX` (15) undated entries are kept; the rest are dropped.
   - **image**: first `http(s)` URL from `media:thumbnail`, `media:content` or an `image/*`
     enclosure.
   - **author** (up to 120 characters), **tags** (up to 6, de-duplicated without regard to case) and
     **feed_text** (see §3) for the reader pop-up.
6. Stories published before `keep_cutoff(KEEP_DAYS)` are dropped before storing, so an old story
   still listed in a feed isn't added only to be trimmed again. `store.keep_cutoff(days)` is local
   midnight at the start of the oldest day kept, in UTC: with `KEEP_DAYS = 2`, the start of yesterday
   in the PC's time zone. Calendar days, not a rolling 48 hours, so the page never shows a third day
   heading.
   `store.add_articles` does `INSERT OR IGNORE`, so a link that is already stored keeps its original
   row, including its read/saved flags and first-seen date. A link in `pruned_links` (trimmed in the
   last 14 days) is skipped, so an undated feed can't bring back a story it still lists. If the stored row has no `feed_text`
   (it was saved before the pop-up existed), its author, tags and feed text are filled in.
7. `store.record_fetch` writes the per-feed status. On error, `last_ok` keeps its previous value.
8. `store.prune(KEEP_DAYS)` deletes **unsaved** articles published before that same cutoff and
   records their links in `pruned_links`. Entries older than `FORGET_PRUNED` (14 days) are dropped.
9. The page shows any feed errors in a banner, updates the feed-health dot (§7), then reloads the
   current tab.

## 3. Reader view (the pop-up)

Clicking a card anywhere except the headline link or its buttons calls `openReader()` in
[`web/reader.js`](../web/reader.js). Pressing Enter on a focused card does the same.

1. The pop-up opens **instantly** with what the list already has: section, source, headline, date,
   thumbnail and blurb, plus "Loading the full story…". If the story is unread, it is marked read.
2. `GET /api/articles/{id}/detail` returns the stored article (author, tags, full feed text) and the
   reader result.
3. **Cache first.** `reader_cache` holds one row per article. A success is kept for good (until the
   daily trim removes the article). A failure is kept for `READER_RETRY` (6 h), so a blocked site
   isn't hit on every click. `?retry=true` (the pop-up's _Try again_ link) refetches a cached
   failure.
4. On a cache miss, [`reader.read_article`](../news/reader.py) runs:
   - **`check_url`** allows only `http(s)` addresses that aren't local. It refuses `localhost`,
     `*.local` and any IP that is not globally routable (127.x, 10.x, 192.168.x, ::1 and so on).
     A host name is looked up first (`_resolve`), and refused if **any** address it points to is
     local, so a public name set to `127.0.0.1` (e.g. `localtest.me`) can't reach this PC. A name
     that can't be found gives "Couldn't find the site". It runs as an httpx **request hook**, so **every redirect hop** is checked, not just the first
     link.
   - **`download`** uses a browser User-Agent, a 20 s timeout and at most 5 redirects, and streams
     the page with a 5 MB cap. A 403 is retried once with the plain `NewsForum/1.0` User-Agent (the
     Guardian refuses a browser one from a non-browser client). The status codes
     401/402/403/405/429/451 become "The site refused the request (n)". A response that isn't HTML is refused.
   - **`extract`** calls `trafilatura.bare_extraction` with precision on, and without comments,
     tables or images. That gives the text plus the page's `author`, `date` and `image`. Then:
     - Before the story starts, it skips the headline, the byline and any line under 30 characters
       ("Published", "Share").
     - It strips trafilatura's `- ` list markers.
     - It stops at 80 paragraphs or 40,000 characters.
   - **Rejected as "no story"**: under 400 characters (paywall teaser, video page), or more than
     60 % list items (an episode list or index page).
5. **Plain text only.** Paragraphs go into `<p>` elements via `textContent`, and the publisher's
   HTML never reaches the page. The image is taken only if it is `http(s)`.
6. **On failure**, the pop-up shows the reason and the feed's own text. That's `feed_text`: the
   richer of the feed's `content:encoded` and its summary, split into paragraphs, up to 6,000
   characters. The card's 320-character blurb is used when `feed_text` is empty.
7. A request token stops a slow response from overwriting a story opened after it. Esc, ✕ or a
   click on the backdrop closes the pop-up.

### Key-sentence highlights

[`news/highlights.py`](../news/highlights.py) picks the story's most important sentences locally, without AI.

1. **Document frequencies.** `Corpus` counts, for each word stem, how many stored stories contain it. A
   story here means its title, blurb and feed text. The server keeps one `Corpus` and rebuilds it only
   when `(row count, max id)` changes, that is, after a refresh adds stories or the trim removes some.
2. **Word weights.** Text is lowercased, and stopwords and news filler are skipped ("said", weekdays,
   months, "million"). `stem()` groups possessive and plural forms (`gorillas`, `jojo's` and `companies`
   become `gorilla`, `jojo` and `company`). Each stem weighs `count in this story × idf`, × 1.6 if it's in
   the headline. Words from the source's or the author's name weigh nothing.
3. **Sentences.** `split_sentences()` cuts each paragraph at `.`, `!` or `?` followed by a capital, digit
   or quote, but not after abbreviations (`Mr.`, `U.S.`, `Inc.`) or single initials (`Donald J. Trump`).
   Every sentence is an exact substring of its paragraph. Sentences under 8 or over 60 words, and one
   that just repeats the headline, are skipped.
4. **Scoring.** A sentence scores the sum of its distinct stems' weights ÷ √(number of content words), so
   long sentences don't win just by being long. The story's first sentence gets × 1.2.
5. **Picking.** One sentence per 8 candidates, rounded up, at most `MAX_SENTENCES` (3). Best first, at most
   one per paragraph, and a sentence sharing 60 % (`SAME_POINT`) of its words with one already picked is
   skipped (CoinDesk restates its lead as a bullet). The result comes back in reading order.

The API returns them as `highlights`. The page ([`web/reader.js`](../web/reader.js)) finds each sentence in its
paragraph with `indexOf` and wraps it in a `<mark class="key">` next to plain text nodes, never
`innerHTML`. The **Highlights** switch is stored in `localStorage` as `highlights`.

The API also drops a first paragraph that just repeats the headline. The comparison uses letters and
digits only, so curly and straight quotes count as the same. This also applies to results cached
before the check existed.

Coverage measured on 54 recent stories (3 per source) on 2026-11-16: **39 full text**.

| Result             | Sources                                                                                                                 |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| ✅ Full text (3/3) | BBC World, BBC Asia, BBC Science, Bangkok Post, CNA, CNBC, DW, NPR, Nikkei Asia, The Guardian, The Verge                |
| ⚠️ Mostly          | Al Jazeera (2/3), BBC Tech (2/3: one item was an iPlayer TV episode), Guardian Business (2/3: one reader call-out form) |
| ❌ Videos          | BBC Business (the 3 newest were `/news/videos/` pages; its articles extract fine)                                       |
| ❌ Site refuses    | France 24 (403), The Diplomat (403), Ars Technica (405; its feed carries ~950 characters, which the fallback shows)     |

The Crypto & Investing feeds were chosen with the same check: CoinDesk, Cointelegraph, Decrypt, CNBC Markets, CNBC
Investing and Guardian Money each gave 3 of 3 full stories. Rejected because their article pages refuse:
The Block (403), Bitcoin Magazine (403), MarketWatch (401), Investing.com (403) and Seeking Alpha (403).
Yahoo Finance's feed URL returned 404.

On 2026-11-20 the Tech & Science feeds above (BBC Tech, Ars Technica, The Verge, BBC Science) were
replaced by AI-only feeds, measured the same way (3 newest stories each, with the app's own fetcher and
reader):

| Result            | AI sources                                                                                                                                                                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ✅ In use         | Wired AI (3/3), The Verge AI (3/3, short pieces), MIT Tech Review AI (3/3; one was a 500-character "Research Reports" page), The Decoder (3/3, 4,500–5,600 characters), Guardian AI (2/3: one live blog, rejected as a list page) |
| ✅ Work, not used | TechCrunch AI (3/3, overlaps The Verge), VentureBeat AI (3/3, enterprise opinion), Hugging Face Blog (3/3, very technical)                                                                                                        |
| ❌ Dropped        | Ars Technica AI (0/3: article pages refuse with 405, feed text only 600–1,000 characters); replaced by The Decoder the same day                                                                                                   |
| ❌ Not used       | The Register AI (0/3, pages read as link lists), AI News (feed unreadable)                                                                                                                                                        |

A quick `curl` check had shown TechCrunch (403) and VentureBeat (429) refusing; the app's own client
reads both fine, so check feeds with `fetch_all`, not `curl`.

## 4. Settings

All in [`news/config.py`](../news/config.py) unless noted.

| Setting                                                | Value                                | Effect                                                                                                                                                                                                                                                   |
| ------------------------------------------------------ | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HOST` / `PORT`                                        | `127.0.0.1` / `8770`                 | Where uvicorn listens. Loopback only, so the LAN cannot reach it                                                                                                                                                                                         |
| `ALLOWED_HOSTS`                                        | `127.0.0.1`, `localhost`, `*.ts.net` | Host names the server answers; any other `Host` header gets 400 (blocks DNS rebinding). `*.ts.net` is for `tailscale serve` and `funnel` (§1)                                                                                                                         |
| `STALE_MINUTES`                                        | `30`                                 | A feed is refetched on page open when its last fetch is older than this                                                                                                                                                                                  |
| `KEEP_DAYS`                                            | `2`                                  | Calendar days kept, in the PC's time zone: 2 = today and yesterday. Older stories are skipped when fetched, and unsaved ones are deleted on every refresh                                                                                                |
| `CATEGORIES`                                           | world, business, markets, asia, tech | Allowed `category` values in `feeds.json`; also the tab names. `markets` is shown as _Crypto & Investing_ and `tech` as _AI_                                                                                                                             |
| `FEEDS_PATH` / `DB_PATH` / `WEB_DIR`                   | `feeds.json`, `data/news.db`, `web/` | Relative to the project folder                                                                                                                                                                                                                           |
| `TTL` / `RETRY_AFTER` (etf.py)                         | `1800 s` / `120 s`                   | How long SoSoValue's answer is reused, and how long to wait after a failure. One refresh is 2 calls plus one per fund; SoSoValue allows 20 a minute (`MAX_FUNDS` = 17)                                                                                   |
| `SOSOVALUE_API_KEY` (`.env`)                           | none                                 | SoSoValue API key for the BTC ETF page: the environment variable wins, else the `SOSOVALUE_API_KEY=` line of `.env` in the project folder (git-ignored; `read_dotenv` in etf.py, no extra package). Read on every request, so adding it needs no restart |
| `HOLDINGS_PASSWORD` (`.env`)                           | none (no lock)                       | The password My holdings asks for (`news/holdlock.py`); the environment wins, else `.env`. Read on every request, so setting or changing it needs no restart; while `.env` can't be read the last password read stays in force (fails closed). Tests never see it: `tests/conftest.py` points the lock at an empty `.env` |
| `NEWS_PUBLIC_HOST` / `NEWS_DATA_DIR` (environment only) | none / `data/` | For a hosted copy: the host names it answers to (it then listens on all addresses and everyone signs in), and the folder for the database |
| `SITE_USERNAME` / `SITE_PASSWORD` (`.env`) | none (outside visitors refused) | The sign-in for visitors from outside this PC (`news/sitelogin.py`); the environment wins, else `.env`. Read on every request. The password needs 12 characters or more |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` (`.env`)     | empty                                | Bot token (from @BotFather) and chat id for the price messages; the environment wins, else `.env`. With either empty nothing is sent. Read at every send, so filling them needs no restart                                                               |
| `SLOTS` / `GRACE_MINUTES` (telegram.py)                | 08:30 … 17:30 / `10`                 | Send times (PC time, every day), and how late a slot may still be sent                                                                                                                                                                                   |
| `RETRY_MINUTES` / `MAX_TRIES` (telegram.py)            | `2` / `3`                            | A failed send is tried again this many minutes after that try began, up to this many sends per slot, within `GRACE_MINUTES`                                                                                                                             |
| `TIMEOUT` (feeds.py)                                   | `20.0` s                             | Per-request HTTP timeout                                                                                                                                                                                                                                 |
| `SUMMARY_MAX` (feeds.py)                               | `320`                                | Blurb length before truncation                                                                                                                                                                                                                           |
| `UNDATED_STEP` (feeds.py)                              | `20 min`                             | Spacing for entries with no date                                                                                                                                                                                                                         |
| `UNDATED_MAX` (feeds.py)                               | `15`                                 | Most undated entries taken from one feed per fetch                                                                                                                                                                                                       |
| `FORGET_PRUNED` (store.py)                             | `14 days`                            | How long a trimmed link is kept from being stored again                                                                                                                                                                                                  |
| `LIST_LIMIT` (store.py)                                | `400`                                | Most articles returned for one tab                                                                                                                                                                                                                       |
| `FEED_TEXT_MAX` (feeds.py)                             | `6000`                               | Feed text kept for the pop-up fallback                                                                                                                                                                                                                   |
| `READER_RETRY` (store.py)                              | `6 h`                                | How long a failed article extraction is cached before it is retried                                                                                                                                                                                      |
| `PAGE_TIMEOUT` / `MAX_PAGE_BYTES` (reader.py)          | `20 s` / `5 MB`                      | Article page download limits                                                                                                                                                                                                                             |
| `MIN_TEXT_CHARS` / `MAX_LIST_SHARE` (reader.py)        | `400` / `0.6`                        | Below this, or more list than prose, the page counts as "no story"                                                                                                                                                                                       |
| `MAX_PARAGRAPHS` / `MAX_TEXT_CHARS` (reader.py)        | `80` / `40000`                       | Most text shown in the pop-up                                                                                                                                                                                                                            |
| `MAX_SENTENCES` / `SENTENCES_PER_PICK` (highlights.py) | `3` / `8`                            | How many sentences are highlighted: one per 8, at most 3                                                                                                                                                                                                 |

### `feeds.json`

```json
{
  "name": "BBC World",
  "category": "world",
  "url": "https://feeds.bbci.co.uk/news/world/rss.xml"
}
```

`load_feeds` silently skips an entry with a missing name, a category not in `CATEGORIES`, or a URL
that isn't `http(s)`. Names must be unique: they key the status table, and a test enforces it.

## 5. API

| Method & path                   | Body / query                                                                  | Returns                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/refresh`             | `?force=true\|false`                                                          | `{busy, fetched, new, pruned, errors: {name: message}}`                                                                                                                                                                                                                                                                                                                                                                                      |
| `GET /api/articles`             | `?view=today\|world\|business\|markets\|asia\|tech\|saved\|following&q=` | `{view, articles: [...], counts: {tab: unread}}`; each article has `fetched` (when the app first stored it) and `also`: the same story at other outlets (`[{id, source, title, link, fetched}]`, newest first, see below); an unknown view gives 400                                                                                                                                                                                                                                                                                                                                                                  |
| `POST /api/articles/{id}/read`  | `{"value": bool}`                                                             | `{ok, counts}`, or 404 for an unknown id                                                                                                                                                                                                                                                                                                                                                                                                     |
| `POST /api/articles/{id}/saved` | `{"value": bool}`                                                             | `{ok, counts}`, or 404 for an unknown id                                                                                                                                                                                                                                                                                                                                                                                                     |
| `GET /api/articles/{id}/detail` | `?retry=true` refetches a cached failure                                      | `{article: {...all fields, tags: [...]}, feed_text: [paragraphs], reader: {ok: true, paragraphs, author, date, image} or {ok: false, error}, highlights: [sentences]}`; 404 for an unknown id                                                                                                                                                                                                                                                |
| `POST /api/articles/read-all`   | `{"ids": [int, ...]}` (≤ 1000)                                                | `{updated, counts}`                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `GET /api/topics`               |                                                                               | `{topics: [word, ...]}`: the followed topics, oldest first
| `POST /api/topics`              | `{"word": str}`                                                               | `{topics, counts}`; 400 if it is not 2 to 40 characters with a letter or digit, or 30 are followed already
| `POST /api/topics/remove`       | `{"word": str}`                                                               | `{topics, counts}`
| `GET /api/holdings`             | header `X-Holdings-Pass` once unlocked                                        | `{holdings: [{asset, amount, paid}], locked: false}`: Summary's My holdings, oldest first; `paid` is the total baht paid, or null. Locked (a password in `.env` and no live pass): `{holdings: [], locked: true}`
| `GET /api/holdings/history`     | header `X-Holdings-Pass` once unlocked                                        | `{days: [{day, value, paid}], locked: false}`: My holdings' total per Bangkok day, oldest first, the newest 400 (news/history.py); `paid` is null unless every holding had one. Locked: `{days: [], locked: true}`
| `POST /api/holdings/unlock`     | `{"password": str}`                                                           | `{pass, holdings, locked: false}`; 403 for a wrong password, 429 for 60 s after 5 wrong in a row (the right one too). `pass` is null when there is no password
| `POST /api/holdings/lock`       | header `X-Holdings-Pass`                                                      | `{locked}`; drops that pass at once
| `POST /api/holdings`            | `{"asset": str, "amount": number, "paid"?: number}`                           | `{holdings, locked}`; sets that asset's amount, and its paid when given (left out keeps the stored one). 403 while locked; 400 unless the asset is in `news/holdings.py`'s list, the amount is above 0 (up to 1e9) and paid, if given, is above 0 (up to 1e12)
| `POST /api/holdings/remove`     | `{"asset": str}`                                                              | `{holdings, locked}`; 403 while locked
| `GET /api/voice`                |                                                                               | `{ready, voice}`: whether Listen's natural voice (Piper, `data/voices/`) can be used, and its name
| `GET /api/articles/{id}/listen` |                                                                               | `audio/wav`: the outlet, headline and key sentences spoken by that voice; 503 (with the reason) when it can't, 404 for an unknown id
| `GET /api/counts`               |                                                                               | `{tab: unread}`: the tab badges on their own, without the stories                                                                                                                                                                                                                                                                                                                                                                            |
| `GET /api/fedwatch`             |                                                                               | `{next: {date, label, sep, decision}, upcoming: [...], target: {low, high, effr, as_of}, odds: {meeting, outcomes: [{move_bp, low, high, prob}], rate_before, rate_after, anchor, contracts: [{symbol, price, time}]}, errors: {name: message}, cme_url}`; a part that failed is `null` and named in `errors` (calendar, rate or futures)                                                                                                    |
| `GET /api/etf`                  |                                                                               | `{funds: [{ticker, name, exchange, date, fee, price, prem_dsc, net_inflow, cum_inflow, net_assets, value_traded}], totals: {date, net_inflow, value_traded, net_assets, cum_inflow}, history: [[date, net_inflow], ...], missing: [ticker], as_of, error, needs_key, key_env, env_file, key_url, source_url}`; fee and `prem_dsc` are ratios (0.0025 = 0.25 %), money in US dollars. With no key, `needs_key` is true and nothing is fetched |
| `GET /api/feargreed`            |                                                                               | `{current: {date, value, label}, history: [[date, value], ...] oldest first, next_update, error, source_url}`; with nothing cached and alternative.me down, `current` is `null` and `error` says why                                                                                                                                                                                                                                         |
| `GET /api/goldth`               |                                                                               | `{latest: {time, round, bar_buy, bar_sell, ornament_buy, ornament_sell, change_today, change}, rounds: [{time, round, bar_buy, bar_sell, ornament_buy, ornament_sell, spot, thb, change}, ...] newest first, error, source_url}`; baht per baht-weight of 96.5 % gold, times ISO with `+07:00`; with nothing cached and the site down or changed, `latest` is `null` and `error` says why                                                    |
| `GET /api/quotes`               |                                                                               | `{crypto: [{symbol, name, price, change, pct}], stocks: [...], dxy: {...} or null, failed: [symbol], error, as_of}`: every price on the Crypto / Stock Prices pages for the sliding bar, plus the US Dollar Index for Markets at a glance (Binance: change since 00:00 UTC; Yahoo: since the previous close), reused 60 s |
| `GET /api/version`              |                                                                               | `{started, stale}`: when this server started (UTC), and whether any `news/*.py` file was edited, added or removed since (name and content hash of each, so a branch switch that leaves the code as it was doesn't count); `stale: true` means restart it                                                                                                                                                                                     |
| `GET /api/status`               |                                                                               | `{feeds: [{name, url, category, last_fetch, last_ok, error, last_count}]}`                                                                                                                                                                                                                                                                                                                                                                   |
| `GET /login`                    |                                                                               | The sign-in page for visitors from outside this PC; 303 to `/` when already signed in, or on this PC
| `POST /login`                   | form fields `username`, `password`                                            | 303 to `/` with the session cookie; 401 for a wrong login, 429 for 5 minutes after 5 wrong in a row from one address, 413 over 4 KB
| `GET /login/scene.js`, `/login/three.min.js` |                                                                  | The sign-in page's 3D scene: with `/login`, the only things served without signing in
| `POST /logout`                  | the session cookie                                                            | `{ok}`; ends that session at once
| `GET /` and `/static/*`         |                                                                               | The page and its assets, sent with `Cache-Control: no-cache` so the browser re-checks them (ETag) on every load                                                                                                                                                                                                                                                                                                                              |

**Sign-in.** A request from outside this PC needs the session cookie `__Host-news-session` (random, `HttpOnly`,
`Secure`, `SameSite=Lax`). Without it `GET /` goes to `/login` and everything else, assets included, gets 401 (only the sign-in page's own two scripts in `web/login/` are open); with no
sign-in set up, everything gets 503. "Outside" is any `Host` other than `127.0.0.1` or `localhost`, and any request with a
proxy header such as `X-Forwarded-For`, so faking a local `Host` through Funnel doesn't help.

**The sign-in page** is `web/login.html` (its styles are inline) with the scene in `web/login/scene.js`. Both are read from
disk on each request, so an edit shows on a refresh, without a restart.

- **Colours and sky:** the variables at the top of `login.html` (`--sky`, `--glow`), and `C` at the top of `scene.js` for
  the 3D parts. The theme is the one last picked in the app on that device, else dark.
- **Position:** the card's distance from the right edge is the `padding` on `body`. `fit()` in `scene.js` puts the scene in
  the space left of the card, or above it at 860px wide or less, and passes both positions to the glows behind them.
- **Motion:** the scene moves by itself and ignores the mouse. With "reduce motion" on it stands still. If a device can't
  hold 40 frames a second it draws at a lower resolution, and if 3D fails to start the page works without it.

**Same-origin writes.** A `POST` whose `Origin` header doesn't match its `Host` gets 403, so another
site open in the browser can't save, mark or refresh. Requests with no `Origin` (curl, scripts) pass.

`today` means published in the last 24 hours, across all sections. A tab with no unread stories is left out of `counts`. `counts.saved` is the total
saved, not unread. Search is a case-insensitive `LIKE` on title and summary, with `%`, `_` and `\`
escaped so they match literally.

## 6. Database schema

```sql
articles(id PK, link UNIQUE, title, summary, source, category, image,
         published TEXT, fetched TEXT, is_read 0/1, saved 0/1,
         author, tags (JSON list), feed_text)     -- last 3 added for the pop-up
  -- indexes: (published), (category, published)
feed_status(name PK, url, category, last_fetch, last_ok, error, last_count)
reader_cache(article_id PK, fetched, ok 0/1, data (JSON), error)
pruned_links(link PK, pruned)                     -- trimmed links, kept 14 days
topics(word PK, added)                            -- followed topics
holdings(asset PK, amount, added, paid)           -- My holdings; paid in baht, NULL when not given
holdings_history(day PK, value, paid, saved)      -- one row per Bangkok day
login_tries(key PK, count, last)                  -- on Vercel only: wrong passwords in a row
holdings_passes(hash PK, used)                    -- on Vercel only: My holdings' open passes, hashed
```

**Migration:** on start, `Store` adds any missing `author` / `tags` / `feed_text` columns with
`ALTER TABLE`, so a database from the first release keeps working and keeps its read/saved marks.
`prune` also removes `reader_cache` rows whose article is gone.

Timestamps are ISO-8601 UTC strings, so string order equals time order. Each call opens its own
connection; writes go through a `threading.Lock` because uvicorn handles requests on a thread pool.

**Online:** on Vercel the same tables are in Turso. `Store(connect=...)` then opens `turso.Connection` instead of the file:
each statement is one HTTPS request, `executemany` sends all its rows in one, and a write's transaction has 5 seconds.

## 7. Front end

Plain HTML/CSS/JS, no build step, as nine classic scripts that share globals, loaded in this order:
[`web/etf.js`](../web/etf.js) (the BTC ETF page),
[`web/fedwatch.js`](../web/fedwatch.js) (the FedWatch page),
[`web/feargreed.js`](../web/feargreed.js) (the Fear & Greed panel),
[`web/goldth.js`](../web/goldth.js) (the Gold TH Price page),
[`web/holdings.js`](../web/holdings.js) (Summary's My holdings card),
[`web/holdings-lock.js`](../web/holdings-lock.js) (its password box and pass, for `news/holdlock.py`),
[`web/summary.js`](../web/summary.js) (the Summary page),
[`web/prices.js`](../web/prices.js) (price pages and the chart pop-up),
[`web/reader.js`](../web/reader.js) (the reader pop-up),
[`web/news.js`](../web/news.js) (the story list, its filters and counts, read / saved flags and Refresh),
[`web/listen.js`](../web/listen.js) (Listen: a story's headline and key sentences read out),
[`web/status.js`](../web/status.js) (feed health, the Source status pop-up and the pop-ups' click-outside close),
[`web/app.js`](../web/app.js) (everything else) and [`web/keys.js`](../web/keys.js) (keyboard shortcuts).
A script may use another's functions inside its own functions, but only at the top level if that script
loads earlier: `app.js` runs `init()` as it loads, which calls `initReader()`, `closeOnBackdrop()` and `refresh()`, so
`reader.js`, `news.js` and `status.js` come first.
Two more load first: `strip-data.js` (number/date formatting and the data strip's text, also a Node module for
its tests) and `strip.js` (the sliding data strip, its prices and the shared market answers). `index.html` loads the scripts and
the four stylesheets in `web/css/` with a version query (`?v=27`). **Raise that number whenever you
change a JS or CSS file**, so a browser holding an older copy fetches the new one.

[`web/app.js`](../web/app.js) (helpers, page switching, the shell, `init()`) and [`web/news.js`](../web/news.js) (cards, filters,
counts, flags, Refresh and auto-refresh):

- **Restart banner** (`#restart-alert`, `checkVersion`): asks `GET /api/version` at start, every minute and
  when the tab is shown again. `stale: true`, or a 404 (a server from before that endpoint), shows
  _Restart News Forum_ above the stories on every tab, linking to §1; no answer at all shows nothing.
- Inserts feed text only through `textContent`, and only gives `href`/`src` to URLs that parse as
  `http(s)` (`safeUrl`). Links open with `rel="noopener noreferrer"`, and the page sends no
  referrer when loading thumbnails.
- Saves per-browser preferences in `localStorage`: `view` (last tab), `theme`, `hideRead`, `highlights`,
  `lastRefresh` (drives the "Updated … ago" label). All reads and writes are wrapped, so a blocked
  storage still renders the page.
- Updates read/saved state optimistically, then shows the tab counts that come back with the reply
  (no second request).
- **Auto-refresh.** A one-minute timer (the same one that updates "Updated … ago") calls
  `autoRefreshIfDue()`, and so does the tab becoming visible again. Once `AUTO_REFRESH_MS` (2 h) has
  passed since the last refresh, it calls `refresh(false, auto = true)`. Checking every minute instead
  of one 2-hour timer means it catches up after the PC sleeps, and any refresh (on open, the button,
  `r`) restarts the 2 hours. The time is kept in memory (`lastRefreshAt`), not `localStorage`, so
  blocked storage can't make it fire every minute; `refreshing` stops overlapping refreshes. An auto
  refresh updates the tab counts, the health dot and the feed alert but **doesn't redraw the list**:
  if the server reports new stories, `#new-bar` says "n new stories since this list was loaded" (added
  up across auto refreshes) and **Show** reloads the list. Any `load()` (Show, a tab change, a manual
  refresh) hides the bar and resets the count. The bar isn't shown on the price pages.
  **New tags** (news.js `initSeen`, story-data.js `visitStart` / `isNewStory`): leaving the page (hidden or closed)
  stores the time as localStorage `seen-until`. A visit starts from it, kept as `seen-from`; back within 10 minutes
  (`SEEN_GAP_MS`) the visit goes on with the same start, and the first visit on a device starts now (no tags). A card
  gets **New** when its story was fetched after that start, isn't read, and no outlet's copy (`also`) was fetched
  earlier; `#page-sub` adds "· n new since 09:48". Coming back to the page after a gap redraws the list. Checked in a
  browser on 2026-11-20 with Playwright's fake clock: no call at 1 h 30, one at 2 h 01, the list left
  as it was until Show, the next call 2 h after that.
- Shows day headings ("Today", "Yesterday", …) on every tab except **Today**.
- Cards are focusable (`tabindex=0`, `data-id` = article id) and open the reader on click or Enter (§3).
  The reader is a native `<dialog>`, full-screen below 900 px.
- **App shell.** A sidebar (`#side-nav`) lists every page; the open one gets `aria-current="page"`, a tinted
  background and an accent bar. The page header (`#page-title`, `#page-sub`) names the page and how fresh its
  data is. Under 900 px the sidebar is replaced by a bottom tab bar (`#tabbar`: Summary · Markets · News ·
  Saved) and sideways chip rows (`#market-chips`, `#news-chips`); `placeTools()` moves Updated / health /
  Refresh / theme from the strip into the page header.
- **Price chips.** `storyAssets()` in [`web/story-data.js`](../web/story-data.js) finds up to 3 things the headline
  names that the app prices (the 14 coins, gold, oil, Nasdaq 100, S&P 500, the 15 US tech stocks, the US Dollar Index)
  or the Fed. Each becomes a chip in the card's meta line with today's change from the strip's `/api/quotes` answer,
  green or red; `updatePriceChips()` refreshes them each time the strip's prices arrive. A click opens that row's day
  chart (`openChart`); the Fed chip shows the next decision's date and opens FedWatch. Words that are often something
  else are matched in capitals only (Apple, Meta, Intel) or with exceptions (gold medal, palm oil, the Amazon
  rainforest). `tests/test_quotes.py` checks each chip's symbol against `quotes.py`.
- **"For you" box.** `heldAssets(title, held)` in story-data.js names every asset in My holdings that the headline
  matches with the chip rules (no 3-chip cap; the gold rule stands for Thai gold bars, `THGOLD`). `heldBox()` in
  news.js puts `★ For you · you hold BTC, ETH` after the chips; a click opens Summary. news.js loads the held ids
  from `GET /api/holdings` at start (`initHeld`), and holdings.js passes each save or remove's answer to `setHeld`,
  which redraws the list. While My holdings is locked the server names no holdings, so no box shows. Avalanche and Tron count only with a crypto word in the same headline, Optimism only as a
  network name ("Optimism network", "OP Mainnet").
- **The same story at other outlets.** [`news/clusters.py`](../news/clusters.py) groups stories from different
  outlets, published within 36 h of each other, whose headlines share at least 3 words making up at least 40% of
  their words (small words and plurals aside); matches chain into one group. The server rebuilds the groups only
  when the stories change (as for the highlights) and gives each article `also`. The page (`foldStories`) shows the
  first copy in the list and leaves out the later ones; the card says "3 sources · also NPR, BBC Asia", each a link to
  that outlet's report. Marking the card read marks the copies read too. The tab counts still count each copy.
- **Following.** Topics are kept in the `topics` table, so every browser on this server shares them (up to 30, 2 to 40
  characters). A topic matches a whole word or phrase in any case, in the headline or the blurb ([`news/topics.py`](../news/topics.py),
  and `topicRegex()` in story-data.js the same way); the **Following** section (shortcut 8) lists those stories, with
  the topics bar (`#topics-bar`) to add and remove them, and every card highlights the words (`mark.topic-hit`).
- **Listen.** A ▶ button on each card (`listenButton` in [`web/listen.js`](../web/listen.js)), one in the reader
  (`#reader-listen`) and the `l` key read out the outlet, the headline and the story's key sentences (the reader's
  `highlights`; without any, the blurb; a trailing photo credit dropped: `listen_parts` in news/voice.py and
  `listenParts` in story-data.js). When `GET /api/voice` says ready, one shared `Audio` plays
  `GET /api/articles/{id}/listen`, a WAV the server makes with Piper (0.35 s between parts; the last 30 kept in
  memory; the first after a restart takes a few seconds while the voice loads). `play()` starts inside the tap, as
  Safari on the iPhone requires. Otherwise, or on a 503, the browser's `speechSynthesis` speaks one utterance per part
  in an English voice. Nothing leaves the PC either way. One story at a time; Stop (or another story) cancels it; the last part ending marks the story read,
  a stop does not. A token makes a late answer or a cancelled sentence do nothing. Without speech support the buttons
  are hidden. On the iPhone, Safari stops speaking when the screen locks. Design: `docs/superpowers/specs/2026-12-15-listen-design.md`.
- **Filters.** The toolbar's search asks the server (`?q=`); the source (`#source`) and day (`#day`: All days /
  Today / Yesterday) dropdowns filter the loaded list in the page (`visible()`), the day by the same local-midnight
  rule as the day headings (`dayLabel`). *Mark all as read* marks only the stories shown.
- **Feed health.** `checkHealth()` reads `GET /api/status` on load and after every refresh. A feed is a
  problem (`feedProblem`) when its last fetch had an error, or worked but returned no stories. The
  health dot (`#health`, in the strip) reads "● 25 sources OK" in green, or "● n sources down" in red, and opens
  _Source status_: a summary line ("All 25 sources OK · fetched 15 min ago"), the failing feeds with their reason
  and when they last worked, then each section's feeds as small labels (dot, name, stories; the tooltip has the
  last fetch). It closes on a click outside the box.
- **Market pages** (the sidebar's Overview, Crypto, Markets and Macro groups, the data strip and the
  day-chart pop-up) have their own file:
  [`MARKET-PAGES.md`](MARKET-PAGES.md).
- **Keyboard shortcuts** (`keys.js`, help box on `?` or _Keyboard shortcuts_ at the bottom of the sidebar): `←`/`→` and `1`–`7` switch
  tabs, `j`/`k` or `↓`/`↑` move between cards, `o` opens the story's site, `s` saves, `m` toggles
  read, `/` focuses search, `r` forces a refresh. In the reader, `j`/`k` go to the next or previous
  story (with _Hide read_ on, `j` skips read stories), `s` saves, `o` opens the site. Keys are ignored
  while typing in a field, with Ctrl/Alt/Meta held, and while another dialog is open. After `s` or `m`
  re-renders the list, focus goes back to the same card, or to the one now in its place.

[`web/css/base.css`](../web/css/base.css) defines the colour tokens: dark on `:root` (the default), light
on `:root[data-theme="light"]` (the owner's palettes: dark #01010D / #6331FB / #88F9CD, light #E9E5D6 /
#2589D8 / #FF783D; `--accent` is the first accent, `--accent-2` the second), set by the sun / moon button and kept in
`localStorage`; the OS setting is not followed. `shell.css` (sidebar, strip, header, tab bar), `news.css`
(list, reader, dialogs) and `pages.css` (market pages) hold the rest. Fonts are Inter (interface), JetBrains
Mono (figures) and Newsreader (the reader's article text) from Google Fonts, falling back to Segoe UI,
Consolas and Georgia when offline. `tests/test_ui_css.py` checks the text colours pass WCAG AA in both themes.

## 8. Caveats

- **Undated feeds.** Nikkei Asia sends no dates. Only its 15 newest entries are taken, and its
  first fetch is spread 20 minutes apart in feed order. After that, only new links are inserted and they get the fetch time, which is close to
  reality if you open the page a few times a day.
- **Fetching only happens while you use it.** The server runs from login, but it fetches only when
  the page is opened or refreshed, or every 2 hours while a page stays open (the timer is in the page,
  not the server). After a long break the first load takes a few seconds. Two open tabs each
  auto-refresh, but the server's refresh lock and `STALE_MINUTES` stop the second from fetching
  again.
- **Dead feeds.** NHK World's English RSS address returned 404 when this was built, so it is not in
  the list. The health dot turns red when a feed fails; click it (or _Source status_ at the bottom of the sidebar)
  to see which.
- **Thumbnails and fonts are loaded from the publishers and Google**, so those requests do leave
  your PC (the feed fetches do too, obviously). The price pages load TradingView's widget script and
  iframe, and the chart pop-up loads a second one, only while they are open.
- **The pop-up fetches the publisher's page from your PC**, the same as opening the article.
  Publishers change their layouts, so extraction can start missing on a site and then fall back to
  the feed text. If one source keeps failing, check it with _Try again_, then look at
  `reader.extract`.
- **Images in the pop-up** come from the page's own share image (`og:image`). Some, such as The
  Guardian's, have the publisher's logo printed on them.
- **On a PC, authentication is for outside visitors only** (`news/sitelogin.py`, §1). This PC's own browser needs none, with
  the host-name and same-origin checks (§5). Don't change `HOST` to `0.0.0.0`: the LAN has no HTTPS, and a device there
  can fake a local `Host`. (`NEWS_PUBLIC_HOST` does it for a hosted copy, where nobody counts as local.)
- **The copy on Vercel** starts afresh after a quiet spell, so the first page then takes longer, and the market answers
  kept in memory (§4) are fetched again. The PC's copy and it have separate data (§1).
- Caveats of the market pages (SoSoValue, FedWatch, TradingView's layout) are in
  [`MARKET-PAGES.md`](MARKET-PAGES.md#9-caveats).
- The "tests passing" badge in the README is fixed text, not a CI result: run the tests (§9) to know.

## 9. Tests

```bat
py -3.13 -m pytest -q
```

384 tests, all offline (a plain run skips the 37 live ones, below):

- [`test_feeds.py`](../tests/test_feeds.py): RSS and Atom parsing, HTML cleanup, link
  normalisation and unsafe schemes, future and missing dates, truncation, `feeds.json` validation
  (including the real file).
- [`test_store.py`](../tests/test_store.py): de-duplication, tab queries, wildcard-safe search,
  flags and counts, prune keeps saved articles, trimmed links aren't stored again (for 14 days),
  `last_ok` survives an error.
- [`test_server.py`](../tests/test_server.py): runs the API with a fake fetcher. Covers refresh and
  errors, skipping fresh feeds, flags, input validation, status, serving the page, and the
  `no-cache` header on the page and its assets (but not on the API), other host names refused (Tailscale's `*.ts.net` names answered), and
  writes from other sites refused, and read/save replies carrying fresh tab counts. `/api/version`: current at start, stale once a `.py` file
  is edited or added, not for other files, nor for a `.py` file rewritten with the same contents. The
  iPhone home-screen icon linked from the page and served at `/apple-touch-icon.png`.
- [`test_hosted.py`](../tests/test_hosted.py): `NEWS_PUBLIC_HOST` and `NEWS_DATA_DIR`: everyone signs in, other host names
  are refused, and the image leaves out private files.
- [`test_turso.py`](../tests/test_turso.py): the online database against a stand-in server
  ([`fake_turso.py`](../tests/fake_turso.py), Turso's protocol over a SQLite file): undo, a dropped connection, a wrong
  token, and the copy script.
- [`test_vercel.py`](../tests/test_vercel.py): the copy on Vercel, where each request may reach a freshly started app:
  sessions, wrong tries, the holdings lock and history.
- [`test_sitelogin.py`](../tests/test_sitelogin.py): every route closed to visitors who haven't signed in, only the
  sign-in page's own scripts open, a faked local
  `Host` still outside, no sign-in on this PC, signing in and out, the cookie's flags, wrong logins, the wait per
  visitor, sessions ending when idle or when the password changes, everything refused until it is set up, and reading
  `.env`.
- [`test_market_pages_listed.py`](../tests/test_market_pages_listed.py): every page in `PRICE_PAGES` has a
  sidebar button with a tooltip (and no extra buttons), and its sidebar label appears in the README's market-pages table and a screenshot caption, `MARKET-PAGES.md` (top note, a `##` heading,
  the page count in words), the top note of this guide and diagram 5 of `Diagram Flow.md`. A new page
  whose docs were forgotten fails here, naming each place.
- [`test_highlights.py`](../tests/test_highlights.py): topic sentences beating filler, exact text in
  reading order, short and empty stories, the headline and restated points not picked, sentence
  splitting around abbreviations and quotes, source-name words ignored, plural grouping.
- [`test_reader.py`](../tests/test_reader.py): story extraction from a sample article page (no
  menus, cookie banner or footer), dropping leading labels and list markers, paywall and list-page
  rejection, local and odd URLs refused (including a redirect to `127.0.0.1`), host names that point
  at local addresses refused (lookups faked, so the tests stay offline), and refusals turned into
  readable errors.
- Pop-up additions to the other test files: `author`, `tags` and `feed_text` parsing; backfill;
  migrating a first-release database; reader cache (kept on success, retried after a failure);
  `/detail` fetching once and then using the cache; `retry=true`; a crashing extractor.
- [`test_fedwatch.py`](../tests/test_fedwatch.py): calendar parsing (notation votes, two-month
  meetings, `*`, 2:00 pm ET in winter and summer), contract symbols, the odds split, each way of
  anchoring the rates (month before, month after, last-day meeting, today's rate), caching, skipping
  past meetings, a failing source, and falling back to the last good answer. All sources are faked.
- [`test_etf.py`](../tests/test_etf.py): the table built from faked SoSoValue answers (largest fund
  first, string numbers, dates as text or millisecond timestamps, a fund with no figures), a refused key,
  the rate limit (stopping at it, without asking for the rest), a refresh with most funds missing
  failing while the last complete table stays, a changed fund list, the `{code, data}` wrapper, the key from `.env` or the environment,
  no fetch without a key, the 30-minute cache, the wait after a failure, and keeping the last answer.
- [`test_goldth.py`](../tests/test_goldth.py): the announcement box and today's rounds read from a
  trimmed copy of ทองคำราคา.com's page (`fixtures/goldth.html`): Thai dates, the arrow giving a change's
  direction, the newer box round put on top only once, a changed page refused, the 5-minute cache and
  keeping the last answer. With `--live` it also reads the real page.
- [`test_telegram.py`](../tests/test_telegram.py): settings needing both values, quotes from faked
  Binance and Yahoo answers, the PAXG fallback, a failed price shown as `unavailable`, the exact
  message, bad numbers (zero, NaN, infinite) falling back or shown as `unavailable`, the token never in
  an error, a malformed token refused unsent, Telegram refusals, the slot window, each slot sent once,
  a failed send retried after 2 minutes (at most 3 sends, never after the slot closes, not for a
  malformed token, and still after a restart)
  (also after a restart, with a garbled or unwritable record), the timer surviving errors, 4 decimals.
- [`test_feargreed.py`](../tests/test_feargreed.py): history ordered oldest first, today's value and
  label, the next-update time, changed or empty data rejected, the hour-long cache, and the last answer
  kept when a later fetch fails.
- [`test_main.py`](../tests/test_main.py): detecting a server already on the port, a second launch
  not starting another server, the price timer given its record file, windowless output to the log.

Sample feeds and a sample article page (`article.html`) are in `tests/fixtures/`.

### Live tests (`--live`)

```bat
py -3.13 -m pytest --live -q tests/test_feeds_live.py        :: every feed, internet only
py -3.13 -m pytest --live -q tests/test_goldth.py            :: the Thai gold page, internet only
py -3.13 -m pip install playwright          :: once; test-only, not in requirements.txt
py -3.13 -m pytest --live -q tests/test_price_rows_live.py
```

[`test_feeds_live.py`](../tests/test_feeds_live.py) fetches each source in `feeds.json` through
`fetch_all` (the app's real User-Agent and timeout), one test per feed, retrying once after 3 s. A
failure reads `The Guardian: Refused by the site (403) (twice)`; with the old `Mozilla/...` User-Agent
it fails all four Guardian feeds. Run it when a source looks wrong.

[`test_price_rows_live.py`](../tests/test_price_rows_live.py) needs internet (TradingView) and drives
Microsoft Edge through Playwright, falling back to Playwright's own Chromium if Edge won't start. It
serves the real page on a free port with an empty feed list and a throwaway database, so it never
touches `data/news.db` or the running app. Without `--live` the 37 live tests (25 feeds, 11 price-row
checks, 1 gold page) show as skipped
(`conftest.py` adds the switch and the `live` marker).

- **Every row button on its own row**: Crypto Prices, Stock Prices and Currency to THB, at 1280 px and 390 px wide. For
  each button it reads which widget row is under the button's top, middle and bottom, and fails with
  lines like `Gold (XAU/USD): at y=88 the widget shows 'Anthropic'` and a pointer to `QUOTE_ROW`.
  Checked to fail by moving `QUOTE_ROW.top` from 52 to 70 px.
- **A click opens the day chart, not a tab**: the right title, the chart iframe, no new browser tab,
  and Esc closes and empties the pop-up.

Run it after TradingView looks different, or now and then. The feed-health dot and keyboard shortcuts
have no automated tests; they were checked by hand in a browser on 2026-11-20.

## 10. File tree

```
News Forum/
├── README.md                ← landing page
├── docs/
│   ├── DEVELOPER-GUIDE.md   ← this file
│   ├── MARKET-PAGES.md      ← the market pages and the data strip
│   └── CHANGELOG.md         ← history of changes
├── Start News Forum.bat     ← launcher (py -3.13 -m news)
├── feeds.json               ← source list
├── requirements.txt         ← what the app needs (all Vercel installs); requirements-pc.txt adds Listen's voice and the tests
├── app.py, vercel.json, .python-version ← the copy on Vercel (§1, Run it on Vercel)
├── scripts/copy_to_turso.py ← copies this PC's data to the online database
├── .gitignore               ← .env, data/*.db, *.log, *.txt, *.tmp, caches
├── news/
│   ├── __main__.py          ← entry point: --no-browser, --send-prices, single instance, log file, uvicorn
│   ├── config.py            ← settings
│   ├── etf.py               ← BTC ETF page: US spot Bitcoin ETFs (SoSoValue), cached
│   ├── feargreed.py         ← Crypto Fear & Greed Index (alternative.me), cached
│   ├── fedwatch.py          ← FedWatch page: FOMC calendar, target range, futures, odds
│   ├── goldth.py            ← Gold TH Price page: Thai gold prices (ทองคำราคา.com), cached
│   ├── quotes.py            ← the sliding bar's crypto (Binance) and stock (Yahoo) prices, cached
│   ├── feeds.py             ← fetch + parse
│   ├── history.py           ← My holdings' total, saved once a Bangkok day by a thread __main__ starts
│   ├── holdings.py          ← the assets My holdings can value, and the amount and paid checks
│   ├── sitelogin.py         ← the sign-in for the public address (SITE_USERNAME, SITE_PASSWORD)
│   ├── holdlock.py          ← My holdings' password (HOLDINGS_PASSWORD), passes and the wrong-try wait
│   ├── highlights.py        ← key sentences for the pop-up highlights (TF-IDF, no AI)
│   ├── reader.py            ← reader view: safe page download + story extraction
│   ├── clusters.py          ← the same story at different outlets, matched by headline words
│   ├── hosted.py            ← the copy on Vercel: its sign-in, holdings lock and set-up
│   ├── turso.py             ← Turso, the online database, with the parts of sqlite3 that store.py uses
│   ├── store.py             ← SQLite (articles, feed status, reader cache, followed topics, holdings and their daily history)
│   ├── voice.py             ← Listen's natural voice (Piper on this PC): the story's summary as a WAV
│   ├── topics.py            ← followed topics: cleaning and whole-word matching
│   ├── telegram.py          ← Telegram price messages (BTC, ETH, ADA, OP, NVDA, gold)
│   └── server.py            ← FastAPI routes
├── web/                     ← index.html, login.html (the sign-in page), login/ (its 3D scene: scene.js, and three.min.js, a trimmed three.js 0.188.0), css/ (base, shell, news, pages), apple-touch-icon.png, strip-data.js, strip.js, etf.js, fedwatch.js, feargreed.js, goldth.js, holdings.js, holdings-lock.js, holdings-history.js, summary.js, prices.js, story-data.js, reader.js, news.js, listen.js, status.js, app.js, keys.js
├── Pic/                     ← README screenshots
├── Dockerfile, .dockerignore ← the image for a host (§1, Run it on a host)
├── data/                    ← news.db, news-forum.log, telegram-sent.txt; created on first run (git-ignored)
└── tests/                   ← conftest.py, test_*.py, fixtures/
```
