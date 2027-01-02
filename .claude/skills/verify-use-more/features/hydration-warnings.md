# Hydration warnings

React's development build logs no warning or error while it hydrates.

## How to get to it (user POV)

- Load a server-rendered page on a slow connection and watch it while the script loads.

## Driving it with verify.mjs

Preconditions: the baseline. The drive holds the app's bundle back until the first paint has been recorded.

- **Run.** `verify.mjs drive <run> hydration-warnings` prints an `ok` line for each server-rendered page, including the strict CSP page and both font pages.
- **Proof.** See `<page>-before.png` and `<page>-after.png`.

## Gotchas

- The control is in the `hydration` check, which edits a post and expects React's warning.
