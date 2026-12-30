import test from 'node:test'
import assert from 'node:assert/strict'
import { rollValue } from '../src/lib/motion.js'
import { animateChange } from '../src/lib/navigation.js'

test('rolling prices stay in range, move in tens and land on the exact amount', () => {
  assert.equal(rollValue(1000, 2345, 0), 1000)
  assert.equal(rollValue(1000, 2345, 1), 2345)
  assert.equal(rollValue(2345, 1000, 1.4), 1000)
  let previous = 1000
  for (let step = 1; step < 20; step++) {
    const value = rollValue(1000, 2345, step / 20)
    assert.equal(value % 10, 0)
    assert.ok(value >= previous && value <= 2350)
    previous = value
  }
  assert.equal(rollValue(2, 3, .1), 2)
})

test('a view change runs before its follow-up, with and without View Transitions', () => {
  const saved = { document: globalThis.document, matchMedia: globalThis.matchMedia }
  const root = { dataset: {} }
  let started = 0
  const startViewTransition = callback => {
    started++
    callback()
    return { ready: Promise.resolve(), finished: Promise.resolve() }
  }
  try {
    for (const [reduced, start, transitions] of [[false, undefined, 0], [true, startViewTransition, 0], [false, startViewTransition, 1]]) {
      started = 0
      const calls = []
      globalThis.matchMedia = () => ({ matches: reduced })
      globalThis.document = { documentElement: root, startViewTransition: start, createElement: () => ({ getContext: () => ({ getExtension: () => null }) }) }
      animateChange('swap', () => calls.push('change'), () => calls.push('after'))
      assert.deepEqual(calls, ['change', 'after'])
      assert.equal(started, transitions)
    }
  } finally {
    Object.assign(globalThis, saved)
  }
})

test('view changes skip full-screen snapshots without a graphics card', async () => {
  const { softwareRendered } = await import('../src/lib/motion.js?software')
  const saved = globalThis.document
  let options
  let contexts = 0
  try {
    globalThis.document = { createElement: () => ({ getContext: (_, value) => { contexts++; options = value; return null } }) }
    assert.equal(softwareRendered(), true)
    assert.equal(softwareRendered(), true)
    assert.equal(options.failIfMajorPerformanceCaveat, true)
    assert.equal(contexts, 1)
  } finally {
    globalThis.document = saved
  }
})
