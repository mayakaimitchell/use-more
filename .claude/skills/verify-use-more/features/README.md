# use-more verification map

Read this index, then use the matching feature file. Each file name is also the feature name that `drive` takes.

## Baseline preconditions

- `verify.mjs launch` printed a run directory, called `<run>` here.
- `verify.mjs doctor <run>` prints `ok`.
- The window is 800 by 900 pixels. Text is 16px monospace on 24px lines, in a column 60 characters wide.

`verify.mjs` is short for `.claude/skills/verify-use-more/scripts/verify.mjs`.

## Features

- [Show more](./show-more.md) covers opening a post by mouse and keyboard without moving a word.
- [Show less](./show-less.md) covers the optional collapse button.
- [Placement](./placement.md) covers inline and below buttons, and resizing between them.
- [Limits](./limits.md) covers `maxChars`, `grace`, and text too short to cut.
- [Line breaks](./line-breaks.md) covers `maxChars` in text that wraps inside an unbroken run: CJK, hyphens, and emoji.
- [Screen reader](./screen-reader.md) covers the text that a screen reader gets while a post is closed.
- [First paint](./first-paint.md) covers the page with JavaScript off, each post before and after React hydrates, and print.
- [Hydration](./hydration.md) covers the whole page through hydration: positions, layout shifts, console warnings, streaming, and an early click.
- [First-paint movement](./first-paint-movement.md) covers the position and size of every element, at the first paint and after hydration.
- [CLS](./cls.md) covers the browser's own layout-shift score.
- [Hydration warnings](./hydration-warnings.md) covers the console on every server-rendered page.
- [Client render](./client-render.md) covers a page that React renders in the browser.
- [Late font](./late-font.md) covers a web font that arrives after the first paint.
- [Two fonts](./two-fonts.md) covers a second web font that arrives after the first.
- [Strict CSP](./strict-csp.md) covers a policy that only runs scripts with a nonce.

## Not covered

Report these as unverified: `fade` and custom animations, `onToggle`, `expand()`, `collapse()` and `toggle()`, buttons rendered conditionally, right-to-left text, `hyphens: auto`, scaled containers, opening posts that share a parent, React 18, Safari, and Firefox.
