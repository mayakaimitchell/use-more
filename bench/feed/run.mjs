#!/usr/bin/env node
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { cpus, loadavg, release, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { gzipSync } from 'node:zlib'
import { CATEGORIES, KIND_NAMES, analyse } from './trace.mjs'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const REPO = resolve(HERE, '../..')
const { values: args } = parseArgs({ options: {
  loads: { type: 'string', default: '11' },
  sizes: { type: 'string', default: '50,200,1000' },
  out: { type: 'string' },
  traces: { type: 'string', default: '5' },
  network: { type: 'string', default: '10mbps' },
  probes: { type: 'boolean', default: false },
} })
const LOADS = Number(args.loads), SIZES = args.sizes.split(',').map(Number)
const CLICKS = 10, WHEEL_TICKS = 3, WHEEL_PX = 120, QUIET_MS = 500, LIBRARY_BATCH = 10, TRACES = Number(args.traces), VIEWPORT = { width: 1280, height: 900 }
const NETWORKS = { local: null, '10mbps': { offline: false, latency: 40, downloadThroughput: 10e6 / 8, uploadThroughput: 10e6 / 8 } }
assert.ok(args.network in NETWORKS, `--network is one of ${Object.keys(NETWORKS)}`)
const NETWORK = NETWORKS[args.network]
const OUT = resolve(args.out ?? mkdtempSync(join(tmpdir(), 'feed-benchmark-')))
mkdirSync(OUT, { recursive: true })

const replaceOnce = (html, from, to) => {
  assert.equal(html.split(from).length, 2, `expected "${from}" once in the page`)
  return html.replace(from, () => to)
}
const SIDES = { without: { prepaint: false }, with: { prepaint: true } }
const lazyPosts = html => replaceOnce(html, '</head>', '<style>.post { content-visibility: auto; contain-intrinsic-size: auto 260px }</style></head>')
const PROBES = {
  'without, content-visibility': { prepaint: false, edit: lazyPosts },
  'with, content-visibility': { prepaint: true, edit: lazyPosts },
  'with, batches of 50': { prepaint: true, batch: 50, edit: html => replaceOnce(html, `=${LIBRARY_BATCH},`, '=50,') },
}
const variants = { ...SIDES, ...(args.probes && PROBES) }

function build() {
  const dir = mkdtempSync(join(tmpdir(), 'feed-benchmark-app-'))
  const sh = (cmd, argv, cwd = dir) => execFileSync(cmd, argv, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
  cpSync(HERE, dir, { recursive: true })
  cpSync(join(REPO, '.claude/skills/verify-use-more/app/package.json'), join(dir, 'package.json'))
  const [{ filename }] = JSON.parse(sh('npm', ['pack', '--json', '--pack-destination', dir], REPO))
  sh('npm', ['install', '--no-audit', '--no-fund', join(dir, filename)])
  const bundle = (entry, ...flags) => sh(join(dir, 'node_modules/.bin/esbuild'), [entry, '--bundle', '--minify', '--jsx=automatic', '--define:process.env.NODE_ENV="production"', '--log-level=warning', ...flags])
  bundle('client.jsx', '--outfile=client.js')
  bundle('server.jsx', '--platform=node', '--format=cjs', '--outfile=server.cjs')
  return dir
}

function observe() {
  const seen = window.__bench = { longTasks: [], events: [], shifts: 0, cutAtInteractive: 0, gaps: [] }
  new PerformanceObserver(list => { for (const e of list.getEntries()) seen.longTasks.push([e.startTime, e.duration]) }).observe({ type: 'longtask', buffered: true })
  new PerformanceObserver(list => { for (const e of list.getEntries()) if (e.interactionId) seen.events.push({ id: e.interactionId, name: e.name, duration: e.duration, delay: e.processingStart - e.startTime, processing: e.processingEnd - e.processingStart }) }).observe({ type: 'event', durationThreshold: 16, buffered: true })
  new PerformanceObserver(list => { for (const e of list.getEntries()) if (!e.hadRecentInput) seen.shifts += e.value }).observe({ type: 'layout-shift', buffered: true })
  document.addEventListener('readystatechange', () => {
    if (document.readyState === 'interactive') seen.cutAtInteractive = [...(window.__useMore?.posts.values() ?? [])].filter(post => post.held.size).length
  })
}

const visibleTrigger = () => {
  for (const b of document.querySelectorAll('[data-more-trigger]')) {
    const r = b.getBoundingClientRect()
    if (r.top > 100 && r.bottom < innerHeight - 100 && getComputedStyle(b).visibility === 'visible' && !b.inert) return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  }
  return null
}
const nextFrame = () => new Promise(done => requestAnimationFrame(() => setTimeout(done)))

async function throttle(page, network) {
  if (network) await (await page.context().newCDPSession(page)).send('Network.emulateNetworkConditions', network)
}
const hydrated = page => page.waitForFunction(() => performance.getEntriesByName('hydrated').length, null, { polling: 100, timeout: 60000 })

async function load(browser, url, { count, prepaint, batch = LIBRARY_BATCH }) {
  const context = await browser.newContext({ viewport: VIEWPORT })
  try {
    const page = await context.newPage(), errors = [], finished = []
    page.on('requestfinished', r => finished.push(r.url()))
    page.on('pageerror', e => errors.push(String(e)))
    page.on('console', m => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()) })
    page.on('response', r => { if (r.status() !== 200) errors.push(`${r.status()} ${r.url()}`) })
    page.on('requestfailed', r => errors.push(`failed ${r.url()}`))
    await throttle(page, NETWORK)
    await page.addInitScript(observe)
    await page.goto(url, { waitUntil: 'load' })
    await hydrated(page).catch(cause => { throw new Error(`${url} did not hydrate. Errors: ${JSON.stringify(errors)}. Finished requests: ${JSON.stringify(finished)}`, { cause }) })
    await page.waitForTimeout(QUIET_MS)
    const loaded = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0], paint = Object.fromEntries(performance.getEntriesByType('paint').map(e => [e.name, e.startTime]))
      const blocking = from => window.__bench.longTasks.reduce((sum, [start, duration]) => sum + Math.max(0, start + duration - Math.max(start, from) - 50), 0)
      return {
        firstPaint: paint['first-paint'], parse: nav.domInteractive - nav.responseStart, tbt: blocking(paint['first-contentful-paint']), blockingFromStart: blocking(0),
        hydrated: performance.getEntriesByName('hydrated')[0].startTime, cls: window.__bench.shifts, cutAtInteractive: window.__bench.cutAtInteractive,
        posts: document.querySelectorAll('article').length, ready: document.querySelectorAll('[data-more-ready]').length,
        triggers: [...document.querySelectorAll('[data-more-trigger]')].filter(b => getComputedStyle(b).visibility === 'visible').length,
        height: document.documentElement.scrollHeight,
      }
    })
    assert.equal(loaded.posts, count)
    assert.equal(loaded.ready, count, 'not every post hydrated')
    const mayAwaitFrame = batch - 1
    assert.ok(prepaint ? loaded.cutAtInteractive >= count - mayAwaitFrame : loaded.cutAtInteractive === 0, `${loaded.cutAtInteractive} posts cut before hydration`)

    await page.mouse.move(640, 450)
    await page.evaluate(() => {
      let last = performance.now()
      const tick = now => { window.__bench.gaps.push(now - last); last = now; requestAnimationFrame(tick) }
      requestAnimationFrame(now => { last = now; requestAnimationFrame(tick) })
    })
    let clicks = 0
    for (let tries = 0; clicks < CLICKS && tries < CLICKS * 5; tries++) {
      for (let i = 0; i < WHEEL_TICKS; i++) {
        await page.mouse.wheel(0, WHEEL_PX)
        await page.evaluate(nextFrame)
      }
      const at = await page.evaluate(visibleTrigger)
      if (!at) continue
      await page.mouse.click(at.x, at.y)
      clicks++
    }
    await page.waitForTimeout(300)
    const scrolled = await page.evaluate(() => ({
      events: window.__bench.events, interactions: performance.interactionCount, gap: Math.max(...window.__bench.gaps), scrollY,
      opened: document.querySelectorAll('[data-more-trigger][aria-expanded=true]').length,
    }))
    assert.equal(scrolled.opened, CLICKS, 'a click did not open its post')
    assert.ok(scrolled.scrollY > 1000, 'the page did not scroll')
    assert.deepEqual(errors, [])
    const byId = new Map()
    for (const e of scrolled.events) byId.set(e.id, Math.max(byId.get(e.id) ?? 0, e.duration))
    const latencies = [...byId.values()]
    return { ...loaded, ...scrolled, recorded: latencies.length, click: median(latencies), worstClick: Math.max(...latencies) }
  } finally {
    await context.close()
  }
}

