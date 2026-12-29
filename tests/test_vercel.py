"""The copy on Vercel (news/hosted.py, app.py): it signs in, locks and keeps history with nothing kept in memory."""
import json
import os
import subprocess
import sys

import pytest
from fastapi.testclient import TestClient

from fake_turso import TOKEN, URL, FakeTurso
from news import config, holdlock, hosted, sitelogin, turso

HOST = "news-forum-me.vercel.app"
GOOD = {"username": "tester", "password": "made-up-password"}
QUOTES = {"crypto": [{"symbol": "BTC", "price": 100000.0}], "stocks": []}
GOLD = {"latest": {"bar_buy": 60000.0}, "rounds": [{"thb": 33.0}]}


class Fixed:
    def __init__(self, answer):
        self.answer = answer

    def snapshot(self):
        return self.answer


@pytest.fixture
def site(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "PUBLIC_HOSTS", ("*.vercel.app",))
    monkeypatch.setattr(config, "ALLOWED_HOSTS", ("*.vercel.app",))
    for key, value in {turso.URL_ENV: URL, turso.TOKEN_ENV: TOKEN, sitelogin.USER_ENV: GOOD["username"],
                       sitelogin.PASSWORD_ENV: GOOD["password"], holdlock.PASSWORD_ENV: "pw-test"}.items():
        monkeypatch.setenv(key, value)
    server = FakeTurso(tmp_path / "online.db")

    def visitor(cookies=None, ip="203.0.113.5"):
        """A visitor who reaches a freshly started copy of the app, as after a pause on Vercel."""
        app = hosted.create_hosted_app(server.transport, fetcher=lambda todo: {}, quotes=Fixed(QUOTES), goldth=Fixed(GOLD))
        return TestClient(app, base_url=f"https://{HOST}", follow_redirects=False, cookies=cookies,
                          headers={"x-forwarded-for": ip})
    return visitor


def test_signing_in_lasts_across_copies_and_ends_with_the_password(site, monkeypatch):
    first = site()
    assert first.get("/").headers["location"] == "/login" and first.get("/api/holdings").status_code == 401
    assert first.post("/login", data=GOOD).status_code == 303
    assert site(first.cookies).get("/api/topics").status_code == 200
    token = first.cookies[sitelogin.COOKIE]
    end, rest = token.split(".", 1)
    for forged in (f"{int(end) + 1}.{rest}", token[:-1] + ("0" if token[-1] != "0" else "1"), "x", "..", "1.é.é"):
        assert not hosted.SignedLogin(None, TOKEN).signed_in(forged), forged
    monkeypatch.setenv(sitelogin.PASSWORD_ENV, "another-made-up-one")
    assert site(first.cookies).get("/api/topics").status_code == 401


def test_a_session_ends_after_a_week(site):
    now = [1000.0]
    login = hosted.SignedLogin(site().app.state.history._store, TOKEN, clock=lambda: now[0])
    token, _ = login.sign_in("ip", GOOD["username"], GOOD["password"])
    now[0] += sitelogin.IDLE - 1
    assert login.signed_in(token)
    now[0] += 1
    assert not login.signed_in(token)


def test_wrong_tries_are_counted_across_copies(site):
    for n in range(sitelogin.TRIES):
        assert site().post("/login", data={**GOOD, "password": "wrong"}).status_code == (401 if n < 4 else 429)
    assert site().post("/login", data=GOOD).status_code == 429             # the right one waits too
    assert site(ip="203.0.113.9").post("/login", data=GOOD).status_code == 303   # another address doesn't


def test_the_wait_ends_and_refused_tries_dont_extend_it(site):
    store = site().app.state.history._store
    counts = [store.count_try("site:a", 1000 + t, 300, 5) for t in (0, 1, 2, 3, 4, 100, 200)]
    assert counts == [1, 2, 3, 4, 5, 6, 7]
    store.count_try("holdings", 1290, 60, 5)   # its shorter wait leaves the site's count alone
    assert store.count_try("site:a", 1300, 300, 5) == 8 and store.count_try("site:a", 1305, 300, 5) == 1


