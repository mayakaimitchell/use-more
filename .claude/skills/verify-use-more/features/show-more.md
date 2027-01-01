# Show more

A reader opens a cut post. The hidden lines appear below, and no word already on screen moves.

## Sub-features

- `show-more-click` opens the post with the mouse.
- `show-more-keyboard` opens the post with Enter or Space.
- `show-more-accessible` gives screen readers only the lines that are shown.

## How to get to it (user POV)

- Click **Show more** under or beside a cut post.
- Press Tab to reach **Show more**, then press Enter or Space.

## Driving it with verify.mjs

Preconditions: the baseline. The post is `Quick start`, which uses the README's component.

- **Run.** `verify.mjs drive <run> show-more` prints `PASS show-more`.
- **Closed.** Four lines show. The ARIA snapshot lacks the post's last words, `walked to the finish`.
- **Open.** The drive clicks the button, then repeats on a fresh page with Enter and with Space. Every word shows, and the words from the closed state keep their exact coordinates.
- **After.** **Show more** is gone, focus is on the text, and the ARIA snapshot has the last words.
- **Proof.** Compare `click-closed.png` with `click-open.png`, and the matching `Enter` and `Space` pairs.

## Gotchas

- While the post is closed, the full text stays in the DOM. Reading `textContent` proves nothing about what shows.
- Mouse opening fades for 200ms. Wait for animations to finish before you take a screenshot.
