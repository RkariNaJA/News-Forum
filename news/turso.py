"""The online database of a copy whose host keeps no files (Vercel): Turso, which speaks SQLite's SQL over HTTPS.

Connection has the few parts of sqlite3's connection that store.py uses, and behaves the same: a write opens a
transaction, commit() ends it, and close() without commit() undoes it. The protocol is Turso's "SQL over HTTP"
(POST /v2/pipeline). TURSO_DATABASE_URL and TURSO_AUTH_TOKEN come from the environment, else .env.
"""
from __future__ import annotations

import base64
import os
from typing import Iterable
from urllib.parse import urlsplit

import httpx

from .etf import ENV_PATH, read_dotenv

URL_ENV, TOKEN_ENV = "TURSO_DATABASE_URL", "TURSO_AUTH_TOKEN"
TIMEOUT = 15.0
READS = ("SELECT", "PRAGMA")


class TursoError(Exception):
    """The database refused a statement or couldn't be reached. Never carries the token."""


def read_settings() -> tuple[str, str] | None:
    """(https address, token), or None when either is missing."""
    saved = read_dotenv(ENV_PATH)
    url, token = ((os.environ.get(k, "") or saved.get(k, "")).strip() for k in (URL_ENV, TOKEN_ENV))
    if not url or not token:
        return None
    host = urlsplit(url).netloc
    if not host:
        raise TursoError(f"{URL_ENV} should look like libsql://name-you.region.turso.io")
    return f"https://{host}", token


class Row(tuple):
    """Like sqlite3.Row: a tuple that is also read by column name, and that dict() accepts."""
    def __new__(cls, names: tuple[str, ...], values: Iterable):
        row = super().__new__(cls, values)
        row._names = names
        return row

    def keys(self) -> list[str]:
        return list(self._names)

    def __getitem__(self, key):
        return super().__getitem__(self._names.index(key) if isinstance(key, str) else key)


class Result:
    def __init__(self, rows: list[Row], rowcount: int):
        self._rows, self.rowcount = rows, rowcount

    def __iter__(self):
        return iter(self._rows)

    def fetchall(self) -> list[Row]:
        return self._rows

    def fetchone(self) -> Row | None:
        return self._rows[0] if self._rows else None


def _encode(v) -> dict:
    if v is None:
        return {"type": "null"}
    if isinstance(v, int):   # bool too
        return {"type": "integer", "value": str(int(v))}
    if isinstance(v, float):
        return {"type": "float", "value": v}
    if isinstance(v, str):
        return {"type": "text", "value": v}
    raise TypeError(f"can't store a {type(v).__name__}")


def _decode(v: dict):
    kind = v["type"]
    if kind == "null":
        return None
    if kind == "blob":
        return base64.b64decode(v["base64"])
    return {"integer": int, "float": float}.get(kind, str)(v["value"])


class Connection:
    def __init__(self, client: httpx.Client, url: str, token: str):
        self._client, self._home = client, url
        self._url = url                  # where the open transaction is, when the server names another address
        self._headers = {"Authorization": f"Bearer {token}"}
        self._baton: str | None = None   # names the open transaction's connection on the server
        self._writing = False
        self.total_changes = 0

    # ---- the sqlite3 parts ----
    def execute(self, sql: str, params: Iterable = ()) -> Result:
        return self._run(sql, [tuple(params)])[0]

    def executemany(self, sql: str, rows: Iterable[Iterable]) -> Result:
        """Every row in one request."""
        done = self._run(sql, [tuple(r) for r in rows])
        return Result([], sum(r.rowcount for r in done))

    def executescript(self, sql: str) -> None:
        self._send([{"type": "sequence", "sql": sql}], close=True)

    def commit(self) -> None:
        if self._writing:
            self._send([{"type": "execute", "stmt": {"sql": "COMMIT"}}], close=True)
            self._writing = False

    def close(self) -> None:
        if self._writing:   # not committed: undo it. If this fails, the server drops the transaction by itself
            self._writing = False
            try:
                self._send([{"type": "execute", "stmt": {"sql": "ROLLBACK"}}], close=True)
            except TursoError:
                pass

    # ---- HTTP ----
    def _run(self, sql: str, rows: list[tuple]) -> list[Result]:
        if not rows:
            return []
        steps = [{"stmt": {"sql": sql, "args": [_encode(v) for v in r]}} for r in rows]
        begin = not self._writing and not sql.lstrip().upper().startswith(READS)
        if begin:
            steps.insert(0, {"stmt": {"sql": "BEGIN IMMEDIATE"}})
        for i, step in enumerate(steps[1:]):   # each only if the one before it worked: nothing runs outside BEGIN
            step["condition"] = {"type": "ok", "step": i}
        self._writing = self._writing or begin
        batch = self._send([{"type": "batch", "batch": {"steps": steps}}], close=not self._writing)[0]["result"]
        for error in batch["step_errors"]:
            if error:
                raise TursoError(str(error.get("message")))
        out = []
        for r in batch["step_results"][int(begin):]:
            names = tuple(c["name"] for c in r["cols"])
            out.append(Result([Row(names, map(_decode, row)) for row in r["rows"]], r["affected_row_count"]))
            if self._writing:
                self.total_changes += r["affected_row_count"]
        return out

    def _send(self, requests: list[dict], close: bool) -> list[dict]:
        """The responses to these requests; close ends the connection on the server after them."""
        body = {"baton": self._baton, "requests": requests + ([{"type": "close"}] if close else [])}
        # A kept-alive connection may have died while the host had this app paused. Outside a transaction (no baton)
        # nothing was committed, so asking again is safe.
        tries, url = (2, self._home) if self._baton is None else (1, self._url)
        self._baton = None
        while True:
            tries -= 1
            try:
                r = self._client.post(f"{url}/v2/pipeline", json=body, headers=self._headers)
                break
            except httpx.TransportError as exc:
                if not tries:
                    raise TursoError(f"Can't reach the database ({type(exc).__name__})") from None
        if r.status_code != 200:
            raise TursoError(f"The database answered {r.status_code}")
        answer = r.json()
        self._baton = answer.get("baton")
        moved = answer.get("base_url") or ""
        self._url = moved.rstrip("/") if moved.startswith("https://") else url
        for result in answer["results"]:
            if result["type"] != "ok":
                raise TursoError(str(result["error"].get("message")))
        return [result["response"] for result in answer["results"][:len(requests)]]


def connector(url: str, token: str, transport: httpx.BaseTransport | None = None):
    """What Store calls for each connection; they share one HTTP client, so only the first pays for the TLS set-up."""
    client = httpx.Client(timeout=TIMEOUT, transport=transport)
    return lambda: Connection(client, url, token)
