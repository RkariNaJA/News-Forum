# My holdings: what you paid, and the gain since buying (short design)

**Date:** 2026-12-15 · **Size:** small change · **Status:** approved by the user

## Intent
My holdings (Summary) shows each asset's baht value and today's change. The user wants to see how much they are up or
down since they bought, which needs what they paid.

## Decided with the user
- They enter the **total baht paid** for each asset (option 1), not a per-unit dollar price. It matches what a bank or
  exchange app shows and works the same for Thai gold, coins and stocks. The gain therefore includes the baht/dollar
  move, which is the real gain in baht.
- Paid is optional. A row without it works as before.

## Approaches
- **A paid column next to the amount, in the holdings table (chosen).** One place on this PC; phone and PC agree.
- Browser storage: rejected, the phone and the PC would disagree.
- A table of separate purchases: rejected, more than needed when the user enters one total.

## Design
- Store: `holdings.paid REAL` (NULL = not given), added to old databases by the migration.
- API: `POST /api/holdings {asset, amount, paid?}`. Paid, when given, must be finite, above 0 and at most 1e12; else 400.
  Paid left out (or null) keeps the stored one (my call: updating the amount must not lose it). Removing the asset
  drops it. `GET` returns `{asset, amount, paid}`.
- Card: the form gets an optional "Paid (฿)" box. Each row with a paid figure and a price adds "since bought":
  `value − paid` in baht and `%` of paid, green or red. Under the total: the same over the rows that have both,
  with "N of M holdings" when not all do. Thai gold uses the buy-back price, as the value already does.
- Private: stays in the database on this PC, as the amounts do.

## Left to the builder
Exact wording and layout on narrow screens; tests; changelog; README Summary screenshot retaken with made-up amounts.
