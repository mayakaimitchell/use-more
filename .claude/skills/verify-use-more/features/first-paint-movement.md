# First-paint movement

Every heading, text, and button has the same position and size at the first paint and after React hydrates.

## How to get to it (user POV)

- Load a server-rendered page on a slow connection and watch it while the script loads.

## Driving it with verify.mjs

Preconditions: the baseline. The drive holds the app's bundle back until the first paint has been recorded.

- **Run.** `verify.mjs drive <run> first-paint-movement` prints an `ok` line for `index.html`, `edges.html`, and `streamed.html`. A `WRONG` line says how many elements moved, and how far.
- **Proof.** See `<page>-before.png` and `<page>-after.png`.

## Gotchas

- The check ignores the width of one button, in `CJK sentence, limit at a line end`. Its label depends on `more.endsSentence`, which the server cannot know. The `hydration` check ignores the same width.
