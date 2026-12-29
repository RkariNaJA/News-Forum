"""Every crypto and stock price on the Crypto Prices and Stock Prices pages, for the sliding bar (/api/quotes).

The pages show TradingView widgets, whose prices never reach this app, so the bar asks the same kind of
sources the Telegram message uses: Binance for the coins (one request for all of them, the same
Binance/USDT pairs the page shows; change since 00:00 UTC, as on the Crypto Prices page) and Yahoo's
chart API for the stocks (change since the previous close); gold is Binance's PAXG (see _gold). The same Yahoo calls also get the US
Dollar Index (DXY) for Markets at a glance; it is on no page and not in the bar. The symbol lists mirror PRICE_PAGES in web/prices.js; tests/test_quotes.py checks they match.
"""
from __future__ import annotations

import json
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Callable

import httpx

from .telegram import _num   # the same "a finite number, a price above 0" check the Telegram prices use

# Binance's address for public market data: the main one, api.binance.com, refuses some countries and cloud hosts
BINANCE_URL = "https://data-api.binance.vision/api/v3/ticker/tradingDay"   # the UTC day so far, not a rolling 24 h
YAHOO_URL = "https://query1.finance.yahoo.com/v8/finance/chart/{symbol}"
TIMEOUT = 15.0
TTL = 60              # a glance bar: one refresh a minute is plenty
RETRY_AFTER = 30      # after a failure, wait this long before asking again (the last good prices stay)
YAHOO_WORKERS = 8     # Yahoo has no batch call; ask for up to this many symbols at once
HEADERS = {"User-Agent": "Mozilla/5.0 (News Forum price bar)"}

# (TradingView symbol, short label), in the Crypto Prices page's order; Binance's pair is after the colon
CRYPTO = (
    ("BINANCE:BTCUSDT", "BTC"), ("BINANCE:ETHUSDT", "ETH"), ("BINANCE:BNBUSDT", "BNB"),
    ("BINANCE:SOLUSDT", "SOL"), ("BINANCE:XRPUSDT", "XRP"), ("BINANCE:DOGEUSDT", "DOGE"),
    ("BINANCE:ADAUSDT", "ADA"), ("BINANCE:TRXUSDT", "TRX"), ("BINANCE:LTCUSDT", "LTC"),
    ("BINANCE:AVAXUSDT", "AVAX"), ("BINANCE:LINKUSDT", "LINK"), ("BINANCE:DOTUSDT", "DOT"),
    ("BINANCE:OPUSDT", "OP"), ("BINANCE:ARBUSDT", "ARB"),
)
# (TradingView symbol, Yahoo symbol, short label), in the Stock Prices page's order
STOCKS = (
    ("OANDA:XAUUSD", "GC=F", "Gold"), ("TVC:USOIL", "CL=F", "Oil"),
    ("FOREXCOM:NSXUSD", "NQ=F", "NDX"), ("FOREXCOM:SPXUSD", "ES=F", "SPX"),
    ("NASDAQ:ANT", "ANT", "ANT"), ("NASDAQ:AAPL", "AAPL", "AAPL"), ("NASDAQ:MSFT", "MSFT", "MSFT"),
    ("NASDAQ:NVDA", "NVDA", "NVDA"), ("NASDAQ:GOOGL", "GOOGL", "GOOGL"), ("NASDAQ:AMZN", "AMZN", "AMZN"),
    ("NASDAQ:META", "META", "META"), ("NASDAQ:TSLA", "TSLA", "TSLA"), ("NASDAQ:AVGO", "AVGO", "AVGO"),
    ("NYSE:TSM", "TSM", "TSM"), ("NASDAQ:AMD", "AMD", "AMD"), ("NYSE:ORCL", "ORCL", "ORCL"),
    ("NASDAQ:NFLX", "NFLX", "NFLX"), ("NASDAQ:ASML", "ASML", "ASML"), ("NASDAQ:INTC", "INTC", "INTC"),
)
# (TradingView symbol, Yahoo symbol, label) of the US Dollar Index: Markets at a glance only
DXY = ("TVC:DXY", "DX-Y.NYB", "DXY")
# The pages' display names (the bar's tooltips); the oil and index rows here are futures, not the page's prices
NAMES = {
    "BINANCE:BTCUSDT": "Bitcoin", "BINANCE:ETHUSDT": "Ethereum", "BINANCE:BNBUSDT": "BNB",
    "BINANCE:SOLUSDT": "Solana", "BINANCE:XRPUSDT": "XRP", "BINANCE:DOGEUSDT": "Dogecoin",
    "BINANCE:ADAUSDT": "Cardano", "BINANCE:TRXUSDT": "TRON", "BINANCE:LTCUSDT": "Litecoin",
    "BINANCE:AVAXUSDT": "Avalanche", "BINANCE:LINKUSDT": "Chainlink", "BINANCE:DOTUSDT": "Polkadot",
    "BINANCE:OPUSDT": "Optimism (OP)", "BINANCE:ARBUSDT": "Arbitrum (ARB)",
    "OANDA:XAUUSD": "Gold (XAU/USD)", "TVC:USOIL": "Crude oil (WTI)",
    "FOREXCOM:NSXUSD": "Nasdaq 100", "FOREXCOM:SPXUSD": "S&P 500", "NASDAQ:ANT": "Anthropic", "NASDAQ:AAPL": "Apple",
    "NASDAQ:MSFT": "Microsoft", "NASDAQ:NVDA": "Nvidia", "NASDAQ:GOOGL": "Alphabet (Google)",
    "NASDAQ:AMZN": "Amazon", "NASDAQ:META": "Meta", "NASDAQ:TSLA": "Tesla", "NASDAQ:AVGO": "Broadcom",
    "NYSE:TSM": "TSMC", "NASDAQ:AMD": "AMD", "NYSE:ORCL": "Oracle", "NASDAQ:NFLX": "Netflix",
    "NASDAQ:ASML": "ASML", "NASDAQ:INTC": "Intel",
}
TOOLTIP = {"OANDA:XAUUSD": "Gold futures (COMEX, per troy ounce)",
           "TVC:USOIL": "Crude oil futures (NYMEX WTI, per barrel)",
           "FOREXCOM:NSXUSD": "Nasdaq 100 futures (CME E-mini)", "FOREXCOM:SPXUSD": "S&P 500 futures (CME E-mini)",
           "TVC:DXY": "US Dollar Index (ICE, against six major currencies)"}

