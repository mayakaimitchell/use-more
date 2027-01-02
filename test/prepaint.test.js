import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sourceHash } from '../scripts/build-prepaint.mjs'
import { PREPAINT, SOURCE_HASH } from '../src/prepaint-code.js'

test('the pre-paint script is built from the sources as they are', () => {
  assert.equal(SOURCE_HASH, sourceHash(), 'run npm run build:prepaint')
})

test('the pre-paint script can sit inside a <script> element', () => {
  assert.doesNotMatch(PREPAINT, /<\/script|<!--/i)
})
