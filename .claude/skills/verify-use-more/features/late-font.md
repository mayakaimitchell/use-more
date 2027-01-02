# Late font

A web font that arrives after the first paint causes one new measurement, and the cut fits the new font.

## Sub-features

- `late-font-before` covers a font that arrives before React hydrates.
- `late-font-after` covers a font that arrives after.

## Driving it with verify.mjs

Preconditions: the baseline. The page is `late-font.html`, in Inter. The drive holds the font file back.

- **Run.** `verify.mjs drive <run> late-font` prints how many posts were measured again, then `PASS late-font`.
- **Expected cut.** It comes from the same page loaded with the font on time.
- **Proof.** See `before-hydration-fallback-font.png` and `before-hydration-web-font.png`, and the same pair for `after`.

## Gotchas

- The drive counts measurements by wrapping `document.createTreeWalker`, because a second one changes nothing on screen. A change to how `measure()` walks the text has to change the count too.
- The font also changes the width of columns sized in `ch`. Those posts could be measured twice, once for the width and once for the font.
