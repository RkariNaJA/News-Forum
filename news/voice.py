"""Listen's natural voice: Piper (piper-tts, open source) turns a story's summary into speech on this PC.

What is read: the outlet, the headline, then the story's key sentences (the reader's highlights), else the feed's
blurb; listen_parts() is the same rule as listenParts() in web/story-data.js. The voice file lives in data/voices/
(git-ignored): `python -m piper.download_voices --download-dir data/voices en_US-lessac-medium`. NEWS_VOICE (the
environment, else .env) picks another downloaded voice. Nothing is sent anywhere; without Piper or the file,
ready() is False and the page falls back to the browser's own speech.
"""
from __future__ import annotations

import io
import os
import re
import threading
import wave
from collections import OrderedDict
from pathlib import Path
from typing import Callable

from . import config
from .etf import ENV_PATH, read_dotenv

VOICES_DIR = config.ROOT / "data" / "voices"
DEFAULT_VOICE = "en_US-lessac-medium"
VOICE_ENV = "NEWS_VOICE"
PAUSE = 0.35      # seconds of silence between the outlet, the headline and each sentence
CACHE = 30        # stories whose audio is kept (about 0.7 MB each)
_CREDIT = re.compile(r"\s*©[^.!?]*$")   # "… instability. © Getty Images": a photo credit, not read out


class VoiceError(Exception):
    """The audio can't be made: no Piper, no voice file, or Piper failed. The message says which."""


def listen_parts(article: dict, highlights: list[str]) -> list[str]:
    body = highlights or [article.get("summary") or ""]
    parts = [article.get("source") or "", article.get("title") or "", *body]
    return [p for p in (_CREDIT.sub("", str(x)).strip() for x in parts) if p]


def _load_piper(path: Path):
    from piper_tts import PiperVoice   # imported here: News Forum runs without Piper installed
    return PiperVoice.load(path)


class Voice:
    def __init__(self, voices_dir: Path = VOICES_DIR, name: str | None = None,
                 load: Callable[[Path], object] | None = None, env_path: Path = ENV_PATH):
        self.dir = Path(voices_dir)
        self.name = (name or os.environ.get(VOICE_ENV, "").strip() or read_dotenv(env_path).get(VOICE_ENV, "")
                     or DEFAULT_VOICE)
        self._load = load or _load_piper
        self._piper = None
        self._cache: OrderedDict = OrderedDict()
        self._lock = threading.Lock()   # one synthesis at a time; a second ask for the same story waits and reuses it

    @property
    def model(self) -> Path:
        return self.dir / f"{self.name}.onnx"

    def ready(self) -> bool:
        if not self.model.is_file():
            return False
        if self._load is _load_piper:
            try:
                import piper_tts  # noqa: F401
            except ImportError:
                return False
        return True

    def wav(self, key, parts: list[str]) -> bytes:
        """One WAV of the parts with a pause between them; the last CACHE stories are kept by key."""
        with self._lock:
            if key in self._cache:
                self._cache.move_to_end(key)
                return self._cache[key]
            if not self.model.is_file():
                raise VoiceError(f"The voice {self.name} isn't downloaded (data/voices/{self.name}.onnx)")
            try:
                if self._piper is None:
                    self._piper = self._load(self.model)
                data = self._join(parts)
            except ImportError:
                raise VoiceError("Piper isn't installed: pip install piper-tts") from None
            except Exception as exc:   # a model or synthesis problem must not break the server
                raise VoiceError(f"Couldn't make the audio ({type(exc).__name__}: {exc})") from None
            self._cache[key] = data
            while len(self._cache) > CACHE:
                self._cache.popitem(last=False)
            return data

    def _join(self, parts: list[str]) -> bytes:
        frames, fmt = [], None
        for text in parts:
            buf = io.BytesIO()
            with wave.open(buf, "wb") as w:
                self._piper.synthesize_wav(text, w)
            buf.seek(0)
            with wave.open(buf, "rb") as r:
                fmt = (r.getnchannels(), r.getsampwidth(), r.getframerate())
                frames.append(r.readframes(r.getnframes()))
        out = io.BytesIO()
        with wave.open(out, "wb") as w:
            channels, width, rate = fmt or (1, 2, 22050)
            w.setnchannels(channels); w.setsampwidth(width); w.setframerate(rate)
            silence = b"\x00" * (int(rate * PAUSE) * width * channels)
            w.writeframes(silence.join(frames))
        return out.getvalue()
