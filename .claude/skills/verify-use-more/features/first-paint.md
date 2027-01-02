# First paint

Server-rendered text shows at its closed height before any script runs. Printing shows the whole text.

## Sub-features

- `first-paint-css` clips the text with `label.css` alone.
- `first-paint-handover` keeps the post's height when the script takes over, for a button below and for text too short to cut.
- `first-paint-print` prints every line and no button.

## How to get to it (user POV)

- Load a server-rendered page on a slow connection, or with JavaScript off.
- Print the page.

## Driving it with verify.mjs

Preconditions: the baseline. The posts are `Forced below`, `Short`, `Auto placement`, and `Max chars`.

- **Run.** `verify.mjs drive <run> first-paint` prints `PASS first-paint`.
- **No script.** With JavaScript off, `Forced below` shows two lines and an empty button row. `Short` shows its one line and no empty row.
- **Handover.** With JavaScript on, `Forced below` stays at 96 pixels and `Short` at 48. `Auto placement` drops from 96 to 72, and `Max chars` from 192 to 120. The README documents both drops.
- **Print.** With print media, all five lines of `Forced below` show and the button does not.
- **Proof.** See `<post>-no-script.png` and `<post>-hydrated.png` for each post, and `print.png`.

## Gotchas

- `PASS` does not mean that no post jumps. An inline button and a `maxChars` cut shift by the amount in `FIRST_PAINT`. CSS cannot measure where a line ends or count characters.
- The app's button and text have the same line height. A button taller than a line can still shift a short post by the difference.
- The drive emulates print media on screen. It does not check a printed page or PDF.
