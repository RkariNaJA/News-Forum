// News Forum price pages (Crypto Prices / Stock Prices). Loaded before app.js; uses its $ and el helpers at run time.
// ---- Crypto Prices / Stock Prices / Currency to THB: TradingView's free "Market Quotes" widget ----
// A page with `chart` also shows that symbol's Advanced Chart under the table.
// Each page is picked from the "Markets" drop-down at the top right (index.html). Symbols are TradingView "EXCHANGE:TICKER" names.
const PRICE_PAGES = {
  summary: { section: "#summary", mount: () => mountSummary() },     // summary.js, today's figures and headlines
  etf: { section: "#etf", mount: () => mountEtf() },                // etf.js
  fedwatch: { section: "#fedwatch", mount: () => mountFedWatch() },  // fedwatch.js
  goldth: { section: "#goldth", mount: () => mountGoldTh() },        // goldth.js
  calendar: { section: "#calendar", mount: () => mountCalendar() },  // below, TradingView's Economic Calendar
  prices: {
    group: "Crypto",
    link: "https://www.tradingview.com/markets/cryptocurrencies/",
    detail: "in US dollars (Binance, against USDT). Change is since the start of the day (UTC).",
    symbols: [
      ["BINANCE:BTCUSDT", "Bitcoin"], ["BINANCE:ETHUSDT", "Ethereum"], ["BINANCE:BNBUSDT", "BNB"],
      ["BINANCE:SOLUSDT", "Solana"], ["BINANCE:XRPUSDT", "XRP"], ["BINANCE:DOGEUSDT", "Dogecoin"],
      ["BINANCE:ADAUSDT", "Cardano"], ["BINANCE:TRXUSDT", "TRON"], ["BINANCE:LTCUSDT", "Litecoin"],
      ["BINANCE:AVAXUSDT", "Avalanche"], ["BINANCE:LINKUSDT", "Chainlink"], ["BINANCE:DOTUSDT", "Polkadot"],
      ["BINANCE:OPUSDT", "Optimism (OP)"], ["BINANCE:ARBUSDT", "Arbitrum (ARB)"],
    ],
  },
  stocks: {
    group: "Tech stocks",
    link: "https://www.tradingview.com/markets/stocks-usa/",
    detail: "Gold (XAU/USD, spot, per troy ounce), crude oil (WTI, per barrel), the Nasdaq 100 and S&P 500 (FOREX.com's near-24-hour prices that track each index) and US-listed tech stocks, in US dollars. A small D next to a price means it is delayed (free stock data is not real-time). Change is since the previous close; outside US trading hours the last price is shown.",
    symbols: [
      ["OANDA:XAUUSD", "Gold (XAU/USD)"], ["TVC:USOIL", "Crude oil (WTI)"],
      ["FOREXCOM:NSXUSD", "Nasdaq 100"], ["FOREXCOM:SPXUSD", "S&P 500"],   // the official NDX / SPX show no data in the free widget
      ["NASDAQ:ANT", "Anthropic"], ["NASDAQ:AAPL", "Apple"], ["NASDAQ:MSFT", "Microsoft"], ["NASDAQ:NVDA", "Nvidia"],
      ["NASDAQ:GOOGL", "Alphabet (Google)"], ["NASDAQ:AMZN", "Amazon"], ["NASDAQ:META", "Meta"],
      ["NASDAQ:TSLA", "Tesla"], ["NASDAQ:AVGO", "Broadcom"], ["NYSE:TSM", "TSMC"],
      ["NASDAQ:AMD", "AMD"], ["NYSE:ORCL", "Oracle"], ["NASDAQ:NFLX", "Netflix"],
      ["NASDAQ:ASML", "ASML"], ["NASDAQ:INTC", "Intel"],
    ],
  },
  currency: {
    group: "Thai baht",
    link: "https://www.tradingview.com/symbols/USDTHB/",
    detail: "in Thai baht for one unit of each currency (FX_IDC: interbank rates, not a bank's buying or selling rates). "
      + "The yen is per 1 yen; Thai banks quote it per 100 yen, so multiply by 100 to compare. "
      + "Change is since the previous daily close. The chart below is the US Dollar Index (DXY) on daily candles; change the interval in its toolbar.",
    symbols: [
      ["FX_IDC:USDTHB", "USD to THB (Dollar)"], ["FX_IDC:JPYTHB", "JPY to THB (Yen)"],
      ["FX_IDC:EURTHB", "EUR to THB (Euro)"], ["FX_IDC:GBPTHB", "GBP to THB (Pound)"],
    ],
    chart: "CAPITALCOM:DXY",   // the US Dollar Index; TVC:DXY and ICEUS:DX1! show "not available" in the free widget
  },
};
let pricesShown = null;   // "view/theme" of the widget on screen; it live-updates by itself

