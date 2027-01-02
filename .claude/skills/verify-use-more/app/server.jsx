import { writeFileSync } from 'node:fs'
import { Writable } from 'node:stream'
import { renderToPipeableStream, renderToString } from 'react-dom/server'
import { MoreScript } from 'use-more/server'
import { Page } from './app.jsx'
import { NONCE } from './nonce.mjs'

// nonce: on the app's bundle; moreNonce: given to use-more
const stream = element => new Promise((done, fail) => {
  let html = ''
  const { pipe } = renderToPipeableStream(element, { onShellReady: () => pipe(out), onError: fail })
  const out = new Writable({ write(chunk, _, next) { html += chunk; next() }, final(next) { next(); done(html) } })
})

const html = async ({ page = 'main', nonce, moreNonce, head = '', client }) => {
  const more = client ? '' : renderToString(<MoreScript nonce={moreNonce} />)
  const body = client ? '' : await stream(<Page name={page} nonce={moreNonce} />)
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>use-more verification</title><link rel="stylesheet" href="client.css">${head}${more}<div id="root" data-page="${page}">${body}</div><script${nonce ? ` nonce="${nonce}"` : ''} src="client.js"></script></html>`
}
const FONT = '<style>@font-face { font-family: Late; src: url(late.woff2); font-display: swap } body, button { font-family: Late, monospace !important }</style>'
// the same page in another font on a narrow window
const NARROW_FONT = '<style>@font-face { font-family: Later; src: url(later.woff2); font-display: swap } @media (max-width: 500px) { body, button { font-family: Later, monospace !important } }</style>'

const files = {
  'index.html': {},
  'edges.html': { page: 'edges' },
  'streamed.html': { page: 'streamed' },
  'client.html': { client: true },
  'csp.html': { nonce: NONCE, moreNonce: NONCE },
  'csp-no-option.html': { nonce: NONCE },
  'late-font.html': { head: FONT },
  'two-fonts.html': { head: FONT + NARROW_FONT },
}
for (const [file, options] of Object.entries(files)) html(options).then(text => writeFileSync(file, text))
