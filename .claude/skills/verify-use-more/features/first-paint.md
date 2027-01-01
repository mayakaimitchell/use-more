# First paint

Server-rendered text shows at its closed height before any script runs. Printing shows the whole text.

## Sub-features

- `first-paint-css` clips the text with `label.css` alone.
- `first-paint-handover` keeps the post's height when the script takes over.
- `first-paint-print` prints every line and no button.

## How to get to it (user POV)

- Load a server-rendered page on a slow connection, or with JavaScript off.
- Print the page.

## Driving it with verify.mjs

Preconditions: the baseline. The post is `Forced below`.

- **Run.** `verify.mjs drive <run> first-paint` prints `PASS first-paint`.
- **No script.** With JavaScript off, two lines and an empty button row show.
- **Handover.** With JavaScript on, the post has the same height and the button fills the row.
- **Print.** With print media, all five lines show and the button does not.
- **Proof.** See `no-script.png`, `hydrated.png`, and `print.png`.

## Gotchas

- The handover check covers only a post whose button goes below. A post whose button goes inline, or whose text is too short to cut, loses the empty row when the script runs. In this app, `Auto placement` drops from 96 to 72 pixels and `Short` from 72 to 48. Do not report the handover as free of jumps for those posts.
- The drive emulates print media on screen. It does not check a printed page or PDF.
