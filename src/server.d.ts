import type { ReactElement } from 'react'

/** Render once, in the server-rendered `<head>`, after your stylesheets. Pair it with `more.script` in each post. */
export function MoreScript(props: {
  /** This response's nonce, if your Content-Security-Policy has one in `script-src`. */
  nonce?: string
}): ReactElement
