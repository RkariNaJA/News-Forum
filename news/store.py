"""SQLite storage for articles, per-feed fetch status and the reader-view cache: a file on this PC, or Turso's
online database for a host that keeps no files (turso.py)."""
from __future__ import annotations

import json
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Callable

from .topics import pattern, plain

SCHEMA = """
CREATE TABLE IF NOT EXISTS articles (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    link      TEXT NOT NULL UNIQUE,
    title     TEXT NOT NULL,
    summary   TEXT NOT NULL DEFAULT '',
    source    TEXT NOT NULL,
    category  TEXT NOT NULL,
    image     TEXT,
    published TEXT NOT NULL,
    fetched   TEXT NOT NULL,
    is_read   INTEGER NOT NULL DEFAULT 0,
    saved     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_articles_published ON articles(published);
CREATE INDEX IF NOT EXISTS ix_articles_category  ON articles(category, published);
CREATE TABLE IF NOT EXISTS feed_status (
    name       TEXT PRIMARY KEY,
    url        TEXT NOT NULL,
    category   TEXT NOT NULL,
    last_fetch TEXT,
    last_ok    TEXT,
    error      TEXT,
    last_count INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS reader_cache (
    article_id INTEGER PRIMARY KEY,
    fetched    TEXT NOT NULL,
    ok         INTEGER NOT NULL,
    data       TEXT,          -- JSON: paragraphs, author, date, image (when ok)
    error      TEXT
);
-- Links trimmed by prune(), so a feed that still lists them (undated ones get a fresh date on every
-- fetch) can't bring them back as new. Forgotten after FORGET_PRUNED.
CREATE TABLE IF NOT EXISTS pruned_links (
    link   TEXT PRIMARY KEY,
    pruned TEXT NOT NULL
);
-- Followed topics (news/topics.py), shared by every browser that opens this server.
CREATE TABLE IF NOT EXISTS topics (
    word  TEXT PRIMARY KEY COLLATE NOCASE,
    added TEXT NOT NULL
);
-- What the user owns (news/holdings.py): one amount per asset, and the total baht paid (NULL: not given).
CREATE TABLE IF NOT EXISTS holdings (
    asset  TEXT PRIMARY KEY,
    amount REAL NOT NULL,
    added  TEXT NOT NULL,
    paid   REAL
);
CREATE TABLE IF NOT EXISTS holdings_history (
    day   TEXT PRIMARY KEY,   -- Bangkok date, YYYY-MM-DD
    value REAL NOT NULL,      -- My holdings' total in baht, the day's last reading
    paid  REAL,               -- the total paid then, or NULL unless every holding had a paid figure
    saved TEXT NOT NULL
);
-- Used only by a copy on Vercel (news/hosted.py), which can't keep these in memory.
CREATE TABLE IF NOT EXISTS login_tries (
    key   TEXT PRIMARY KEY,   -- "site:<visitor address>", or "holdings"
    count INTEGER NOT NULL,
    last  REAL NOT NULL       -- seconds since 1970
);
CREATE TABLE IF NOT EXISTS holdings_passes (
    hash TEXT PRIMARY KEY,
    used REAL NOT NULL
);
"""

# Columns added after the first release; created on old databases by _migrate().
EXTRA_COLUMNS = {"author": "TEXT", "tags": "TEXT", "feed_text": "TEXT"}
READER_RETRY = timedelta(hours=6)   # a failed extraction is retried after this
FORGET_PRUNED = timedelta(days=14)  # a trimmed link can be stored again after this

LIST_LIMIT = 400


def _now() -> datetime:
    return datetime.now(timezone.utc)


def keep_cutoff(days: int, now: datetime | None = None) -> datetime:
    """Local midnight at the start of the oldest calendar day kept, in UTC: days=2 keeps today and
    yesterday, matching the page's "Today" / "Yesterday" headings. Uses this PC's time zone."""
    local = (now or _now()).astimezone()
    start = local.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=days - 1)
    return start.astimezone(timezone.utc)


