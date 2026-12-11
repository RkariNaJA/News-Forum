# News Forum redesign: "market terminal" look

Date: 2026-12-11 · Status: draft for approval

## Why

The owner thinks News Forum looks like a prototype, not a professional product. What makes it read that way
is the structure, more than the colours: a newspaper front page with a market dashboard added on top. The
specific problems:

- A big "News Forum" masthead sits on every page, so on the phone the first figure starts a third of the
  way down the screen.
- It's hard to tell which page is open. The news tabs stay visible on market pages, and the 8 market pages
  are hidden in a "Markets" drop-down.
- The phone layout is the desktop page squeezed down. Stat cards stack into a full screen, and wide tables
  are cut off with no sign they scroll.
- Developer text shows to the user: "Feeds are listed in feeds.json" and a footer of links.
- Unfinished details: a ◐ glyph as the theme button, plain boxed buttons, and chart axes that don't mark
  the newest day. The owner misread the BTC ETF chart's first label (Nov 11) as the last update.

**Success:** the app looks like a professional market-data product on both desktop and iPhone, and you can
always tell where you are and how fresh each figure is. No feature is lost.

## Decisions the owner made

From mockups shown on 2026-12-11 (files in `.superpowers/brainstorm/`: `styles.html` and `terminal-v2.html`):

1. **Layout and style: option B, "market terminal"** (in the spirit of TradingView and CoinGlass). It has a
   dark, dense left sidebar listing every page in groups with the current page highlighted, panels with thin
   borders, and figures in a fixed-width font so columns line up.
2. **A data strip from option A, along the top of every page.** It uses full labels, arrows and plain
   words. Exactly these five items:
   `Gold bar TH 58,900 ▼1,650 · USD/THB 34.05 · Fear & Greed 5 Extreme fear · BTC ETF flow +$177.1M · Next Fed 27 Jan`
3. **Dark by default, with a light theme kept.** The light theme uses today's colours: cream paper `#f7f4ee`
   and `#fffdf8`, ink `#1d1b18`, red accent `#a3271f`, and the existing section colours. Both themes share
   the same layout.
4. **Build approach: restyle the existing front end in place.** Keep plain HTML, CSS and JavaScript served by
   the FastAPI app, with no framework and no build step. Rejected: rebuilding in React/Tailwind (a new
   toolchain for the same visible result) and a CSS-only reskin (it can't produce a sidebar, strip or tab
   bar).

## Goals

- A new app shell on every page: sidebar (desktop), data strip, page header showing the page name and data
  freshness, and a bottom tab bar (phone).
- Every existing page and dialog restyled to the terminal look in both themes.
- A phone layout designed for the phone, not squeezed from the desktop.
- Every figure shows its date or time. Every chart marks its newest day.
- Developer details moved off the main pages.

## Non-goals

- No new data sources, API endpoints or pages. Fear & Greed stays a panel on Crypto Prices. (The mockup
  showed it as its own sidebar item; see the sidebar section below.)
- No change to server behaviour, the feeds, the Telegram messages or the database.
- No restyling of the inside of TradingView's widgets beyond their own dark and light options.
- No framework, bundler or npm dependency.

## Anti-goals (a failure even if it works)

- Losing any feature or keyboard shortcut that works today.
- Slower first paint on the phone. Avoid big new font files: one mono family at 2 weights at most.
- Figures without a date that could be mistaken for today's.
- Text that's hard to read: body text must meet WCAG AA contrast in both themes.

## Constraints

- The front end is about 2,000 lines in `web/` (index.html, style.css, app.js, prices.js, etf.js,
  fedwatch.js, feargreed.js, goldth.js, summary.js, reader.js, keys.js). All text is inserted with
  `textContent` and never `innerHTML`, and that rule stays.
- Project rule: files stay under 500 lines. `style.css` (385 lines) will grow, so split it, for example into
  `web/css/base.css` (colours, fonts, shell), `web/css/pages.css` (market pages) and `web/css/news.css`
  (list, reader, dialogs). The builder may pick the split.
- Scripts and styles are cache-busted with `?v=26`. Bump to `?v=27` so phones load the new files.
- The app is used from an iPhone home-screen icon through `tailscale serve`, so layout must respect the
  safe area (`env(safe-area-inset-bottom)` under the tab bar).
- `tests/test_market_pages_listed.py` parses `index.html` for `id="market-tabs"` buttons and checks the docs
  name every market page. It must be updated to the new sidebar markup, keeping the same guarantees: every
  `PRICE_PAGES` entry has exactly one nav button with a `title`, and is named in the docs.
