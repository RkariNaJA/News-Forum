import json
import os
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from news.server import create_app

BASE = "http://127.0.0.1:8770"   # the server only answers requests addressed to this PC


def local_client(app):
    return TestClient(app, base_url=BASE)


@pytest.fixture
def setup(tmp_path):
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": [
        {"name": "Good", "url": "https://good/rss", "category": "world"},
        {"name": "Broken", "url": "https://broken/rss", "category": "tech"},
    ]}), encoding="utf-8")
    calls = []

    def fake_fetch(todo):
        calls.append([f["name"] for f in todo])
        now = datetime.now(timezone.utc).isoformat()
        return {"Good": ([{"link": "https://good/1", "title": "Hello", "summary": "", "source": "Good",
                           "category": "world", "image": None, "published": now}], None),
                "Broken": ([], "ConnectError: down")}

    client = local_client(create_app(feeds, tmp_path / "news.db", fetcher=fake_fetch))
    return client, calls


def test_refresh_stores_articles_and_reports_errors(setup):
    client, _ = setup
    r = client.post("/api/refresh").json()
    assert r["new"] == 1 and r["fetched"] == 2
    assert r["errors"] == {"Broken": "ConnectError: down"}
    data = client.get("/api/articles?view=today").json()
    assert [a["title"] for a in data["articles"]] == ["Hello"]
    assert data["counts"]["today"] == 1


def test_non_forced_refresh_skips_fresh_feeds(setup):
    client, calls = setup
    client.post("/api/refresh")
    client.post("/api/refresh")
    client.post("/api/refresh?force=true")
    assert calls == [["Good", "Broken"], [], ["Good", "Broken"]]


def test_flags_and_validation(setup):
    client, _ = setup
    client.post("/api/refresh")
    aid = client.get("/api/articles").json()["articles"][0]["id"]
    assert client.post(f"/api/articles/{aid}/saved", json={"value": True}).status_code == 200
    assert len(client.get("/api/articles?view=saved").json()["articles"]) == 1
    assert client.post("/api/articles/999/read", json={"value": True}).status_code == 404
    assert client.get("/api/articles?view=sports").status_code == 400
    assert client.get("/api/articles?view=markets").status_code == 200   # Crypto & Investing tab
    assert client.get("/api/articles?q=" + "x" * 101).status_code == 422
    assert client.post("/api/articles/read-all", json={"ids": [aid]}).json()["updated"] == 1


def test_detail_fetches_once_then_uses_cache(tmp_path):
    from news.reader import ReaderError
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": [{"name": "G", "url": "https://g/rss", "category": "world"}]}),
                     encoding="utf-8")
    now = datetime.now(timezone.utc).isoformat()
    arts = [{"link": f"https://g/{i}", "title": f"T{i}", "summary": "s", "source": "G", "category": "world",
             "image": None, "published": now, "author": "Ann", "tags": ["Asia"],
             "feed_text": "Feed para one.\nFeed para two."} for i in (1, 2)]
    reads = []

    def fake_reader(url):
        reads.append(url)
        if url.endswith("/2"):
            raise ReaderError("The site refused the request (403)")
        # The page repeats the headline (with curly quotes) as its first paragraph: the API drops it.
        return {"paragraphs": ["T’1", "Full one.", "Full two."], "author": "Page Author", "date": None, "image": None}

    client = local_client(create_app(feeds, tmp_path / "news.db", fetcher=lambda todo: {"G": (arts, None)},
                                   reader=fake_reader))
    client.post("/api/refresh")
    ids = {a["link"]: a["id"] for a in client.get("/api/articles").json()["articles"]}

    ok = client.get(f"/api/articles/{ids['https://g/1']}/detail").json()
    assert ok["reader"]["ok"] and ok["reader"]["paragraphs"] == ["Full one.", "Full two."]
    assert ok["article"]["tags"] == ["Asia"] and ok["feed_text"] == ["Feed para one.", "Feed para two."]
    assert isinstance(ok["highlights"], list)
    client.get(f"/api/articles/{ids['https://g/1']}/detail")              # cached
    assert reads == ["https://g/1"]

    bad = client.get(f"/api/articles/{ids['https://g/2']}/detail").json()
    assert bad["reader"] == {"ok": False, "error": "The site refused the request (403)"}
    client.get(f"/api/articles/{ids['https://g/2']}/detail")              # failure cached too
    client.get(f"/api/articles/{ids['https://g/2']}/detail?retry=true")   # explicit retry refetches
    assert reads == ["https://g/1", "https://g/2", "https://g/2"]
    assert client.get("/api/articles/999/detail").status_code == 404


