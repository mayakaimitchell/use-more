# use-more

A "show more" that never makes you read back.

**Read the essay: [More](https://mayakai.me/more).** It explains the problem and shows the fix in working demos.

Most apps cut long text by character count, so the cut lands mid-line, and opening it fills in words on lines the reader has already passed. `use-more` cuts at a whole line instead and puts your label where it fits, so when the text opens, no word moves. The new lines simply appear below.

It's headless: you keep your own text, your own button, your own words and styles. More only decides where the cut falls and where the button sits.

```sh
npm install use-more
```

## Quick start

```jsx
import { useRef } from 'react'
import { useMore } from 'use-more'
import 'use-more/label.css'

function Post({ text }) {
  const ref = useRef(null)
  const more = useMore(ref, { lines: 4 })
  return (
    <div>
      <p ref={ref} {...more.getTextProps()}>{text}</p>
      <button {...more.getTriggerProps()}>Show more</button>
    </div>
  )
}
```

Render the text and the button in the same parent. The button opens the text by itself; you don't need an `onClick`.

## Where the button goes

More lays the text out in full and shows the first `lines` lines. Your button goes:

- **inline**, in the empty space at the end of the last line shown, if it fits there with a word gap;
- **below**, on a row of its own, if it doesn't.

The text never re-wraps to make room, so it doesn't shift when the button appears or when the text opens. Use `placement: 'below'` to always put the button on its own row.

There's no shorter fallback label. If "Show more" doesn't fit inline, it goes below as "Show more".

## Options

```js
useMore(ref, {
  lines: 3,           // lines shown while closed
  maxChars: 280,      // your app's character limit (optional)
  grace: 1,           // skip a cut that would hide less than this many lines
  placement: 'auto',  // 'auto' (inline when it fits, else below) or 'below'
  fade: true,         // fade the new lines in, if your own CSS doesn't animate the opening
  onToggle: open => {},
  nonce: undefined,   // for `script`, under a strict Content-Security-Policy (see Server rendering)
})
```

- **`maxChars`.** Keep your app's own limit. The cut snaps back to the last whole line within it, so More never shows more characters than you allow. One exception: the first line always shows whole, even if it alone runs past the limit.
- **`grace`.** Cutting off a single line only to add a button row saves nothing. With the default `grace: 1`, More shows the text whole when the cut would hide less than one line, counting the button's own row. Grace only applies when the text already fits within `maxChars`.
- **`fade`.** If your text or its box has its own animation or transition, that runs on open. Otherwise the new lines fade in over 200ms, and the box takes its new height at once. Pass `false` to turn the fade off.

Blank lines count toward `lines`, and a closed post never ends on a blank line.

## What it returns

```js
const more = useMore(ref, options)
```

**State**

| | |
|---|---|
| `open` | the text is open |
| `truncated` | the text is cut (`false` when it all fits) |
| `placement` | where the button sits: `'inline'`, `'below'` or `null` |
| `collapsePlacement` | the same, for the collapse button |
| `endsSentence` | the last line shown ends a sentence (handy for dropping an ellipsis) |
| `shown`, `hidden` | lines shown and hidden while closed |

**Prop getters**

- `getTextProps(props?)`: spread on the text element.
- `getTriggerProps(props?)`: spread on your "more" button.
- `getCollapseTriggerProps(props?)`: spread on an optional "less" button.

Each getter takes your own props, `ref` included, and merges them in.

**Actions:** `expand()`, `collapse()` and `toggle()`.

**For server rendering:** `script`, an element to render after the button. It is `null` in a client render. See [Server rendering](#server-rendering).

## A "less" button

Collapsing is opt-in. With no collapse button, nothing is added once the text is open, as on X and Instagram. To offer one, as Facebook does with "See less", render it in the same parent:

```jsx
<div>
  <p ref={ref} {...more.getTextProps()}>{text}</p>
  <button {...more.getTriggerProps()}>See more</button>
  <button {...more.getCollapseTriggerProps()}>See less</button>
</div>
```

It's placed after the last word by the same rule: inline if it fits, else on its own row.

Either button can be rendered only when it's needed, for example `{more.truncated && …}` or `{more.open && …}`, and More picks it up or lets it go without losing its state. Rendering the "more" button all the time keeps a post from growing a row once it's measured.

Your own `onClick` on a button still runs, and calling `toggle()` from it doesn't undo the button's own click.

## First paint

Import `use-more/label.css` once. In a client render, More cuts the text before the browser paints it, and there is nothing else to do.

The CSS also prints the whole text, with no buttons.

### Server rendering

Server-rendered HTML shows before React runs, and CSS alone can't tell where a line ends or count characters. With `label.css` alone, the page shows `lines` lines and an empty row for the button. A post then gets shorter when React arrives if its button fits inline, if `maxChars` cuts it earlier, or if it was too short to cut.

To paint the right cut from the start, add two things. First, render `MoreScript` once in the server's `<head>`, after your stylesheets:

```jsx
import { MoreScript } from 'use-more/server'

<head>
  <link rel="stylesheet" href="/app.css" />
  <MoreScript />
</head>
```

Then render `more.script` after the button in each post, in the same parent:

```jsx
<div>
  <p ref={ref} {...more.getTextProps()}>{text}</p>
  <button {...more.getTriggerProps()}>Show more</button>
  {more.script}
</div>
```

`MoreScript` is about 4 kB gzipped and holds the code that measures. Each `more.script` is one short line that runs it on the post above, as the page loads. The browser paints the post already cut, with your button in place. When React hydrates, nothing moves, and React finds the HTML that it rendered. A click on the button before then opens the post as soon as React is ready.

- **Web fonts.** If a font is still loading, the post is cut for the fallback font. Once the font arrives, More measures the post again and moves the cut if it has to. The text can change at that moment, as any text does when its font changes.
- **Long pages.** Each post is measured as the page loads. In Chrome on an 8-core Linux machine, 200 posts added about 0.16 seconds, and 1,000 posts about 0.9 seconds.

#### Known gaps

- **HTML that stalls in the middle of a post.** If the connection stalls after a post's text but before its `more.script`, the browser can paint the post before the script runs. It then shows what `label.css` alone gives, and jumps to the right cut when the script arrives.
- **A label that depends on `endsSentence`.** The server can't know where the cut falls, so the label can change when React hydrates, and the button's width changes with it. If the new label fits on the line and the old one didn't, or the other way round, the button also moves. Keep one label to avoid this.
- **Browsers.** Only Chrome is tested. Safari and Firefox are not.
- **React 18.** It works with React 18.3.1. In development with `StrictMode`, React 18 attaches each post twice, so the button fades in again when React hydrates. Production builds don't do this.
- **Script cost.** The pre-paint scripts make the page slower to parse, and the cost grows with the number of posts. At 200 posts, parsing takes about 250 ms with them and 94 ms without. At 1,000 posts it takes about 1.3 seconds, against 0.4 seconds without.
- **First paint.** From 200 posts up, the first paint comes earlier with the scripts: 120 ms against 148 ms at 200 posts, and 120 ms against 172 ms at 1,000. The scripts don't speed up painting. They slow the parser, so Chrome's first frame has fewer posts to lay out. At 50 posts there is no measurable difference.

The figures for script cost and first paint are medians of 11 loads in Chrome on an 8-core Linux machine, over an emulated 10 Mbit/s connection with 40 ms of latency. Run `npm run bench:feed` to measure them again.

### Content Security Policy

If your policy allows scripts by nonce, pass the response's nonce in both places. Without it the browser blocks the scripts, and the page falls back to `label.css`.

```jsx
<MoreScript nonce={nonce} />

const more = useMore(ref, { lines: 4, nonce })
```

The nonce is only needed on the server. `getTextProps()` also writes a `style` attribute, so a strict `style-src` needs `style-src-attr 'unsafe-inline'`.

### With JavaScript disabled

The page shows the first `lines` lines and an empty row where the button would be. There is no button, so **the rest of the text can't be opened**. To show the whole text to those readers, add this to the `<head>`, after your stylesheets:

```html
<noscript><style>
  [data-more-lines] { max-height: none !important; overflow: visible !important; }
  [data-more-trigger], [data-more-collapse] { display: none !important; }
</style></noscript>
```

If your text element uses `box-sizing: border-box` with vertical padding, set `--more-pad` to that padding. `label.css` needs it whenever no script has run.

## Also handled

- **Accessibility.** Screen readers get the lines that are shown, not the clipped ones. Focus is managed on open and close. A button operated from the keyboard opens and closes at once.
- **Reduced motion.** The fade is kept, since it involves no movement.
- **Scaled containers.** Measurements account for CSS transforms such as `scale()`.
- **Feeds.** One batched read/write pass and one shared `ResizeObserver` cover every post on the page.
- **Server rendering.** The hook is safe to render on the server, and `MoreScript` cuts the text before the first paint.

## Not handled

Kept out to stay small: images that load late inside the text, and the browser's find-in-page opening hidden text.

## Requirements

React 18 or later.

## Tests

```sh
npm test               # unit tests, in Node
npm run test:browser   # browser tests, in real Chrome
```

**`npm test` does not run the browser tests.** They are a separate script, because they need Google Chrome and access to the npm registry. The script packs `use-more`, installs it in a small React app from a committed lockfile, and opens that app's pages in Chrome. It takes about 45 seconds. If Chrome or the registry is missing, the tests fail. They are never skipped.

The app and the checks are in `.claude/skills/verify-use-more`, and `browser-tests/suite.mjs` runs every check there as one test. After a change to `src/`, run `npm run build:prepaint` first.

## License

MIT
