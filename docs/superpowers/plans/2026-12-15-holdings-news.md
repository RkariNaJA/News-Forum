# "For you" box and hidden amounts: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mark news cards whose headline names something you hold, and let My holdings hide its amounts.

**Architecture:** Browser only. `web/story-data.js` gains the four missing coin rules and a pure `heldAssets()`;
`web/news.js` draws the box from a set of held ids it loads from `/api/holdings`; `web/holdings.js` tells
news.js when holdings change and draws masked figures when hidden.

**Tech Stack:** vanilla JS, node:test, Playwright (Edge) for the browser check.

**Spec:** `docs/superpowers/specs/2026-12-15-holdings-news-design.md`

## Global Constraints

- Box text exactly `★ For you · you hold BTC` (several: `you hold BTC, ETH`; gold: `you hold Thai gold`).
- No server change. Text via textContent only. Assets `?v=54` (tests/test_ui_css.py pins it).
- Hidden figures show as `฿••••` (money) and `••` (amounts); percentages stay.

## Review Focus

- A holding removed on Summary: the box must disappear from the news list without a reload (Task 2 browser check).
- A headline naming 4+ assets, one of them held but not among the first 3 chips: the box still names it (Task 1 test).
- "Avalanche" in a ski story / "optimism" in a markets story: no chip, no box (Task 1 test).
- THGOLD held, "Olympic gold medal": no box (Task 1 test).
- Hidden, then the minute's price refresh redraws the card: still hidden (Task 3 browser check).

---

### Task 1: rules and `heldAssets` (web/story-data.js)

**Interfaces:** Produces `heldAssets(title: string, held: Set<string>) -> string[]` (labels in headline order,
`"Thai gold"` for THGOLD via the Gold rule, no cap) and `HELD_ID = {Gold: "THGOLD"}` mapping; new STORY_ASSETS
entries for TRX, AVAX, OP, ARB in /api/quotes' crypto order.

- [ ] Tests in `tests/js/story-data.test.js`: `heldAssets("Nvidia, Apple, Meta and Bitcoin rally", new Set(["BTC"]))` → `["BTC"]`;
  `heldAssets("Gold hits a record", new Set(["THGOLD"]))` → `["Thai gold"]`; gold medal → `[]`; empty set → `[]`;
  syms for `"Avalanche buries ski resort"` → `[]`, `"Avalanche token jumps as crypto rebounds"` → `["AVAX"]`,
  `"Optimism returns to markets"` → `[]`, `"Optimism network upgrade lifts OP token"` → `["OP"]`,
  `"Arbitrum DAO votes"` → `["ARB"]`, `"Justin Sun's TRON adds USDT"` → `["TRX"]`.
- [ ] Run `node --test tests/js/*.test.js`: fails. Implement. Run again plus `pytest tests/test_quotes.py`: pass.

### Task 2: the box on cards (web/news.js, web/css/news.css, web/app.js, web/holdings.js)

**Interfaces:** Consumes `heldAssets`. Produces `setHeld(holdings: {asset}[])` in news.js (sets the id set and
re-renders) and `initHeld()` (fetches `/api/holdings`), called from app.js after `initTopics()`; holdings.js
`changeHolding` calls `setHeld(r.holdings)` with the POST's answer.

- [ ] `heldBox(a)`: a `button.held-chip` after the price chips; click → `selectTab("summary")`; title explains.
- [ ] Browser check on a DB copy: add BTC → box on Bitcoin cards; remove → gone without reload.

### Task 3: hide amounts (web/holdings.js, web/css/pages.css)

**Interfaces:** `holdingsHidden()` reads `store("holdings-hidden") === "1"`; `maskMoney(s)` / amounts `••`.

- [ ] Eye button in the Total value label; toggles, saves, redraws from the last answer.
- [ ] Browser check: hidden survives reload and the minute's redraw; percentages still shown.
- [ ] Bump `?v=54`, docs (CHANGELOG, MARKET-PAGES holdings paragraph, DEVELOPER-GUIDE if it lists story-data),
  full test run, commit to local main.