def test_detail_survives_extractor_crash(tmp_path):
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": [{"name": "G", "url": "https://g/rss", "category": "world"}]}),
                     encoding="utf-8")
    now = datetime.now(timezone.utc).isoformat()
    art = {"link": "https://g/1", "title": "T", "summary": "s", "source": "G", "category": "world",
           "image": None, "published": now}

    def boom(url):
        raise RuntimeError("parser bug")

    client = local_client(create_app(feeds, tmp_path / "news.db", fetcher=lambda t: {"G": ([art], None)}, reader=boom))
    client.post("/api/refresh")
    aid = client.get("/api/articles").json()["articles"][0]["id"]
    r = client.get(f"/api/articles/{aid}/detail")
    assert r.status_code == 200 and r.json()["reader"]["ok"] is False


def test_status_and_index(setup):
    client, _ = setup
    client.post("/api/refresh")
    feeds = {f["name"]: f for f in client.get("/api/status").json()["feeds"]}
    assert feeds["Broken"]["error"] == "ConnectError: down" and feeds["Good"]["last_count"] == 1
    page = client.get("/")
    assert page.status_code == 200 and "News Forum" in page.text
    assert client.get("/static/app.js").status_code == 200


def test_stories_older_than_the_window_are_skipped(tmp_path):
    from datetime import timedelta
    from news import config
    from news.store import keep_cutoff
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": [{"name": "G", "url": "https://g/rss", "category": "world"}]}),
                     encoding="utf-8")
    now = datetime.now(timezone.utc)
    cutoff = keep_cutoff(config.KEEP_DAYS)   # midnight starting yesterday, local time
    stamps = {"now": now, "just inside": cutoff + timedelta(minutes=1),
              "just outside": cutoff - timedelta(minutes=1), "10 days old": now - timedelta(days=10)}
    arts = [{"link": f"https://g/{i}", "title": t, "summary": "", "source": "G", "category": "world",
             "image": None, "published": ts.isoformat()} for i, (t, ts) in enumerate(stamps.items())]
    client = local_client(create_app(feeds, tmp_path / "news.db", fetcher=lambda todo: {"G": (arts, None)}))
    assert client.post("/api/refresh").json()["new"] == 2
    titles = [a["title"] for a in client.get("/api/articles?view=world").json()["articles"]]
    assert titles == ["now", "just inside"]


def test_page_files_are_revalidated_so_edits_show_on_refresh(setup):
    client, _ = setup
    for path in ("/", "/static/css/base.css", "/static/app.js"):
        assert client.get(path).headers["cache-control"] == "no-cache"
    assert "cache-control" not in client.get("/api/status").headers


def test_iphone_home_screen_icon_is_served(setup):
    # iOS asked for /apple-touch-icon.png from the phone and got 404s: it's linked from the page and
    # also answered at the root names iOS tries by default
    client, _ = setup
    assert '<link rel="apple-touch-icon" href="/static/apple-touch-icon.png">' in client.get("/").text
    # and browsers ask for /favicon.ico whatever the page links: the same PNG, not a 404
    for path in ("/static/apple-touch-icon.png", "/apple-touch-icon.png", "/apple-touch-icon-precomposed.png",
                 "/favicon.ico"):
        r = client.get(path)
        assert r.status_code == 200 and r.headers["content-type"] == "image/png"
        assert r.content.startswith(b"\x89PNG")


