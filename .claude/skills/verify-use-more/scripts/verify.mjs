#!/usr/bin/env node
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { LINE_BREAKS, SHOWN } from '../app/line-breaks.mjs'
import { NONCE } from '../app/nonce.mjs'
import { SCREEN_READER, SHOWN as READ_LINES } from '../app/screen-reader.mjs'

const SKILL = fileURLToPath(new URL('..', import.meta.url))
const REPO = resolve(SKILL, '../../..')
const WIDE = { width: 800, height: 900 }
const NARROW = { width: 440, height: 900 }
const TALL = { width: 800, height: 4000 }
const LINE = 24
const SITE = 'https://verify.test/'
const POLICY = `script-src 'nonce-${NONCE}'; object-src 'none'; base-uri 'none'`
const FIRST_PAINT = [
  { name: 'Forced below', button: 'button below' },
  { name: 'Auto placement', button: 'button inline' },
  { name: 'Short', button: 'too short to cut' },
  { name: 'Max chars', button: 'cut by maxChars' },
]

export function launch() {
  const run = mkdtempSync(join(tmpdir(), 'verify-use-more-'))
  const app = join(run, 'app')
  console.error(`run directory: ${run}`)
  const sh = (cmd, args, cwd = app) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
  cpSync(join(SKILL, 'app'), app, { recursive: true })
  const [{ filename }] = JSON.parse(sh('npm', ['pack', '--json', '--pack-destination', run], REPO))
  sh('npm', ['ci', '--no-audit', '--no-fund'])
  sh('npm', ['install', '--no-save', '--no-audit', '--no-fund', join(run, filename)])
  const build = (entry, ...flags) => sh(join(app, 'node_modules/.bin/esbuild'), [entry, '--bundle', '--jsx=automatic', '--log-level=warning', ...flags])
  build('client.jsx', '--outfile=client.js')
  build('server.jsx', '--platform=node', '--outfile=server.cjs')
  sh(process.execPath, ['server.cjs'])
  for (const [file, weight] of [['late.woff2', 400], ['later.woff2', 900]]) {
    cpSync(join(app, `node_modules/@fontsource/inter/files/inter-latin-${weight}-normal.woff2`), join(app, file))
  }
  console.log(run)
  return run
}

async function withPage(run, { open = page => page.goto(pathToFileURL(join(run, 'app/index.html')).href), ...options }, fn) {
  const { chromium } = createRequire(join(run, 'app/'))('playwright-core')
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await (await browser.newContext({ viewport: WIDE, ...options })).newPage()
    page.setDefaultTimeout(5000)
    const errors = []
    page.on('pageerror', e => errors.push(String(e)))
    page.on('console', m => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()) })
    const opened = await open(page)
    await fn(page, browser.version(), opened, errors)
    assert.deepEqual(errors, [], 'the page logged errors or warnings')
  } finally {
    await browser.close()
  }
}

// a page of the app over https, with the files in `hold` still on their way: the server's HTML has painted, and
// hydrate() lets the app's bundle arrive
const serve = (run, { file = 'index.html', hold = ['client.js'], headers = {} } = {}) => async page => {
  const held = Object.fromEntries(hold.map(f => [f, Promise.withResolvers()]))
  await page.route(`${SITE}**`, async route => {
    const name = new URL(route.request().url()).pathname.slice(1)
    await held[name]?.promise
    if (!existsSync(join(run, 'app', name))) return route.fulfill({ status: 204 })
    await route.fulfill({ path: join(run, 'app', name), headers: name === file ? { 'content-type': 'text/html', ...headers } : undefined })
  })
  await page.goto(SITE + file, { waitUntil: 'commit' })
  await page.locator('script[src="client.js"]').waitFor({ state: 'attached' })
  await painted(page)
  return {
    release: name => held[name].resolve(),
    async hydrate() {
      held['client.js'].resolve()
      await page.getByRole('article', { name: file === 'edges.html' ? 'Footer after' : 'Forced below', exact: true }).locator('p[aria-hidden=true]').waitFor()
      await painted(page)
    },
  }
}
const painted = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

// what the window shows. Not page.screenshot(), which waits for late fonts, and not the full page, which takes a
// resize to 1 by 1 and back that Chrome counts as a layout shift
const photograph = async (page, path) => {
  const { data } = await (await page.context().newCDPSession(page)).send('Page.captureScreenshot')
  writeFileSync(path, data, 'base64')
}

