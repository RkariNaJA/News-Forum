"""The online database (news/turso.py) and the copy script, against a stand-in server (fake_turso.py). Made-up data."""
import importlib.util
import sqlite3

import pytest

from fake_turso import TOKEN, URL, FakeTurso
from news import config, turso
from news.store import Store


@pytest.fixture
def server(tmp_path):
    return FakeTurso(tmp_path / "online.db")


@pytest.fixture
def connect(server):
    return turso.connector(URL, TOKEN, server.transport)


def story(n, **extra):
    return {"link": f"https://news.example/{n}", "title": f"Story {n}?; -- 'quoted' ไทย", "source": "BBC World",
            "category": "world", "published": "2026-12-29T10:00:00+00:00", **extra}


def test_a_store_keeps_its_data_online(server, connect, tmp_path):
    store, file = Store(connect=connect), Store(tmp_path / "pc.db")
    file.add_articles([story(1, feed_text="long"), story(2)])   # the same steps on a PC's file, to compare with
    file.add_articles([story(2), story(3)])
    assert store.add_articles([story(1, feed_text="long"), story(2)]) == 2
    assert store.add_articles([story(2), story(3)]) == 1
    assert store.set_flag(1, "saved", True) and not store.set_flag(99, "saved", True)
    store.set_holding("BTC", 0.5, 1_500_000)
    store.set_holding("BTC", 0.25)
    again = Store(connect=connect)   # another copy of the app
    assert again.holdings() == [{"asset": "BTC", "amount": 0.25, "paid": 1_500_000.0}]
    assert [a["title"] for a in again.list_articles("saved")] == [story(1)["title"]]
    assert again.get_article(1)["feed_text"] == "long" and again.corpus_state() == file.corpus_state()
    assert server.streams == {}   # nothing left open


def test_a_failed_write_changes_nothing(server, connect):
    store = Store(connect=connect)
    with pytest.raises(turso.TursoError, match="UNIQUE"):
        with store._conn() as c:
            c.execute("INSERT INTO topics VALUES ('Nvidia', '1')")
            c.execute("INSERT INTO topics VALUES ('nvidia', '2')")
    with pytest.raises(turso.TursoError):
        with store._conn() as c:   # the second row of one request fails: the first goes too
            c.executemany("INSERT INTO topics VALUES (?, ?)", [("Gold", "1"), ("gold", "2")])
    with pytest.raises(ZeroDivisionError):
        with store._conn() as c:
            c.execute("INSERT INTO topics VALUES ('Oil', '1')")
            1 / 0
    assert store.topics() == [] and server.streams == {}


def test_a_dropped_connection_is_tried_once_more_but_never_mid_transaction(server, connect):
    store = Store(connect=connect)
    server.fail_next = 1
    assert store.add_topic("Nvidia") is True
    server.fail_next = 2
    with pytest.raises(turso.TursoError, match="Can't reach") as err:
        store.topics()
    assert TOKEN not in str(err.value)
    with pytest.raises(turso.TursoError):
        with store._conn() as c:
            c.execute("INSERT INTO topics VALUES ('Oil', '1')")
            server.fail_next = 1   # the COMMIT
    assert store.topics() == ["Nvidia"]


def test_a_wrong_token_says_so(server):
    with pytest.raises(turso.TursoError, match="401"):
        Store(connect=turso.connector(URL, "wrong", server.transport))


def test_settings(monkeypatch, tmp_path):
    monkeypatch.setattr(turso, "ENV_PATH", tmp_path / "no.env")
    monkeypatch.delenv(turso.TOKEN_ENV, raising=False)
    monkeypatch.setenv(turso.URL_ENV, "libsql://db-me.example.turso.io")
    assert turso.read_settings() is None
    monkeypatch.setenv(turso.TOKEN_ENV, TOKEN)
    assert turso.read_settings() == (URL, TOKEN)
    monkeypatch.setenv(turso.URL_ENV, "db-me")
    with pytest.raises(turso.TursoError, match="libsql://"):
        turso.read_settings()


def test_the_copy_script(tmp_path, connect):
    spec = importlib.util.spec_from_file_location("copy_to_turso", config.ROOT / "scripts" / "copy_to_turso.py")
    script = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(script)
    pc, online = Store(tmp_path / "pc.db"), Store(connect=connect)
    pc.add_articles([story(1), story(2)])
    pc.set_flag(2, "saved", True)
    pc.set_holding("THGOLD", 3, 100_000)
    pc.save_history_day("2026-12-29", 1234.56, 100_000.0)
    source = sqlite3.connect(tmp_path / "pc.db")
    done = script.copy(source, online)
    assert (done["articles"], done["holdings"], done["holdings_history"], done["topics"]) == (2, 1, 1, 0)
    assert online.holdings() == pc.holdings() and online.holdings_history() == pc.holdings_history()
    online.set_holding("THGOLD", 4)   # changed online since: a second copy mustn't undo that by accident
    with pytest.raises(ValueError, match="already has data in: holdings"):
        script.copy(source, online)
    assert online.holdings()[0]["amount"] == 4
    script.copy(source, online, replace=True)
    assert online.holdings()[0]["amount"] == 3
    source.close()
