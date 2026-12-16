# My holdings lock Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A password from `.env` before My holdings shows any amount, enforced by the server.

**Architecture:** A small `HoldingsLock` (news/holdlock.py) holds the password source, the passes and the wrong-try
count; server.py asks it on every holdings route. The page keeps the pass in memory, sends it as `X-Holdings-Pass`,
and draws a locked card plus a password box.

**Tech Stack:** FastAPI, vanilla JS classic scripts, pytest, Playwright (Edge) for the browser check.

**Spec:** docs/superpowers/specs/2026-12-16-holdings-lock-design.md

## Global Constraints

- The password is read from `HOLDINGS_PASSWORD` (environment first, else `.env` via `news.etf.read_dotenv`). Never print, log, commit or test with the real one.
- No password set: no lock; answers carry `"locked": false`.
- Pass idle limit 5 minutes (server); page idle limit 5 minutes (no pointerdown, keydown, scroll or touchstart).
- 5 wrong tries in a row: 60 seconds when every try is refused (429).
- Every JS/CSS change bumps the asset version: `?v=56` in web/index.html and tests/test_ui_css.py.
- Files stay under 500 lines; text goes in with textContent only.

## Review Focus

- The pass expires on the server while the page thinks it's unlocked (PC asleep): the next answer says locked, and the page must drop the pass and draw the locked card. Pinned by the server test `a pass unused for 5 minutes is dropped` and the browser check.
- The minute's refresh must not keep an idle page unlocked: the page checks idle before sending the pass. Browser check with a shortened idle time.
- The real `.env` gains a password, which must not lock the test suite: an autouse conftest fixture points the lock at no `.env`.
- Unlocking while the 60-second wait runs must fail even with the right password. Server test.
- The arrow on a locked card must ask before unfolding, and Cancel must leave it folded and locked. Browser check.

---

### Task 1: HoldingsLock and the server routes

**Files:**
- Create: `news/holdlock.py`
- Modify: `news/server.py` (create_app gets `holdlock: HoldingsLock | None = None`; the three holdings routes; two new ones)
- Modify: `tests/conftest.py` (autouse: `monkeypatch.setattr(holdlock, "ENV_PATH", tmp_path / "none.env")` and `delenv("HOLDINGS_PASSWORD")`)
- Test: `tests/test_holdlock.py`; update `tests/test_holdings.py` for the new `"locked": false` key

**Interfaces:**
- Produces: `HoldingsLock(password: Callable[[], str | None] = read_password, clock: Callable[[], float] = time.monotonic)` with `.on() -> bool`, `.open(token: str | None) -> bool` (also touches the pass), `.unlock(attempt: str) -> str | None` (raises `LockRefused(status, message)`), `.lock(token: str | None) -> None`.
- Routes: `GET /api/holdings`; `POST /api/holdings/unlock {password}` gives `{pass, holdings, locked}`; `POST /api/holdings/lock`; write routes answer 403 "My holdings is locked: unlock it first" without a pass.

- [ ] Step 1: tests in `tests/test_holdlock.py`, made-up password `"pw-test"` only:
  - no password: GET answers `{"holdings": [...], "locked": False}` and writes work without a pass
  - with a password: GET without a pass gives `{"holdings": [], "locked": True}`; writes are 403 and change nothing
  - wrong password is 403; the right one gives a pass, and GET with `X-Holdings-Pass` gives the full list
  - a pass unused for 5 minutes (fake clock +301 s) is dropped; one used at +240 s stays
  - `/api/holdings/lock` drops the pass
  - 5 wrong tries: the 6th try with the right password is 429; after +61 s it works
- [ ] Step 2: run `python -m pytest tests/test_holdlock.py -q`; expect import failures.
- [ ] Step 3: implement holdlock.py (passes from `secrets.token_urlsafe(24)`, compare with `hmac.compare_digest`, at most 20 passes, oldest dropped) and the routes.
- [ ] Step 4: run `python -m pytest -q`; all pass.

### Task 2: The page

**Files:**
- Modify: `web/holdings.js` (pass, locked view, password box, idle relock, `holdApi`), `web/summary.js` (`summaryFolds`, `unfold`/`fold` hooks), `web/css/pages.css`, `web/index.html` + `tests/test_ui_css.py` (v=56)

**Interfaces:**
- Consumes: Task 1's routes and header.
- Produces: `summaryFolds[id](folded: boolean)`; card config hooks `unfold: () => Promise<boolean>` (false cancels) and `fold: () => void`.

- [ ] Step 1: Implement. Locked: card folded, "Total value 🔒 Locked", an Unlock button, and the eye asking too. A `<dialog>` password box: Cancel / Unlock, server message shown on error.
- [ ] Step 2: Browser check (Edge, a copy of the DB, made-up holdings, made-up password through the environment): locked on load, no amounts in the page and none from `/api/holdings`; Cancel keeps it locked; wrong password shows the message; right one unfolds; folding locks; idle relock (shortened timer); For you boxes only while unlocked; phone width screenshot.
- [ ] Step 3: `python -m pytest -q` and `node --test tests/js/*.test.js`.

### Task 3: Turn it on and document it

- [ ] Add `HOLDINGS_PASSWORD=` with the user's password to `.env` (never echoed), restart the server, check the live page is locked.
- [ ] README, docs/MARKET-PAGES.md, docs/DEVELOPER-GUIDE.md, docs/CHANGELOG.md (v56), `.env.example` if there is one.
- [ ] Commit only when the user asks.
