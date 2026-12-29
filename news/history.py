"""My holdings' history: the total value in baht, saved once per Bangkok day by the server itself, so the chart has
a point for every day the app runs, whether or not the page is open (or locked).

The value is worked out the way web/holdings.js does it (holdingsValue): coins and stocks at their /api/quotes price
times the gold association's newest baht rate, Thai gold at the bar's buy-back price. A reading is saved only when
every holding has a price, so a source that is down can't draw a false dip. Every EVERY seconds the day's row is
replaced, so the last reading of the day stands as its close. Saving or removing a holding takes a reading at once
(changed), so the chart's value and paid never lag behind the card's.
"""
from __future__ import annotations

import threading
from datetime import datetime, timedelta, timezone
from typing import Callable

from .holdings import THAI_GOLD

BANGKOK = timezone(timedelta(hours=7))
EVERY = 30 * 60      # seconds between readings
FIRST_AFTER = 60     # seconds after start, so the price caches can fill first
VISIT_EVERY = 5 * 60   # seconds between readings taken by visits (follow_visits)


def baht_rate(goldth: dict) -> float | None:
    """The association's newest baht per dollar (rounds are newest first), as the page's bahtRate."""
    return next((r["thb"] for r in goldth.get("rounds") or [] if isinstance(r.get("thb"), (int, float))), None)


def total_value(holdings: list[dict], quotes: dict, goldth: dict) -> tuple[float, float | None] | None:
    """(value, paid) in baht for these holdings, or None when any of them has no price right now.
    paid is the total paid, or None unless every holding has a paid figure."""
    rate = baht_rate(goldth)
    latest = goldth.get("latest") or {}
    prices = {q["symbol"]: q["price"] for group in ("crypto", "stocks") for q in quotes.get(group) or []}
    value = 0.0
    for h in holdings:
        if h["asset"] == THAI_GOLD:
            price = latest.get("bar_buy")
            if not isinstance(price, (int, float)):
                return None
            value += price * h["amount"]
        else:
            price = prices.get(h["asset"])
            if price is None or not rate:
                return None
            value += price * h["amount"] * rate
    paid = sum(h["paid"] for h in holdings) if all(h.get("paid") for h in holdings) else None
    return value, paid


def bangkok_day(now: datetime) -> str:
    return now.astimezone(BANGKOK).date().isoformat()


class HoldingsHistory:
    """record() saves today's reading; start() runs it in a background thread every EVERY seconds; changed() runs it
    now, after an edit."""

    def __init__(self, store, quotes, goldth, clock: Callable[[], datetime] = lambda: datetime.now(timezone.utc)):
        self._store, self._quotes, self._goldth, self._clock = store, quotes, goldth, clock
        self._stop = threading.Event()
        self._started = False
        self._visits = False
        self._last_visit: datetime | None = None
        self._recording = threading.Lock()   # one reading at a time, so one begun before an edit can't land after it

    def record(self) -> str:
        """Save today's reading; says what happened, for the log."""
        with self._recording:
            return self._record()

    def _record(self) -> str:
        holdings = self._store.holdings()
        if not holdings:
            return "no holdings"
        result = total_value(holdings, self._quotes.snapshot(), self._goldth.snapshot())
        if result is None:
            return "skipped: a holding has no price right now"
        now = self._clock()
        self._store.save_history_day(bangkok_day(now), round(result[0], 2), result[1], now)
        return "saved"

    def changed(self) -> None:
        """A holding was saved or removed: take today's reading again now. Only once start()ed, as the readings are."""
        if self._started:
            self._try_record()

    def follow_visits(self) -> None:
        """Instead of start(), where nothing runs between visits (hosted.py): read when the card is opened."""
        self._started = self._visits = True

    def visited(self) -> None:
        """The history is about to be shown: with follow_visits, take a reading first, at most every VISIT_EVERY."""
        now = self._clock()
        if self._visits and (self._last_visit is None or (now - self._last_visit).total_seconds() >= VISIT_EVERY):
            self._last_visit = now
            self._try_record()

    def start(self) -> None:
        self._started = True
        threading.Thread(target=self._run, name="holdings-history", daemon=True).start()

    def stop(self) -> None:
        self._stop.set()

    def _run(self) -> None:
        wait = FIRST_AFTER
        while not self._stop.wait(wait):
            self._try_record()
            wait = EVERY

    def _try_record(self) -> None:
        try:
            self.record()
        except Exception as exc:   # a bad answer must never end the thread, or fail the edit that asked
            print(f"Holdings history: {type(exc).__name__}: {exc}", flush=True)
