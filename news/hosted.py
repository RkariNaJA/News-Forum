"""News Forum on Vercel (app.py): the same app, with nothing kept in memory or on disk between visits.

Vercel starts and stops copies of the app as visitors come, and may run several at once, so here
- the data is in Turso (turso.py);
- the site's sign-in is a signed cookie, which any copy can check without asking the database;
- wrong tries and My holdings' passes are in the database;
- My holdings' history is saved when the card is opened (HoldingsHistory.follow_visits), as no timer runs.
Telegram messages and Listen's natural voice are left out: they need a PC or server that stays on.
"""
from __future__ import annotations

import hashlib
import hmac
import secrets
import time
from typing import Callable

from . import config, holdlock, sitelogin, turso
from .holdlock import HoldingsLock, LockRefused
from .server import create_app
from .sitelogin import SiteLogin
from .store import Store


class SignedLogin(SiteLogin):
    """A session is "<when it ends>.<random>.<signature>". The key is made from the login and a secret, so changing the
    username or password ends every session. Log out clears the browser's cookie; a copy of it lasts until it ends."""

    def __init__(self, store: Store, secret: str, login=None, clock: Callable[[], float] = time.time):
        super().__init__(login, clock)
        self._store, self._secret = store, secret

    def _sign(self, login: tuple[str, str], text: str) -> str:
        key = hmac.digest(self._secret.encode(), "\0".join(login).encode("utf-8"), "sha256")
        return hmac.new(key, text.encode("utf-8", "replace"), "sha256").hexdigest()

    def signed_in(self, token: str | None) -> bool:
        login = self._login()
        if not login or not token:
            return False
        text, _, signature = token.rpartition(".")
        if not hmac.compare_digest(signature.encode("utf-8", "replace"), self._sign(login, text).encode()):
            return False
        return self._clock() < int(text.split(".")[0])   # signed, so it is a number

    def sign_in(self, visitor: str, user: str, password: str) -> tuple[str | None, bool]:
        login, now, key = self._login(), self._clock(), f"site:{visitor}"
        # Counted before the password is looked at, so tries sent at the same moment can't slip past the limit
        count = self._store.count_try(key, now, sitelogin.WAIT, sitelogin.TRIES)
        if count > sitelogin.TRIES:
            return None, True
        expected = login or ("", "")
        right = hmac.compare_digest(sitelogin._digest(user), sitelogin._digest(expected[0])) \
            & hmac.compare_digest(sitelogin._digest(password), sitelogin._digest(expected[1]))
        if not login or not right:
            return None, count >= sitelogin.TRIES
        self._store.clear_tries(key)
        text = f"{int(now) + sitelogin.IDLE}.{secrets.token_urlsafe(16)}"
        return f"{text}.{self._sign(login, text)}", False

    def sign_out(self, token: str | None) -> None:
        pass   # the route deletes the cookie


class StoredLock(HoldingsLock):
    """My holdings' lock with its passes (hashed) and wrong tries in the database."""

    def __init__(self, store: Store, password=None, clock: Callable[[], float] = time.time):
        super().__init__(password, clock)
        self._store = store

    def _hash(self, token: str) -> str:   # with the password in it: changing the password ends every pass
        return hashlib.sha256(f"{token}\0{self._password()}".encode("utf-8", "replace")).hexdigest()

    def open(self, token: str | None) -> bool:
        if not self.on():
            return True
        return bool(token) and self._store.use_pass(self._hash(token), self._clock(), holdlock.IDLE)

    def unlock(self, attempt: str) -> str | None:
        password = self._password()
        if not password:
            return None
        now = self._clock()
        count = self._store.count_try("holdings", now, holdlock.WAIT, holdlock.TRIES)
        if count > holdlock.TRIES:
            raise LockRefused(429, f"Too many wrong tries. Try again in {holdlock.WAIT} s")
        if not hmac.compare_digest(attempt.encode("utf-8"), password.encode("utf-8")):
            left = holdlock.TRIES - count
            if not left:
                raise LockRefused(429, f"Wrong password. Too many tries: wait {holdlock.WAIT} s")
            raise LockRefused(403, f"Wrong password ({left} {'try' if left == 1 else 'tries'} left before a wait)")
        self._store.clear_tries("holdings")
        token = secrets.token_urlsafe(24)
        self._store.add_pass(self._hash(token), now, holdlock.IDLE)
        return token

    def lock(self, token: str | None) -> None:
        if token:
            self._store.drop_pass(self._hash(token))


def create_hosted_app(transport=None, **parts):
    """The app for Vercel. Refuses to start half set up, rather than run open or lose data."""
    if not config.PUBLIC_HOSTS:
        raise RuntimeError("NEWS_PUBLIC_HOST isn't set: without it visitors wouldn't be asked to sign in")
    settings = turso.read_settings()
    if settings is None:
        raise RuntimeError(f"Set {turso.URL_ENV} and {turso.TOKEN_ENV}: this host keeps no files")
    store = Store(connect=turso.connector(*settings, transport))
    app = create_app(config.FEEDS_PATH, store=store, sitelogin=SignedLogin(store, settings[1]),
                     holdlock=StoredLock(store), **parts)
    app.state.history.follow_visits()
    return app
