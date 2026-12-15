# My holdings: paid and gain since bought — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each holding can carry the total baht paid; the card shows the gain or loss since bought per row and in total.

**Architecture:** A nullable `paid` column in the `holdings` table, accepted by `POST /api/holdings`; the page
(`web/holdings.js`) works out the gain from the value it already computes.

**Tech Stack:** Python 3.13, FastAPI, SQLite; vanilla JS (Node tests).

**Spec:** `docs/superpowers/specs/2026-12-15-holdings-paid-design.md`

## Global Constraints
- Paid is total baht, optional; valid when finite, > 0 and ≤ 1e12.
- Paid left out or null on save keeps the stored paid; removing the asset drops it.
- Gain = value − paid (baht), % = gain / paid × 100; Thai gold valued at buy-back, as now.
- Text into the page with textContent only; bump asset version `?v=49` → `?v=50` (tests/test_ui_css.py).
- Files stay under 500 lines.

## Review Focus
- An existing database without the `paid` column opens and gains it (Task 1 test).
- Saving a new amount without paid keeps the old paid (Task 1 store test, Task 2 API test).
- Paid 0, negative, NaN-like or 1e13 is refused with 400 and nothing changes (Task 2).
- A row with paid but no price right now has no gain and stays out of the total gain (Task 3).
- Only some rows with paid: the total gain counts those, and says "N of M" (Task 3: `paidCount`, `count`).

---

### Task 1: Store and rule

**Files:** Modify `news/holdings.py`, `news/store.py`; Test `tests/test_holdings.py`

**Produces:** `clean_paid(value) -> float | None` (MAX_PAID = 1e12); `Store.set_holding(asset, amount, paid=None, now=None)`;
`Store.holdings() -> [{asset, amount, paid}]`.

- [ ] Tests: `test_paid_must_be_positive_finite_and_not_huge` (`clean_paid(700000.0) == 700000.0`; `0, -1, nan, inf, 1e13, "x"` → None);
  `test_store_keeps_paid_until_a_new_one_or_removal` (set BTC 0.05 paid 70000 → paid 70000; set BTC 0.07 (no paid) → paid 70000;
  set paid 90000 → 90000; remove + set again → paid None); `test_old_database_gains_the_paid_column` (create a holdings
  table without `paid`, insert a row, open `Store` → `holdings()[0]["paid"] is None`). Update the existing store test's
  expected dicts with `"paid": None`.
- [ ] Run, see them fail. Implement: column in SCHEMA, migration via `PRAGMA table_info(holdings)`, upsert
  `paid = COALESCE(excluded.paid, holdings.paid)`. Run, pass.

### Task 2: API

**Files:** Modify `news/server.py`; Test `tests/test_holdings.py`

- [ ] Test `test_holdings_api_takes_an_optional_paid`: POST `{asset: "BTC", amount: 0.05, paid: 70000}` → row paid 70000;
  POST `{asset: "BTC", amount: 0.06}` → paid still 70000; POST paid `0` / `-5` / `1e13` → 400 and paid still 70000.
  Update `test_holdings_api_sets_lists_and_removes` expected rows with `"paid": None`.
- [ ] `HoldingBody.paid: float | None = None`; 400 detail `"Paid must be an amount in baht above 0"`. Run, pass.

### Task 3: Value and card

**Files:** Modify `web/holdings.js`, `web/css/pages.css`, `web/index.html` (v=50), `tests/test_ui_css.py`;
Test `tests/js/holdings.test.js`

**Produces:** `holdingsValue()` rows gain `paid`, `gain`, `gainPct` (null when no paid or no value); result gains
`gain`, `gainPct`, `paidCount`, `count`.

- [ ] Tests: `"gain since bought per row and in total"` (BTC 0.05 paid 70000 → gain 6500, gainPct ≈ 9.2857; NVDA without
  paid → gain null; total gain 6500 over paid 70000, paidCount 1, count 2); `"no price means no gain"` (quotes error →
  BTC gain null, total gain 0, paidCount 0).
- [ ] Card: a "since bought" figure on each row that has one, a line under the total ("+฿6,500 (+9.29%) since bought",
  "· 1 of 2 holdings" when not all), form box "Paid (฿, optional)" sending `paid` only when filled.
- [ ] Browser check in Edge on a DB copy; then changelog, developer guide, README Summary screenshot with made-up amounts.
