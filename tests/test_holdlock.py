"""The password on My holdings (news/holdlock.py and its routes). Only a made-up password is used here."""
import json

from fastapi.testclient import TestClient

from news import holdlock
from news.holdlock import HoldingsLock
from news.server import create_app

PW = "pw-test"


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


def make_client(tmp_path, password, clock=None):
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": []}), encoding="utf-8")
    lock = HoldingsLock(password=lambda: password, clock=clock or Clock())
    app = create_app(feeds, tmp_path / "news.db", fetcher=lambda todo: {}, holdlock=lock)
    return TestClient(app, base_url="http://127.0.0.1:8770")


def unlock(client, password=PW):
    return client.post("/api/holdings/unlock", json={"password": password})


def with_pass(token):
    return {holdlock.PASS_HEADER: token}


def test_without_a_password_there_is_no_lock(tmp_path):
    client = make_client(tmp_path, None)
    assert client.post("/api/holdings", json={"asset": "BTC", "amount": 1}).status_code == 200
    assert client.get("/api/holdings").json() == {"holdings": [{"asset": "BTC", "amount": 1.0, "paid": None}],
                                                  "locked": False}
    assert client.post("/api/holdings/lock").json() == {"locked": False}


def test_locked_sends_no_holdings_and_changes_nothing(tmp_path):
    client = make_client(tmp_path, PW)
    token = unlock(client).json()["pass"]
    client.post("/api/holdings", json={"asset": "BTC", "amount": 1, "paid": 900000}, headers=with_pass(token))
    assert client.get("/api/holdings").json() == {"holdings": [], "locked": True}
    assert client.get("/api/holdings", headers=with_pass("made-up")).json() == {"holdings": [], "locked": True}
    for path, body in (("/api/holdings", {"asset": "ETH", "amount": 2}), ("/api/holdings/remove", {"asset": "BTC"})):
        r = client.post(path, json=body)
        assert r.status_code == 403 and "locked" in r.json()["detail"]
    assert client.get("/api/holdings", headers=with_pass(token)).json()["holdings"] == \
        [{"asset": "BTC", "amount": 1.0, "paid": 900000.0}]


def test_the_right_password_gives_a_pass_and_the_wrong_one_does_not(tmp_path):
    client = make_client(tmp_path, PW)
    r = unlock(client, "1234")
    assert r.status_code == 403 and "Wrong password" in r.json()["detail"] and "pass" not in r.json()
    r = unlock(client)
    assert r.status_code == 200 and r.json()["locked"] is False and len(r.json()["pass"]) >= 20
    assert client.get("/api/holdings", headers=with_pass(r.json()["pass"])).json() == {"holdings": [], "locked": False}


def test_a_pass_unused_for_5_minutes_is_dropped(tmp_path):
    clock = Clock()
    client = make_client(tmp_path, PW, clock)
    token = unlock(client).json()["pass"]
    clock.now += 240
    assert client.get("/api/holdings", headers=with_pass(token)).json()["locked"] is False   # used: kept alive
    clock.now += 240
    assert client.get("/api/holdings", headers=with_pass(token)).json()["locked"] is False
    clock.now += 301
    assert client.get("/api/holdings", headers=with_pass(token)).json()["locked"] is True


def test_lock_drops_the_pass_at_once(tmp_path):
    client = make_client(tmp_path, PW)
    token = unlock(client).json()["pass"]
    assert client.post("/api/holdings/lock", headers=with_pass(token)).json() == {"locked": True}
    assert client.get("/api/holdings", headers=with_pass(token)).json()["locked"] is True


def test_five_wrong_tries_refuse_even_the_right_one_for_a_minute(tmp_path):
    clock = Clock()
    client = make_client(tmp_path, PW, clock)
    codes = [unlock(client, f"guess{i}").status_code for i in range(5)]
    assert codes == [403, 403, 403, 403, 429]
    r = unlock(client)
    assert r.status_code == 429 and "Try again" in r.json()["detail"]
    clock.now += 61
    assert unlock(client).status_code == 200


def test_a_right_password_resets_the_count(tmp_path):
    client = make_client(tmp_path, PW)
    for i in range(4):
        unlock(client, f"guess{i}")
    assert unlock(client).status_code == 200
    assert [unlock(client, f"again{i}").status_code for i in range(4)] == [403] * 4


def test_unlock_from_another_site_is_refused(tmp_path):
    client = make_client(tmp_path, PW)
    r = client.post("/api/holdings/unlock", json={"password": PW}, headers={"Origin": "https://evil.example"})
    assert r.status_code == 403 and "pass" not in r.text


def test_the_password_is_read_from_env_and_the_environment_wins(tmp_path, monkeypatch):
    env = tmp_path / "test.env"
    env.write_text("SOMETHING=else\nHOLDINGS_PASSWORD=ab##cd\n", encoding="utf-8")
    monkeypatch.setattr(holdlock, "ENV_PATH", env)
    assert holdlock.read_password() == "ab##cd"   # a # inside the value is part of it
    monkeypatch.setenv(holdlock.PASSWORD_ENV, "from-env")
    assert holdlock.read_password() == "from-env"


def test_the_suite_never_sees_the_real_password():
    assert holdlock.read_password() is None   # conftest.py points the lock at no .env
    assert HoldingsLock().on() is False


def test_passes_are_capped_oldest_first():
    clock = Clock()
    lock = HoldingsLock(password=lambda: PW, clock=clock)
    tokens = []
    for _ in range(holdlock.MAX_PASSES + 3):
        clock.now += 1
        tokens.append(lock.unlock(PW))
    assert not lock.open(tokens[0]) and lock.open(tokens[-1])
    assert len(lock._passes) == holdlock.MAX_PASSES
