#!/usr/bin/env node
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { LINE_BREAKS, SHOWN } from '../app/line-breaks.mjs'
import { SCREEN_READER, SHOWN as READ_LINES } from '../app/screen-reader.mjs'

const SKILL = fileURLToPath(new URL('..', import.meta.url))
const REPO = resolve(SKILL, '../../..')
const WIDE = { width: 800, height: 900 }
const NARROW = { width: 440, height: 900 }
const LINE = 24
const SITE = 'https://verify.test/'
const FIRST_PAINT = [
  { name: 'Forced below', button: 'button below' },
  { name: 'Auto placement', button: 'button inline' },
  { name: 'Short', button: 'too short to cut' },
  { name: 'Max chars', button: 'cut by maxChars' },
]

function launch() {
  const run = mkdtempSync(join(tmpdir(), 'verify-use-more-'))
  const app = join(run, 'app')
  console.error(`run directory: ${run}`)
  const sh = (cmd, args, cwd = app) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
  cpSync(join(SKILL, 'app'), app, { recursive: true })
  const [{ filename }] = JSON.parse(sh('npm', ['pack', '--json', '--pack-destination', run], REPO))
  sh('npm', ['install', '--no-audit', '--no-fund', join(run, filename)])
  const build = (entry, ...flags) => sh(join(app, 'node_modules/.bin/esbuild'), [entry, '--bundle', '--jsx=automatic', '--log-level=warning', ...flags])
  build('client.jsx', '--outfile=client.js')
  build('server.jsx', '--platform=node', '--outfile=server.cjs')
  writeFileSync(join(app, 'index.html'), sh(process.execPath, ['server.cjs']))
  console.log(run)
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
    await fn(page, browser.version(), opened)
    assert.deepEqual(errors, [], 'the page logged errors or warnings')
  } finally {
    await browser.close()
  }
}

// the server's HTML painted, with the app's bundle still on its way: hydrate() lets it arrive
const heldBundle = run => async page => {
  const bundle = Promise.withResolvers()
  await page.route(`${SITE}**`, async route => {
    const file = new URL(route.request().url()).pathname.slice(1) || 'index.html'
    if (file === 'client.js') await bundle.promise
    await route.fulfill({ path: join(run, 'app', file) })
  })
  await page.goto(SITE, { waitUntil: 'commit' })
  await page.locator('script[src="client.js"]').waitFor({ state: 'attached' })
  await painted(page)
  return {
    async hydrate() {
      bundle.resolve()
      await page.waitForLoadState('load')
      await post(page, 'Quick start').article.locator('[aria-hidden=true]').waitFor()
      await painted(page)
    },
  }
}
const painted = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))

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

const slug = name => name.toLowerCase().replaceAll(' ', '-')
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

const FEATURES = {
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
    await withPage(run, { open: heldBundle(run) }, async (page, _, { hydrate }) => {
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
}

async function drive(run, only) {
  assert.ok(!only || Object.hasOwn(FEATURES, only), `unknown feature ${only}: use ${Object.keys(FEATURES).join(', ')}`)
  await doctor(run)
  for (const name of only ? [only] : Object.keys(FEATURES)) {
    const dir = join(run, 'evidence', name)
    rmSync(dir, { recursive: true, force: true })
    mkdirSync(dir, { recursive: true })
    const shot = async (page, article, label) => {
      await article.screenshot({ path: join(dir, `${label}.png`) })
      writeFileSync(join(dir, `${label}.aria.txt`), `${await article.ariaSnapshot()}\n`)
    }
    try {
      await FEATURES[name](run, shot)
      console.log(`PASS ${name}  ${dir}`)
    } catch (e) {
      process.exitCode = 1
      console.log(`FAIL ${name}  ${e.message}`)
    }
  }
}

function cleanup(run) {
  rmSync(join(run, 'app'), { recursive: true, force: true })
  for (const f of readdirSync(run)) if (f.endsWith('.tgz')) rmSync(join(run, f))
  console.log(`evidence kept: ${join(run, 'evidence')}`)
}

const [command, dir, feature] = process.argv.slice(2)
const commands = { launch, doctor, drive, cleanup }
if (!Object.hasOwn(commands, command) || (command !== 'launch' && !dir?.includes('verify-use-more-'))) {
  console.error('usage: verify.mjs launch | doctor <run> | drive <run> [feature] | cleanup <run>')
  process.exit(2)
}
await commands[command](dir && resolve(dir), feature)
