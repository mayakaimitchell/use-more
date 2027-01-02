# First paint

Server-rendered text paints already cut, with its button in place, and React changes nothing when it hydrates. Printing shows the whole text.

## Sub-features

- `first-paint-css` clips the text with `label.css` alone.
- `first-paint-handover` keeps each post's height, visible words, and button position when React hydrates.
- `first-paint-print` prints every line and no button.

## How to get to it (user POV)

- Load a server-rendered page on a slow connection, or with JavaScript off.
- Print the page.

## Driving it with verify.mjs

Preconditions: the baseline. The posts are `Forced below`, `Auto placement`, `Short`, and `Max chars`. The drive holds the app's bundle back, so the page sits at its first paint until React may hydrate.

- **Run.** `verify.mjs drive <run> first-paint` prints `PASS first-paint`.
- **No script.** With JavaScript off, `Forced below` shows two lines and an empty button row.
- **Handover.** Each post prints `ok` with the same height before and after hydration.
- **Print.** With print media, all five lines show and the button does not.
- **Proof.** See `no-script.png`, `<post>-before-hydration.png` and `<post>-hydrated.png` for each post, and `print.png`.

## Gotchas

- Do not loosen the handover check. Before the pre-paint script, `Auto placement` dropped from 96 to 72 pixels, `Short` from 72 to 48, and `Max chars` from 216 to 120.
- With JavaScript off, no script can measure, so those three posts keep their `label.css` height. That is documented in the README.
- The drive emulates print media on screen. It does not check a printed page or PDF.