function currentTheme() {
  return document.documentElement.dataset.theme || "dark";
}

function mountPrices(view) {
  const page = PRICE_PAGES[view];
  if (page.mount) { page.mount(); return; }   // a page with its own section, not a TradingView table
  setPageSub(view, "Live from TradingView");
  $("#fng").hidden = view !== "prices";        // the Fear & Greed panel (feargreed.js) is on Crypto Prices only
  if (view === "prices") mountFearGreed();
  const theme = currentTheme();
  if (pricesShown === `${view}/${theme}`) return;
  pricesShown = `${view}/${theme}`;
  $("#prices-source").href = page.link;
  $("#prices-detail").textContent = page.detail;
  const box = tvWidget("", "market-quotes", {
    width: "100%", height: 36 * page.symbols.length + 110, locale: "en", colorTheme: theme, isTransparent: true,
    showSymbolLogo: true,
    symbolsGroups: [{ name: page.group, symbols: page.symbols.map(([name, displayName]) => ({ name, displayName })) }],
  }, () => {
    pricesShown = null;   // try again the next time the page is opened
    $("#prices-widget").replaceChildren(tvFallback(`${page.group} prices`, page.link));
  });
  $("#prices-widget").replaceChildren(box, rowButtons(page));
  $("#prices-chart").hidden = !page.chart;
  $("#prices-chart").replaceChildren(...(page.chart ? [chartWidget(page.chart, theme)] : []));
}

// ---- TradingView's widgets, and what shows when one can't load ----
// Each widget is a script from s3.tradingview.com that draws an iframe. When the script can't load
// (offline, blocked by a content blocker) or hasn't drawn its frame after TV_WAIT ms, the box would stay
// blank, so onFail swaps in a note with a link to the same thing on tradingview.com. A frame that loads
// but shows TradingView's own error inside is theirs: this page can't see into it.
const TV_WAIT = 20000;

function tvWidget(cls, kind, config, onFail) {
  const box = el("div", `tradingview-widget-container ${cls}`.trim());
  const script = document.createElement("script");
  script.src = `https://s3.tradingview.com/external-embedding/embed-widget-${kind}.js`;
  script.async = true;
  script.textContent = JSON.stringify(config);
  let failed = false;
  const fail = () => {
    if (failed || !box.isConnected || box.querySelector("iframe")) return;   // gone, or drawn after all
    failed = true;
    onFail();
  };
  script.addEventListener("error", fail);
  setTimeout(fail, TV_WAIT);
  box.append(el("div", `tradingview-widget-container__widget ${cls}`.trim()), script);
  return box;
}

function tvFallback(what, link) {
  const note = el("div", "tv-fallback");
  note.append(el("p", null, `TradingView's ${what} didn't load. It may be offline, or blocked on this device.`));
  const a = el("a", "btn", "Open on TradingView ↗");
  a.href = link; a.target = "_blank"; a.rel = "noopener noreferrer";
  note.append(a);
  return note;
}

