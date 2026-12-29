"""news/quotes.py: every crypto (Binance) and stock (Yahoo) price for the sliding bar, and /api/quotes."""
import json
import re
from pathlib import Path

import httpx
import pytest

from news import quotes
from news.quotes import CRYPTO, STOCKS, Quotes, QuotesError, fetch
from news.server import create_app
from test_server import local_client

ROOT = Path(__file__).resolve().parent.parent


def binance_rows(symbols):
    return [{"symbol": s, "lastPrice": "100.5", "priceChange": "-1.5", "priceChangePercent": "-1.47"} for s in symbols]


def yahoo_reply(price=110.0, prev=100.0):
    return {"chart": {"result": [{"meta": {"regularMarketPrice": price, "chartPreviousClose": prev}}]}}


def client(handler):
    return httpx.Client(transport=httpx.MockTransport(handler))


def happy(seen=None, yahoo_fail=(), binance_fail=()):
    def handler(req: httpx.Request):
        if seen is not None:
            seen.append(req)
        if req.url.host == "data-api.binance.vision":
            if "symbol" in req.url.params:   # one pair: gold's PAXG
                if req.url.params["symbol"] in binance_fail:
                    return httpx.Response(503, text="down")
                return httpx.Response(200, json=binance_rows([req.url.params["symbol"]])[0])
            return httpx.Response(200, json=binance_rows(json.loads(req.url.params["symbols"])))
        symbol = req.url.path.rsplit("/", 1)[-1]
        if symbol in yahoo_fail:
            return httpx.Response(404, text="not found")
        return httpx.Response(200, json=yahoo_reply())
    return handler


def test_binance_batch_one_request():
    seen = []
    out = fetch(client(happy(seen)))
    calls = [r for r in seen if r.url.host == "data-api.binance.vision" and "symbols" in r.url.params]   # the coins
    assert len(calls) == 1 and calls[0].url.path == "/api/v3/ticker/tradingDay"
    assert calls[0].url.params["timeZone"] == "0"   # change since 00:00 UTC, like the Crypto Prices page
    assert json.loads(calls[0].url.params["symbols"]) == [tv.split(":")[1] for tv, _ in CRYPTO]
    btc = out["crypto"][0]
    assert btc["symbol"] == "BTC" and btc["name"] == "Bitcoin"
    assert (btc["price"], btc["change"], btc["pct"]) == (100.5, -1.5, -1.47)
    assert [q["symbol"] for q in out["crypto"]] == [label for _, label in CRYPTO]


def test_yahoo_change_since_previous_close():
    out = fetch(client(happy()))
    aapl = next(q for q in out["stocks"] if q["symbol"] == "AAPL")
    assert aapl["price"] == 110.0 and aapl["change"] == pytest.approx(10.0) and aapl["pct"] == pytest.approx(10.0)
    assert out["stocks"][0]["symbol"] == "Gold"


def test_failed_symbol_left_out_others_kept():
    out = fetch(client(happy(yahoo_fail=("INTC",))))
    assert "INTC" not in [q["symbol"] for q in out["stocks"]]
    assert out["failed"] == ["INTC"]
    assert len(out["stocks"]) == len(STOCKS) - 1 and len(out["crypto"]) == len(CRYPTO)


def test_everything_failing_raises():
    with pytest.raises(QuotesError):
        fetch(client(lambda req: httpx.Response(503, text="down")))


def test_snapshot_reuses_60s_retries_after_30s_and_keeps_last_good():
    now = [0.0]
    calls = []
    answers = [{"crypto": [{"symbol": "BTC"}], "stocks": [], "failed": []}]

    def get(_client):
        calls.append(now[0])
        if len(calls) == 2:
            raise QuotesError("Binance and Yahoo both failed")
        return answers[0]

    q = Quotes(get=get, clock=lambda: now[0])
    assert q.snapshot()["crypto"] == [{"symbol": "BTC"}]
    now[0] = 59; q.snapshot(); assert len(calls) == 1
    now[0] = 60; snap = q.snapshot(); assert len(calls) == 2
    assert snap["crypto"] == [{"symbol": "BTC"}] and snap["error"]
    now[0] = 89; q.snapshot(); assert len(calls) == 2
    now[0] = 90; snap = q.snapshot(); assert len(calls) == 3 and snap["error"] is None


def test_endpoint_shape(tmp_path):
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": []}), encoding="utf-8")
    fake = Quotes(get=lambda c: {"crypto": [], "stocks": [{"symbol": "AAPL"}], "failed": ["INTC"]})
    r = local_client(create_app(feeds, tmp_path / "news.db", quotes=fake)).get("/api/quotes")
    assert r.status_code == 200
    assert set(r.json()) == {"crypto", "stocks", "dxy", "failed", "error", "as_of"}
    assert r.json()["failed"] == ["INTC"]


def page_symbols(js: str, page: str) -> list[tuple[str, str]]:
    """The [TradingView symbol, name] rows of one PRICE_PAGES entry, whatever the exchange or symbol shape."""
    body = js[js.index(f"  {page}: {{"):]
    body = body[:body.index("\n  },")]
    body = body[body.index("symbols:"):]
    rows = re.findall(r'\["([A-Z_]+:[^"]+)",\s*"([^"]+)"\]', body)
    assert len(rows) == body.count('["'), f"{page}: a symbols row this test can't read"
    return rows


def test_page_symbols_reads_every_row_shape():
    js = """  prices: {
    symbols: [
      ["BINANCE:1INCHUSDT", "1inch"], ["NYSE:BRK.B", "Berkshire"],  ["AMEX:SPY",   "S&P 500 ETF"],
    ],
  },"""
    assert page_symbols(js, "prices") == [("BINANCE:1INCHUSDT", "1inch"), ("NYSE:BRK.B", "Berkshire"),
                                          ("AMEX:SPY", "S&P 500 ETF")]


