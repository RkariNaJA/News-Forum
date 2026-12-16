# My holdings lock: a password before the amounts show

**Why:** the app stays open on the PC. Someone walking past the desk should not see what the user owns or what it is
worth. The threat is a person at the desk, including one who opens `/api/holdings` in a new tab; not malware on the PC.

## Approaches

| | How | Trade-off |
|---|---|---|
| A. Page only | The server checks the password, the page hides the numbers it already downloaded | Quick, but `/api/holdings` in a new tab shows everything |
| **B. Server lock (picked)** | Locked, `/api/holdings` sends no holdings at all; the right password gets the page a short-lived pass that brings them back | A little more work; the new-tab trick shows nothing |

The user picked B.

## Decided

- The password lives in `.env` as `HOLDINGS_PASSWORD=...` (git-ignored; the environment variable wins, like the
  other keys). It is never in the code, a test, a log or GitHub. No password set: no lock, the card works as before.
- Locked, `GET /api/holdings` answers `{"holdings": [], "locked": true}`; unlocked (or no lock) it answers
  `{"holdings": [...], "locked": false}`.
- `POST /api/holdings/unlock {password}` gives `{"pass", "holdings", "locked": false}`. The pass rides on later
  requests as the `X-Holdings-Pass` header. The page keeps it only in memory, so a reload locks.
- A pass not used for 5 minutes is dropped by the server. `POST /api/holdings/lock` drops it at once.
- 5 wrong tries in a row: every try is refused for 60 seconds, the right password too.
- Adding or removing a holding needs the card unlocked (403 otherwise).
- Page: locked, the card is folded and shows "Total value 🔒 Locked" with an Unlock button. The arrow, the eye and
  Unlock open a small password box. It locks again when the card is folded, when the page reloads, and after 5
  minutes with no tap, key or scroll on the page.
- The "For you" boxes on news cards show only while unlocked (the locked answer names no assets at all).

## Non-goals

- Protection against someone with access to the PC's files (`data/news.db`, `.env`) or to the PC session's memory.
- Accounts, several passwords, or a lock on any other page.

## Left to the builder

- The look of the password box, within the page's existing styles.
- How many passes the server keeps at once (a small cap).
