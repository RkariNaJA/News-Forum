"""The sign-in for the public address (`tailscale funnel`): from outside this PC, nothing is served without it.

The username and password come from SITE_USERNAME and SITE_PASSWORD (environment first, else the project's
git-ignored .env), read on every request. With either missing, or a password under MIN_PASSWORD characters, every
outside visitor is refused: it fails closed. The browser gets a random session cookie, never the password.
Sessions live in memory (a restart signs everyone out) and end when the username or password changes.
"""
from __future__ import annotations

import hashlib
import hmac
import html
import os
import re
import secrets
import threading
import time
from typing import Callable
from urllib.parse import parse_qs

from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response

from . import config
from .etf import ENV_PATH, read_dotenv

USER_ENV, PASSWORD_ENV = "SITE_USERNAME", "SITE_PASSWORD"
MIN_PASSWORD = 12
COOKIE = "__Host-news-session"   # __Host-: https only, this host only
IDLE = 7 * 24 * 3600   # seconds a session lives without being used
TRIES = 5              # wrong tries in a row, per visitor address, before the wait
WAIT = 5 * 60
MAX_KEPT = 1000        # sessions, and visitor addresses with wrong tries, held at once
MAX_BODY = 4096
LOCAL_HOSTS = ("127.0.0.1", "localhost")
PROXY_HEADERS = ("x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "forwarded",
                 "tailscale-user-login", "tailscale-funnel-request")

PAGE_PATH = config.WEB_DIR / "login.html"
SCENE_DIR = config.WEB_DIR / "login"
SCENE_FILES = ("scene.js", "three.min.js")   # the page's 3D scene: the only files served without signing in
OPEN_PATHS = ("/login",) + tuple(f"/login/{name}" for name in SCENE_FILES)
FORM = """<form method="post" action="/login">
      <div><label for="u">Username</label>
        <input id="u" name="username" value="{user}" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="200" required></div>
      <div class="secret"><label for="p">Password</label>
        <input id="p" name="password" type="password" autocomplete="current-password" maxlength="200" required>
        <button class="show" type="button" aria-label="Show the password" hidden>Show</button></div>
      <button class="go">Sign in</button>
    </form>"""


def read_login() -> tuple[str, str] | None:
    """(username, password), or None when either is missing or the password is too short to be on the internet."""
    saved = read_dotenv(ENV_PATH)
    user, password = (os.environ.get(k, "") or saved.get(k, "") for k in (USER_ENV, PASSWORD_ENV))
    return (user, password) if user and len(password) >= MIN_PASSWORD else None


def is_local(request: Request) -> bool:
    """True for this PC's own browser. A visitor can fake the Host header, so anything a proxy passed on
    (tailscale serve and funnel add X-Forwarded-*) counts as outside whatever its Host says. On a hosted copy
    (config.PUBLIC_HOSTS) nobody is local."""
    if config.PUBLIC_HOSTS:
        return False
    host = request.headers.get("host", "").rsplit(":", 1)[0].lower()
    return host in LOCAL_HOSTS and not any(h in request.headers for h in PROXY_HEADERS)


def _digest(text: str) -> bytes:
    return hashlib.sha256(text.encode("utf-8", "replace")).digest()


class SiteLogin:
    def __init__(self, login: Callable[[], tuple[str, str] | None] | None = None,
                 clock: Callable[[], float] = time.monotonic):
        self._login = login or read_login
        self._clock = clock
        self._sessions: dict[str, tuple[float, bytes]] = {}   # cookie -> (last used, which login it was made with)
        self._wrong: dict[str, tuple[int, float]] = {}        # visitor address -> (wrong tries, time of the last)
        self._lock = threading.Lock()

    def ready(self) -> bool:
        return self._login() is not None

    def signed_in(self, token: str | None) -> bool:
        login = self._login()
        if not login or not token:
            return False
        now = self._clock()
        with self._lock:
            used, made_with = self._sessions.get(token, (0.0, b""))
            if made_with != _digest("\0".join(login)) or now - used > IDLE:
                self._sessions.pop(token, None)
                return False
            self._sessions[token] = (now, made_with)
            return True

    def sign_in(self, visitor: str, user: str, password: str) -> tuple[str | None, bool]:
        """(session cookie, False) for the right login; (None, whether this visitor must wait) otherwise."""
        login = self._login()
        now = self._clock()
        with self._lock:
            count, last = self._wrong.get(visitor, (0, now))
            if now - last > WAIT:
                count = 0
            if count >= TRIES:
                return None, True
            expected = login or ("", "")
            # Both are always compared, so the time taken doesn't tell which one was wrong
            right = hmac.compare_digest(_digest(user), _digest(expected[0])) \
                & hmac.compare_digest(_digest(password), _digest(expected[1]))
            if not login or not right:
                self._wrong.pop(visitor, None)
                self._make_room(self._wrong, lambda v: v[1])
                self._wrong[visitor] = (count + 1, now)
                return None, count + 1 >= TRIES
            self._wrong.pop(visitor, None)
            self._make_room(self._sessions, lambda v: v[0])
            token = secrets.token_urlsafe(32)
            self._sessions[token] = (now, _digest("\0".join(login)))
            return token, False

    def sign_out(self, token: str | None) -> None:
        with self._lock:
            self._sessions.pop(token or "", None)

    @staticmethod
    def _make_room(kept: dict, age: Callable) -> None:
        while len(kept) >= MAX_KEPT:
            del kept[min(kept, key=lambda k: age(kept[k]))]


