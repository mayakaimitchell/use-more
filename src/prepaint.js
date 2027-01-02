/*
  The cut before the first paint, for server-rendered pages. MoreScript (server.js) puts this file, bundled by
  scripts/build-prepaint.mjs, in the page's <head>. The script after each post calls cut() as the parser gets there.

  measure() and plan() are the engine's own, so the engine finds the same cut when it attaches. The styles are held by
  paused animations, never written in the post's markup: React warns about a style or attribute it didn't render, and
  starts over if it finds an extra element. (A stylesheet would do too, but each new rule restyles the whole page: 200
  posts took 8 seconds.) The engine takes over by writing the same values inline and then calling release().
*/
import { measure, sizeOf, scaleOf, endsParent } from './label.js'
import { plan } from './label-core.js'
import { loadedFonts, sameFonts } from './dom.js'

const px = v => parseFloat(v) || 0
const CLIP = CSS.supports('overflow', 'clip') ? 'clip' : 'hidden'
const BUTTON = { position: 'absolute', margin: '0px', whiteSpace: 'nowrap', maxWidth: 'none', visibility: 'hidden' }
const posts = new Map()   // text element → its post, until the engine takes over
const roots = new WeakMap()   // parent → what its styles were before ours, for the engine and for its other posts

function hold(post, node, css) {
  if (!node) return
  const frames = Object.fromEntries(Object.entries(css).map(([k, v]) => [k, [v, v]])), a = post.held.get(node)
  if (a) return a.effect.setKeyframes(frames)
  const held = node.animate(frames, { duration: 1, fill: 'both' })
  held.pause()
  post.held.set(node, held)
}

// before the first measurement: what our styles are about to change, and what stays the same
function before(post) {
  const { el, root } = post, cs = getComputedStyle(el)
  post.margin = px(cs.marginBottom)
  post.box = cs.boxSizing === 'border-box' ? 0 : px(cs.paddingTop) + px(cs.paddingBottom) + px(cs.borderTopWidth) + px(cs.borderBottomWidth)
  post.fonts = loadedFonts()
  if (!roots.has(root)) {
    const { paddingBottom, position } = getComputedStyle(root)
    roots.set(root, { basePad: px(paddingBottom), isStatic: position === 'static' })
  }
  post.base = roots.get(root)
}

// the buttons out of the flow and on one line, as the engine measures them
function bare(post) {
  hold(post, post.less, BUTTON)
  hold(post, post.trigger, BUTTON)
  if (post.base.isStatic) hold(post, post.root, { position: 'relative' })
}

function read(post) {
  const { el, trigger, options } = post, k = scaleOf(el), m = measure(el, { chars: options.maxChars != null })
  post.ends = endsParent(el)
  post.at = { x: el.offsetLeft, y: el.offsetTop }
  post.col = m.contentRight - m.contentLeft
  post.size = sizeOf(trigger, k, m.lh)
  post.nat = post.size.width
  post.plan = plan(m, { ...options, trigger: post.size })
  post.shown = post.plan != null
  post.wrapped = post.shown && post.nat > post.col + 0.5
  // a button too wide for the column wraps: its row is as high as it then turns out to be
  post.rewrap = () => { post.plan = plan(m, { ...options, trigger: { ...post.size, height: sizeOf(trigger, k, m.lh).height } }) }
}

function draw(post) {
  const { el, root, trigger, plan: p, at, col, ends, base } = post, row = p?.rowHeight ?? 0
  if (p) hold(post, trigger, { ...BUTTON, ...(post.wrapped && { whiteSpace: 'normal', maxWidth: `${col}px` }), left: `${at.x + p.x}px`, top: `${at.y + p.y}px`, visibility: 'visible' })
  hold(post, el, {
    ...(p ? { maxHeight: `${p.collapsedHeight - post.box}px`, overflow: CLIP, overflowClipMargin: 'content-box' } : { maxHeight: 'none', overflow: 'visible' }),
    ...(row && !ends && { marginBottom: `${post.margin + row}px` }),
  })
  hold(post, root, { ...(base.isStatic && { position: 'relative' }), ...(row && ends && { paddingBottom: `${base.basePad + row}px` }) })
}

/* every read, then every write, so many posts cost the page a few layouts, not a few each */
function lay(list) {
  const due = list.filter(post => { post.width = post.el.offsetWidth; return post.width })   // 0: hidden, an observer calls back
  for (const post of due) if (!post.held.size) before(post)
  due.forEach(bare)
  due.forEach(read)
  due.forEach(draw)
  const wrapped = due.filter(post => post.wrapped)
  for (const post of wrapped) post.rewrap()
  wrapped.forEach(draw)
}

const live = () => [...posts.values()]
const check = list => lay(list.filter(({ el, width, ends }) => el.offsetWidth !== width || (width && ends && !endsParent(el))))
const resized = new ResizeObserver(entries => check(entries.map(e => posts.get(e.target)).filter(Boolean)))
// the parser hasn't reached what follows a post in its parent yet. And a part that React streamed in waits in a hidden
// element, then is moved out: the ResizeObserver would be in time for the paint, but Chrome counts the cut it makes as a
// layout shift. This one runs before the layout
const moved = new MutationObserver(records => {
  const where = new Set(records.map(r => r.target))
  check(live().filter(post => where.has(post.root) || where.has(post.room)))
})
const onFonts = () => document.fonts.ready.then(() => {
  const now = loadedFonts(), stale = live().filter(post => post.width && !sameFonts(now, post.fonts))
  for (const post of stale) post.fonts = now
  lay(stale)
})
if (document.fonts) { document.fonts.addEventListener('loadingdone', onFonts); onFonts() }

// a page's first posts are cut as their scripts run. In a long feed that lays out the page for each post, which was most
// of the cost, so the rest go a batch at a time, the last of them just before the frame. Not all at once: the browser
// can then paint between two batches
const BATCH = 10
let count = 0, queue = []
const flush = () => { const list = queue.filter(post => posts.has(post.el)); queue = []; lay(list) }

function cut(id, lines, maxChars, grace, placement) {
  const find = (scope, name) => scope.querySelector(`[data-more-${name}="${CSS.escape(id)}"]`)
  const el = find(document.currentScript?.parentElement ?? document, 'lines') ?? find(document, 'lines')
  if (!el || posts.has(el)) return
  const root = el.parentElement
  const post = {
    el, root, room: el.closest('[hidden]'), trigger: find(root, 'trigger'), less: find(root, 'collapse'), options: { lines, maxChars, grace, placement },
    width: 0, held: new Map(), margin: undefined, fonts: undefined, nat: 0, wrapped: false, shown: false, clicked: false,
    release() {
      posts.delete(el)
      roots.delete(root)
      resized.unobserve(el)
      if (!posts.size) moved.disconnect()
      for (const a of post.held.values()) a.cancel()
    },
  }
  posts.set(el, post)
  post.trigger?.addEventListener('click', () => { post.clicked = true }, { once: true })
  resized.observe(el)
  moved.observe(root, { childList: true })
  if (post.room) moved.observe(post.room, { childList: true, attributes: true })
  if (++count <= BATCH) return lay([post])
  if (queue.push(post) === 1) requestAnimationFrame(flush)
  if (queue.length === BATCH) flush()
}

globalThis.__useMore ??= { cut, posts, roots }