class Store:
    def __init__(self, path: Path | None = None, connect: Callable | None = None):
        """The SQLite file at path, or whatever connect() opens (turso.connector)."""
        if connect is None:
            path = Path(path)
            path.parent.mkdir(parents=True, exist_ok=True)
        self.path = path
        self._connect = connect or self._open_file
        self._lock = threading.Lock()
        with self._conn() as c:
            c.executescript(SCHEMA)
            have = {r["name"] for r in c.execute("PRAGMA table_info(articles)")}
            for col, typ in EXTRA_COLUMNS.items():
                if col not in have:
                    c.execute(f"ALTER TABLE articles ADD COLUMN {col} {typ}")
            if "paid" not in {r["name"] for r in c.execute("PRAGMA table_info(holdings)")}:
                c.execute("ALTER TABLE holdings ADD COLUMN paid REAL")

    def _open_file(self):
        conn = sqlite3.connect(self.path)
        conn.row_factory = sqlite3.Row
        return conn

    @contextmanager
    def _conn(self):
        conn = self._connect()
        try:
            yield conn
            conn.commit()
        finally:
            conn.close()

    # ---- writes -------------------------------------------------------
    def add_articles(self, articles: list[dict], now: datetime | None = None) -> int:
        """Insert new articles; links already stored keep their row (and read/saved flags).
        Returns how many were new. Older rows missing the detail fields get them filled in.
        Links trimmed by prune() in the last FORGET_PRUNED are skipped."""
        fetched = (now or _now()).isoformat()
        rows = [(a["link"], a["title"], a.get("summary", ""), a["source"], a["category"],
                 a.get("image"), a["published"], fetched, a.get("author"),
                 json.dumps(a.get("tags") or []), a.get("feed_text") or "") for a in articles]
        with self._lock, self._conn() as c:
            before = c.total_changes
            c.executemany(
                "INSERT OR IGNORE INTO articles (link, title, summary, source, category, image,"
                " published, fetched, author, tags, feed_text) SELECT ?,?,?,?,?,?,?,?,?,?,?"
                " WHERE NOT EXISTS (SELECT 1 FROM pruned_links WHERE link=?)",
                [r + (r[0],) for r in rows])
            new = c.total_changes - before
            c.executemany(
                "UPDATE articles SET author=?, tags=?, feed_text=?"
                " WHERE link=? AND COALESCE(feed_text, '') = ''",
                [(r[8], r[9], r[10], r[0]) for r in rows if r[10]])
            return new

    def set_flag(self, article_id: int, flag: str, value: bool) -> bool:
        if flag not in ("is_read", "saved"):
            raise ValueError(f"unknown flag {flag!r}")
        with self._lock, self._conn() as c:
            cur = c.execute(f"UPDATE articles SET {flag}=? WHERE id=?", (int(value), article_id))
            return cur.rowcount == 1

    def mark_all_read(self, ids: list[int]) -> int:
        if not ids:
            return 0
        with self._lock, self._conn() as c:
            cur = c.executemany("UPDATE articles SET is_read=1 WHERE id=?", [(i,) for i in ids])
            return cur.rowcount

    def prune(self, keep_days: int, now: datetime | None = None) -> int:
        """Delete unsaved articles from before the last keep_days calendar days. Saved ones are kept forever.
        Deleted links are remembered for FORGET_PRUNED so add_articles() won't store them again."""
        now = now or _now()
        cutoff = keep_cutoff(keep_days, now).isoformat()
        with self._lock, self._conn() as c:
            c.execute("INSERT OR REPLACE INTO pruned_links (link, pruned)"
                      " SELECT link, ? FROM articles WHERE saved=0 AND published < ?", (now.isoformat(), cutoff))
            cur = c.execute("DELETE FROM articles WHERE saved=0 AND published < ?", (cutoff,))
            c.execute("DELETE FROM reader_cache WHERE article_id NOT IN (SELECT id FROM articles)")
            c.execute("DELETE FROM pruned_links WHERE pruned < ?", ((now - FORGET_PRUNED).isoformat(),))
            return cur.rowcount

    def record_fetch(self, feed: dict, count: int, error: str | None,
                     now: datetime | None = None) -> None:
        ts = (now or _now()).isoformat()
        with self._lock, self._conn() as c:
            c.execute(
                "INSERT INTO feed_status (name, url, category, last_fetch, last_ok, error, last_count)"
                " VALUES (?,?,?,?,?,?,?)"
                " ON CONFLICT(name) DO UPDATE SET url=excluded.url, category=excluded.category,"
                " last_fetch=excluded.last_fetch, error=excluded.error, last_count=excluded.last_count,"
                " last_ok=COALESCE(excluded.last_ok, feed_status.last_ok)",
                (feed["name"], feed["url"], feed["category"], ts,
                 None if error else ts, error, count))

    def add_topic(self, word: str, now: datetime | None = None) -> bool:
        """Follow a topic (already cleaned by topics.clean). False if it is followed already, in any case."""
        with self._lock, self._conn() as c:
            cur = c.execute("INSERT OR IGNORE INTO topics (word, added) VALUES (?, ?)",
                            (word, (now or _now()).isoformat()))
            return cur.rowcount == 1

    def remove_topic(self, word: str) -> bool:
        with self._lock, self._conn() as c:
            return c.execute("DELETE FROM topics WHERE word = ?", (word,)).rowcount == 1

    def set_holding(self, asset: str, amount: float, paid: float | None = None, now: datetime | None = None) -> None:
        """Own this amount of the asset (checked by holdings.py), for paid baht in total; None keeps the paid already
        stored. A new amount keeps the asset's place in the list."""
        with self._lock, self._conn() as c:
            c.execute("INSERT INTO holdings (asset, amount, added, paid) VALUES (?, ?, ?, ?)"
                      " ON CONFLICT(asset) DO UPDATE SET amount=excluded.amount,"
                      " paid=COALESCE(excluded.paid, holdings.paid)",
                      (asset, amount, (now or _now()).isoformat(), paid))

    def remove_holding(self, asset: str) -> bool:
        with self._lock, self._conn() as c:
            return c.execute("DELETE FROM holdings WHERE asset = ?", (asset,)).rowcount == 1

    def save_history_day(self, day: str, value: float, paid: float | None, now: datetime | None = None) -> None:
        """My holdings' total for that Bangkok day; a later reading the same day replaces it."""
        with self._lock, self._conn() as c:
            c.execute("INSERT INTO holdings_history (day, value, paid, saved) VALUES (?, ?, ?, ?)"
                      " ON CONFLICT(day) DO UPDATE SET value=excluded.value, paid=excluded.paid, saved=excluded.saved",
                      (day, value, paid, (now or _now()).isoformat()))

    # ---- a hosted copy's sign-in (hosted.py); times are seconds since 1970 ----
    def count_try(self, key: str, now: float, wait: float, limit: int) -> int:
        """Count a password try and return how many in a row that makes; over limit means refuse it. The count starts
        again once wait seconds pass after the last counted try; refused ones don't make the wait longer."""
        with self._lock, self._conn() as c:
            c.execute("DELETE FROM login_tries WHERE (key = ? AND last < ?) OR last < ?",
                      (key, now - wait, now - 24 * 3600))
            c.execute("INSERT INTO login_tries (key, count, last) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET"
                      " last = CASE WHEN count >= ? THEN last ELSE excluded.last END, count = count + 1",
                      (key, now, limit))
            return c.execute("SELECT count FROM login_tries WHERE key = ?", (key,)).fetchone()[0]

    def clear_tries(self, key: str) -> None:
        with self._lock, self._conn() as c:
            c.execute("DELETE FROM login_tries WHERE key = ?", (key,))

    def add_pass(self, hashed: str, now: float, idle: float) -> None:
        with self._lock, self._conn() as c:
            c.execute("DELETE FROM holdings_passes WHERE used < ?", (now - idle,))
            c.execute("INSERT INTO holdings_passes (hash, used) VALUES (?, ?)", (hashed, now))

    def use_pass(self, hashed: str, now: float, idle: float) -> bool:
        """True for a pass used in the last idle seconds, which this use keeps alive."""
        with self._lock, self._conn() as c:
            return c.execute("UPDATE holdings_passes SET used = ? WHERE hash = ? AND used >= ?",
                             (now, hashed, now - idle)).rowcount == 1

    def drop_pass(self, hashed: str) -> None:
        with self._lock, self._conn() as c:
            c.execute("DELETE FROM holdings_passes WHERE hash = ?", (hashed,))

    # ---- reads --------------------------------------------------------
    def holdings_history(self, limit: int = 400) -> list[dict]:
        """[{day, value, paid}], oldest first: the newest `limit` days."""
        with self._conn() as c:
            rows = c.execute("SELECT day, value, paid FROM holdings_history ORDER BY day DESC LIMIT ?", (limit,))
            return [dict(r) for r in rows][::-1]

    def holdings(self) -> list[dict]:
        """[{asset, amount, paid}] (paid: total baht, or None), in the order first added."""
        with self._conn() as c:
            return [dict(r) for r in c.execute("SELECT asset, amount, paid FROM holdings ORDER BY added, rowid")]

    def topics(self) -> list[str]:
        """Followed topics, in the order they were added."""
        with self._conn() as c:
            return [r["word"] for r in c.execute("SELECT word FROM topics ORDER BY added, rowid")]

    def _following(self, rows) -> list[dict]:
        """The rows whose headline or blurb mentions a followed topic."""
        topics = self.topics()
        if not topics:
            return []
        p = pattern(topics)
        return [dict(r) for r in rows if p.search(plain(f"{r['title']}\n{r['summary']}"))]

    def list_articles(self, view: str = "today", q: str | None = None,
                      now: datetime | None = None, limit: int = LIST_LIMIT) -> list[dict]:
        """view: 'today' (last 24h, all categories), a category name, 'saved', or 'following' (stories that
        mention a followed topic)."""
        where, params = ["1=1"], []
        if view == "following":
            pass   # filtered below, in Python: SQLite has no whole-word match
        elif view == "today":
            where.append("published >= ?")
            params.append(((now or _now()) - timedelta(hours=24)).isoformat())
        elif view == "saved":
            where.append("saved = 1")
        else:
            where.append("category = ?")
            params.append(view)
        if q:
            where.append("(title LIKE ? ESCAPE '\\' OR summary LIKE ? ESCAPE '\\')")
            like = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
            params += [like, like]
        sql = ("SELECT id, link, title, summary, source, category, image, published, fetched, is_read, saved"
               " FROM articles WHERE " + " AND ".join(where) +
               " ORDER BY published DESC, id DESC" + ("" if view == "following" else " LIMIT ?"))
        if view != "following":
            params.append(limit)
        with self._conn() as c:
            rows = c.execute(sql, params).fetchall()
        return self._following(rows)[:limit] if view == "following" else [dict(r) for r in rows]

    def story_rows(self) -> list[dict]:
        """id, source, title, link, published and fetched of every stored story, for clusters.groups()."""
        with self._conn() as c:
            return [dict(r) for r in c.execute("SELECT id, source, title, link, published, fetched FROM articles")]

    def get_article(self, article_id: int) -> dict | None:
        """One article with every stored field (tags decoded), or None."""
        with self._conn() as c:
            row = c.execute("SELECT * FROM articles WHERE id=?", (article_id,)).fetchone()
        if row is None:
            return None
        art = dict(row)
        try:
            art["tags"] = json.loads(art.get("tags") or "[]")
        except ValueError:
            art["tags"] = []
        art["feed_text"] = art.get("feed_text") or ""
        return art

    def corpus_state(self) -> tuple[int, int]:
        """(row count, highest id): changes whenever articles are added or trimmed."""
        with self._conn() as c:
            return tuple(c.execute("SELECT COUNT(*), COALESCE(MAX(id), 0) FROM articles").fetchone())

    def corpus_texts(self) -> list[str]:
        """Title + blurb + feed text of every stored story, for the highlight document frequencies."""
        with self._conn() as c:
            return [" ".join(filter(None, r)) for r in
                    c.execute("SELECT title, summary, feed_text FROM articles")]

    def get_reader(self, article_id: int, now: datetime | None = None) -> dict | None:
        """Cached reader result: {'ok': True, ...data} or {'ok': False, 'error'}.
        None when nothing is cached or a failure is old enough to retry."""
        with self._conn() as c:
            row = c.execute("SELECT * FROM reader_cache WHERE article_id=?", (article_id,)).fetchone()
        if row is None:
            return None
        if row["ok"]:
            return {"ok": True, **json.loads(row["data"])}
        if datetime.fromisoformat(row["fetched"]) < (now or _now()) - READER_RETRY:
            return None
        return {"ok": False, "error": row["error"]}

    def save_reader(self, article_id: int, data: dict | None, error: str | None,
                    now: datetime | None = None) -> None:
        with self._lock, self._conn() as c:
            c.execute("INSERT OR REPLACE INTO reader_cache (article_id, fetched, ok, data, error)"
                      " VALUES (?,?,?,?,?)",
                      (article_id, (now or _now()).isoformat(), int(data is not None),
                       json.dumps(data) if data is not None else None, error))

    def feed_statuses(self) -> dict[str, dict]:
        with self._conn() as c:
            return {r["name"]: dict(r) for r in c.execute("SELECT * FROM feed_status")}

    def counts(self, grouped: dict[int, list[int]] | None = None, now: datetime | None = None) -> dict[str, int]:
        """Unread stories per tab (saved: every saved one). grouped is clusters.groups(): the same story at several
        outlets is one card in the list, so it counts once, and stays unread while any outlet's copy is."""
        since = ((now or _now()) - timedelta(hours=24)).isoformat()
        grouped = grouped or {}
        with self._conn() as c:
            unread = c.execute("SELECT id, category, published, title, summary FROM articles WHERE is_read=0"
                               ).fetchall()
            saved = [r["id"] for r in c.execute("SELECT id FROM articles WHERE saved=1")]

        def stories(ids) -> int:
            return len({grouped[i][0] if i in grouped else i for i in ids})

        by_tab: dict[str, list[int]] = {}
        for r in unread:
            by_tab.setdefault(r["category"], []).append(r["id"])
        out = {tab: stories(ids) for tab, ids in by_tab.items()}
        out["today"] = stories(r["id"] for r in unread if r["published"] >= since)
        out["saved"] = stories(saved)
        out["following"] = stories(r["id"] for r in self._following(unread))
        return out
