import { createElement } from 'react'
import { PREPAINT } from './prepaint-code.js'

/* No hooks here, so a React server component can render it. The browser hides a nonce from the page's scripts, React's
   hydration included, hence suppressHydrationWarning. */
export function MoreScript({ nonce }) {
  return createElement('script', { nonce, suppressHydrationWarning: true, dangerouslySetInnerHTML: { __html: PREPAINT } })
}
