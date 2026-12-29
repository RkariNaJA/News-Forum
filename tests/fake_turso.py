"""A stand-in for Turso's server: its /v2/pipeline protocol, answered from a real SQLite file."""
import json
import sqlite3

import httpx

TOKEN = "made-up-token"
URL = "https://db-me.example.turso.io"


class FakeTurso:
    def __init__(self, path):
        self.path = path
        self.streams = {}     # baton -> open connection
        self.requests = 0
        self.fail_next = 0    # this many requests die on the way
        self.transport = httpx.MockTransport(self.answer)

    def answer(self, request: httpx.Request) -> httpx.Response:
        self.requests += 1
        if self.fail_next:
            self.fail_next -= 1
            raise httpx.RemoteProtocolError("Server disconnected")
        if request.headers.get("authorization") != f"Bearer {TOKEN}":
            return httpx.Response(401, json={"error": "no"})
        assert str(request.url) == f"{URL}/v2/pipeline"
        body = json.loads(request.content)
        conn = self.streams.pop(body["baton"]) if body["baton"] else \
            sqlite3.connect(self.path, isolation_level=None, check_same_thread=False)
        results, closed = [], False
        for r in body["requests"]:
            try:
                results.append({"type": "ok", "response": getattr(self, r["type"])(conn, r)})
            except sqlite3.Error as exc:
                results.append({"type": "error", "error": {"message": str(exc)}})
            closed = closed or r["type"] == "close"
        baton = None
        if closed:
            conn.close()
        else:
            baton = f"baton-{self.requests}"
            self.streams[baton] = conn
        return httpx.Response(200, json={"baton": baton, "base_url": None, "results": results})

    def close(self, conn, r):
        return {"type": "close"}

    def sequence(self, conn, r):
        conn.executescript(r["sql"])
        return {"type": "sequence"}

    def execute(self, conn, r):
        return {"type": "execute", "result": self.run(conn, r["stmt"])}

    def batch(self, conn, r):
        done, errors = [], []
        for step in r["batch"]["steps"]:
            cond, result, error = step.get("condition"), None, None
            if cond is None or done[cond["step"]] is not None:
                try:
                    result = self.run(conn, step["stmt"])
                except sqlite3.Error as exc:
                    error = {"message": str(exc)}
            done.append(result)
            errors.append(error)
        return {"type": "batch", "result": {"step_results": done, "step_errors": errors}}

    @staticmethod
    def run(conn, stmt):
        def decode(a):
            return {"null": lambda: None, "integer": lambda: int(a["value"]), "float": lambda: float(a["value"]),
                    "text": lambda: a["value"]}[a["type"]]()

        def encode(v):
            kind = {type(None): "null", int: "integer", float: "float", str: "text"}[type(v)]
            return {"type": kind} if v is None else {"type": kind, "value": str(v) if kind == "integer" else v}

        before = conn.total_changes
        cur = conn.execute(stmt["sql"], [decode(a) for a in stmt.get("args", [])])
        rows = [[encode(v) for v in row] for row in cur.fetchall()]
        return {"cols": [{"name": d[0]} for d in cur.description or []], "rows": rows,
                "affected_row_count": conn.total_changes - before, "last_insert_rowid": None}
