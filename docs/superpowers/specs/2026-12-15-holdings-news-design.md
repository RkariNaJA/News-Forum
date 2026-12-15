# News about what you hold: the "For you" box (design)

## Why

My holdings lives on Summary, and the news list doesn't know about it. The user wants the stories that touch
their money to stand out in the list they already read every day, with no new screen.

## What

On a news card whose headline names something in My holdings, a box goes right after the price chips on the
source / time line:

```
Cointelegraph · 2 h ago  [BTC -1.90%]  [★ For you · you hold BTC]
Bitcoin falls below $45K as tech sell-off spreads to Asia
```

- One box per card. Two held assets named: "you hold BTC, ETH", in headline order, all of them (the price chips
  stop at 3; the box doesn't).
- Thai gold: a headline matching the gold chip counts when Thai gold bars (THGOLD) are held: "you hold Thai gold".
- Clicking the box opens Summary (where My holdings is).
- Every news tab. Adding or removing a holding redraws the list at once. No holdings: no box.
- Matching is the price chips' headline rules (web/story-data.js STORY_ASSETS); the blurb is not read.
- New chip rules for the four coins that had none: TRON (TRX), Avalanche (AVAX), Optimism (OP), Arbitrum (ARB).
  "Avalanche" and "Optimism" are ordinary words, so they count only with a crypto word in the same headline;
  the tickers AVAX, ARB and TRX match as they are; "OP" alone is too short to match. Arbitrum and TRON are distinctive.

## Wording

"For you · you hold BTC", not "Recommended": next to a price, "Recommended" reads as advice to buy. The user
agreed.

## Approaches considered

1. A "My holdings in the news" card on Summary: a new place to look; the user preferred the news list itself.
2. A Holdings news tab: bigger (the server would need its own copy of the matching rules).
3. Auto-following holdings as topics: topic matching is any-case whole words, so Apple, Meta and gold would
   pull in the wrong stories, and it mixes automatic topics with the user's own.
4. **Chosen:** a box on the card, next to the existing price chip (the user's idea).

## Not doing

No baht amounts on the card (a story isn't what moved today's figure, and the list is shown in public). No
server change.

## Added mid-build: hide the money on Summary

The user asked for an eye icon on My holdings' Total value to hide it. Hiding only the total would still show
each row's baht value (and amount × price gives it back), so the eye hides **every baht figure and every
amount** on the My holdings card: they show as `฿••••` and `••`. Percentages stay: they say how it went, not how
much there is. The choice is kept per browser (localStorage `holdings-hidden`), so a phone and the PC can differ,
and the eye redraws the card at once without fetching. The eye sits next to the "Total value" label; its
label says "Hide amounts" / "Show amounts". (Calls made by Claude, not the user: what else is hidden, and
remembering it per device.)