async function profile(browser, url, network) {
  const context = await browser.newContext({ viewport: VIEWPORT })
  try {
    const page = await context.newPage()
    await throttle(page, network)
    await browser.startTracing(page, { categories: CATEGORIES })
    await page.goto(url, { waitUntil: 'load' })
    await hydrated(page)
    await page.waitForTimeout(QUIET_MS)
    const trace = await browser.stopTracing()
    return { trace, summary: analyse(trace) }
  } finally {
    await context.close()
  }
}

const median = list => { const s = [...list].sort((a, b) => a - b), mid = s.length >> 1; return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2 }
const show = (list, digits = 0) => `${median(list).toFixed(digits)} (${Math.min(...list).toFixed(digits)} to ${Math.max(...list).toFixed(digits)})`
const twoSidedNormalTail = z => {
  const t = 1 / (1 + 0.3275911 * z / Math.SQRT2)
  return Math.min(1, t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-z * z / 2))
}
function mannWhitneyP(a, b) {
  const all = [...a, ...b].sort((x, y) => x - y), n = all.length
  const rank = v => (all.indexOf(v) + all.lastIndexOf(v)) / 2 + 1
  const u = a.reduce((sum, v) => sum + rank(v), 0) - a.length * (a.length + 1) / 2
  const ties = [...new Set(all)].reduce((sum, v) => { const t = all.lastIndexOf(v) - all.indexOf(v) + 1; return sum + t ** 3 - t }, 0)
  const sd = Math.sqrt(a.length * b.length / 12 * (n + 1 - ties / (n * (n - 1))))
  return sd ? twoSidedNormalTail(Math.abs(u - a.length * b.length / 2) / sd) : 1
}
const METRICS = [['firstPaint', 'First paint'], ['parse', 'Parse time'], ['tbt', 'Total blocking time'], ['click', 'Click while scrolling, typical'], ['worstClick', 'Click while scrolling, worst']]
const EXTRA = [['blockingFromStart', 'Blocking time from navigation start'], ['hydrated', 'Hydrated'], ['gap', 'Longest frame while scrolling']]

