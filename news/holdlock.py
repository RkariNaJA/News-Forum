"""The password on My holdings: while locked, /api/holdings sends no holdings and refuses changes.

The password comes from HOLDINGS_PASSWORD (environment first, else the project's git-ignored .env); with none set
there is no lock. It is read on every request, so editing .env needs no restart; when .env can't be read for a
moment (an editor saving it, a rename) the lock keeps the password it last read, so it fails closed, not open.
A missing .env at start means no lock. The right password gives the page a pass, a random string it sends back as
the X-Holdings-Pass header; the page keeps it only in memory, so a reload locks again. A pass not used for IDLE seconds is dropped.
After TRIES wrong passwords in a row every try is refused for WAIT seconds, the right one too.
"""
from __future__ import annotations

import hmac
import os
import secrets
import threading
import time
from typing import Callable

from .etf import ENV_PATH, parse_dotenv

PASSWORD_ENV = "HOLDINGS_PASSWORD"
PASS_HEADER = "X-Holdings-Pass"
IDLE = 5 * 60      # seconds a pass lives without being used
TRIES = 5          # wrong passwords in a row before the wait
WAIT = 60          # seconds of refusing every try after that
MAX_PASSES = 20    # the oldest is dropped beyond this (one per open page)


def read_password() -> str | None:
    """The password: the environment variable first, else the .env file; None when neither has one.
    Raises OSError when .env can't be read, so the lock can tell that apart from "no password"."""
    value = os.environ.get(PASSWORD_ENV, "")
    if not value:
        value = parse_dotenv(ENV_PATH.read_text(encoding="utf-8-sig")).get(PASSWORD_ENV, "")
    return value or None


class LockRefused(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


class HoldingsLock:
    def __init__(self, password: Callable[[], str | None] | None = None, clock: Callable[[], float] = time.monotonic):
        self._read = password or read_password   # looked up when called, so tests can move ENV_PATH
        self._last: str | None = None            # the last password read, kept while .env can't be read
        self._clock = clock
        self._passes: dict[str, float] = {}   # pass -> when it was last used
        self._wrong = 0
        self._wait_until = 0.0
        self._lock = threading.Lock()

    def _password(self) -> str | None:
        try:
            self._last = self._read()
        except OSError:
            pass   # .env unreadable right now: keep the lock as it was
        return self._last

    def on(self) -> bool:
        return bool(self._password())

    def open(self, token: str | None) -> bool:
        """True when the holdings may be shown: no password set, or a live pass (which this use keeps alive)."""
        if not self.on():
            return True
        now = self._clock()
        with self._lock:
            self._expire(now)
            if token and token in self._passes:
                self._passes[token] = now
                return True
        return False

    def unlock(self, attempt: str) -> str | None:
        """A new pass for the right password (None when there is no lock); LockRefused otherwise."""
        password = self._password()
        if not password:
            return None
        now = self._clock()
        with self._lock:
            if now < self._wait_until:
                raise LockRefused(429, f"Too many wrong tries. Try again in {int(self._wait_until - now) + 1} s")
            if not hmac.compare_digest(attempt.encode("utf-8"), password.encode("utf-8")):
                self._wrong += 1
                if self._wrong >= TRIES:
                    self._wrong = 0
                    self._wait_until = now + WAIT
                    raise LockRefused(429, f"Wrong password. Too many tries: wait {WAIT} s")
                left = TRIES - self._wrong
                raise LockRefused(403, f"Wrong password ({left} {'try' if left == 1 else 'tries'} left before a wait)")
            self._wrong = 0
            self._expire(now)
            while len(self._passes) >= MAX_PASSES:
                del self._passes[min(self._passes, key=self._passes.get)]
            token = secrets.token_urlsafe(24)
            self._passes[token] = now
            return token

    def lock(self, token: str | None) -> None:
        with self._lock:
            self._passes.pop(token or "", None)

    def _expire(self, now: float) -> None:
        for token in [t for t, used in self._passes.items() if now - used > IDLE]:
            del self._passes[token]