// this post's app picks its label from more.endsSentence, which only React can do: its button may change width
const RELABELLED = 'CJK sentence, limit at a line end'

const boxes = page => page.evaluate(relabelled => [...document.querySelectorAll('h1, h2, p, button, article, footer')].map(e => {
  const { x, y, width, height } = e.getBoundingClientRect()
  const exempt = e.tagName === 'BUTTON' && e.closest('article')?.getAttribute('aria-label') === relabelled
  return { name: `${e.closest('[aria-label]')?.getAttribute('aria-label') ?? ''} ${e.tagName}`, x, y: y + scrollY, width: exempt ? null : width, height, shown: getComputedStyle(e).visibility === 'visible' }
}), RELABELLED)
// where everything a reader sees is, to compare two moments of one page
const geometryOf = boxes => boxes.filter(b => b.shown).map(b => `${b.name} at ${b.x},${b.y}, ${b.width === null ? b.height : `${b.width} by ${b.height}`}`)
const geometry = async page => geometryOf(await boxes(page))
const assertSameGeometry = (actual, expected, message) => {
  assert.ok(expected.length > 10, 'the page is empty')
  assert.deepEqual(actual.filter((g, i) => g !== expected[i]), [], message)
  assert.equal(actual.length, expected.length, message)
}

async function doctor(run) {
  const installed = join(run, 'app/node_modules/use-more')
  assert.ok(existsSync(join(run, 'app/index.html')), `no built page in ${run}: run launch`)
  const files = dir => readdirSync(join(dir, 'src')).sort()
  assert.deepEqual(files(installed), files(REPO), 'stale build: run launch again')
  for (const f of ['package.json', ...files(REPO).map(f => `src/${f}`)]) {
    assert.equal(readFileSync(join(installed, f), 'utf8'), readFileSync(join(REPO, f), 'utf8'), `stale build, ${f} differs: run launch again`)
  }
  await withPage(run, {}, async (page, version) => {
    await post(page, 'Quick start').more.waitFor()
    console.log(`ok: Chrome ${version}, installed package matches ${REPO}, page hydrated`)
  })
}

const post = (page, name) => {
  const article = page.getByRole('article', { name, exact: true })
  return {
    article,
    text: article.locator('p'),
    more: article.getByRole('button', { name: 'Show more' }),
    less: article.getByRole('button', { name: 'Show less' }),
  }
}

const look = text => text.evaluate(p => {
  const edge = p.getBoundingClientRect().bottom
  const words = [], range = document.createRange(), node = p.firstChild
  for (const m of node.data.matchAll(/\S+/g)) {
    range.setStart(node, m.index)
    range.setEnd(node, m.index + m[0].length)
    const r = range.getBoundingClientRect()
    words.push({ word: m[0], end: m.index + m[0].length, x: r.left + scrollX, y: r.top + scrollY, right: r.right + scrollX, bottom: r.bottom + scrollY, seen: (r.top + r.bottom) / 2 < edge })
  }
  const seen = words.filter(w => w.seen)
  return { seen, total: words.length, lines: new Set(seen.map(w => w.y)).size, last: seen.at(-1), next: words.find(w => !w.seen) }
})

const linesOf = text => text.evaluate(p => {
  const edge = p.getBoundingClientRect().bottom
  const lines = [], range = document.createRange(), node = p.firstChild
  for (const { segment, index } of new Intl.Segmenter().segment(node.data)) {
    range.setStart(node, index)
    range.setEnd(node, index + segment.length)
    // after a soft-hyphen break, Chrome also returns the hyphen's rect on the line above: the character's own is last
    const r = [...range.getClientRects()].findLast(r => r.width > 0), y = r && (r.top + r.bottom) / 2, last = lines.at(-1)
    if (r && (!last || y - last.y > r.height / 2)) lines.push({ y, text: segment, seen: y < edge })
    else last.text += segment
  }
  return lines.map(({ text, seen }) => ({ text, seen }))
})

// hit testing skips what overflow or clip-path hides, so this finds the words on screen even outside the text's box
const readable = async text => {
  await text.scrollIntoViewIfNeeded()
  return text.evaluate(p => {
    const range = document.createRange(), node = p.firstChild
    return [...node.data.matchAll(/\S+/g)].filter(m => {
      range.setStart(node, m.index)
      range.setEnd(node, m.index + m[0].length)
      const r = range.getBoundingClientRect()
      return p.contains(document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2))
    }).map(m => m[0]).join(' ')
  })
}

