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


def happy(seen=None, yahoo_fail=()):
    def handler(req: httpx.Request):
        if seen is not None:
            seen.append(req)
        if req.url.host == "api.binance.com":
            return httpx.Response(200, json=binance_rows(json.loads(req.url.params["symbols"])))
        symbol = req.url.path.rsplit("/", 1)[-1]
        if symbol in yahoo_fail:
            return httpx.Response(404, text="not found")
        return httpx.Response(200, json=yahoo_reply())
    return handler


def test_binance_batch_one_request():
    seen = []
    out = fetch(client(happy(seen)))
    calls = [r for r in seen if r.url.host == "api.binance.com"]
    assert len(calls) == 1 and calls[0].url.path == "/api/v3/ticker/24hr"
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
    assert set(r.json()) == {"crypto", "stocks", "failed", "error", "as_of"}
    assert r.json()["failed"] == ["INTC"]


def test_symbols_match_the_price_pages():
    js = (ROOT / "web" / "prices.js").read_text(encoding="utf-8")

    def page_symbols(page):
        body = js[js.index(f"  {page}: {{"):]
        body = body[:body.index("\n  },")]
        return re.findall(r'\["((?:BINANCE|NASDAQ|NYSE|OANDA):[A-Z]+)", "([^"]+)"\]', body)

    assert [tv for tv, _ in page_symbols("prices")] == [tv for tv, _ in CRYPTO]
    assert [tv for tv, _ in page_symbols("stocks")] == [tv for tv, _, _ in STOCKS]
    assert dict(page_symbols("prices") + page_symbols("stocks")) == quotes.NAMES   # same display names
