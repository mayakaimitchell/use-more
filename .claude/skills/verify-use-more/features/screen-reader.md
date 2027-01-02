# Screen reader

While a post is closed, a screen reader gets the lines that show and nothing after them.

## Sub-features

- `screen-reader-soft-hyphen-cut` covers a last shown line that breaks at a soft hyphen.
- `screen-reader-soft-hyphen-mid-line` covers a soft hyphen inside the last shown line, where the line does not break.
- `screen-reader-control` covers the mid-line text without its soft hyphen.

## How to get to it (user POV)

- Move a screen reader to a closed post. The reader does not open it.

## Driving it with verify.mjs

Preconditions: the baseline.

- **Run.** `verify.mjs drive <run> screen-reader` prints one line per post, then `PASS screen-reader`.
- **Text.** The text in the post's ARIA snapshot equals the text of the two lines that show.
- **Proof.** See one screenshot and one ARIA snapshot per post.

## Gotchas

- `app/screen-reader.mjs` holds each text as the lines it must wrap to. `wraps differently in this browser` means that the fonts broke the fixture, not that the text is wrong.
- The ARIA snapshot leaves out the soft hyphen itself, so `read` has none.