function tvChartLink(symbol) {
  return `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(symbol)}`;
}

// ---- Economic Calendar: TradingView's free "Economic Calendar" widget (the same data as
// https://www.tradingview.com/economic-calendar/). Times show in this PC's time zone. ----
const CALENDAR_COUNTRIES = "us,eu,gb,de,fr,it,jp,cn,kr,in,id,th,au,ca,br,mx,za,tr,sa,ru,ar";
let calendarShown = null;   // theme of the widget on screen; it updates by itself

function mountCalendar() {
  setPageSub("calendar", "TradingView Economic Calendar");
  const theme = currentTheme();
  if (calendarShown === theme) return;
  calendarShown = theme;
  const box = tvWidget("calendar-widget", "events", {
    width: "100%", height: "100%", locale: "en", colorTheme: theme, isTransparent: true,
    importanceFilter: "-1,0,1", countryFilter: CALENDAR_COUNTRIES,
  }, () => {
    calendarShown = null;
    $("#calendar-widget").replaceChildren(tvFallback("Economic Calendar", "https://www.tradingview.com/economic-calendar/"));
  });
  $("#calendar-widget").replaceChildren(box, calendarHeads());
}

// The widget's three number columns have no headings, and its frame is from tradingview.com, so this
// page can't add any inside it. These labels sit over the empty right side of its top bar, lined up
// with the columns by css/pages.css (wide layout only: below 700px the widget labels each value itself).
function calendarHeads() {
  const heads = el("div", "calendar-heads");
  heads.setAttribute("aria-hidden", "true");
  for (const name of ["Actual", "Forecast", "Previous"]) heads.append(el("span", null, name));
  return heads;
}

// ---- click a row → day chart pop-up ----
// The quotes table is an iframe from tradingview.com, so this page can't see clicks inside it (they would
// open a new TradingView tab). Invisible buttons laid over its rows catch the clicks instead.
const QUOTE_ROW = { top: 52, height: 35.8 };   // measured from the widget; the same at every page width

function rowButtons(page) {
  const layer = el("div", "quote-rows");
  layer.style.top = `${QUOTE_ROW.top}px`;
  for (const [symbol, name] of page.symbols) {
    const b = el("button", "quote-row");
    b.type = "button";
    b.style.height = `${QUOTE_ROW.height}px`;
    b.title = `${name}: open the day chart`;
    b.setAttribute("aria-label", `Day chart: ${name}`);
    b.addEventListener("click", () => openChart(symbol, name));
    layer.append(b);
  }
  return layer;
}

// TradingView's free "Advanced Chart" widget, on daily candles (interval "D").
function openChart(symbol, name) {
  $("#chart-title").textContent = name;
  $("#chart-symbol").textContent = `${symbol} · Day chart`;
  $("#chart-box").replaceChildren(chartWidget(symbol, currentTheme()));
  $("#chart-dialog").showModal();
}

function chartWidget(symbol, theme) {
  const box = tvWidget("chart-widget", "advanced-chart", {
    autosize: true, symbol, interval: "D", timezone: "Etc/UTC", theme, style: "1",
    locale: "en", allow_symbol_change: false, hide_side_toolbar: true, save_image: false, calendar: false,
    support_host: "https://www.tradingview.com",
  }, () => {
    if (box.parentNode === $("#prices-chart")) pricesShown = null;
    box.replaceWith(tvFallback("chart", tvChartLink(symbol)));
  });
  return box;
}

function closeChart() { $("#chart-dialog").close(); }

addEventListener("DOMContentLoaded", () => {   // after app.js, whose $ helper this uses
  const dlg = $("#chart-dialog");
  $("#chart-close").addEventListener("click", closeChart);
  dlg.addEventListener("click", (e) => { if (e.target === dlg) closeChart(); });   // backdrop
  dlg.addEventListener("close", () => $("#chart-box").replaceChildren());          // stop the chart
});
