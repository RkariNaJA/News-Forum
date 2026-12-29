"""A hosted copy (NEWS_PUBLIC_HOST, NEWS_DATA_DIR; the Dockerfile): everyone signs in, and the data has its own folder."""
import json
import os
import subprocess
import sys

import pytest
from fastapi.testclient import TestClient

from news import config
from news.server import create_app
from news.sitelogin import SiteLogin

HOST = "http--news-forum--abc123.code.run"
GOOD = {"username": "tester", "password": "made-up-password"}


def settings(**env):
    code = ("import json; from news import config as c; "
            "print(json.dumps([c.HOST, list(c.ALLOWED_HOSTS), str(c.DB_PATH), str(c.TELEGRAM_SENT_PATH)]))")
    clean = {k: v for k, v in os.environ.items() if k not in ("NEWS_PUBLIC_HOST", "NEWS_DATA_DIR")}
    out = subprocess.run([sys.executable, "-c", code], cwd=config.ROOT, env={**clean, **env}, capture_output=True,
                         text=True, check=True)
    return json.loads(out.stdout)


def test_on_a_pc_nothing_changes():
    host, allowed, db, sent = settings(NEWS_PUBLIC_HOST=" , ")
    assert host == "127.0.0.1" and allowed == ["127.0.0.1", "localhost", "*.ts.net"]
    assert db == str(config.ROOT / "data" / "news.db") and sent == str(config.ROOT / "data" / "telegram-sent.txt")


def test_hosted_settings(tmp_path):
    host, allowed, db, sent = settings(NEWS_PUBLIC_HOST=f"{HOST.upper()}, news.example", NEWS_DATA_DIR=str(tmp_path))
    assert host == "0.0.0.0" and allowed == [HOST, "news.example"]
    assert db == str(tmp_path / "news.db") and sent == str(tmp_path / "telegram-sent.txt")


@pytest.fixture
def hosted(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "PUBLIC_HOSTS", (HOST,))
    monkeypatch.setattr(config, "ALLOWED_HOSTS", (HOST, "localhost"))   # localhost: even let through, it isn't trusted
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": []}), encoding="utf-8")
    return create_app(feeds, tmp_path / "news.db", fetcher=lambda todo: {},
                      sitelogin=SiteLogin(lambda: (GOOD["username"], GOOD["password"])))


def test_nobody_is_local_on_a_hosted_copy(hosted):
    for base in (f"https://{HOST}", "http://localhost"):   # no proxy headers at all: still outside
        client = TestClient(hosted, base_url=base, follow_redirects=False)
        assert client.get("/api/holdings").status_code == 401
        assert client.get("/").headers["location"] == "/login"


def test_signing_in_works_at_the_hosted_address(hosted):
    client = TestClient(hosted, base_url=f"https://{HOST}", follow_redirects=False)
    assert client.post("/login", data=GOOD, headers={"origin": f"https://{HOST}"}).status_code == 303
    assert client.get("/api/holdings").status_code == 200


def test_other_host_names_are_refused(hosted):
    assert TestClient(hosted, base_url="https://evil.example").get("/login").status_code == 400


def test_the_image_leaves_out_private_files():
    ignore = (config.ROOT / ".dockerignore").read_text(encoding="utf-8").split("\n")
    assert "*" in ignore and {x for x in ignore if x.startswith("!")} == {
        "!requirements.txt", "!requirements-pc.txt", "!feeds.json", "!news", "!web"}
