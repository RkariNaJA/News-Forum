"""FastAPI app: serves the reader page and a small JSON API."""
from __future__ import annotations

import hashlib
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Callable
from urllib.parse import urlsplit

from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel, Field

from . import config, holdings as holding_rules, topics as topic_rules
from .clusters import groups
from .etf import BtcEtf
from .quotes import Quotes
from .feargreed import FearGreed
from .fedwatch import FedWatch
from .goldth import GoldTh
from .history import HoldingsHistory
from .holdlock import HoldingsLock, LockRefused
from .feeds import fetch_all, load_feeds
from .highlights import Corpus, key_sentences
from .reader import ReaderError, read_article, same_text
from .sitelogin import SiteLogin, add_site_login
from .store import Store, keep_cutoff
from .voice import Voice, VoiceError, listen_parts

VIEWS = ("today", "saved", "following") + config.CATEGORIES
CODE_DIR = Path(__file__).resolve().parent   # the news package: editing its .py files needs a restart


def code_stamp(code_dir: Path) -> tuple:
    """Name and content hash of every .py file in code_dir: changes when one is edited, added or removed.
    Contents, not modification times, so `git switch` away and back (same code, new times) isn't a change."""
    return tuple(sorted((f.name, hashlib.sha256(f.read_bytes()).hexdigest()) for f in code_dir.glob("*.py")))


class FlagBody(BaseModel):
    value: bool


class IdsBody(BaseModel):
    ids: list[int] = Field(default_factory=list, max_length=1000)


class TopicBody(BaseModel):
    word: str = Field(max_length=200)


class HoldingBody(BaseModel):
    asset: str = Field(max_length=20)
    amount: float = 0
    paid: float | None = None   # total baht; left out keeps the one stored


class UnlockBody(BaseModel):
    password: str = Field(max_length=200)