_BAD_REPLY = (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError)


class QuotesError(Exception):
    """No price at all could be read; the message is short."""


def _quote(tv: str, label: str, price: float, change: float, pct: float) -> dict:
    return {"symbol": label, "name": TOOLTIP.get(tv) or NAMES[tv], "price": price, "change": change, "pct": pct}


def _coin(tv: str, label: str, row: dict) -> dict:
    return _quote(tv, label, _num(row["lastPrice"], positive=True), _num(row["priceChange"]),
                  _num(row["priceChangePercent"]))


def _crypto_one_by_one(client: httpx.Client, pairs: list[str]) -> tuple[list[dict], list[str]]:
    """One request per coin, so a delisted or renamed pair costs only itself."""
    def one(item):
        (tv, label), pair = item
        try:
            r = client.get(BINANCE_URL, params={"symbol": pair, "timeZone": "0"})
            r.raise_for_status()
            return _coin(tv, label, r.json())
        except _BAD_REPLY:
            return None
    with ThreadPoolExecutor(max_workers=YAHOO_WORKERS) as pool:
        got = list(pool.map(one, zip(CRYPTO, pairs)))   # keeps the page's order
    return [q for q in got if q], [label for (_, label), q in zip(CRYPTO, got) if q is None]


def _crypto(client: httpx.Client) -> tuple[list[dict], list[str]]:
    pairs = [tv.split(":", 1)[1] for tv, _ in CRYPTO]
    try:
        r = client.get(BINANCE_URL, params={"symbols": json.dumps(pairs, separators=(",", ":")), "timeZone": "0"})
        if r.status_code == 400:   # Binance refuses the whole batch when one pair is unknown or delisted
            return _crypto_one_by_one(client, pairs)
        r.raise_for_status()
        rows = {row["symbol"]: row for row in r.json()}
    except _BAD_REPLY:
        return [], [label for _, label in CRYPTO]
    out, failed = [], []
    for (tv, label), pair in zip(CRYPTO, pairs):
        try:
            out.append(_coin(tv, label, rows[pair]))
        except _BAD_REPLY:
            failed.append(label)
    return out, failed


