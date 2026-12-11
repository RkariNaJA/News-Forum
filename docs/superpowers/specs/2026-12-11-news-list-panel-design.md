# News list on a panel — short design

**Why.** The owner finds the news pages' background bland. The story list lies straight on the page
background, separated only by thin lines, while the right column ("Markets at a glance", the ETF chart) sits on
raised cards. The left side, most of the screen, reads as one flat block.

**Goal.** Give the list the same raised surface as the glance cards, so the page has depth and both columns
match. Non-goals: no change to story content, order, read/saved behaviour, keyboard shortcuts or the reader.
Anti-goal: anything that makes the list longer or busier (300+ stories a day).

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **1 (chosen)** | One panel holds the whole list, styled like the glance cards; a row tints on hover | Quiet, small change, matches the right column |
| 2 | A card per story with gaps | Most visual; ~15% longer list, busy with 300 stories |
| 3 | Panel plus sticky day bars | Most character; more to build and more on screen |

The owner picked 1 after seeing TradingView News and Koyfin as references.

## Design

- **The panel:** the list (`.list`) gets the glance cards' surface. That means `--paper` background, a
  1px `--rule` border, 8px corners and 16px side padding. The page background stays the darkest layer in dark
  mode and the deepest cream in light mode.
- **Rows:** the dividing line between stories stays. On a computer a row gets a faint tint on hover, so the row
  under the pointer is obvious. The tint is `--accent-soft`, mixed down so it doesn't shout. The tint reaches
  the panel's edges: a row bleeds into the side padding and pads itself back in. The last row has no bottom line.
- **Day headings** ("TODAY", "YESTERDAY") stay inside the panel, styled as now. The first one gets a little
  less top space so the panel doesn't open with a gap.
- **Keyboard focus:** the outline is drawn inside the row, so the panel's edge doesn't clip it.
- **Phone (under 900px):** no panel, for two reasons. The list keeps the full width, and a card around the
  whole screen adds a frame without adding depth. *Builder's call, open to the owner.*
- **Empty state** ("No stories") stays outside the panel, as now.
- **Both themes** use the existing tokens, so no new colours are added. Light keeps `--paper` #f5f2e9 on
  `--bg` #e9e5d6. Dark keeps `--paper` #0b0b1d on `--bg` #01010d, and the border carries the edge.

## Left to the builder

The exact tint strength, and the spacing tweaks the panel needs at 1280 / 1440 / 1920. Tests pin the panel
rules and the phone exception, and screenshots in both themes check the look.
