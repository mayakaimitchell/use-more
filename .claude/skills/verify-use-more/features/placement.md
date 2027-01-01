# Placement

The button sits at the end of the last shown line when it fits there, and on its own row when it does not.

## Sub-features

- `placement-inline` puts the button after the last word.
- `placement-resize` moves the button below when the column narrows.
- `placement-below` always uses a separate row with `placement: 'below'`.

## How to get to it (user POV)

- View a cut post, then make the window narrower.

## Driving it with verify.mjs

Preconditions: the baseline. The posts are `Auto placement` and `Forced below`.

- **Run.** `verify.mjs drive <run> placement` prints `PASS placement`.
- **Inline.** At 800 pixels wide, the button is on line two of `Auto placement` and overlaps no word.
- **Resize.** At 440 pixels wide, the same two lines show and the button is under them.
- **Forced.** Back at 800 pixels, the button of `Forced below` is under line two, though it would fit inline.
- **Proof.** See `wide-inline.png`, `narrow-below.png`, and `forced-below.png`.

## Gotchas

- The `Auto placement` lines are 38 characters long. The button must fit beside them at 800 pixels and not at 440, so keep that length if you edit the text.
- The layout runs after the resize event. Wait for the button to move, not for a fixed time.
