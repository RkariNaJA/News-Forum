"""Same story, different outlets: groups stories whose headlines share most of their words.

The feeds give each outlet's own link, so add_articles() keeps BBC's and the Guardian's report of the same event
as two stories. Here two headlines from different outlets, published within MAX_APART of each other, are the same
story when they share at least MIN_SHARED words and those are at least MIN_OVERLAP of all the words in the two
(small words and plurals aside). Reports that match one another in a chain form one group. Tuned on 2026-12-15
against 532 stored stories: 0.4 paired the same events (an earthquake's changing death toll, a deal reported as
"announces" and "agrees") and left out headlines that only share a topic (two different G20 stories at 0.36).
"""
from __future__ import annotations

import re
from collections import defaultdict
from datetime import datetime, timedelta

MIN_SHARED = 3
MIN_OVERLAP = 0.4
MAX_APART = timedelta(hours=36)

STOP = frozenset((
    "the and for with from that this than into over after about amid against off just its are was were has have "
    "had will can could would should may might not but out who what why how when where which while new says say "
    "said their they them his her our your you yes all any more most some such").split())
_WORD = re.compile(r"[a-z0-9]+(?:[.'][a-z0-9]+)*")


def words(title: str) -> frozenset[str]:
    """The headline's words that say what it is about: lower case, no possessive 's, no plural s, 3+ letters."""
    out = set()
    for w in _WORD.findall(title.lower().replace("’", "'")):
        if w.endswith("'s"):
            w = w[:-2]
        if len(w) < 3 or w in STOP:
            continue
        if len(w) > 4 and w.endswith("s") and not w.endswith("ss"):
            w = w[:-1]
        out.add(w)
    return frozenset(out)


def groups(rows: list[dict]) -> dict[int, list[int]]:
    """rows: dicts with id, source, title and published (ISO). Returns each grouped story's id -> the ids of its
    group, newest first. Only groups carried by two or more outlets are returned."""
    ws = [words(r["title"]) for r in rows]
    when = [datetime.fromisoformat(r["published"]) for r in rows]
    by_word = defaultdict(list)
    for i, w in enumerate(ws):
        for x in w:
            by_word[x].append(i)
    parent = list(range(len(rows)))

    def root(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for i, wi in enumerate(ws):
        shared = defaultdict(int)   # j -> words in common, for the later stories sharing a word with i
        for x in wi:
            for j in by_word[x]:
                if j > i:
                    shared[j] += 1
        for j, n in shared.items():
            if (n >= MIN_SHARED and rows[i]["source"] != rows[j]["source"]
                    and n / len(wi | ws[j]) >= MIN_OVERLAP and abs(when[i] - when[j]) <= MAX_APART):
                parent[root(j)] = root(i)

    members = defaultdict(list)
    for i in range(len(rows)):
        members[root(i)].append(i)
    out = {}
    for group in members.values():
        if len({rows[i]["source"] for i in group}) < 2:
            continue
        ids = [rows[i]["id"] for i in sorted(group, key=lambda i: (when[i], rows[i]["id"]), reverse=True)]
        for i in group:
            out[rows[i]["id"]] = ids
    return out
