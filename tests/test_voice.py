import io
import json
import wave
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from news.server import create_app
from news.store import Store
from news.voice import DEFAULT_VOICE, PAUSE, Voice, VoiceError, listen_parts

RATE = 22050


class FakePiper:
    """Writes 0.1 s of a tone per character group, so the parts' lengths are known."""
    def __init__(self):
        self.said = []

    def synthesize_wav(self, text, wav_file, syn_config=None, set_wav_format=True):
        self.said.append(text)
        wav_file.setnchannels(1); wav_file.setsampwidth(2); wav_file.setframerate(RATE)
        wav_file.writeframes(b"\x10\x00" * (RATE // 10))


def voice_with_fake(tmp_path, name=DEFAULT_VOICE):
    (tmp_path / f"{name}.onnx").write_bytes(b"model")
    fake, loads = FakePiper(), []
    v = Voice(tmp_path, name=name, load=lambda path: loads.append(path) or fake)
    return v, fake, loads


def seconds(data: bytes) -> float:
    with wave.open(io.BytesIO(data)) as w:
        return w.getnframes() / w.getframerate()


# ---- what is read ---------------------------------------------------------
def test_listen_parts_match_the_page():
    a = {"source": "Nikkei Asia", "title": "T", "summary": "A blurb."}
    assert listen_parts(a, ["Unrest grows. © Getty Images", "Second."]) == ["Nikkei Asia", "T", "Unrest grows.", "Second."]
    assert listen_parts(a, []) == ["Nikkei Asia", "T", "A blurb."]
    assert listen_parts({**a, "summary": ""}, []) == ["Nikkei Asia", "T"]


# ---- the voice ------------------------------------------------------------
def test_one_wav_with_every_part_and_a_pause_between(tmp_path):
    v, fake, _ = voice_with_fake(tmp_path)
    data = v.wav("1", ["One.", "Two.", "Three."])
    assert fake.said == ["One.", "Two.", "Three."]
    assert seconds(data) == pytest.approx(3 * 0.1 + 2 * PAUSE, abs=0.001)


def test_the_voice_is_loaded_once_and_each_story_made_once(tmp_path):
    v, fake, loads = voice_with_fake(tmp_path)
    first = v.wav("1", ["A."])
    assert v.wav("1", ["A."]) == first and fake.said == ["A."]
    v.wav("2", ["B."])
    assert len(loads) == 1 and fake.said == ["A.", "B."]


def test_not_ready_without_the_voice_file(tmp_path):
    v = Voice(tmp_path, name="en_US-nobody-medium", load=lambda p: FakePiper())
    assert not v.ready()
    with pytest.raises(VoiceError, match="en_US-nobody-medium"):
        v.wav("1", ["A."])


def test_news_voice_picks_another_voice(tmp_path, monkeypatch):
    monkeypatch.setenv("NEWS_VOICE", "en_GB-alba-medium")
    assert Voice(tmp_path).name == "en_GB-alba-medium"
    monkeypatch.delenv("NEWS_VOICE")
    assert Voice(tmp_path, env_path=tmp_path / "none.env").name == DEFAULT_VOICE


# ---- the API --------------------------------------------------------------
def client_with(tmp_path, voice):
    feeds = tmp_path / "feeds.json"
    feeds.write_text(json.dumps({"feeds": []}), encoding="utf-8")
    app = create_app(feeds, tmp_path / "news.db", fetcher=lambda todo: {}, voice=voice,
                     reader=lambda url: {"paragraphs": ["The quake struck at dawn near the city of Xining, officials said today."]})
    Store(tmp_path / "news.db").add_articles([{
        "link": "https://a/1", "title": "Quake hits China", "summary": "A blurb.", "source": "NPR", "category": "world",
        "image": None, "published": datetime.now(timezone.utc).isoformat()}])
    return TestClient(app, base_url="http://127.0.0.1:8770")


def test_listen_api_gives_a_wav_of_the_story(tmp_path):
    (tmp_path / "voices").mkdir()
    v, fake, _ = voice_with_fake(tmp_path / "voices")
    c = client_with(tmp_path, v)
    assert c.get("/api/voice").json() == {"ready": True, "voice": DEFAULT_VOICE}
    r = c.get("/api/articles/1/listen")
    assert r.status_code == 200 and r.headers["content-type"] == "audio/wav"
    assert fake.said[:2] == ["NPR", "Quake hits China"] and len(fake.said) == 3
    assert c.get("/api/articles/99/listen").status_code == 404


def test_listen_api_says_503_without_the_voice(tmp_path):
    c = client_with(tmp_path, Voice(tmp_path, name="en_US-nobody-medium", load=lambda p: FakePiper()))
    assert c.get("/api/voice").json()["ready"] is False
    r = c.get("/api/articles/1/listen")
    assert r.status_code == 503 and "en_US-nobody-medium" in r.json()["detail"]


def test_the_real_voice_speaks():
    """With Piper and the default voice downloaded (data/voices/), a real WAV of about the right length comes out."""
    v = Voice(name=DEFAULT_VOICE)
    if not v.ready():
        pytest.skip("Piper or data/voices/en_US-lessac-medium.onnx is missing")
    secs = seconds(v.wav("real", ["NPR", "Quake hits China"]))
    assert 1.0 < secs < 6.0, secs
