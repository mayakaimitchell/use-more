# Late font

A web font that arrives after the first paint causes one new measurement on `document.fonts.ready`, and the cut fits the new font.

## Sub-features

- `late-font-before` covers a font that arrives before React hydrates.
- `late-font-after` covers a font that arrives after.

## Driving it with verify.mjs

Preconditions: the baseline. The page is `late-font.html`, in Inter. The drive holds the font file back.

- **Run.** `verify.mjs drive <run> late-font` prints how many posts were measured and how many the font resized, then `PASS late-font`.
- **Counts.** Every post is measured exactly once on `document.fonts.ready`. A post that the font resized may also be measured once before that, by the `ResizeObserver`. No other post may.
- **Expected cut.** It comes from the same page loaded with the font on time.
- **Proof.** See `before-hydration-fallback-font.png` and `before-hydration-web-font.png`, and the same pair for `after`.

## Gotchas

- The drive counts measurements by wrapping `document.createTreeWalker`, because a second one changes nothing on screen. A change to how `measure()` walks the text has to change the count too.
- The font also changes the width of columns sized in `ch`, and the size of the button. The `ResizeObserver` measures those posts too.
- The page requests a frame all the time, so that the observer runs before `document.fonts.ready` resolves. The order still varies a little between runs.
