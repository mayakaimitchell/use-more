# Show less

An app can offer a second button that closes an open post and restores it exactly.

## Sub-features

- `show-less-offer` shows the button only while the post is open.
- `show-less-close` restores the closed post and returns focus to **Show more**.

## How to get to it (user POV)

- Open a post that has a collapse button, then click **Show less** after the last word.

## Driving it with verify.mjs

Preconditions: the baseline. The post is `With less`.

- **Run.** `verify.mjs drive <run> show-less` prints `PASS show-less`.
- **Open.** Before the click, **Show less** is not offered. After a click on **Show more**, it sits on the last line, after the last word.
- **Close.** After a click on **Show less**, the same words show at the same coordinates as before. Focus is on **Show more**.
- **Proof.** See `open.png` and `closed-again.png`.

## Gotchas

- Both buttons are always in the DOM. Query by role, which skips hidden buttons.
- The drive closes with the mouse only. Report keyboard closing as unverified.