const slug = name => name.toLowerCase().replace(/[ ,.]+/g, '-')
const hydrateOpened = async (page, hydrate, more) => {
  await hydrate()
  await more.waitFor({ state: 'hidden' })
  await settled(page)
}
const settled = page => page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running'))
const assertUnmoved = (before, after) => {
  const moved = before.seen.filter((w, i) => w.x !== after.seen[i].x || w.y !== after.seen[i].y)
  assert.equal(moved.length, 0, `${moved.length} words the reader had already seen moved, first "${moved[0]?.word}"`)
}
const assertInline = (box, last) => {
  assert.ok(box.x >= last.right, 'the button overlaps the last word')
  assert.ok(Math.abs(box.y + box.height / 2 - (last.y + last.bottom) / 2) < 2, 'the button is not on the last line')
}
const assertBelow = (box, last) => assert.ok(box.y >= last.bottom, 'the button is not under the last line')

// how far a box went: the largest distance of its four edges, so one that only grows has moved too
const distance = (from, to) => {
  const edges = ({ x, y, width, height }) => [x, y, x + (width ?? 0), y + height], was = edges(from)
  return Math.max(...edges(to).map((edge, i) => Math.abs(edge - was[i])))
}

const SERVER_RENDERED = ['index.html', 'edges.html', 'streamed.html']
// each page from its first paint until React has hydrated it. judge() hydrates, then throws what is wrong or returns
// what is right. Its assertions are assert.ok: the others add a diff to the message, and this prints a line per page
const throughHydration = async (run, feature, files, judge) => {
  const wrong = []
  for (const file of files) {
    const photo = when => join(run, 'evidence', feature, `${slug(file)}-${when}.png`)
    const headers = file === 'csp.html' ? { 'content-security-policy': POLICY } : {}
    try {
      let right
      await withPage(run, { open: serve(run, { file, headers }) }, async (page, _, { hydrate }, errors) => {
        // the article, not its button, which a missing pre-paint script would never show
        if (file === 'streamed.html') await post(page, 'Forced below').article.waitFor()
        await painted(page)
        await photograph(page, photo('before'))
        right = await judge(page, async () => { await hydrate(); await photograph(page, photo('after')) }, errors)
      })
      console.log(`  ok    ${file}: ${right}`)
    } catch (e) {
      console.log(`  WRONG ${file}: ${e.message}`)
      wrong.push(`${file}: ${e.message}`)
    }
  }
  assert.ok(!wrong.length, wrong.join('\n'))
}

