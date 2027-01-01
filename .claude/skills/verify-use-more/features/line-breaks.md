# Line breaks

`maxChars` keeps the last whole line within the limit, even when a line ends inside a run of text that has no spaces.

## Sub-features

- `line-breaks-cjk` covers CJK alone, with a sentence end, with Latin words, and with emoji and surrogate pairs.
- `line-breaks-hyphens` covers soft hyphens, hard hyphens, non-breaking hyphens, and one long hyphenated word.
- `line-breaks-label` drops the ellipsis from the button only when the last shown line ends a sentence.

## How to get to it (user POV)

- View a post. The reader takes no action.

## Driving it with verify.mjs

Preconditions: the baseline.

- **Run.** `verify.mjs drive <run> line-breaks` prints one line per post, then `PASS line-breaks`.
- **Limit at a line end.** A limit equal to the characters in the first three lines shows three lines.
- **Limit one under.** One character less shows two lines.
- **Proof.** See one screenshot per post.

## Gotchas

- `app/line-breaks.mjs` holds each text as the lines it must wrap to. `wraps differently in this browser` means that the fonts broke the fixture, not that the cut is wrong.
- CJK posts need a font with full-width CJK glyphs.
- `hyphens: auto` is not covered. Chrome downloads its hyphenation dictionary after the first start, so a fresh browser never hyphenates.
