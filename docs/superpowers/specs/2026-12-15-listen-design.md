# Listen: hear a story's summary instead of reading it (design)

Approved by the owner on 2026-12-15.

## Intent

The owner wants to hear a story instead of reading it, but not the whole article: a short summary, read aloud.
It must stay private and free, like the rest of News Forum (no account, no paid service, nothing sent away).

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **1 (chosen)** | Headline + the 1–3 key sentences the reader pop-up already highlights (`news/highlights.py`), spoken by the browser's own voice | Free, private, works offline once loaded; the sentences are the article's own, picked not rewritten, so it can sound a little abrupt |
| 2 | An AI-written summary (Claude API) | Smoother, could be in Thai; needs an API key, costs per story, sends the article to Anthropic |
| 3 | The feed's blurb | Instant on every card; often a teaser, not a summary |

The owner chose 1: private and free.

## Design

- **What it says:** the outlet's name, the headline, then the story's key sentences from
  `GET /api/articles/{id}/detail` (`highlights`). No key sentence (a very short story): the feed's blurb instead.
- **Where:** a **Listen** button on every card, next to Save and Read, and one in the reader pop-up. While it
  fetches the sentences it shows that it is loading.
- **One at a time:** starting another stops the current one. While playing, the button reads **Stop**.
  Shortcut `l` plays the current story (the one `j` / `k` moved to).
- **When it finishes:** the story is marked read (as opening it would).
- **Voice:** the browser's `speechSynthesis`, its English voice at normal speed. No server change.

## Non-goals

AI summaries; reading the whole article; playing a whole section in a row (a "briefing": a possible follow-up).

## Constraints

- Text goes into the page with `textContent` only.
- On the iPhone, Safari stops speaking when the screen locks or another app opens.
- Files stay under 500 lines; asset version raised.