def test_requests_for_other_host_names_are_refused(setup):
    # DNS rebinding: another site's name pointed at 127.0.0.1 must not be able to read the list.
    client, _ = setup
    assert client.get("/api/status", headers={"host": "evil.example:8770"}).status_code == 400
    assert client.get("/api/status", headers={"host": "localhost:8770"}).status_code == 200


def test_tailscale_names_are_allowed(setup, monkeypatch):
    # `tailscale serve` passes on the original Host, e.g. my-pc.tail1234.ts.net, and the page's Origin matches it.
    # Those visitors sign in first (tests/test_sitelogin.py).
    client, _ = setup
    monkeypatch.setattr("news.sitelogin.SiteLogin.ready", lambda self: True)
    monkeypatch.setattr("news.sitelogin.SiteLogin.signed_in", lambda self, token: True)
    host = "my-pc.tail1234.ts.net"
    assert client.get("/api/status", headers={"host": host}).status_code == 200
    assert client.post("/api/refresh", headers={"host": host, "origin": f"https://{host}"}).status_code == 200
    assert client.get("/api/status", headers={"host": "ts.net.evil.example"}).status_code == 400


def test_writes_from_other_sites_are_refused(setup):
    client, calls = setup
    client.post("/api/refresh")
    aid = client.get("/api/articles").json()["articles"][0]["id"]
    for origin in ("https://evil.example", "http://localhost:3000", "null"):
        r = client.post(f"/api/articles/{aid}/saved", json={"value": True}, headers={"origin": origin})
        assert r.status_code == 403
        assert client.post("/api/refresh?force=true", headers={"origin": origin}).status_code == 403
    assert client.get("/api/articles?view=saved").json()["articles"] == []
    assert len(calls) == 1
    # The page itself (same origin) and tools that send no Origin still work.
    assert client.post(f"/api/articles/{aid}/saved", json={"value": True},
                       headers={"origin": BASE}).status_code == 200
    assert client.post("/api/refresh?force=true").status_code == 200


def test_flag_changes_return_fresh_counts(setup):
    client, _ = setup
    client.post("/api/refresh")
    aid = client.get("/api/articles").json()["articles"][0]["id"]
    assert client.get("/api/counts").json()["today"] == 1
    r = client.post(f"/api/articles/{aid}/read", json={"value": True}).json()
    assert r["ok"] and r["counts"]["today"] == 0 and r["counts"].get("world", 0) == 0   # empty tabs are left out
    r = client.post(f"/api/articles/{aid}/saved", json={"value": True}).json()
    assert r["counts"]["saved"] == 1
    client.post(f"/api/articles/{aid}/read", json={"value": False})
    r = client.post("/api/articles/read-all", json={"ids": [aid]}).json()
    assert r["updated"] == 1 and r["counts"]["today"] == 0


def test_fedwatch_endpoint_returns_the_snapshot(tmp_path):
    class FakeWatch:
        def snapshot(self):
            return {"next": {"date": "2026-12-09"}, "odds": None, "errors": {"futures": "down"}}
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": []}), encoding="utf-8")
    client = local_client(create_app(feeds, tmp_path / "news.db", fetcher=lambda t: {}, fedwatch=FakeWatch()))
    r = client.get("/api/fedwatch")
    assert r.status_code == 200 and r.json()["next"]["date"] == "2026-12-09"


def test_feargreed_endpoint_returns_the_snapshot(tmp_path):
    class FakeIndex:
        def snapshot(self):
            return {"current": {"date": "2026-11-22", "value": 11, "label": "Extreme Fear"}, "history": [], "error": None}
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": []}), encoding="utf-8")
    client = local_client(create_app(feeds, tmp_path / "news.db", fetcher=lambda t: {}, feargreed=FakeIndex()))
    assert client.get("/api/feargreed").json()["current"]["value"] == 11


