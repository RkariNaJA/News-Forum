"""What the user owns, for Summary's My holdings card: an amount per asset, and optionally the total baht paid
for it, kept in the database on this PC.

The page values them (web/holdings.js) from the answers it already loads: /api/quotes for the coins and stocks,
/api/goldth for Thai gold and the baht rate. Here only the list of assets and the amount check live.
"""
from __future__ import annotations

import math

from .quotes import CRYPTO, STOCKS

THAI_GOLD = "THGOLD"                          # Thai gold bar, in baht-weight (15.244 g)
NOT_HOLDABLE = {"Gold", "Oil", "NDX", "SPX"}  # priced on the pages as futures or indexes, not things to own here
ASSETS = ((THAI_GOLD,) + tuple(label for _, label in CRYPTO)
          + tuple(label for _, _, label in STOCKS if label not in NOT_HOLDABLE))
MAX_AMOUNT = 1e9
MAX_PAID = 1e12   # baht, the total paid for an asset


def clean_amount(value: float) -> float | None:
    """The amount as kept, or None unless it is a finite number above 0 and at most MAX_AMOUNT."""
    try:
        v = float(value)
    except (TypeError, ValueError):
        return None
    return v if math.isfinite(v) and 0 < v <= MAX_AMOUNT else None


def clean_paid(value) -> float | None:
    """The total baht paid as kept, or None unless it is a finite number above 0 and at most MAX_PAID."""
    try:
        v = float(value)
    except (TypeError, ValueError):
        return None
    return v if math.isfinite(v) and 0 < v <= MAX_PAID else None