def create_app(feeds_path: Path, db_path: Path | None = None,
               fetcher: Callable[[list[dict]], dict] = fetch_all,
               reader: Callable[[str], dict] = read_article, fedwatch: FedWatch | None = None,
               feargreed: FearGreed | None = None, etf: BtcEtf | None = None,
               goldth: GoldTh | None = None, quotes: Quotes | None = None,
               code_dir: Path = CODE_DIR, voice: Voice | None = None,
               holdlock: HoldingsLock | None = None, sitelogin: SiteLogin | None = None,
               store: Store | None = None) -> FastAPI:
    app = FastAPI(title="News Forum")
    started = datetime.now(timezone.utc).isoformat(timespec="seconds")
    started_stamp = code_stamp(code_dir)
    store = store or Store(db_path)
    fedwatch = fedwatch or FedWatch()
    feargreed = feargreed or FearGreed()
    etf = etf or BtcEtf()
    goldth = goldth or GoldTh()
    quotes = quotes or Quotes()
    voice = voice or Voice()
    holdlock = holdlock or HoldingsLock()
    app.state.history = HoldingsHistory(store, quotes, goldth)   # __main__ starts its daily readings
    refresh_lock = threading.Lock()
    corpus_cache: dict = {"state": None, "corpus": None}
    corpus_lock = threading.Lock()
    groups_cache: dict = {"state": None, "groups": {}, "rows": {}}

    def corpus() -> Corpus:
        """Document frequencies over all stored stories; rebuilt only when the stories change."""
        with corpus_lock:
            state = store.corpus_state()
            if corpus_cache["state"] != state:
                corpus_cache["corpus"] = Corpus(store.corpus_texts())
                corpus_cache["state"] = state
            return corpus_cache["corpus"]

    def story_groups() -> tuple[dict, dict]:
        """(id -> ids of the same story at other outlets too, id -> row); rebuilt only when the stories change."""
        with corpus_lock:
            state = store.corpus_state()
            if groups_cache["state"] != state:
                rows = store.story_rows()
                groups_cache.update(state=state, groups=groups(rows), rows={r["id"]: r for r in rows})
            return groups_cache["groups"], groups_cache["rows"]

    def with_others(articles: list[dict]) -> list[dict]:
        """Each story gets 'also': the same story at other outlets (id, source, title, link, fetched), newest first."""
        grouped, rows = story_groups()
        for a in articles:
            a["also"] = [{k: rows[i][k] for k in ("id", "source", "title", "link", "fetched")}
                         for i in grouped.get(a["id"], []) if i != a["id"] and i in rows]
        return articles

    def tab_counts() -> dict[str, int]:
        """Unread stories per tab, the same story at several outlets once (as the list folds it)."""
        return store.counts(story_groups()[0])

    def stale_feeds(feeds: list[dict], force: bool) -> list[dict]:
        if force:
            return feeds
        statuses = store.feed_statuses()
        cutoff = datetime.now(timezone.utc) - timedelta(minutes=config.STALE_MINUTES)
        out = []
        for f in feeds:
            last = statuses.get(f["name"], {}).get("last_fetch")
            if not last or datetime.fromisoformat(last) < cutoff:
                out.append(f)
        return out

    @app.post("/api/refresh")
    def refresh(force: bool = False):
        feeds = load_feeds(feeds_path)
        # Only one refresh at a time; a second caller just reports "busy".
        if not refresh_lock.acquire(blocking=False):
            return {"busy": True, "fetched": 0, "new": 0, "errors": {}}
        try:
            todo = stale_feeds(feeds, force)
            results = fetcher(todo)
            new, errors = 0, {}
            # Feeds often carry stories older than the window; don't store them only to trim them again.
            cutoff = keep_cutoff(config.KEEP_DAYS).isoformat()
            for f in todo:
                articles, err = results.get(f["name"], ([], "No result"))
                new += store.add_articles([a for a in articles if a["published"] >= cutoff])
                store.record_fetch(f, len(articles), err)
                if err:
                    errors[f["name"]] = err
            pruned = store.prune(config.KEEP_DAYS)
            return {"busy": False, "fetched": len(todo), "new": new,
                    "pruned": pruned, "errors": errors}
        finally:
            refresh_lock.release()

    @app.get("/api/articles")
    def articles(view: str = "today", q: str | None = Query(None, max_length=100)):
        if view not in VIEWS:
            raise HTTPException(400, f"view must be one of {', '.join(VIEWS)}")
        return {"view": view, "articles": with_others(store.list_articles(view, (q or "").strip() or None)),
                "counts": tab_counts()}

    @app.get("/api/topics")
    def list_topics():
        return {"topics": store.topics()}

    @app.post("/api/topics")
    def follow_topic(body: TopicBody):
        word = topic_rules.clean(body.word)
        if word is None:
            raise HTTPException(400, f"A topic is {topic_rules.MIN_LEN} to {topic_rules.MAX_LEN} characters, with a letter or digit")
        if len(store.topics()) >= topic_rules.MAX_TOPICS:
            raise HTTPException(400, f"You can follow up to {topic_rules.MAX_TOPICS} topics")
        store.add_topic(word)
        return {"topics": store.topics(), "counts": tab_counts()}

    # My holdings behind the password in .env (holdlock.py): locked, no holdings go out and none change
    def holdings_answer() -> dict:
        return {"holdings": store.holdings(), "locked": False}

    def must_be_open(token: str | None) -> None:
        if not holdlock.open(token):
            raise HTTPException(403, "My holdings is locked: unlock it first")

    @app.get("/api/holdings")
    def list_holdings(x_holdings_pass: str | None = Header(None)):
        return holdings_answer() if holdlock.open(x_holdings_pass) else {"holdings": [], "locked": True}

    @app.get("/api/holdings/history")
    def holdings_history(x_holdings_pass: str | None = Header(None)):
        if not holdlock.open(x_holdings_pass):
            return {"days": [], "locked": True}
        app.state.history.visited()
        return {"days": store.holdings_history(), "locked": False}

    @app.post("/api/holdings/unlock")
    def unlock_holdings(body: UnlockBody):
        try:
            token = holdlock.unlock(body.password)
        except LockRefused as e:
            raise HTTPException(e.status, e.message) from None
        return {"pass": token, **holdings_answer()}

    @app.post("/api/holdings/lock")
    def lock_holdings(x_holdings_pass: str | None = Header(None)):
        holdlock.lock(x_holdings_pass)
        return {"locked": holdlock.on()}

    @app.post("/api/holdings")
    def set_holding(body: HoldingBody, x_holdings_pass: str | None = Header(None)):
        must_be_open(x_holdings_pass)
        amount = holding_rules.clean_amount(body.amount)
        if body.asset not in holding_rules.ASSETS or amount is None:
            raise HTTPException(400, "Pick an asset from the list and an amount above 0")
        paid = None if body.paid is None else holding_rules.clean_paid(body.paid)
        if body.paid is not None and paid is None:
            raise HTTPException(400, "Paid must be an amount in baht above 0")
        store.set_holding(body.asset, amount, paid)
        app.state.history.changed()
        return holdings_answer()

    @app.post("/api/holdings/remove")
    def remove_holding(body: HoldingBody, x_holdings_pass: str | None = Header(None)):
        must_be_open(x_holdings_pass)
        store.remove_holding(body.asset)
        app.state.history.changed()
        return holdings_answer()

    @app.post("/api/topics/remove")
    def unfollow_topic(body: TopicBody):
        store.remove_topic(" ".join(body.word.split()))
        return {"topics": store.topics(), "counts": tab_counts()}

    @app.get("/api/counts")
    def counts():
        """Unread counts per tab, without the stories (for the tab badges)."""
        return tab_counts()

    @app.post("/api/articles/{article_id}/read")
    def set_read(article_id: int, body: FlagBody):
        if not store.set_flag(article_id, "is_read", body.value):
            raise HTTPException(404, "article not found")
        return {"ok": True, "counts": tab_counts()}

    @app.post("/api/articles/{article_id}/saved")
    def set_saved(article_id: int, body: FlagBody):
        if not store.set_flag(article_id, "saved", body.value):
            raise HTTPException(404, "article not found")
        return {"ok": True, "counts": tab_counts()}

    @app.get("/api/articles/{article_id}/detail")
    def detail(article_id: int, retry: bool = False):
        """Everything for the reader pop-up. The article page is fetched once, then cached."""
        return article_detail(article_id, retry)

    @app.get("/api/voice")
    def voice_status():
        """Whether Listen can use the natural voice on this PC (news/voice.py), and which one."""
        return {"ready": voice.ready(), "voice": voice.name}

    @app.get("/api/articles/{article_id}/listen")
    def listen(article_id: int):
        """The story's outlet, headline and key sentences, spoken by the natural voice, as a WAV."""
        d = article_detail(article_id)
        try:
            data = voice.wav((article_id, voice.name), listen_parts(d["article"], d["highlights"]))
        except VoiceError as exc:
            raise HTTPException(503, str(exc)) from None
        return Response(data, media_type="audio/wav", headers={"Cache-Control": "private, max-age=3600"})

    def article_detail(article_id: int, retry: bool = False) -> dict:
        art = store.get_article(article_id)
        if art is None:
            raise HTTPException(404, "article not found")
        cached = store.get_reader(article_id)
        if cached is None or (retry and not cached["ok"]):
            try:
                data = reader(art["link"])
                store.save_reader(article_id, data, None)
                cached = {"ok": True, **data}
            except ReaderError as exc:
                store.save_reader(article_id, None, str(exc))
                cached = {"ok": False, "error": str(exc)}
            except Exception as exc:  # extractor bugs must not break the pop-up
                cached = {"ok": False, "error": f"Couldn't read this page ({type(exc).__name__})"}
        feed_text = [p for p in art.pop("feed_text").splitlines() if p]
        art.pop("fetched", None)
        # The pop-up shows its own headline: drop a first paragraph that just repeats it.
        if cached["ok"] and cached["paragraphs"] and same_text(cached["paragraphs"][0], art["title"]):
            cached = {**cached, "paragraphs": cached["paragraphs"][1:]}
        shown = (cached.get("paragraphs") if cached["ok"] else None) or feed_text or [art["summary"]]
        highlights = key_sentences(art["title"], shown, corpus(),
                                   exclude=[art["source"], art.get("author") or "", cached.get("author") or ""])
        return {"article": art, "feed_text": feed_text, "reader": cached, "highlights": highlights}

    @app.post("/api/articles/read-all")
    def read_all(body: IdsBody):
        return {"updated": store.mark_all_read(body.ids), "counts": tab_counts()}

    @app.get("/api/status")
    def status():
        feeds = load_feeds(feeds_path)
        statuses = store.feed_statuses()
        return {"feeds": [{**f, **{k: statuses.get(f["name"], {}).get(k)
                                   for k in ("last_fetch", "last_ok", "error", "last_count")}}
                          for f in feeds]}

    @app.get("/api/fedwatch")
    def fed_watch():
        """Next FOMC decision, upcoming meetings, today's target range and the futures-implied odds."""
        return fedwatch.snapshot()

    @app.get("/api/feargreed")
    def fear_greed():
        """Crypto Fear & Greed Index: today's value and the daily history (alternative.me)."""
        return feargreed.snapshot()

    @app.get("/api/etf")
    def btc_etf():
        """US spot Bitcoin ETFs: each fund's latest figures and the daily totals (SoSoValue, needs a key)."""
        return etf.snapshot()

    @app.get("/api/goldth")
    def gold_th():
        """Thai gold prices: the Gold Traders Association's latest announcement and today's rounds."""
        return goldth.snapshot()

    @app.get("/api/quotes")
    def price_quotes():
        """Every crypto (Binance) and stock (Yahoo) price on the price pages, for the sliding bar."""
        return quotes.snapshot()

    @app.get("/api/version")
    def version():
        """stale = the Python code on disk changed after this server started, so it should be restarted.
        The page files are read from disk on every load; the Python code only at start."""
        return {"started": started, "stale": code_stamp(code_dir) != started_stamp}

    @app.get("/")
    def index():
        return FileResponse(config.WEB_DIR / "index.html")

    @app.get("/apple-touch-icon.png", include_in_schema=False)
    @app.get("/apple-touch-icon-precomposed.png", include_in_schema=False)
    @app.get("/favicon.ico", include_in_schema=False)
    def home_screen_icon():
        """iPhone home-screen icon. The page links it under /static/; iOS also asks here by default, and browsers
        ask for /favicon.ico (the page's own icon is inline SVG), so that gets the same PNG instead of a 404."""
        return FileResponse(config.WEB_DIR / "apple-touch-icon.png")

    @app.middleware("http")
    async def revalidate_page_files(request, call_next):
        """Make the browser re-check the page, CSS and JS on every load, so edits show on a plain refresh."""
        response = await call_next(request)
        if request.url.path == "/" or request.url.path.startswith("/static/"):
            response.headers["Cache-Control"] = "no-cache"
        elif request.url.path.startswith("/api/holdings"):   # amounts: no browser or proxy may keep a copy
            response.headers["Cache-Control"] = "no-store"
        return response

    add_site_login(app, sitelogin or SiteLogin())   # visitors from outside this PC sign in first

    @app.middleware("http")
    async def same_origin_writes(request, call_next):
        """Refuse writes sent by another site's page open in the same browser. Browsers always add
        Origin to a cross-site POST; tools such as curl send none and are allowed."""
        origin = request.headers.get("origin")
        if request.method not in ("GET", "HEAD", "OPTIONS") and origin is not None:
            if urlsplit(origin).netloc.lower() != request.headers.get("host", "").lower():
                return JSONResponse({"detail": "Cross-site request refused"}, status_code=403)
        return await call_next(request)

    # Added last, so it runs first: a request addressed to any other host name is refused outright.
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=list(config.ALLOWED_HOSTS))

    app.mount("/static", StaticFiles(directory=config.WEB_DIR), name="static")
    return app