export const FEATURES = {
  async 'show-more'(run, shot) {
    for (const how of ['click', 'Enter', 'Space']) {
      await withPage(run, {}, async page => {
        const { article, text, more } = post(page, 'Quick start')
        await more.waitFor()
        const closed = await look(text)
        assert.equal(closed.lines, 4)
        assert.doesNotMatch(await article.ariaSnapshot(), /walked to the finish/)
        await shot(page, article, `${how}-closed`)
        if (how === 'click') await more.click()
        else {
          await page.keyboard.press('Tab')
          assert.ok(await more.evaluate(b => b === document.activeElement), 'Tab does not reach Show more')
          await page.keyboard.press(how)
        }
        await more.waitFor({ state: 'hidden' })
        await settled(page)
        const open = await look(text)
        assert.equal(open.seen.length, open.total)
        assertUnmoved(closed, open)
        assert.match(await article.ariaSnapshot(), /walked to the finish/)
        assert.ok(await text.evaluate(p => p === document.activeElement), 'focus did not move to the text')
        await shot(page, article, `${how}-open`)
      })
    }
  },

  async 'show-less'(run, shot) {
    await withPage(run, {}, async page => {
      const { article, text, more, less } = post(page, 'With less')
      await more.waitFor()
      const closed = await look(text)
      assert.equal(closed.lines, 3)
      assert.equal(await less.count(), 0, 'Show less is offered while closed')
      await more.click()
      await less.waitFor()
      await settled(page)
      const open = await look(text)
      assert.equal(open.seen.length, open.total)
      assertInline(await less.boundingBox(), open.last)
      await shot(page, article, 'open')
      await less.click()
      await more.waitFor()
      await settled(page)
      assert.deepEqual(await look(text), closed)
      assert.equal(await less.count(), 0, 'Show less is offered after closing')
      assert.ok(await more.evaluate(b => b === document.activeElement), 'focus did not return to Show more')
      await shot(page, article, 'closed-again')
    })
  },

  async placement(run, shot) {
    await withPage(run, {}, async page => {
      const auto = post(page, 'Auto placement')
      await auto.more.waitFor()
      assertInline(await auto.more.boundingBox(), (await look(auto.text)).last)
      await shot(page, auto.article, 'wide-inline')
      await page.setViewportSize(NARROW)
      await page.waitForFunction(([b, p]) => b.getBoundingClientRect().top >= p.getBoundingClientRect().bottom, [await auto.more.elementHandle(), await auto.text.elementHandle()])
      const narrow = await look(auto.text)
      assert.equal(narrow.lines, 2)
      assertBelow(await auto.more.boundingBox(), narrow.last)
      await shot(page, auto.article, 'narrow-below')
      await page.setViewportSize(WIDE)
      const forced = post(page, 'Forced below')
      assertBelow(await forced.more.boundingBox(), (await look(forced.text)).last)
      await shot(page, forced.article, 'forced-below')
    })
  },

  async limits(run, shot) {
    await withPage(run, {}, async page => {
      const max = post(page, 'Max chars')
      await max.more.waitFor()
      const capped = await look(max.text)
      assert.ok(capped.last.end <= 200, `${capped.last.end} characters shown, over the 200 limit`)
      assert.ok(capped.next.y > capped.last.y, 'the cut falls inside a line')
      await shot(page, max.article, 'max-chars')
      const first = post(page, 'Max chars first line')
      assert.equal((await look(first.text)).lines, 1)
      await shot(page, first.article, 'max-chars-first-line')
      for (const name of ['Short', 'Grace']) {
        const whole = post(page, name)
        const seen = await look(whole.text)
        assert.equal(seen.seen.length, seen.total, `${name} is cut`)
        assert.equal(await whole.more.count(), 0, `${name} offers Show more`)
        await shot(page, whole.article, name.toLowerCase())
      }
      const past = post(page, 'Past grace')
      assert.equal((await look(past.text)).lines, 3)
      assert.ok(await past.more.isVisible())
      await shot(page, past.article, 'past-grace')
    })
  },

  async 'line-breaks'(run, shot) {
    await withPage(run, {}, async page => {
      const wrong = []
      for (const { name, lines } of LINE_BREAKS) {
        for (const [limit, shown] of [['limit at a line end', SHOWN], ['limit one under', SHOWN - 1]]) {
          const { article, text, more } = post(page, `${name}, ${limit}`)
          await more.waitFor()
          const actual = await linesOf(text)
          assert.deepEqual(actual.map(l => l.text), lines, `${name} wraps differently in this browser`)
          const seen = actual.filter(l => l.seen).length
          const label = await more.textContent(), expected = lines[shown - 1].endsWith('。') ? 'Show more' : '… Show more'
          const ok = seen === shown && label === expected
          console.log(`  ${ok ? 'ok   ' : 'WRONG'} ${name}, ${limit}: expected ${shown} lines and "${expected}", got ${seen} and "${label}"`)
          if (!ok) wrong.push(`${name}, ${limit}`)
          await shot(page, article, `${name}-${limit}`.toLowerCase().replaceAll(' ', '-'))
        }
      }
      assert.deepEqual(wrong, [], 'the cut is on the wrong line')
    })
  },

  async 'screen-reader'(run, shot) {
    await withPage(run, {}, async page => {
      const wrong = []
      for (const { name, lines, read } of SCREEN_READER) {
        const { article, text, more } = post(page, name)
        await more.waitFor()
        const actual = await linesOf(text)
        assert.deepEqual(actual.map(l => l.text), lines, `${name} wraps differently in this browser`)
        assert.equal(actual.filter(l => l.seen).length, READ_LINES, `${name} shows the wrong number of lines`)
        const heard = (await article.ariaSnapshot()).match(/^ *- text: (.*)$/m)?.[1]
        const ok = heard === read
        console.log(`  ${ok ? 'ok   ' : 'WRONG'} ${name}: expected "${read}", got "${heard}"`)
        if (!ok) wrong.push(name)
        await shot(page, article, name.toLowerCase().replaceAll(' ', '-'))
      }
      assert.deepEqual(wrong, [], 'a screen reader does not read the lines that show')
    })
  },

  async 'first-paint'(run, shot) {
    let unscripted
    await withPage(run, { javaScriptEnabled: false }, async page => {
      const { article, text, more } = post(page, 'Forced below')
      assert.equal((await text.boundingBox()).height, 2 * LINE, 'the text is not held at two lines with JavaScript off')
      assert.equal(await more.count(), 0, 'Show more is offered with JavaScript off')
      unscripted = (await article.boundingBox()).height
      await shot(page, article, 'no-script')
    })
    const wrong = []
    await withPage(run, { open: serve(run) }, async (page, _, { hydrate }) => {
      const see = async name => {
        const { article, text, more } = post(page, name)
        const words = await readable(text), box = await article.boundingBox()
        const button = await more.count() ? await more.boundingBox() : null
        return { height: box.height, words, button: button && { ...button, x: button.x - box.x, y: button.y - box.y } }
      }
      const before = {}
      for (const { name } of FIRST_PAINT) {
        before[name] = await see(name)
        await shot(page, post(page, name).article, `${slug(name)}-before-hydration`)
      }
      await hydrate()
      for (const { name, button } of FIRST_PAINT) {
        const was = before[name], now = await see(name)
        const differs = ['height', 'words', 'button'].filter(k => !isDeepStrictEqual(was[k], now[k]))
        console.log(`  ${differs.length ? 'WRONG' : 'ok   '} ${name} (${button}): ${was.height}px before hydration, ${now.height}px after${differs.length ? `, differs in ${differs.join(', ')}` : ''}`)
        if (differs.length) wrong.push(name)
        await shot(page, post(page, name).article, `${slug(name)}-hydrated`)
      }
      const { article, text, more } = post(page, 'Forced below')
      assert.equal((await article.boundingBox()).height, unscripted, 'the post has another height with JavaScript off')
      await page.emulateMedia({ media: 'print' })
      const printed = await look(text)
      assert.equal(printed.seen.length, printed.total, 'print cuts the text')
      assert.equal(await more.count(), 0, 'print shows the button')
      await shot(page, article, 'print')
    })
    assert.deepEqual(wrong, [], 'posts changed when React hydrated')
  },

  async hydration(run, shot) {
    const shifts = (page, relabelled) => page.evaluate(relabelled => new Promise(done => {
      const seen = [], expected = e => e.sources.length && e.sources.every(s => s.node?.parentElement?.closest('article')?.getAttribute('aria-label') === relabelled && s.node.parentElement.closest('button'))
      new PerformanceObserver(list => seen.push(...list.getEntries().filter(e => !expected(e)).map(e => `${e.value.toFixed(3)} at ${Math.round(e.startTime)}ms: ${e.sources.map(s => `${s.node?.textContent?.slice(0, 20)} y ${s.previousRect.y} to ${s.currentRect.y}, h ${s.previousRect.height} to ${s.currentRect.height}`).join('; ')}`))).observe({ type: 'layout-shift', buffered: true })
      setTimeout(done, 100, seen)
    }), relabelled)
    assert.match(readFileSync(join(run, 'app/streamed.html'), 'utf8'), /Loading\.[^]*<div hidden/, 'streamed.html was not streamed')
    for (const [file, size, viewport = WIDE] of [['index.html'], ['index.html', undefined, TALL], ['edges.html'], ['streamed.html'], ['index.html', NARROW], ['edges.html', NARROW]]) {
      const label = `${file}${size ? ', resized before hydration' : ''}${viewport === TALL ? ', every post in the window' : ''}`
      await withPage(run, { viewport, open: serve(run, { file }) }, async (page, _, { hydrate }, errors) => {
        if (size) await page.setViewportSize(size)
        if (file === 'streamed.html') await post(page, 'Forced below').more.waitFor()
        await painted(page)
        // only the tall window shows the post whose button may change width
        const relabelled = viewport === TALL ? RELABELLED : undefined
        const moved = await shifts(page, relabelled)
        const before = await geometry(page)
        await photograph(page, join(run, 'evidence/hydration', `${slug(label)}-before.png`))
        await hydrate()
        assert.deepEqual(await page.evaluate(() => document.getAnimations().length), 0, `${label}: something animates when React hydrates`)
        assertSameGeometry(await geometry(page), before, `${label}: something moved when React hydrated`)
        await photograph(page, join(run, 'evidence/hydration', `${slug(label)}-after.png`))
        assert.deepEqual(await shifts(page, relabelled), moved, `${label}: the browser saw a layout shift when React hydrated`)
        if (!size) assert.deepEqual(moved, [], `${label}: the browser saw a layout shift before React hydrated`)
        assert.deepEqual(errors, [], `${label}: the console has warnings or errors`)
        console.log(`  ok    ${label}: ${before.length} elements in place, 0 layout shifts at hydration, 0 console warnings`)
      })
    }
    await withPage(run, { open: serve(run, { file: 'csp-no-option.html', headers: { 'content-security-policy': POLICY } }) }, async (page, _, { hydrate }, errors) => {
      await hydrate()
      assert.ok((await shifts(page)).length, 'the browser reports no shift without the script, so 0 shifts prove nothing')
      errors.splice(0)
      console.log('  ok    control: the browser sees a layout shift when the pre-paint script is blocked')
    })
    await withPage(run, { open: serve(run) }, async (page, _, { hydrate }, errors) => {
      await post(page, 'Quick start').text.evaluate(p => { p.style.maxHeight = '24px' })
      await hydrate()
      assert.match(errors.splice(0).join(), /hydrated but some attributes/, 'this React build does not warn about a mismatch, so a clean console proves nothing')
      console.log('  ok    control: React warns when a script does edit the post')
    })
    await withPage(run, { open: serve(run) }, async (page, _, { hydrate }) => {
      const { article, text, more } = post(page, 'Quick start')
      const closed = await look(text), { more: focused } = post(page, 'Forced below')
      await more.click()
      await focused.focus()
      const held = await focused.elementHandle()
      await hydrateOpened(page, hydrate, more)
      const open = await look(text)
      assert.equal(open.seen.length, open.total, 'a click before hydration does not open the post')
      assertUnmoved(closed, open)
      assert.ok(await held.evaluate(b => b === document.activeElement), 'a focused button lost its focus')
      await shot(page, article, 'clicked-before-hydration')
      console.log('  ok    a click before hydration opens the post, and a focused button keeps its focus')
    })
  },

  async 'client-render'(run, shot) {
    let hydrated
    await withPage(run, {}, async page => {
      await post(page, 'Quick start').more.waitFor()
      await painted(page)
      hydrated = await geometry(page)
    })
    await withPage(run, { open: serve(run, { file: 'client.html', hold: [] }) }, async page => {
      const { article, more } = post(page, 'Quick start')
      await more.waitFor()
      await painted(page)
      assert.equal(await page.locator('#root script').count(), 0, 'a client render has scripts in it')
      assertSameGeometry(await geometry(page), hydrated, 'a client render looks different from a hydrated page')
      await shot(page, article, 'client')
    })
  },

  async 'late-font'(run, shot) {
    const file = 'late-font.html', font = 'late.woff2'
    // measure() is the only walk over both text and elements, so this counts how often each post is measured
    const counting = open => async page => {
      await page.addInitScript(() => {
        const walk = document.createTreeWalker, counts = new Map()
        Document.prototype.createTreeWalker = function (root, what, ...rest) {
          if (what === (NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)) counts.set(root, (counts.get(root) ?? 0) + 1)
          return walk.call(this, root, what, ...rest)
        }
        // a page that always has a next frame, as one with an animation does: the ResizeObserver then sees the new width
        // before document.fonts.ready resolves
        const frame = () => requestAnimationFrame(frame)
        frame()
        // loadingdone comes just before document.fonts.ready resolves
        document.fonts.addEventListener('loadingdone', () => { window.beforeReady = measured() })
        window.measured = () => [...document.querySelectorAll('article p')].map(p => counts.get(p) ?? 0)
      })
      return open(page)
    }
    // what the ResizeObserver can see: the text's width, and once React has hydrated, the button's size too
    const sizes = (page, hydrated) => page.evaluate(hydrated => [...document.querySelectorAll('article p')].map(p => {
      const button = p.parentElement.querySelector('button')
      return [p.offsetWidth, ...hydrated ? [button.offsetWidth, button.offsetHeight] : []].join()
    }), hydrated)
    const arrive = async (page, release, font, hydrated) => {
      const before = await page.evaluate(() => measured()), was = await sizes(page, hydrated)
      release(font)
      await page.waitForFunction(() => document.fonts.status === 'loaded' && [...document.fonts].every(f => f.status === 'loaded'))
      await page.waitForTimeout(300)
      const { ready, after } = await page.evaluate(() => ({ ready: beforeReady, after: measured() })), now = await sizes(page, hydrated)
      return after.map((n, i) => ({ beforeReady: ready[i] - before[i], onReady: n - ready[i], resized: now[i] !== was[i] }))
    }
    let expected
    await withPage(run, { open: serve(run, { file, hold: [] }) }, async page => {
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(300)
      expected = await geometry(page)
    })
    for (const when of ['before', 'after']) {
      await withPage(run, { open: counting(serve(run, { file, hold: ['client.js', font] })) }, async (page, _, { release, hydrate }) => {
        const { article } = post(page, 'Quick start')
        if (when === 'after') { await hydrate(); await page.waitForTimeout(300) }
        assert.equal(await page.evaluate(() => document.fonts.status), 'loading', 'the font is not late')
        assert.notDeepEqual(await geometry(page), expected, 'the font changes nothing, so this proves nothing')
        await photograph(page, join(run, 'evidence/late-font', `${when}-hydration-fallback-font.png`))
        const checks = await arrive(page, release, font, when === 'after')
        assertSameGeometry(await geometry(page), expected, `the cut is wrong for a font that arrives ${when} hydration`)
        const resized = checks.filter(c => c.resized), same = checks.filter(c => !c.resized), times = (list, key) => list.map(c => c[key]).join()
        assert.ok(resized.length, 'the font has to resize some posts')
        assert.ok(when === 'after' || same.length, 'the font has to leave the size of some posts alone')
        assert.ok(checks.every(c => c.onReady === 1), `posts were measured ${times(checks, 'onReady')} times on document.fonts.ready`)
        assert.ok(same.every(c => c.beforeReady === 0), `posts of the same size were measured ${times(same, 'beforeReady')} times before document.fonts.ready too`)
        assert.ok(resized.every(c => c.beforeReady <= 1), `posts that the font resized were measured ${times(resized, 'beforeReady')} times before document.fonts.ready`)
        await shot(page, article, `${when}-hydration-web-font`)
        console.log(`  ok    font arrives ${when} hydration: ${checks.length} posts, each measured exactly once on document.fonts.ready, ${resized.length} of them resized by the font`)
        if (when === 'before') {
          await hydrate()
          assertSameGeometry(await geometry(page), expected, 'something moved when React hydrated')
        }
      })
    }
  },

  async 'two-fonts'(run, shot) {
    const file = 'two-fonts.html', late = 'late.woff2', later = 'later.woff2'
    const loaded = async (page, family) => {
      await page.waitForFunction(name => [...document.fonts].some(f => f.family === name && f.status === 'loaded'), family)
      await page.waitForTimeout(300)
    }
    let expected
    await withPage(run, { viewport: NARROW, open: serve(run, { file, hold: [] }) }, async page => {
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(300)
      expected = await geometry(page)
    })
    for (const when of ['before', 'after']) {
      await withPage(run, { open: serve(run, { file, hold: ['client.js', late, later] }) }, async (page, _, { release, hydrate }) => {
        const { article } = post(page, 'Max chars')
        if (when === 'after') await hydrate()
        release(late)
        await loaded(page, 'Late')
        await page.setViewportSize(NARROW)
        await painted(page)
        assert.notDeepEqual(await geometry(page), expected, 'the second font changes nothing, so this proves nothing')
        release(later)
        await loaded(page, 'Later')
        await shot(page, article, `${when}-hydration`)
        assertSameGeometry(await geometry(page), expected, `the cut is wrong for a second font that arrives ${when} hydration`)
        console.log(`  ok    a second font arrives ${when} hydration: every post is cut for it`)
      })
    }
  },

  async 'strict-csp'(run, shot) {
    const watching = open => async page => {
      await page.addInitScript(() => {
        window.violations = []
        document.addEventListener('securitypolicyviolation', e => violations.push(`${e.effectiveDirective} ${e.blockedURI}`))
      })
      return open(page)
    }
    const policy = { 'content-security-policy': POLICY }
    await withPage(run, { open: watching(serve(run, { file: 'csp.html', headers: policy })) }, async (page, _, { hydrate }, errors) => {
      const { article, text, more } = post(page, 'Quick start')
      assert.equal((await look(text)).lines, 4)
      assert.ok(await more.isVisible(), 'Show more is not in the first paint')
      const before = await geometry(page)
      await shot(page, article, 'before-hydration')
      await hydrate()
      assertSameGeometry(await geometry(page), before, 'something moved when React hydrated')
      await more.click()
      await more.waitFor({ state: 'hidden' })
      await settled(page)
      const open = await look(text)
      assert.equal(open.seen.length, open.total)
      assert.deepEqual(await page.evaluate(() => violations), [], 'the policy was violated')
      assert.deepEqual(errors, [], 'the console has warnings or errors')
      await shot(page, article, 'open')
      console.log('  ok    with the nonce option: cut before hydration, 0 violations, 0 console warnings')
    })
    await withPage(run, { open: watching(serve(run, { file: 'csp-no-option.html', headers: policy })) }, async (page, _, { hydrate }, errors) => {
      const blocked = (await page.evaluate(() => violations)).filter(v => v === 'script-src-elem inline')
      assert.ok(blocked.length > 1, 'the policy lets scripts without a nonce run, so this proves nothing')
      assert.equal(await post(page, 'Quick start').more.count(), 0, 'Show more is in the first paint with its script blocked')
      await hydrate()
      assert.ok(await post(page, 'Quick start').more.isVisible(), 'a blocked script breaks the post')
      errors.splice(0)
      console.log(`  ok    control, without the option: ${blocked.length} scripts blocked, and the post still works once React hydrates`)
    })
  },

  async 'first-paint-movement'(run) {
    await throughHydration(run, 'first-paint-movement', SERVER_RENDERED, async (page, hydrate) => {
      const before = await boxes(page), expected = geometryOf(before)
      assert.ok(expected.length > 10, 'the page is empty')
      await hydrate()
      const after = await boxes(page)
      const moved = before.flatMap((b, i) => b.shown && after[i]?.shown ? distance(b, after[i]) : []).filter(Boolean)
      const blinked = before.filter((b, i) => b.shown !== after[i]?.shown)
      assert.ok(isDeepStrictEqual(geometryOf(after), expected), `${moved.length} elements moved, by up to ${Math.max(0, ...moved)}px, and ${blinked.length} appeared or vanished`)
      return `${expected.length} elements in place`
    })
  },

  async cls(run) {
    await throughHydration(run, 'cls', SERVER_RENDERED, async (page, hydrate) => {
      await hydrate()
      const score = await page.evaluate(() => new Promise(done => {
        let sum = 0
        new PerformanceObserver(list => { for (const e of list.getEntries()) if (!e.hadRecentInput) sum += e.value }).observe({ type: 'layout-shift', buffered: true })
        setTimeout(() => done(sum), 100)
      }))
      assert.ok(score === 0, `the layout-shift score is ${score}`)
      return `the layout-shift score is ${score}`
    })
  },

  async 'hydration-warnings'(run) {
    await throughHydration(run, 'hydration-warnings', [...SERVER_RENDERED, 'csp.html', 'late-font.html', 'two-fonts.html'], async (page, hydrate, errors) => {
      await hydrate()
      assert.ok(!errors.length, errors.join('\n'))
      return '0 console warnings or errors'
    })
  },
}