def test_the_holdings_lock_and_history_work_across_copies(site):
    first = site()
    first.post("/login", data=GOOD)
    jar = first.cookies
    assert site(jar).get("/api/holdings").json() == {"holdings": [], "locked": True}
    assert site(jar).post("/api/holdings/unlock", json={"password": "nope"}).status_code == 403
    token = site(jar).post("/api/holdings/unlock", json={"password": "pw-test"}).json()["pass"]
    opened = {holdlock.PASS_HEADER: token}
    r = site(jar).post("/api/holdings", json={"asset": "BTC", "amount": 0.5, "paid": 1_500_000}, headers=opened)
    assert r.json()["holdings"] == [{"asset": "BTC", "amount": 0.5, "paid": 1_500_000.0}]
    days = site(jar).get("/api/holdings/history", headers=opened).json()["days"]
    assert [(d["value"], d["paid"]) for d in days] == [(0.5 * 100000 * 33, 1_500_000.0)]
    site(jar).post("/api/holdings/lock", headers=opened)
    assert site(jar).get("/api/holdings", headers=opened).json()["locked"] is True


def test_opening_the_card_saves_the_days_reading(site):
    client = site()
    client.post("/login", data=GOOD)
    client.app.state.history._store.set_holding("BTC", 1, 3_000_000)   # as copied from the PC
    opened = {holdlock.PASS_HEADER: client.post("/api/holdings/unlock", json={"password": "pw-test"}).json()["pass"]}
    assert client.get("/api/holdings/history").json() == {"days": [], "locked": True}
    assert client.app.state.history._store.holdings_history() == []    # a locked card saves nothing
    assert client.get("/api/holdings/history", headers=opened).json()["days"][-1]["value"] == 3_300_000.0


def test_an_idle_holdings_pass_ends(site):
    now = [1000.0]
    lock = hosted.StoredLock(site().app.state.history._store, clock=lambda: now[0])
    token = lock.unlock("pw-test")
    now[0] += holdlock.IDLE
    assert lock.open(token)      # used in time: kept alive
    now[0] += holdlock.IDLE
    assert lock.open(token)
    now[0] += holdlock.IDLE + 1
    assert not lock.open(token) and not lock.open(None)


def test_it_wont_start_half_set_up(site, monkeypatch):
    monkeypatch.setattr(turso, "read_settings", lambda: None)
    with pytest.raises(RuntimeError, match=turso.TOKEN_ENV):
        hosted.create_hosted_app()
    monkeypatch.setattr(config, "PUBLIC_HOSTS", ())
    with pytest.raises(RuntimeError, match="NEWS_PUBLIC_HOST"):
        hosted.create_hosted_app()


def test_app_py_asks_every_visitor_to_sign_in():
    code = ("import sys, types; m = types.ModuleType('news.hosted'); m.create_hosted_app = lambda: 'made'; "
            "sys.modules['news.hosted'] = m; import app, os; from news import config; "
            "print(app.app, config.PUBLIC_HOSTS, os.environ['TZ'])")
    env = {k: v for k, v in os.environ.items() if k != "NEWS_PUBLIC_HOST"}
    out = subprocess.run([sys.executable, "-c", code], cwd=config.ROOT, env=env, capture_output=True, text=True, check=True)
    assert out.stdout.split() == ["made", "('*.vercel.app',)", "Asia/Bangkok"]


def test_vercel_settings_name_a_file_that_is_there():
    settings = json.loads((config.ROOT / "vercel.json").read_text(encoding="utf-8"))
    assert all((config.ROOT / name).is_file() for name in settings["functions"])
    assert "piper" not in (config.ROOT / "requirements.txt").read_text(encoding="utf-8")
