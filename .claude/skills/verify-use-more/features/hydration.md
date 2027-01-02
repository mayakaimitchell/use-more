# Hydration

Nothing on the page moves when React hydrates, and the console stays clean.

## Sub-features

- `hydration-still` keeps every visible element in place, with no layout shift and no animation.
- `hydration-long-page` cuts posts past the tenth, which are cut in batches, before they show.
- `hydration-clean` logs no warning or error in React's development build.
- `hydration-streamed` cuts posts that React streams in before they show.
- `hydration-resized` cuts again when the window changes width before React arrives.
- `hydration-early-click` opens a post whose button was clicked before React arrived.

## How to get to it (user POV)

- Load a server-rendered page on a slow connection and watch it while the script loads.

## Driving it with verify.mjs

Preconditions: the baseline. The pages are `index.html`, `edges.html`, and `streamed.html`.

- **Run.** `verify.mjs drive <run> hydration` prints an `ok` line per page, then `PASS hydration`.
- **Controls.** One control blocks the pre-paint script and expects a layout shift. Another edits a post and expects React's warning.
- **Proof.** See `<page>-before.png` and `<page>-after.png`, and `clicked-before-hydration.png`.

## Gotchas

- Full-page screenshots make Chrome resize the window to 1 by 1 and back, which counts as a layout shift. Use `photograph()` while shifts are being watched.
- `CJK sentence, limit at a line end` drops the ellipsis from its label through `more.endsSentence`. Its button changes width when React hydrates, so the check ignores that one width. In the tall window the button is on screen, so the check also ignores a layout shift there if that button is its only source.
- React 18 warns about fewer mismatches, so the second control fails there.