- `keys.js` builds its section order from `.tabs [data-view]` (news tabs only). The shortcuts 1–7 and ← →
  must keep moving between the 7 news sections in the new markup.

## The design

### App shell

```
┌──────────┬──────────────────────────────────────────────────────────────┐
│ News     │ Gold bar TH 58,900 ▼1,650 · USD/THB 34.05 · F&G 5 ... ● 09:32 ⟳ ☾│ ← data strip
│ Forum    ├──────────────────────────────────────────────────────────────┤
│          │ US spot Bitcoin ETFs   Totals 9 Dec close · funds 10 Dec      │ ← page header
│ OVERVIEW │                                                              │
│ Summary  │  page content (panels)                                       │
│ CRYPTO   │                                                              │
│ ...      │                                                              │
└──────────┴──────────────────────────────────────────────────────────────┘
```

**Sidebar (≥ 900 px wide).** About 180 px wide, fixed while the page scrolls. The logo is the "News Forum"
wordmark in small text. Groups and items keep every current page and its current name:

| Group | Items (view id) |
|---|---|
| Overview | Summary (`summary`) |
| Crypto | Crypto Prices (`prices`), BTC ETF (`etf`) |
| Markets | Stock Prices (`stocks`), Gold TH Price (`goldth`), Currency to THB (`currency`) |
| Macro | FedWatch (`fedwatch`), Economic Calendar (`calendar`) |
| News | Today, World, Business, Crypto & Investing, Asia, AI, Saved, each with its unread count |
| (bottom) | Source status, Keyboard shortcuts |

The current item is highlighted: a lighter background and a 2 px accent bar on the left. Market items keep
their existing `title` tooltips. Fear & Greed is not its own item. Its value is in the data strip and it
stays on Crypto Prices.

**Data strip (every page, both layouts).** It shows the five items from decision 2, in that order:

| Item | Source | Shown as |
|---|---|---|
| Gold bar TH | `/api/goldth` `latest.bar_sell`, `latest.change_today` | `58,900 ▼1,650` (▲ green or ▼ red) |
| USD/THB | `/api/goldth` newest round's `thb` | `34.05`. Tooltip: "Baht per dollar used in the Gold Traders Association's latest price" |
| Fear & Greed | `/api/feargreed` `current.value`, `current.label` | `5 Extreme fear` (colour by zone) |
| BTC ETF flow | `/api/etf` `totals.net_inflow` | `+$177.1M` (green or red). Tooltip has its date |
| Next Fed | `/api/fedwatch` `next.date` (the meeting's last day; `next.decision` is the exact UTC time) | `27 Jan` |

**Dates in the strip.** An item whose figure is not from today (Bangkok date) shows its date, visible and
muted, after the value. Phones never show tooltips, so the date can't live in one.

- BTC ETF flow is always a past US trading day, so it always shows a date: `BTC ETF flow +$177.1M 9 Dec`.
- Gold shows its date only when there is no announcement yet today. The change shown is that day's change
  (`58,900 ▼1,650 10 Dec`).
- Fear & Greed shows its date only when the reading isn't today's.
- USD/THB follows the gold item's date. Next Fed is already a future date.

The same rule applies to "Markets at a glance" on news pages. *My call.*

Each item links to its page. The strip loads with the page and re-checks every 5 minutes while visible
(the same pace as Summary), and again when the app comes back into view. An item whose request fails shows
`–`, and its page shows the reason, since the strip has no room for it. Tapping the item opens that page.
A tooltip with the reason is added for desktop. The other items are unaffected. If the ETF key is missing, the ETF
item shows `Set up`, linking to the BTC ETF page. At the right end are "● Updated 09:32" (news freshness,
from today's `#updated`), the feed-health warning when there is one (today's `#health`), Refresh (an icon
button with a label for screen readers), and the theme switch (sun/moon icon, not ◐). On the phone the strip
scrolls sideways with a fade at the right edge, and its labels shorten to `Gold`, `THB`, `F&G`, `ETF`,
`Fed`. The Updated, Refresh and theme controls move into the phone's page header.

Where the code goes is the builder's call: a new `strip.js`, or sharing loaders with `summary.js`. Summary
and the strip should not both fetch the same endpoint at the same moment, so share one in-memory answer if
it's easy.

**Page header.** The page name in about 18 px semibold, then a muted line of freshness and source (for
example "Totals 9 Dec close · funds 10 Dec · SoSoValue"). News pages show "380 stories from 25 sources".
This replaces the masthead, the dateline and the tagline. Today's date moves to the Summary page's header,
which already shows it.

### Phone (< 900 px)

- No sidebar. A bottom tab bar has four tabs: **Summary · Markets · News · Saved**, with simple line icons
  and labels, and the current tab in the accent colour. It is padded for the home-indicator safe area.
- **Markets** opens the last market page used (BTC ETF the first time). A sideways-scrolling chip row under
  the page header lists every market page.
- **News** opens the last news section used (Today the first time), with a chip row listing the sections.
- The phone header has the page name on the left and Updated, Refresh and theme on the right. Under them is
  the same muted freshness and source line as on desktop, wrapping to a second line if needed. The
  feed-health warning ("● N sources down", which opens Source status) sits in this header on the phone,
  next to Updated, so a down source is never missed. *My call.* Source status
  and Keyboard shortcuts (shortcuts mean little on a phone) sit at the bottom of the Summary page.
- Stat tiles go 2 per row (not 1). Wide tables (ETF funds, gold rounds) scroll sideways inside their panel,
  with a right-edge fade so it's clear they scroll. The first column (ticker or time) stays put.

### Look

| | Dark (default) | Light |
|---|---|---|
| Page background | `#0b0e13` | `#f7f4ee` |
| Panels | `#11161d`, border `#1d242e` | `#fffdf8`, border `#ded8cc` |
| Sidebar and strip | `#0f1319` | `#f4ede1` |
| Text, soft, muted | `#e8edf3` / `#9aa5b3` / `#6b7685` | `#1d1b18` / `#57524a` / `#8a847a` |
| Accent (current item, links) | `#3b82f6` | `#a3271f` |
| Up / down | `#22c55e` / `#f05252` | `#0b7a52` / `#a3271f` |
| Section colours | today's dark set | today's light set |

The builder should check every text and background pair for AA contrast and adjust shades within the
same hue if one fails.

- **Fonts.** Inter for the interface in both themes. Figures (stat tiles, table numbers, the strip) use a
  fixed-width face: JetBrains Mono 400/500 from Google Fonts, already loaded the same way as Inter, or
  Inter's `tabular-nums` if the builder finds the mono font hurts phone load. The reader keeps Newsreader
  serif for article body text in both themes, because long reading is easier in it. Headings elsewhere are
  Inter, and Newsreader is no longer used for page titles. *My call; see the list at the end.*
- **Spacing.** One 4 px-based scale (4, 8, 12, 16, 24). Panels have an 8 px radius, 10–12 px padding and
  10–14 px gaps.
- **Buttons.** Primary (accent fill), secondary (panel and border) and ghost. Icon buttons are 32 px square
  with an `aria-label`. No bare glyph buttons.
- **Theme.** A theme saved in `localStorage` wins. With nothing saved, the app is dark. It no longer follows
  the system setting, because the owner chose dark by default. Remove the `prefers-color-scheme` block.
  TradingView widgets keep getting the current theme (today's `currentTheme()` / `applyTheme`).

### Pages

Every page keeps its current content, data and behaviour. Only the frame and styling change.

- **News sections (Today … Saved).** Each story is a row: the section label in its colour and small caps,
  the source and time (muted), a 15 px semibold headline, a one-line summary when there is one, and a
  thumbnail on the right when the story has an image. Read stories are dimmed. Save and read/unread
  controls stay on each row, shown as icon buttons on hover and always on the phone. The toolbar (search,
  source filter, Hide read, Mark all as read) becomes one compact row under the page header. On desktop a
  right column (about 230 px) shows **Markets at a glance** (the strip's five figures as a list) and a small
  daily ETF flow chart. The column is hidden under 1200 px. The "new stories" bar, feed alert and empty state
  are restyled as panels. *The mockup showed section chips on desktop; they're dropped because the sidebar
  already lists the sections.*
- **Summary.** Its four cards (Thai gold, Fear & Greed, Fed funds rate, BTC ETF) become panels in a 2×2 grid
  (1 column on the phone). Each keeps its "Open →" link.
- **BTC ETF.** Four stat tiles, the daily-flow panel and the funds table as in `terminal-v2.html`. The
  chart caption says "newest on the right (date)" and the right-most axis label is in bold. The one-time key
  setup card stays on this page, restyled; it only shows when the key is missing.
- **FedWatch.** Next decision with countdown as a hero panel, the odds bars and later meetings as panels,
  and the "Open CME FedWatch ↗" button as a secondary button.
- **Gold TH Price.** Stat tiles, the moves list, and today's announcements table in a panel with the sticky
  first column.
- **Crypto Prices, Stock Prices, Currency to THB.** The TradingView quote widget inside a panel, in the
  current theme. The row-click day chart dialog stays. On Crypto Prices, the Fear & Greed panel is restyled
  (scale bar, ranges, chart).
- **Economic Calendar.** The TradingView calendar inside a full-height panel, in the current theme.
- **Footer notes** (the source and method paragraphs under each market page) stay as small muted text at
  the bottom of each page. They explain the data and aren't developer text.

### Dialogs and alerts

The reader, source status, keyboard shortcuts and chart dialogs become panels on a dimmed backdrop, styled
in the theme. The reader keeps its serif body and highlights. On the phone it fills the screen. The restart
alert and feed alert become panel-style banners under the strip.

### Developer text

- Remove "Feeds are listed in feeds.json" and the footer.
- Source status and Keyboard shortcuts move to the bottom of the sidebar, and on the phone to the bottom of
  Summary.
- The restart alert keeps its wording. It is a real, actionable warning.

### Files touched (expected)

- `web/index.html`: new shell (sidebar, strip, header, tab bar). Market and news buttons move into the
  sidebar, keeping `data-view` and `title`. The footer is removed. `?v=27`.
- `web/style.css`: replaced by split CSS files (see Constraints).
- `web/app.js`: `selectTab` updates the sidebar, tab bar and chip rows instead of `.tabs` and
  `#market-tabs`. The Markets drop-down code is removed. Theme default is dark. The theme icon switches.
- `web/keys.js`: section order comes from the sidebar's news items.
- `web/summary.js`, `web/etf.js`, `web/goldth.js`, `web/fedwatch.js`, `web/feargreed.js`, `web/prices.js`,
  `web/reader.js`: class names and markup they build, adjusted for the new styles. Their data logic is
  unchanged.
- New: the strip script, if it's separate.
- `tests/test_market_pages_listed.py`: read the sidebar instead of `#market-tabs`.
- `tests/test_server.py`: it requests `/static/style.css`. Point it at the new CSS file(s).
- The BTC ETF fund table keeps all 10 columns (the mockup showed 5 for space). On the phone it scrolls
  sideways with the ticker column fixed.
- Docs: `README.md` (its screenshots and the "Markets menu" wording), `docs/MARKET-PAGES.md`,
  `docs/DEVELOPER-GUIDE.md`, `docs/CHANGELOG.md`, `docs/Diagram Flow.md` where they describe the old header
  or menu.

## Left to the builder

- How to split the CSS, and whether the strip is its own script.
- Exact icons (inline SVG, no icon font or library).
- Small spacing and shade adjustments to pass contrast checks.
- Whether the sidebar collapses to icons between 900 and 1100 px.
- The order of the work, provided every step leaves a working app.

## Verification

- `pytest` passes, including the updated `test_market_pages_listed.py`.
- Each page checked in a browser at 1440 px and 390 px wide, in both themes, by screenshot, using today's
  live data.
- Keyboard shortcuts checked: 1–7, ← →, j/k, Enter, o, s, m, /, r, Esc, ?.
- On the iPhone through Tailscale: the tab bar clears the home indicator, and the strip and tables scroll
  sideways.

## Calls I made (for the owner to check)

1. The light theme keeps today's colours but uses the new fonts (Inter, with mono figures). Newsreader serif
   stays only in the reader's article text.
2. USD/THB in the strip comes from the Gold Traders Association's rate, because the app has no other baht
   figure on its own server. The Currency page's TradingView rate can differ slightly.
3. With no saved choice, the app is dark even if the phone is set to light mode.
4. Fear & Greed stays on Crypto Prices rather than getting its own sidebar item.
5. News section chips appear only on the phone. On desktop the sidebar does that job.
6. The phone tab bar has Summary, Markets, News and Saved. Source status and shortcuts sit at the bottom of
   Summary.
7. A strip figure that isn't from today shows its date next to it. The ETF flow always does, because it's
   always a past trading day. This adds a date to the strip text you picked, so no strip figure can be
   mistaken for today's.
8. On the phone, the page header keeps the freshness line and the "sources down" warning.