# Gold: Binance's PAXG token follows spot gold (the page shows spot XAU/USD), and its "day" can start at 22:00
# UTC, 5 pm New York, the daily close the page's change counts from. Yahoo's GC=F is a rolling futures series:
# it sits above spot, and on the day it moves to the next contract its price and previous close can come from
# different months (2026-12-11: −1.8% shown while gold was up 0.8%). It stays as the fallback.
GOLD_PAIR = "PAXGUSDT"
GOLD_DAY_START = "2"   # Binance timeZone: the trading day begins at midnight UTC+2 = 22:00 UTC
GOLD_NAME = "Gold (PAXG on Binance, follows spot gold); change since 5 pm New York"


def _gold(client: httpx.Client, tv: str, symbol: str, label: str) -> dict:
    try:
        r = client.get(BINANCE_URL, params={"symbol": GOLD_PAIR, "timeZone": GOLD_DAY_START})
        r.raise_for_status()
        return {**_coin(tv, label, r.json()), "name": GOLD_NAME}
    except _BAD_REPLY:
        return _stock(client, tv, symbol, label)   # Yahoo's gold futures


def _stock(client: httpx.Client, tv: str, symbol: str, label: str) -> dict:
    r = client.get(YAHOO_URL.format(symbol=symbol), params={"range": "1d", "interval": "1d"})
    r.raise_for_status()
    meta = r.json()["chart"]["result"][0]["meta"]
    price, prev = _num(meta["regularMarketPrice"], positive=True), _num(meta["chartPreviousClose"], positive=True)
    return _quote(tv, label, price, price - prev, (price - prev) / prev * 100)


def _stocks(client: httpx.Client) -> tuple[list[dict], dict | None, list[str]]:
    """The stocks in the page's order, the dollar index (None if it failed), and the labels that failed."""
    def one(row):
        try:
            return (_gold if row[2] == "Gold" else _stock)(client, *row)
        except _BAD_REPLY:
            return None
    rows = (*STOCKS, DXY)
    with ThreadPoolExecutor(max_workers=YAHOO_WORKERS) as pool:
        got = list(pool.map(one, rows))   # keeps the order
    *stocks, dxy = got
    return [q for q in stocks if q], dxy, [label for (_, _, label), q in zip(rows, got) if q is None]


def fetch(client: httpx.Client | None = None) -> dict:
    """{"crypto": [quote], "stocks": [quote], "dxy": quote | None, "failed": [label]}; a symbol that can't be
    read is left out (the dollar index is None)."""
    own = client is None
    client = client or httpx.Client(timeout=TIMEOUT, headers=HEADERS, follow_redirects=True)
    try:
        crypto, bad_crypto = _crypto(client)
        stocks, dxy, bad_stocks = _stocks(client)
    finally:
        if own:
            client.close()
    if not crypto and not stocks and not dxy:
        raise QuotesError("Couldn't read any prices from Binance or Yahoo")
    return {"crypto": crypto, "stocks": stocks, "dxy": dxy, "failed": bad_crypto + bad_stocks}


class Quotes:
    """Reuses the last answer for TTL seconds, keeps showing it if a later fetch fails, and waits
    RETRY_AFTER seconds after a failure so page opens can't hammer Binance and Yahoo."""

    def __init__(self, get: Callable[..., dict] = fetch, clock: Callable[[], float] = time.time):
        self._get, self._clock = get, clock
        self._hit: tuple[float, dict] | None = None
        self._fail: tuple[float, str] | None = None
        self._lock = threading.Lock()

    def snapshot(self) -> dict:
        with self._lock:
            now = self._clock()
            fresh = self._hit is not None and now - self._hit[0] < TTL
            waiting = self._fail is not None and now - self._fail[0] < RETRY_AFTER
            if not fresh and not waiting:
                try:
                    self._hit = (now, self._get(None))
                    self._fail = None
                except QuotesError as exc:
                    self._fail = (now, str(exc))
            hit, fail = self._hit, self._fail
        base = {"crypto": [], "stocks": [], "dxy": None, "failed": [], "error": fail[1] if fail else None, "as_of": None}
        if hit is None:
            return base
        return {**base, **hit[1], "as_of": datetime.fromtimestamp(hit[0], timezone.utc).isoformat()}
