"""Copy this PC's News Forum data (data/news.db) to the Turso database a hosted copy uses, then compare the two.

    py -3.13 scripts/copy_to_turso.py [--replace]

Needs TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in .env. The PC's file is only read. If the online database already has
holdings, history, topics or saved stories it stops, unless --replace is given: then the PC's data takes their place.
"""
import argparse
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from news import config, turso  # noqa: E402
from news.store import Store  # noqa: E402

TABLES = ("holdings", "holdings_history", "topics", "articles", "reader_cache", "feed_status", "pruned_links")
OWN = ("holdings", "holdings_history", "topics", "articles WHERE saved = 1")   # what only the user can have put there


def copy(source: sqlite3.Connection, store: Store, replace: bool = False) -> dict[str, int]:
    """Rows copied per table. Raises ValueError when the online database already has the user's own data."""
    source.row_factory = sqlite3.Row
    with store._conn() as c:
        found = [t for t in OWN if c.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]]
    if found and not replace:
        raise ValueError(f"The online database already has data in: {', '.join(found)}. Nothing was copied.")
    out = {}
    for table in TABLES:
        rows = source.execute(f"SELECT * FROM {table}").fetchall()
        with store._conn() as c:   # one transaction per table: Turso allows each 5 seconds
            c.execute(f"DELETE FROM {table}")
            if rows:
                names = rows[0].keys()
                c.executemany(f"INSERT INTO {table} ({', '.join(names)}) VALUES ({', '.join('?' * len(names))})",
                              [tuple(r) for r in rows])
        with store._conn() as c:
            there = {tuple(sorted(dict(r).items())) for r in c.execute(f"SELECT * FROM {table}")}
        if there != {tuple(sorted(dict(r).items())) for r in rows}:
            raise RuntimeError(f"{table} differs after copying")
        out[table] = len(rows)
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--replace", action="store_true", help="overwrite what the online database already has")
    args = parser.parse_args()
    settings = turso.read_settings()
    if settings is None:
        sys.exit(f"Fill in {turso.URL_ENV} and {turso.TOKEN_ENV} in .env first.")
    source = sqlite3.connect(f"{config.DB_PATH.as_uri()}?mode=ro", uri=True)
    try:
        done = copy(source, Store(connect=turso.connector(*settings)), args.replace)
    except (ValueError, RuntimeError, turso.TursoError) as exc:
        sys.exit(str(exc))
    for table, count in done.items():
        print(f"{table}: {count} rows copied, and the same in both")


if __name__ == "__main__":
    main()
