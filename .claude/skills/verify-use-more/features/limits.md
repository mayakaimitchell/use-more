# Limits

An app's character limit moves the cut up to a whole line, and text that is not worth cutting shows in full.

## Sub-features

- `limits-max-chars` never shows more characters than `maxChars`.
- `limits-first-line` shows line one whole, even past `maxChars`.
- `limits-short` leaves short text alone.
- `limits-grace` skips a cut that saves less than one line.

## How to get to it (user POV)

- View a post. The reader takes no action.

## Driving it with verify.mjs

Preconditions: the baseline.

- **Run.** `verify.mjs drive <run> limits` prints `PASS limits`.
- **Character limit.** `Max chars` shows at most 200 characters and ends at a line end.
- **First line.** `Max chars first line` has a limit of 10 and shows one whole line.
- **No cut.** `Short` and `Grace` show every word and offer no button.
- **Cut past grace.** `Past grace` has one more line than `Grace`, shows three lines, and offers **Show more**.
- **Proof.** See one screenshot per post.

## Gotchas

- `grace` counts the button's own row. `Grace` and `Past grace` use `placement: 'below'` so that the row always exists.
