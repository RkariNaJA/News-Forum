"""My holdings' daily history (news/history.py, the store's holdings_history, /api/holdings/history). Made-up amounts."""
import json
from datetime import datetime, timezone

from fastapi.testclient import TestClient

from news import holdlock
from news.history import HoldingsHistory, bangkok_day, total_value
from news.holdlock import HoldingsLock
from news.server import create_app
from news.store import Store

QUOTES = {"crypto": [{"symbol": "BTC", "price": 100000.0}], "stocks": [{"symbol": "NVDA", "price": 180.0}]}
GOLD = {"latest": {"bar_buy": 60000.0}, "rounds": [{"thb": None}, {"thb": 33.0}, {"thb": 34.0}]}


class Fixed:
    def __init__(self, answer):
        self.answer = answer

    def snapshot(self):
        return self.answer


def test_total_value_matches_the_page():
    holdings = [{"asset": "BTC", "amount": 0.5, "paid": 1_500_000}, {"asset": "NVDA", "amount": 10, "paid": 50_000},
                {"asset": "THGOLD", "amount": 2, "paid": 110_000}]
    value, paid = total_value(holdings, QUOTES, GOLD)
    assert value == 0.5 * 100000 * 33 + 10 * 180 * 33 + 2 * 60000   # the newest round with a baht rate
    assert paid == 1_660_000


def test_paid_is_none_unless_every_holding_has_one():
    holdings = [{"asset": "BTC", "amount": 1, "paid": 3_000_000}, {"asset": "NVDA", "amount": 1, "paid": None}]
    assert total_value(holdings, QUOTES, GOLD)[1] is None


def test_no_value_when_any_holding_has_no_price():
    assert total_value([{"asset": "ETH", "amount": 1, "paid": None}], QUOTES, GOLD) is None
    assert total_value([{"asset": "BTC", "amount": 1, "paid": None}], QUOTES, {"latest": None, "rounds": []}) is None
    assert total_value([{"asset": "THGOLD", "amount": 1, "paid": None}], QUOTES, {"latest": None, "rounds": []}) is None


def test_the_day_is_bangkoks():
    assert bangkok_day(datetime(2026, 12, 16, 16, 59, tzinfo=timezone.utc)) == "2026-12-16"
    assert bangkok_day(datetime(2026, 12, 16, 17, 0, tzinfo=timezone.utc)) == "2026-12-17"   # midnight in Bangkok


def test_record_keeps_one_row_a_day_with_its_last_reading(tmp_path):
    store = Store(tmp_path / "news.db")
    now = [datetime(2026, 12, 16, 3, 0, tzinfo=timezone.utc)]
    quotes = Fixed(QUOTES)
    rec = HoldingsHistory(store, quotes, Fixed(GOLD), clock=lambda: now[0])
    assert rec.record() == "no holdings" and store.holdings_history() == []
    store.set_holding("BTC", 0.5, 1_500_000)
    assert rec.record() == "saved"
    quotes.answer = {"crypto": [{"symbol": "BTC", "price": 110000.0}], "stocks": []}
    now[0] = datetime(2026, 12, 16, 15, 0, tzinfo=timezone.utc)
    rec.record()
    now[0] = datetime(2026, 12, 17, 3, 0, tzinfo=timezone.utc)
    rec.record()
    assert store.holdings_history() == [
        {"day": "2026-12-16", "value": 0.5 * 110000 * 33, "paid": 1_500_000.0},
        {"day": "2026-12-17", "value": 0.5 * 110000 * 33, "paid": 1_500_000.0},
    ]


def test_a_missing_price_saves_nothing(tmp_path):
    store = Store(tmp_path / "news.db")
    store.set_holding("ETH", 2)
    rec = HoldingsHistory(store, Fixed(QUOTES), Fixed(GOLD))
    assert rec.record().startswith("skipped") and store.holdings_history() == []


def test_history_keeps_the_newest_days_oldest_first(tmp_path):
    store = Store(tmp_path / "news.db")
    for d in range(1, 6):
        store.save_history_day(f"2026-12-0{d}", d * 1000.0, None)
    assert [r["day"] for r in store.holdings_history(limit=3)] == ["2026-12-03", "2026-12-04", "2026-12-05"]


def test_an_edit_updates_todays_reading_at_once(tmp_path):
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": []}), encoding="utf-8")
    quotes = Fixed(QUOTES)
    app = create_app(feeds, tmp_path / "news.db", fetcher=lambda todo: {}, quotes=quotes, goldth=Fixed(GOLD),
                     holdlock=HoldingsLock(password=lambda: None))
    client = TestClient(app, base_url="http://127.0.0.1:8770")
    last = lambda: client.get("/api/holdings/history").json()["days"][-1]
    save = lambda **body: client.post("/api/holdings", json=body)
    app.state.history.start()   # its own first reading comes a minute later
    try:
        save(asset="BTC", amount=0.5, paid=1_500_000)
        assert (last()["value"], last()["paid"]) == (0.5 * 100000 * 33, 1_500_000)
        save(asset="NVDA", amount=10, paid=50_000)
        assert (last()["value"], last()["paid"]) == (0.5 * 100000 * 33 + 10 * 180 * 33, 1_550_000)
        client.post("/api/holdings/remove", json={"asset": "BTC"})
        assert (last()["value"], last()["paid"]) == (10 * 180 * 33, 50_000)
        quotes.answer = None   # a broken price answer: the edit is still kept
        assert save(asset="NVDA", amount=11).status_code == 200
        assert client.get("/api/holdings").json()["holdings"][0]["amount"] == 11
    finally:
        app.state.history.stop()


def make_client(tmp_path, password):
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": []}), encoding="utf-8")
    app = create_app(feeds, tmp_path / "news.db", fetcher=lambda todo: {},
                     holdlock=HoldingsLock(password=lambda: password))
    Store(tmp_path / "news.db").save_history_day("2026-12-16", 1_234_567.0, 1_000_000.0)
    return TestClient(app, base_url="http://127.0.0.1:8770")


def test_the_history_route_follows_the_lock(tmp_path):
    client = make_client(tmp_path, "pw-test")
    assert client.get("/api/holdings/history").json() == {"days": [], "locked": True}
    token = client.post("/api/holdings/unlock", json={"password": "pw-test"}).json()["pass"]
    assert client.get("/api/holdings/history", headers={holdlock.PASS_HEADER: token}).json() == \
        {"days": [{"day": "2026-12-16", "value": 1_234_567.0, "paid": 1_000_000.0}], "locked": False}


def test_the_history_route_without_a_password(tmp_path):
    client = make_client(tmp_path, None)
    assert client.get("/api/holdings/history").json()["days"][0]["value"] == 1_234_567.0
