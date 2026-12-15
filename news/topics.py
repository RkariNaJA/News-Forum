"""Followed topics: words or short phrases the user picks; stories that mention one are collected under Following.

A topic matches a whole word or phrase in any case ("Fed" matches "the Fed's" but not "Federal"), in the
headline or the blurb. Curly apostrophes count as straight ones. web/story-data.js matches the same way for
the highlights on the cards.
"""
from __future__ import annotations

import re

MAX_TOPICS = 30
MIN_LEN, MAX_LEN = 2, 40


def clean(text: str | None) -> str | None:
    """The topic as it will be kept (spaces trimmed and collapsed), or None if it can't be one."""
    t = " ".join((text or "").split())
    if not (MIN_LEN <= len(t) <= MAX_LEN) or not any(ch.isalnum() for ch in t):
        return None
    return t


def pattern(topics: list[str]) -> re.Pattern:
    """One regex matching any topic as a whole word or phrase. The longest first, so 'S&P 500' wins over 'S&P'."""
    alts = "|".join(re.escape(t) for t in sorted(topics, key=len, reverse=True))
    return re.compile(rf"(?<!\w)(?:{alts})(?!\w)", re.IGNORECASE)


def plain(text: str) -> str:
    return text.replace("’", "'")
