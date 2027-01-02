# CLS

The layout-shift score is exactly 0 on each page, added up until React has hydrated.

## How to get to it (user POV)

- Load a server-rendered page on a slow connection and watch it while the script loads.

## Driving it with verify.mjs

Preconditions: the baseline. The drive holds the app's bundle back until the first paint has been recorded.

- **Run.** `verify.mjs drive <run> cls` prints the score for `index.html`, `edges.html`, and `streamed.html`.
- **Proof.** See `<page>-before.png` and `<page>-after.png`.

## Gotchas

- There are no exemptions.
- The control is in the `hydration` check, which blocks the pre-paint script and expects a layout shift.
