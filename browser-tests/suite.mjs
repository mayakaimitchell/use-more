import { after, before, test } from 'node:test'
import { check, cleanup, FEATURES, launch } from '../.claude/skills/verify-use-more/scripts/verify.mjs'

let run
before(() => { run = launch() })
after(() => { if (run) cleanup(run) })

for (const name of Object.keys(FEATURES)) test(name, () => check(run, name))
