import assert from 'node:assert/strict'

const KINDS = { Layout: 'layout', UpdateLayoutTree: 'style', ParseHTML: 'parse', EvaluateScript: 'script', FunctionCall: 'script', 'v8.callFunction': 'script', FireAnimationFrame: 'script', RunMicrotasks: 'script', PrePaint: 'paint', Paint: 'paint', Layerize: 'paint', Commit: 'paint', MinorGC: 'gc', MajorGC: 'gc' }
export const KIND_NAMES = [...new Set(Object.values(KINDS))]
export const CATEGORIES = ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink.user_timing', 'loading', 'v8']
const LONG_MS = 50

export function analyse(trace) {
  const { traceEvents } = JSON.parse(trace), mark = traceEvents.find(e => e.name === 'hydrated'), { pid, tid } = mark
  const at = name => {
    const found = traceEvents.filter(e => e.name === name && e.pid === pid && e.ts <= mark.ts).at(-1)
    assert.ok(found, `no ${name} in the trace`)
    return found.ts
  }
  const zero = at('navigationStart'), ms = ts => (ts - zero) / 1000
  const times = { responseEnd: ms(at('responseEnd')), firstPaint: ms(at('firstPaint')), domInteractive: ms(at('domInteractive')), hydrated: ms(mark.ts) }
  const events = traceEvents.filter(e => e.ph === 'X' && e.pid === pid && e.tid === tid && e.ts + e.dur > zero).map(e => ({ name: e.name, kind: KINDS[e.name], url: e.args?.data?.url, objects: e.args?.beginData?.totalObjects, from: ms(e.ts), to: ms(e.ts + e.dur) })).sort((a, b) => a.from - b.from || b.to - a.to)
  const work = events.filter(e => e.kind), tasks = events.filter(e => e.name === 'RunTask')
  assert.ok(tasks.length, 'no tasks in the trace')

  const selfTimes = (from, to) => {
    const kinds = Object.fromEntries(KIND_NAMES.map(kind => [kind, { ms: 0, count: 0 }])), stack = []
    for (const e of work) {
      const start = Math.max(e.from, from), stop = Math.min(e.to, to)
      if (stop < start) continue
      while (stack.length && stack.at(-1).stop <= start) stack.pop()
      kinds[e.kind].ms += stop - start
      kinds[e.kind].count++
      if (stack.length) kinds[stack.at(-1).kind].ms -= stop - start
      stack.push({ stop, kind: e.kind })
    }
    return kinds
  }
  const phase = (from, to) => {
    const own = tasks.filter(t => t.from >= from && t.from < to), length = t => t.to - t.from
    return {
      busy: own.reduce((sum, t) => sum + length(t), 0),
      blocking: own.reduce((sum, t) => sum + Math.max(0, t.to - Math.max(t.from, times.firstPaint) - LONG_MS), 0),
      tasks: own.filter(t => length(t) >= 1).length,
      longest: Math.max(0, ...own.map(length)),
      kinds: own.length ? selfTimes(own[0].from, own.at(-1).to) : selfTimes(0, 0),
    }
  }
  const clientScript = work.find(e => e.name === 'EvaluateScript' && e.url?.endsWith('/client.js'))
  const hydration = tasks.filter(t => t.from > clientScript.to).sort((a, b) => (b.to - b.from) - (a.to - a.from))[0]
  const firstLayout = work.find(e => e.kind === 'layout' && e.to - e.from > 1)
  return {
    ...times, clientScript: [clientScript.from, clientScript.to], hydrationStart: hydration.from, firstLayout: firstLayout && [firstLayout.from, firstLayout.to],
    firstFrameObjects: work.filter(e => e.kind === 'layout' && e.from < times.firstPaint).at(-1)?.objects ?? 0,
    beforeFirstPaint: selfTimes(0, times.firstPaint),
    phases: { parsing: phase(0, times.domInteractive), hydrating: phase(times.domInteractive, times.hydrated), after: phase(times.hydrated, Infinity) },
    longTasks: tasks.filter(t => t.to - t.from > LONG_MS).map(t => ({ from: t.from, ms: t.to - t.from, kinds: selfTimes(t.from, t.to) })),
  }
}
