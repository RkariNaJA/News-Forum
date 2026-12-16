import json
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import sqlite3

from news.holdings import ASSETS, THAI_GOLD, clean_amount, clean_paid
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
    assert s.holdings() == [{"asset": "BTC", "amount": 0.07, "paid": None}, {"asset": THAI_GOLD, "amount": 2.0, "paid": None}]
    assert s.remove_holding("BTC") and not s.remove_holding("BTC")
    assert s.holdings() == [{"asset": THAI_GOLD, "amount": 2.0, "paid": None}]


def test_paid_must_be_positive_finite_and_not_huge():
    assert clean_paid(700000.0) == 700000.0 and clean_paid(1) == 1.0
    for bad in (0, -1, float("nan"), float("inf"), 1e13, "x", None):
        assert clean_paid(bad) is None


def test_store_keeps_paid_until_a_new_one_or_removal(tmp_path):
    s = Store(tmp_path / "news.db")
    s.set_holding("BTC", 0.05, 70000, now=NOW)
    assert s.holdings() == [{"asset": "BTC", "amount": 0.05, "paid": 70000.0}]
    s.set_holding("BTC", 0.07, now=NOW)                  # a new amount without paid keeps what was paid
    assert s.holdings()[0] == {"asset": "BTC", "amount": 0.07, "paid": 70000.0}
    s.set_holding("BTC", 0.07, 90000, now=NOW)
    assert s.holdings()[0]["paid"] == 90000.0
    s.remove_holding("BTC")
    s.set_holding("BTC", 0.07, now=NOW)                  # removing the asset forgets it
    assert s.holdings()[0]["paid"] is None


def test_old_database_gains_the_paid_column(tmp_path):
    db = tmp_path / "news.db"
    with sqlite3.connect(db) as c:
        c.execute("CREATE TABLE holdings (asset TEXT PRIMARY KEY, amount REAL NOT NULL, added TEXT NOT NULL)")
        c.execute("INSERT INTO holdings VALUES ('BTC', 0.05, '2026-12-15T00:00:00+00:00')")
    s = Store(db)
    assert s.holdings() == [{"asset": "BTC", "amount": 0.05, "paid": None}]
    s.set_holding("BTC", 0.05, 70000, now=NOW)
    assert s.holdings()[0]["paid"] == 70000.0


@pytest.fixture
def client(tmp_path):
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": []}), encoding="utf-8")
    return TestClient(create_app(feeds, tmp_path / "news.db", fetcher=lambda todo: {}), base_url="http://127.0.0.1:8770")


def test_holdings_api_sets_lists_and_removes(client):
    assert client.get("/api/holdings").json() == {"holdings": [], "locked": False}
    assert client.post("/api/holdings", json={"asset": "NVDA", "amount": 10}).json() == \
        {"holdings": [{"asset": "NVDA", "amount": 10.0, "paid": None}], "locked": False}
    assert client.post("/api/holdings", json={"asset": "DOGGO", "amount": 1}).status_code == 400
    assert client.post("/api/holdings", json={"asset": "BTC", "amount": 0}).status_code == 400
    assert client.post("/api/holdings/remove", json={"asset": "NVDA"}).json() == {"holdings": [], "locked": False}


def test_holding_writes_from_another_site_are_refused(client):
    r = client.post("/api/holdings", json={"asset": "BTC", "amount": 1}, headers={"Origin": "https://evil.example"})
    assert r.status_code == 403 and client.get("/api/holdings").json()["holdings"] == []


def test_holdings_api_takes_an_optional_paid(client):
    row = lambda r: r.json()["holdings"][0]
    assert row(client.post("/api/holdings", json={"asset": "BTC", "amount": 0.05, "paid": 70000}))["paid"] == 70000.0
    assert row(client.post("/api/holdings", json={"asset": "BTC", "amount": 0.06})) == \
        {"asset": "BTC", "amount": 0.06, "paid": 70000.0}
    for bad in (0, -5, 1e13):
        r = client.post("/api/holdings", json={"asset": "BTC", "amount": 0.07, "paid": bad})
        assert r.status_code == 400 and "Paid" in r.json()["detail"]
    assert client.get("/api/holdings").json()["holdings"][0] == {"asset": "BTC", "amount": 0.06, "paid": 70000.0}
