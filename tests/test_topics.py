import json
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from news.server import create_app
from news.store import Store
from news.topics import MAX_TOPICS, clean, pattern

NOW = datetime(2026, 12, 15, 12, 0, tzinfo=timezone.utc)


def art(link, title, source="Src", category="world", hours_ago=1, summary=""):
    return {"link": link, "title": title, "summary": summary, "source": source, "category": category,
            "image": None, "published": (NOW - timedelta(hours=hours_ago)).isoformat()}


@pytest.fixture
def store(tmp_path):
    return Store(tmp_path / "news.db")


# ---- matching -------------------------------------------------------------
def test_clean_trims_and_refuses_what_cannot_be_a_topic():
    assert clean("  Nvidia  ") == "Nvidia"
    assert clean("interest   rates") == "interest rates"
    assert clean("x") is None and clean("") is None and clean("   ") is None and clean("--") is None
    assert clean("a" * 41) is None


def test_a_topic_matches_whole_words_in_any_case():
    p = pattern(["Fed", "Thailand", "S&P 500"])
    assert p.search("Fed holds rates") and p.search("the fed's next move") and p.search("THAILAND votes")
    assert p.search("S&P 500 hits a record")
    assert not p.search("Federal budget") and not p.search("Thailanders")


def test_curly_apostrophes_match_straight_ones():
    assert pattern(["Xi's"]).search("Xi’s visit".replace("’", "'"))


# ---- the store ------------------------------------------------------------
def test_topics_are_kept_once_in_the_order_added(store):
    assert store.add_topic("Nvidia", now=NOW) and store.add_topic("Fed", now=NOW + timedelta(seconds=1))
    assert not store.add_topic("nvidia", now=NOW)     # the same word in another case
    assert store.topics() == ["Nvidia", "Fed"]
    assert store.remove_topic("NVIDIA") and store.topics() == ["Fed"]
    assert not store.remove_topic("Nvidia")


def test_following_lists_matching_stories_and_counts_unread_ones(store):
    store.add_articles([art("https://a/1", "Nvidia shares jump"), art("https://a/2", "Rain in Bangkok"),
                        art("https://a/3", "Chips", hours_ago=2, summary="Demand for Nvidia parts"),
                        art("https://a/4", "Old news", hours_ago=30)], now=NOW)
    assert store.list_articles("following", now=NOW) == []
    assert store.counts(now=NOW)["following"] == 0
    store.add_topic("nvidia", now=NOW)
    got = store.list_articles("following", now=NOW)
    assert [a["link"] for a in got] == ["https://a/1", "https://a/3"]   # title or blurb, newest first
    store.set_flag(got[0]["id"], "is_read", True)
    assert store.counts(now=NOW)["following"] == 1
    assert [a["link"] for a in store.list_articles("following", q="jump", now=NOW)] == ["https://a/1"]


# ---- the API --------------------------------------------------------------
@pytest.fixture
def client(tmp_path):
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": []}), encoding="utf-8")
    app = create_app(feeds, tmp_path / "news.db", fetcher=lambda todo: {})
    s = Store(tmp_path / "news.db")
    now = datetime.now(timezone.utc)
    s.add_articles([
        {**art("https://g/1", "BP agrees $3.6bn deal to exit North Sea after 60 years", "The Guardian"),
         "published": now.isoformat()},
        {**art("https://b/1", "BP announces $3.6bn deal to exit North Sea after more than 60 years", "BBC Business",
               category="business"), "published": (now - timedelta(minutes=5)).isoformat()},
        {**art("https://c/1", "Nvidia shares jump", "CNBC", category="business"), "published": now.isoformat()},
    ])
    return TestClient(app, base_url="http://127.0.0.1:8770")


def test_topics_api_adds_lists_and_removes(client):
    assert client.get("/api/topics").json() == {"topics": []}
    r = client.post("/api/topics", json={"word": " Nvidia "}).json()
    assert r["topics"] == ["Nvidia"] and r["counts"]["following"] == 1
    assert client.post("/api/topics", json={"word": "x"}).status_code == 400
    assert [a["title"] for a in client.get("/api/articles?view=following").json()["articles"]] == ["Nvidia shares jump"]
    r = client.post("/api/topics/remove", json={"word": "nvidia"}).json()
    assert r["topics"] == [] and r["counts"]["following"] == 0


def test_topics_are_limited(client):
    for i in range(MAX_TOPICS):
        assert client.post("/api/topics", json={"word": f"topic {i}"}).status_code == 200
    assert client.post("/api/topics", json={"word": "one more"}).status_code == 400


def test_topic_writes_from_another_site_are_refused(client):
    r = client.post("/api/topics", json={"word": "Nvidia"}, headers={"Origin": "https://evil.example"})
    assert r.status_code == 403


def test_each_story_lists_the_other_outlets_carrying_it(client):
    arts = {a["source"]: a for a in client.get("/api/articles?view=today").json()["articles"]}
    assert [o["source"] for o in arts["The Guardian"]["also"]] == ["BBC Business"]
    assert arts["The Guardian"]["also"][0]["link"] == "https://b/1"
    assert [o["source"] for o in arts["BBC Business"]["also"]] == ["The Guardian"]
    assert arts["CNBC"]["also"] == []
    # the World tab holds only the Guardian's copy, but still names the BBC's
    world = client.get("/api/articles?view=world").json()["articles"]
    assert [o["source"] for o in world[0]["also"]] == ["BBC Business"]