const dir = build()
const { render } = createRequire(join(dir, 'x.js'))('./server.cjs')
const pages = new Map()
const withoutScripts = (html, count) => {
  const scripts = html.match(/<script>.*?<\/script>/gs)
  assert.equal(scripts.length, count + 1, 'one MoreScript and one script per post')
  return scripts.reduce((rest, script) => rest.replace(script, () => ''), html)
}
for (const count of SIZES) assert.equal(withoutScripts(render({ count, prepaint: true }), count), render({ count, prepaint: false }), 'the pages differ by more than the scripts')
for (const count of SIZES) for (const [name, { prepaint, batch, edit = html => html }] of Object.entries(variants)) {
  const html = edit(render({ count, prepaint }))
  pages.set(`/${count}/${encodeURIComponent(name)}`, { count, name, prepaint, batch, bytes: html.length, html, body: gzipSync(html), samples: [], traces: [] })
  writeFileSync(join(OUT, `page-${count}-${name.replace(/\W+/g, '-')}.html`), html)
}
const asset = (file, type) => ({ type, body: gzipSync(readFileSync(join(dir, file))) })
const assets = { '/client.js': asset('client.js', 'text/javascript'), '/client.css': asset('client.css', 'text/css') }
const server = createServer((request, response) => {
  const found = assets[request.url] ?? pages.get(request.url)
  if (!found) return response.writeHead(request.url === '/favicon.ico' ? 200 : 404).end()
  response.writeHead(200, { 'content-type': found.type ?? 'text/html; charset=utf-8', 'content-encoding': 'gzip', 'cache-control': 'no-store' }).end(found.body)
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const origin = `http://127.0.0.1:${server.address().port}`

const { chromium } = createRequire(join(dir, 'x.js'))('playwright-core')
const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-smooth-scrolling'] })
const loadBefore = loadavg()
try {
  for (const [path, p] of pages) if (p.count === SIZES[0]) await load(browser, origin + path, p)
  for (let round = 0; round < LOADS; round++) {
    for (const count of SIZES) {
      const group = [...pages].filter(([, p]) => p.count === count)
      if (round % 2) group.reverse()
      for (const [path, p] of group) p.samples.push(await load(browser, origin + path, p))
    }
    console.error(`round ${round + 1} of ${LOADS}, load average ${loadavg()[0].toFixed(2)}`)
  }
  for (const count of SIZES) {
    const group = [...pages.values()].filter(p => p.count === count && p.name in SIDES)
    for (const key of ['height', 'triggers']) assert.equal(new Set(group.flatMap(p => p.samples.map(s => s[key]))).size, 1, `${count} posts: the pages end up different (${key})`)
  }
  for (let i = 0; i < TRACES; i++) {
    for (const [path, p] of i % 2 ? [...pages].reverse() : pages) {
      const { trace, summary } = await profile(browser, origin + path, NETWORK)
      p.traces.push(summary)
      writeFileSync(join(OUT, `trace-${p.count}-${p.name.replace(/\W+/g, '-')}-${i + 1}.json.gz`), gzipSync(trace))
    }
  }
} finally {
  await browser.close()
  server.close()
  rmSync(dir, { recursive: true, force: true })
}

const git = (...argv) => execFileSync('git', argv, { cwd: REPO, encoding: 'utf8' }).trim()
const lines = []
const say = (...text) => lines.push(...text)
say(`Chrome ${browser.version()}, Node ${process.version}, Linux ${release()}, ${cpus()[0].model}, ${cpus().length} cores. Load average ${loadBefore[0].toFixed(2)} before, ${loadavg()[0].toFixed(2)} after.`)
say(`Commit ${git('rev-parse', '--short', 'HEAD')}${git('status', '--porcelain') ? ' with uncommitted changes' : ''}. Network: ${args.network === 'local' ? 'localhost, not slowed' : '10 Mbit/s, 40 ms latency'}. ${LOADS} loads per cell, ${CLICKS} clicks per load, sides interleaved. Milliseconds, median (range). p: rank-sum test.`, '')
const table = metrics => {
  say('| Posts | Metric | Without scripts | With scripts | p |', '| --- | --- | --- | --- | --- |')
  for (const count of SIZES) {
    const [a, b] = Object.keys(SIDES).map(name => [...pages.values()].find(p => p.count === count && p.name === name).samples)
    for (const [key, label] of metrics) {
      const p = mannWhitneyP(a.map(s => s[key]), b.map(s => s[key]))
      say(`| ${count} | ${label} | ${show(a.map(s => s[key]))} | ${show(b.map(s => s[key]))} | ${p < 0.001 ? '<0.001' : p.toFixed(3)} |`)
    }
  }
  say('')
}
table(METRICS)
table(EXTRA)
say('Checks', '', '| Posts | Page | HTML kB (gzip) | Loads | Errors | Posts cut before hydration | Posts with a button | Clicks that opened a post | Interactions recorded | CLS |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
for (const p of pages.values()) say(`| ${p.count} | ${p.name} | ${Math.round(p.bytes / 1000)} (${Math.round(p.body.length / 1000)}) | ${p.samples.length} | 0 | ${show(p.samples.map(s => s.cutAtInteractive))} | ${p.samples[0].triggers} | ${p.samples.reduce((n, s) => n + s.opened, 0)} of ${p.samples.length * CLICKS} | ${p.samples.reduce((n, s) => n + s.recorded, 0)} of ${p.samples.reduce((n, s) => n + s.interactions, 0)} | ${show(p.samples.map(s => s.cls), 3)} |`)
if (TRACES) {
  const row = (p, label, cells) => say(`| ${p.count} | ${p.name} | ${label}${cells.join(' | ')} |`)
  const over = (p, pick, digits) => show(p.traces.map(pick), digits)
  const kinds = (p, pick) => KIND_NAMES.map(k => `${median(p.traces.map(t => pick(t)[k].ms)).toFixed(0)} (${median(p.traces.map(t => pick(t)[k].count))})`)
  say('', `Traces, ${TRACES} per page, separate from the loads above. Tracing slows the work down. ms from navigation start, median (range).`, '')
  say('| Posts | Page | HTML received | First large layout ends | First paint | client.js runs | domInteractive | Hydration task starts | Layout objects at first paint |', `|${' --- |'.repeat(9)}`)
  for (const p of pages.values()) row(p, '', [t => t.responseEnd, t => t.firstLayout?.[1] ?? 0, t => t.firstPaint, t => t.clientScript[0], t => t.domInteractive, t => t.hydrationStart, t => t.firstFrameObjects].map(pick => over(p, pick)))
  say('', 'Main thread before first paint: self time in ms (number of events), medians', '', `| Posts | Page | ${KIND_NAMES.join(' | ')} |`, `|${' --- |'.repeat(2 + KIND_NAMES.length)}`)
  for (const p of pages.values()) row(p, '', kinds(p, t => t.beforeFirstPaint))
  say('', 'Main thread by phase: busy and blocking are sums over tasks, the rest as above', '', `| Posts | Page | Phase | Busy | Blocking | Longest task | ${KIND_NAMES.join(' | ')} |`, `|${' --- |'.repeat(6 + KIND_NAMES.length)}`)
  for (const p of pages.values()) for (const phase of ['parsing', 'hydrating', 'after']) row(p, `${phase} | `, [over(p, t => t.phases[phase].busy), over(p, t => t.phases[phase].blocking), over(p, t => t.phases[phase].longest), ...kinds(p, t => t.phases[phase].kinds)])
  say('', 'Tasks over 50 ms, first trace of each page', '', `| Posts | Page | Starts | Lasts | ${KIND_NAMES.join(' | ')} |`, `|${' --- |'.repeat(4 + KIND_NAMES.length)}`)
  for (const p of pages.values()) for (const t of p.traces[0].longTasks) row(p, '', [t.from.toFixed(0), t.ms.toFixed(0), ...KIND_NAMES.map(k => `${t.kinds[k].ms.toFixed(0)} (${t.kinds[k].count})`)])
}
if (args.probes) {
  say('', 'Probes', '', `| Posts | Page | ${METRICS.map(([, l]) => l).join(' | ')} |`, `| --- | --- |${' --- |'.repeat(METRICS.length)}`)
  for (const p of pages.values()) say(`| ${p.count} | ${p.name} | ${METRICS.map(([k]) => show(p.samples.map(s => s[k]))).join(' | ')} |`)
}
const report = lines.join('\n') + '\n'
writeFileSync(join(OUT, 'results.md'), report)
writeFileSync(join(OUT, 'results.json'), JSON.stringify([...pages.values()].map(({ body, html, ...p }) => p), null, 1))
console.log(report)
console.log(`results: ${OUT}`)
