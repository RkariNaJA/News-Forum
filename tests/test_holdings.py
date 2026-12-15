import json
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from news.holdings import ASSETS, THAI_GOLD, clean_amount
from news.server import create_app
from news.store import Store

ROOT = Path(__file__).resolve().parent.parent
NOW = datetime(2026, 12, 15, 12, 0, tzinfo=timezone.utc)


def test_assets_are_thai_gold_the_coins_and_the_stocks():
    assert ASSETS[0] == THAI_GOLD
    assert {"BTC", "ETH", "OP", "NVDA", "AAPL", "ANT"} <= set(ASSETS)
    assert not {"Gold", "Oil", "NDX", "SPX", "DXY"} & set(ASSETS)   # prices, not things to own here


def test_the_page_offers_the_same_assets():
    js = (ROOT / "web" / "holdings.js").read_text(encoding="utf-8")
    block = js[js.index("const HOLDING_ASSETS"):js.index("];", js.index("const HOLDING_ASSETS"))]
    assert tuple(re.findall(r'id: "([^"]+)"', block)) == ASSETS


def test_amounts_must_be_positive_finite_and_not_huge():
    assert clean_amount(0.05) == 0.05 and clean_amount(2) == 2.0
    for bad in (0, -1, float("nan"), float("inf"), 1e10):
        assert clean_amount(bad) is None


def test_store_keeps_one_amount_per_asset_in_the_order_added(tmp_path):
    s = Store(tmp_path / "news.db")
    s.set_holding("BTC", 0.05, now=NOW)
    s.set_holding(THAI_GOLD, 2, now=NOW + timedelta(seconds=1))
    s.set_holding("BTC", 0.07, now=NOW + timedelta(seconds=2))   # a new amount, same place in the list
    assert s.holdings() == [{"asset": "BTC", "amount": 0.07}, {"asset": THAI_GOLD, "amount": 2.0}]
    assert s.remove_holding("BTC") and not s.remove_holding("BTC")
    assert s.holdings() == [{"asset": THAI_GOLD, "amount": 2.0}]


@pytest.fixture
def client(tmp_path):
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": []}), encoding="utf-8")
    return TestClient(create_app(feeds, tmp_path / "news.db", fetcher=lambda todo: {}), base_url="http://127.0.0.1:8770")


def test_holdings_api_sets_lists_and_removes(client):
    assert client.get("/api/holdings").json() == {"holdings": []}
    assert client.post("/api/holdings", json={"asset": "NVDA", "amount": 10}).json() == \
        {"holdings": [{"asset": "NVDA", "amount": 10.0}]}
    assert client.post("/api/holdings", json={"asset": "DOGGO", "amount": 1}).status_code == 400
    assert client.post("/api/holdings", json={"asset": "BTC", "amount": 0}).status_code == 400
    assert client.post("/api/holdings/remove", json={"asset": "NVDA"}).json() == {"holdings": []}


def test_holding_writes_from_another_site_are_refused(client):
    r = client.post("/api/holdings", json={"asset": "BTC", "amount": 1}, headers={"Origin": "https://evil.example"})
    assert r.status_code == 403 and client.get("/api/holdings").json() == {"holdings": []}
