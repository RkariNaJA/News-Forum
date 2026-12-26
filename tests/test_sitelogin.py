"""The sign-in for the public address: outside visitors get nothing without it, this PC needs none."""
import json
import re

import pytest
from fastapi.testclient import TestClient

from news import sitelogin
from news.server import create_app
from news.sitelogin import COOKIE, IDLE, TRIES, WAIT, SiteLogin

HOST = "my-pc.tail1234.ts.net"
PUBLIC = f"https://{HOST}"
GOOD = {"username": "tester", "password": "made-up-password"}


class Setup:
    def __init__(self, tmp_path):
        self.now = 1000.0
        self.login = ("tester", "made-up-password")
        feeds = tmp_path / "feeds.json"
        feeds.write_text(json.dumps({"feeds": []}), encoding="utf-8")
        self.app = create_app(feeds, tmp_path / "news.db", fetcher=lambda todo: {},
                              sitelogin=SiteLogin(lambda: self.login, lambda: self.now))

    def visitor(self, ip="203.0.113.5"):
        return TestClient(self.app, base_url=PUBLIC, headers={"x-forwarded-for": ip}, follow_redirects=False)


@pytest.fixture
def site(tmp_path):
    return Setup(tmp_path)


def test_every_route_is_closed_to_visitors(site):
    v = site.visitor()
    r = v.get("/")
    assert r.status_code == 303 and r.headers["location"] == "/login"
    checked = 0
    for path in ("/static/app.js", "/docs", "/openapi.json", "/nope", "/login/", "//login"):
        assert v.get(PUBLIC + path).status_code == 401, path
    for route in site.app.routes:
        for method in getattr(route, "methods", None) or ():
            path = route.path.replace("{article_id}", "1")
            if path not in ("/", "/login", "/login/{name}"):   # that one: the test below
                assert v.request(method, path).status_code == 401, (method, path)
                checked += 1
    assert checked > 20


def test_only_the_sign_in_scene_is_served_without_signing_in(site):
    v = site.visitor()
    for name in ("scene.js", "three.min.js"):
        r = v.get(f"/login/{name}")
        assert r.status_code == 200 and r.headers["content-type"].startswith("text/javascript")
        assert v.post(f"/login/{name}").status_code == 405
    for path in ("/login/app.js", "/login/../app.js", "/login/%2e%2e/app.js", "/login/..%2fapp.js", "/login/scene.js/", "/login/..%5c..%5c.env"):
        assert v.get(PUBLIC + path).status_code == 401, path
    v.post("/login", data=GOOD)
    assert v.get("/login/..%5c..%5c.env").status_code == 404 and v.get("/login/other.js").status_code == 404


def test_a_faked_local_host_name_is_still_outside(site):
    v = site.visitor()
    for host in ("127.0.0.1:8770", "localhost"):
        assert v.get("/api/topics", headers={"host": host}).status_code == 401


def test_this_pc_needs_no_login(site):
    local = TestClient(site.app, base_url="http://127.0.0.1:8770")
    assert local.get("/api/topics").status_code == 200
    site.login = None
    assert local.get("/api/topics").status_code == 200


def test_sign_in_then_out(site):
    v = site.visitor()
    assert "Username" in v.get("/login").text
    r = v.post("/login", data=GOOD, headers={"origin": PUBLIC})
    assert r.status_code == 303 and r.headers["location"] == "/"
    cookie = r.headers["set-cookie"]
    assert all(flag in cookie for flag in ("HttpOnly", "Secure", "SameSite=lax", "Path=/"))
    assert GOOD["password"] not in cookie
    old = v.cookies[COOKIE]
    assert v.get("/").status_code == 200 and v.get("/api/topics").status_code == 200
    assert v.post("/logout", headers={"origin": PUBLIC}).status_code == 200
    assert v.get("/api/topics").status_code == 401
    assert site.visitor().get("/api/topics", headers={"cookie": f"{COOKIE}={old}"}).status_code == 401


def test_wrong_login_and_other_sites_are_refused(site):
    v = site.visitor()
    for bad in ({**GOOD, "password": "x"}, {**GOOD, "username": "x"}, {}):
        assert v.post("/login", data=bad).status_code == 401
    assert v.post("/login", data=GOOD, headers={"origin": "https://evil.example"}).status_code == 403
    assert v.post("/login", content=b"x" * 5000).status_code == 413
    assert v.get("/api/topics", headers={"cookie": f"{COOKIE}=guess"}).status_code == 401


def test_login_page_keeps_the_typed_username_safely(site):
    v = site.visitor()
    text = v.post("/login", data={"username": '"><script>x</script>{{message}}', "password": "typed-secret"}).text
    assert "&quot;&gt;&lt;script&gt;x&lt;/script&gt;{{message}}" in text and "<script>x" not in text
    assert "typed-secret" not in text and "Wrong username or password." in text
    page = v.get("/login").text
    assert "{{" not in page.split("<style>")[1] and "/static/" not in page   # assets are closed until signed in
    assert re.search(r'src="/login/scene\.js\?v=\d+"', page)


def test_too_many_wrong_tries_wait_per_visitor(site):
    v = site.visitor()
    codes = [v.post("/login", data={**GOOD, "password": "x"}).status_code for _ in range(TRIES)]
    assert codes == [401] * (TRIES - 1) + [429]
    assert v.post("/login", data=GOOD).status_code == 429
    # a forged earlier entry doesn't make a new visitor, and the owner elsewhere isn't locked out
    assert v.post("/login", data=GOOD, headers={"x-forwarded-for": "9.9.9.9, 203.0.113.5"}).status_code == 429
    assert site.visitor("198.51.100.7").post("/login", data=GOOD).status_code == 303
    site.now += WAIT + 1
    assert v.post("/login", data=GOOD).status_code == 303


def test_session_ends_when_idle_or_the_password_changes(site):
    v = site.visitor()
    v.post("/login", data=GOOD)
    site.now += IDLE - 1
    assert v.get("/api/topics").status_code == 200
    site.now += IDLE + 1
    assert v.get("/api/topics").status_code == 401
    v.post("/login", data=GOOD)
    site.login = ("tester", "another-made-up-one")
    assert v.get("/api/topics").status_code == 401


def test_not_set_up_means_closed(site):
    site.login = None
    v = site.visitor()
    for path in ("/", "/login", "/api/topics"):
        assert v.get(path).status_code == 503
    assert v.post("/login", data={"username": "", "password": ""}).status_code == 503


def test_login_is_read_from_the_env_file(monkeypatch, tmp_path):
    env = tmp_path / "test.env"
    monkeypatch.setattr(sitelogin, "ENV_PATH", env)
    for text, want in (("SITE_USERNAME=\nSITE_PASSWORD=\n", None),
                       ("SITE_USERNAME=me\nSITE_PASSWORD=short\n", None),
                       ("SITE_USERNAME=\nSITE_PASSWORD=made-up-password\n", None),
                       ('SITE_USERNAME=me\nSITE_PASSWORD="made-up=pass#word"\n', ("me", "made-up=pass#word"))):
        env.write_text(text, encoding="utf-8")
        assert sitelogin.read_login() == want
