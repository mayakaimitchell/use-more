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
const posts = new WeakMap()   // text element → what the engine needs from before the styles applied
const roots = new WeakMap()   // parent → the same, shared by its posts

function cut(id, lines, maxChars, grace, placement) {
  const find = name => document.querySelector(`[data-more-${name}="${CSS.escape(id)}"]`)
  const el = find('lines')
  if (!el || posts.has(el)) return
  const trigger = find('trigger'), less = find('collapse'), root = el.parentElement, cs = getComputedStyle(el)
  if (!roots.has(root)) {
    const { paddingBottom, position } = getComputedStyle(root)
    roots.set(root, { basePad: px(paddingBottom), isStatic: position === 'static' })
  }
  const { basePad, isStatic } = roots.get(root)
  const post = { trigger, margin: px(cs.marginBottom), nat: 0, wrapped: false, shown: false, fonts: null, clicked: false, release }
  let width = 0, ends = true, released = false

  const held = new Map()   // element → the animation that holds its styles
  function hold(node, css) {
    if (!node) return
    const frames = Object.fromEntries(Object.entries(css).map(([k, v]) => [k, [v, v]]))
    if (held.has(node)) return held.get(node).effect.setKeyframes(frames)
    const a = node.animate(frames, { duration: 1, fill: 'both' })
    a.pause()
    held.set(node, a)
  }
  // p: the plan, or null for a text shown whole; col: the column's width, for a button too wide for it
  function draw(p, at, col) {
    const row = p?.rowHeight ?? 0
    const box = cs.boxSizing === 'border-box' ? 0 : px(cs.paddingTop) + px(cs.paddingBottom) + px(cs.borderTopWidth) + px(cs.borderBottomWidth)
    const button = { position: 'absolute', margin: '0px', whiteSpace: col ? 'normal' : 'nowrap', maxWidth: col ? `${col}px` : 'none', visibility: 'hidden' }
    hold(less, button)
    hold(trigger, p ? { ...button, left: `${at.x + p.x}px`, top: `${at.y + p.y}px`, visibility: 'visible' } : button)
    hold(el, {
      ...(p ? { maxHeight: `${p.collapsedHeight - box}px`, overflow: CSS.supports('overflow', 'clip') ? 'clip' : 'hidden', overflowClipMargin: 'content-box' } : { maxHeight: 'none', overflow: 'visible' }),
      ...(row && !ends && { marginBottom: `${post.margin + row}px` }),
    })
    hold(root, { ...(isStatic && { position: 'relative' }), ...(row && ends && { paddingBottom: `${basePad + row}px` }) })
  }

  function recut() {
    width = el.offsetWidth
    if (!width) return   // hidden: one of the observers calls back
    draw(null)
    ends = endsParent(el)
    const m = measure(el, { chars: maxChars != null }), k = scaleOf(el)
    const at = { x: el.offsetLeft, y: el.offsetTop }, col = m.contentRight - m.contentLeft
    const size = sizeOf(trigger, k, m.lh)
    post.fonts ??= loadedFonts()
    const decide = () => plan(m, { lines, maxChars, grace, placement, trigger: size })
    let p = decide()
    post.nat = size.width
    post.wrapped = p != null && size.width > col + 0.5
    if (post.wrapped) {
      draw(p, at, col)
      size.height = sizeOf(trigger, k, m.lh).height
      p = decide()
    }
    post.shown = p != null
    draw(p, at, post.wrapped ? col : 0)
  }

  const check = () => { if (!released && (el.offsetWidth !== width || (width && ends && !endsParent(el)))) recut() }
  const resized = new ResizeObserver(check)
  const onFonts = () => document.fonts.ready.then(() => {
    const now = loadedFonts()
    if (released || !width || sameFonts(now, post.fonts)) return
    post.fonts = now
    recut()
  })
  // the parser hasn't reached what follows the post in its parent yet. And a part that React streamed in waits in a
  // hidden element, then is moved out: the ResizeObserver would be in time for the paint, but Chrome counts the cut it
  // makes as a layout shift. This one runs before the layout
  const moved = new MutationObserver(check), waitingRoom = el.closest('[hidden]')
  function release() {
    released = true
    resized.disconnect()
    moved.disconnect()
    document.fonts?.removeEventListener('loadingdone', onFonts)
    for (const a of held.values()) a.cancel()
    posts.delete(el)
    roots.delete(root)
  }

  posts.set(el, post)
  trigger?.addEventListener('click', () => { post.clicked = true }, { once: true })
  recut()
  resized.observe(el)
  moved.observe(root, { childList: true })
  if (document.fonts) { document.fonts.addEventListener('loadingdone', onFonts); onFonts() }
  if (waitingRoom) moved.observe(waitingRoom, { childList: true, attributes: true })
}

globalThis.__useMore ??= { cut, posts, roots }