// one feature's check, with a fresh directory for its evidence
export async function check(run, name) {
  const dir = join(run, 'evidence', name)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  await FEATURES[name](run, async (page, article, label) => {
    await article.screenshot({ path: join(dir, `${label}.png`) })
    writeFileSync(join(dir, `${label}.aria.txt`), `${await article.ariaSnapshot()}\n`)
  })
  return dir
}

async function drive(run, only) {
  assert.ok(!only || Object.hasOwn(FEATURES, only), `unknown feature ${only}: use ${Object.keys(FEATURES).join(', ')}`)
  await doctor(run)
  for (const name of only ? [only] : Object.keys(FEATURES)) {
    try {
      console.log(`PASS ${name}  ${await check(run, name)}`)
    } catch (e) {
      process.exitCode = 1
      console.log(`FAIL ${name}  ${e.message}`)
    }
  }
}

export function cleanup(run) {
  rmSync(join(run, 'app'), { recursive: true, force: true })
  for (const f of readdirSync(run)) if (f.endsWith('.tgz')) rmSync(join(run, f))
  console.log(`evidence kept: ${join(run, 'evidence')}`)
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, dir, feature] = process.argv.slice(2)
  const commands = { launch, doctor, drive, cleanup }
  if (!Object.hasOwn(commands, command) || (command !== 'launch' && !dir?.includes('verify-use-more-'))) {
    console.error('usage: verify.mjs launch | doctor <run> | drive <run> [feature] | cleanup <run>')
    process.exit(2)
  }
  await commands[command](dir && resolve(dir), feature)
}