def test_etf_endpoint_returns_the_snapshot(tmp_path):
    class FakeEtf:
        def snapshot(self):
            return {"funds": [{"ticker": "IBIT"}], "totals": None, "needs_key": False, "error": None}
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": []}), encoding="utf-8")
    client = local_client(create_app(feeds, tmp_path / "news.db", fetcher=lambda t: {}, etf=FakeEtf()))
    assert client.get("/api/etf").json()["funds"][0]["ticker"] == "IBIT"


def test_goldth_endpoint_returns_the_snapshot(tmp_path):
    class FakeGold:
        def snapshot(self):
            return {"latest": {"round": 9, "bar_sell": 57750.0}, "rounds": [], "error": None}
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": []}), encoding="utf-8")
    client = local_client(create_app(feeds, tmp_path / "news.db", fetcher=lambda t: {}, goldth=FakeGold()))
    assert client.get("/api/goldth").json()["latest"]["bar_sell"] == 57750.0


def version_client(tmp_path):
    code = tmp_path / "code"
    code.mkdir()
    (code / "a.py").write_text("x = 1\n", encoding="utf-8")
    old = 1_700_000_000
    os.utime(code / "a.py", (old, old))
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": []}), encoding="utf-8")
    return local_client(create_app(feeds, tmp_path / "news.db", fetcher=lambda t: {}, code_dir=code)), code


def test_version_is_current_while_the_code_is_unchanged(tmp_path):
    client, _ = version_client(tmp_path)
    r = client.get("/api/version").json()
    assert r["stale"] is False and r["started"]


def test_version_is_stale_once_a_python_file_is_edited_after_start(tmp_path):
    client, code = version_client(tmp_path)
    (code / "a.py").write_text("x = 2\n", encoding="utf-8")
    assert client.get("/api/version").json()["stale"] is True


def test_version_is_stale_once_a_python_file_is_added_after_start(tmp_path):
    client, code = version_client(tmp_path)
    (code / "b.py").write_text("y = 1\n", encoding="utf-8")
    assert client.get("/api/version").json()["stale"] is True


def test_version_is_current_when_a_python_file_is_rewritten_unchanged(tmp_path):
    # `git switch` to a branch and back rewrites files with the same contents and a new modification time.
    client, code = version_client(tmp_path)
    (code / "a.py").write_text("x = 1\n", encoding="utf-8")
    assert client.get("/api/version").json()["stale"] is False


def test_version_ignores_files_that_are_not_python(tmp_path):
    client, code = version_client(tmp_path)
    (code / "notes.txt").write_text("hi\n", encoding="utf-8")
    assert client.get("/api/version").json()["stale"] is False


def test_counts_fold_the_same_story_from_two_outlets(tmp_path):
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": [{"name": "One", "url": "https://one/rss", "category": "world"},
                                           {"name": "Two", "url": "https://two/rss", "category": "world"}]}),
                     encoding="utf-8")
    now = datetime.now(timezone.utc).isoformat()

    def item(src, n, title):
        return {"link": f"https://{src}/{n}", "title": title, "summary": "", "source": src,
                "category": "world", "image": None, "published": now}

    def fake_fetch(todo):
        return {"One": ([item("One", 1, "Earthquake strikes northern Japan coast"),
                         item("One", 2, "Markets rally on rate hopes")], None),
                "Two": ([item("Two", 1, "Earthquake strikes Japan's northern coast, dozens hurt")], None)}

    client = local_client(create_app(feeds, tmp_path / "news.db", fetcher=fake_fetch))
    client.post("/api/refresh")
    data = client.get("/api/articles?view=world").json()
    assert len(data["articles"]) == 3 and data["counts"]["world"] == 2 and data["counts"]["today"] == 2
    assert client.get("/api/counts").json()["world"] == 2
