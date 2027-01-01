#!/usr/bin/env node
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('../../../..', import.meta.url))
const SAMPLES = 31
const SIZES = [300, 1000, 5000]
const ALL = 1e6
const CASES = SIZES.flatMap(size => [
  { size, name: 'no maxChars', chars: false, plan: { lines: 3 } },
  { size, name: 'maxChars, 3 lines', chars: true, plan: { lines: 3, maxChars: size / 2 } },
  { size, name: 'maxChars only', chars: true, plan: { lines: ALL, maxChars: size - 1 } },
])

const [dir, ...refs] = process.argv.slice(2)
if (!dir) {
  console.error('usage: bench-measure.mjs <run> [git ref ...]   (the working tree is always measured, last)')
  process.exit(2)
}
const run = resolve(dir)
const git = (...args) => execFileSync('git', args, { cwd: REPO, encoding: 'utf8' })

function bundle(ref) {
  const tmp = mkdtempSync(join(tmpdir(), 'bench-measure-'))
  try {
    let src = join(REPO, 'src')
    if (ref) {
      src = join(tmp, 'src')
      mkdirSync(src)
      for (const path of git('ls-tree', '--name-only', ref, 'src/').trim().split('\n')) writeFileSync(join(tmp, path), git('show', `${ref}:${path}`))
    }
    return execFileSync(join(run, 'app/node_modules/.bin/esbuild'), [join(src, 'label.js'), '--bundle', '--format=iife', '--global-name=lib'], { encoding: 'utf8' })
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

const sides = [...refs, null].map(ref => ({ name: ref ?? 'working tree', js: bundle(ref) }))
const { chromium } = createRequire(join(run, 'app/'))('playwright-core')
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 900 } })
  // cross-origin isolation gives performance.now() 5 µs steps instead of 100 µs
  await page.route('https://bench.test/', route => route.fulfill({
    contentType: 'text/html',
    headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' },
    body: '<!doctype html><style>body { font: 16px/24px monospace } p { margin: 0; width: 60ch }</style>',
  }))
  await page.goto('https://bench.test/')
  assert.ok(await page.evaluate(() => crossOriginIsolated), 'the page is not cross-origin isolated, so its clock is too coarse')
  const results = await page.evaluate(({ sides, cases, samples }) => {
    const libs = sides.map(({ js }) => new Function(`${js}; return lib`)())
    const RUN = '春夏秋冬東西南北山川海空花鳥風月雨雪雲星森林田畑村町道橋駅港朝昼夕夜今昔前後左右'
    const sample = (lib, { size, chars, plan }) => {
      const p = document.createElement('p')
      p.lang = 'ja'
      p.textContent = RUN.repeat(Math.ceil(size / RUN.length)).slice(0, size)
      document.body.append(p)
      p.getBoundingClientRect()
      const start = performance.now()
      const layout = lib.measure(p, { chars })
      const measured = performance.now()
      const cut = lib.plan(layout, plan)
      const planned = performance.now()
      const lines = Math.round(p.offsetHeight / 24)
      p.remove()
      return { measure: measured - start, total: planned - start, lines, found: layout.lines.length, shown: cut?.shown }
    }
    return cases.map(c => {
      for (const lib of libs) for (let i = 0; i < 3; i++) sample(lib, c)
      const runs = libs.map(() => [])
      for (let i = 0; i < samples; i++) for (let j = 0; j < libs.length; j++) {
        const side = (i + j) % libs.length
        runs[side].push(sample(libs[side], c))
      }
      return runs
    })
  }, { sides, cases: CASES, samples: SAMPLES })

  const stats = values => {
    const sorted = values.toSorted((a, b) => a - b), at = q => sorted[Math.round(q * (sorted.length - 1))].toFixed(2)
    return `${at(0.5)} (${at(0)}-${at(1)})`
  }
  console.log(`Chrome ${browser.version()}, Node ${process.version}, ${SAMPLES} samples per cell, ms as median (min-max)\n`)
  console.log('| Characters | Case | Version | measure() | measure() + plan() | Lines shown |\n| --- | --- | --- | --- | --- | --- |')
  CASES.forEach((c, i) => sides.forEach((side, j) => {
    const runs = results[i][j]
    for (const r of runs) assert.equal(r.found, r.lines, `${side.name} found ${r.found} of ${r.lines} lines`)
    console.log(`| ${c.size} | ${c.name} | ${side.name} | ${stats(runs.map(r => r.measure))} | ${stats(runs.map(r => r.total))} | ${runs[0].shown} of ${runs[0].lines} |`)
  }))
} finally {
  await browser.close()
}