def test_symbols_match_the_price_pages():
    js = (ROOT / "web" / "prices.js").read_text(encoding="utf-8")

    assert [tv for tv, _ in page_symbols(js, "prices")] == [tv for tv, _ in CRYPTO]
    assert [tv for tv, _ in page_symbols(js, "stocks")] == [tv for tv, _, _ in STOCKS]
    assert dict(page_symbols(js, "prices") + page_symbols(js, "stocks")) == quotes.NAMES   # same display names


def test_oil_comes_right_after_gold():
    js = (ROOT / "web" / "prices.js").read_text(encoding="utf-8")

    assert STOCKS[:2] == (("OANDA:XAUUSD", "GC=F", "Gold"), ("TVC:USOIL", "CL=F", "Oil"))
    assert page_symbols(js, "stocks")[1] == ("TVC:USOIL", "Crude oil (WTI)")


def test_dxy_from_yahoo_for_the_glance_not_the_bar():
    seen = []
    out = fetch(client(happy(seen)))
    assert any(r.url.path.endswith("/DX-Y.NYB") for r in seen)
    assert out["dxy"]["symbol"] == "DXY" and out["dxy"]["price"] == 110.0
    assert out["dxy"]["pct"] == pytest.approx(10.0)
    assert "DXY" not in [q["symbol"] for q in out["stocks"]]


def test_dxy_failing_is_none_and_listed():
    out = fetch(client(happy(yahoo_fail=("DX-Y.NYB",))))
    assert out["dxy"] is None and out["failed"] == ["DXY"]


def test_indices_come_after_gold_and_oil():
    js = (ROOT / "web" / "prices.js").read_text(encoding="utf-8")

    assert STOCKS[2:4] == (("FOREXCOM:NSXUSD", "NQ=F", "NDX"), ("FOREXCOM:SPXUSD", "ES=F", "SPX"))
    assert page_symbols(js, "stocks")[2:4] == [("FOREXCOM:NSXUSD", "Nasdaq 100"), ("FOREXCOM:SPXUSD", "S&P 500")]


def test_one_bad_coin_falls_back_to_one_request_per_coin():
    seen = []
    def handler(req):
        seen.append(req)
        if req.url.host == "data-api.binance.vision":
            if "symbols" in req.url.params:   # the batch: Binance refuses all of it for one unknown pair
                return httpx.Response(400, json={"code": -1121, "msg": "Invalid symbol."})
            if req.url.params["symbol"] == "OPUSDT":
                return httpx.Response(400, json={"code": -1121, "msg": "Invalid symbol."})
            return httpx.Response(200, json=binance_rows([req.url.params["symbol"]])[0])
        return httpx.Response(200, json=yahoo_reply())
    out = fetch(client(handler))
    assert [q["symbol"] for q in out["crypto"]] == [label for _, label in CRYPTO if label != "OP"]
    assert out["failed"] == ["OP"]
    singles = [r for r in seen if r.url.host == "data-api.binance.vision" and "symbol" in r.url.params
               and r.url.params["symbol"] != "PAXGUSDT"]
    assert len(singles) == len(CRYPTO) and all(r.url.params["timeZone"] == "0" for r in singles)


def test_binance_down_does_not_retry_coin_by_coin():
    seen = []
    def handler(req):
        seen.append(req)
        if req.url.host == "data-api.binance.vision":
            return httpx.Response(503, text="down")
        return httpx.Response(200, json=yahoo_reply())
    out = fetch(client(handler))
    coins = [r for r in seen if r.url.host == "data-api.binance.vision" and r.url.params.get("symbol") != "PAXGUSDT"]
    assert out["crypto"] == [] and len(coins) == 1


def test_gold_is_paxg_since_the_new_york_close_like_the_page():
    seen = []
    out = fetch(client(happy(seen)))
    gold = out["stocks"][0]
    assert gold["symbol"] == "Gold" and (gold["price"], gold["change"], gold["pct"]) == (100.5, -1.5, -1.47)
    assert "PAXG" in gold["name"]
    paxg = [r for r in seen if r.url.params.get("symbol") == "PAXGUSDT"]
    assert len(paxg) == 1 and paxg[0].url.path == "/api/v3/ticker/tradingDay"
    assert paxg[0].url.params["timeZone"] == "2"   # the day starts 22:00 UTC: 5 pm New York, gold's daily close
    assert not any(r.url.path.endswith("/GC=F") for r in seen)   # Yahoo's futures only as a fallback


def test_gold_falls_back_to_yahoo_futures_when_paxg_fails():
    out = fetch(client(happy(binance_fail=("PAXGUSDT",))))
    gold = out["stocks"][0]
    assert gold["symbol"] == "Gold" and gold["price"] == 110.0 and "futures" in gold["name"]
    assert "Gold" not in out["failed"]



def test_story_price_chips_use_the_symbols_priced_here():
    """web/story-data.js: each chip's label is a quote this module returns, and its chart is that row's chart."""
    js = (ROOT / "web" / "story-data.js").read_text(encoding="utf-8")
    chips = re.findall(r'group: "(crypto|stocks|dxy)", sym: "([^"]+)", tv: "([^"]+)"', js)
    assert len(chips) >= 30
    labels = {"crypto": {label: tv for tv, label in CRYPTO},
              "stocks": {label: tv for tv, _, label in STOCKS}}
    for group, sym, tv in chips:
        if group == "dxy":
            assert (sym, tv) == ("DXY", "CAPITALCOM:DXY")   # the chart Currency to THB shows; TVC:DXY won't draw
        else:
            assert labels[group].get(sym) == tv, (group, sym, tv)