def _page(message: str = "", status: int = 200, form: bool = True, user: str = "") -> HTMLResponse:
    """web/login.html with the message and form filled in; user is what the visitor typed, kept after a wrong try."""
    parts = {"{{message}}": f'<p class="msg" role="alert">{html.escape(message)}</p>' if message else "",
             "{{form}}": FORM.replace("{user}", html.escape(user[:200])) if form else "",
             "{{version}}": str(int((SCENE_DIR / "scene.js").stat().st_mtime))}   # an edited scene isn't served from cache
    # In one pass, so a typed "{{form}}" stays text
    body = re.sub(r"\{\{(?:message|form|version)\}\}", lambda m: parts[m[0]], PAGE_PATH.read_text(encoding="utf-8"))
    return HTMLResponse(body, status, headers={"Cache-Control": "no-store", "X-Frame-Options": "DENY"})


def add_site_login(app: FastAPI, login: SiteLogin) -> None:
    """The /login and /logout routes, and the check in front of everything else."""

    @app.get("/login", include_in_schema=False)
    def login_page(request: Request):
        if is_local(request) or login.signed_in(request.cookies.get(COOKIE)):
            return RedirectResponse("/", 303)
        return _page()

    @app.get("/login/{name}", include_in_schema=False)
    def login_scene(name: str):
        if name not in SCENE_FILES:
            raise HTTPException(404)
        return FileResponse(SCENE_DIR / name, media_type="text/javascript", headers={"Cache-Control": "public, max-age=604800"})

    @app.post("/login", include_in_schema=False)
    async def do_login(request: Request):
        body = b""
        async for chunk in request.stream():
            body += chunk
            if len(body) > MAX_BODY:
                return _page("That's too long.", 413)
        fields = parse_qs(body.decode("utf-8", "replace"), keep_blank_values=True, max_num_fields=10)
        # The proxy adds the real address last; anything before it came from the visitor
        visitor = request.headers.get("x-forwarded-for", "").split(",")[-1].strip() or "unknown"
        user = fields.get("username", [""])[0]
        # In a thread: a hosted copy asks its database (hosted.py)
        token, wait = await run_in_threadpool(login.sign_in, visitor, user, fields.get("password", [""])[0])
        if token is None:
            return _page(f"Too many wrong tries. Wait {WAIT // 60} minutes.", 429, user=user) if wait \
                else _page("Wrong username or password.", 401, user=user)
        answer = RedirectResponse("/", 303)
        answer.set_cookie(COOKIE, token, max_age=IDLE, path="/", secure=True, httponly=True, samesite="lax")
        return answer

    @app.post("/logout", include_in_schema=False)
    def do_logout(request: Request):
        login.sign_out(request.cookies.get(COOKIE))
        answer = JSONResponse({"ok": True})
        answer.delete_cookie(COOKIE, path="/", secure=True, httponly=True, samesite="lax")
        return answer

    @app.middleware("http")
    async def outside_needs_login(request: Request, call_next) -> Response:
        if is_local(request):
            return await call_next(request)
        if not login.ready():
            return _page(f"Sign-in isn't set up. On the PC, fill in {USER_ENV} and {PASSWORD_ENV} "
                         f"({MIN_PASSWORD} characters or more) in .env.", 503, form=False)
        if request.url.path in OPEN_PATHS or login.signed_in(request.cookies.get(COOKIE)):
            return await call_next(request)
        if request.method == "GET" and request.url.path == "/":
            return RedirectResponse("/login", 303, headers={"Cache-Control": "no-store"})
        return JSONResponse({"detail": "Sign in first"}, 401, headers={"Cache-Control": "no-store"})
