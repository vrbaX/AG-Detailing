import test from 'node:test'
import assert from 'node:assert/strict'
import { idleLimit, sessionLimit, sessionExpired, validNewPassword } from '../src/lib/session.js'
import { parseEmailLink } from '../src/lib/authLinks.js'

test('idle activity cannot extend the absolute session lifetime', () => {
  const start = 100
  assert.equal(sessionExpired(start, start, start + idleLimit - 1), false)
  assert.equal(sessionExpired(start, start, start + idleLimit), true)
  assert.equal(sessionExpired(start, start + sessionLimit, start + sessionLimit), true)
  assert.equal(sessionExpired(start, start + sessionLimit - 1, start + sessionLimit - 1), false)
  for (const bad of [NaN, 0, -1, Infinity, start + 1]) {
    assert.equal(sessionExpired(start, bad, start), true)
  }
})

test('new passwords use code points for length and bytes for the provider limit', () => {
  assert.equal(validNewPassword('a'.repeat(14)), false)
  assert.equal(validNewPassword(' '.repeat(15)), false)
  assert.equal(validNewPassword('č'.repeat(36)), true)
  assert.equal(validNewPassword('č'.repeat(37)), false)
  assert.equal(validNewPassword('🚙'.repeat(8)), false)
  assert.equal(validNewPassword('a long test phrase'), true)
})

test('email callbacks accept only complete and unambiguous account links', () => {
  const parse = path => parseEmailLink(new URL(path, 'https://demo.test'))
  const hash = '#type=recovery&access_token=test&refresh_token=example'
  assert.equal(parse('/ucet' + hash).recovery, true)
  assert.equal(parse('/ucet' + hash.replace('recovery','signup')).signup, true)
  for (const url of ['/rezervace' + hash, '/ucet?type=signup' + hash, '/ucet' + hash + '&type=signup',
    '/ucet' + hash + '&error=expired', '/ucet' + hash.replace('recovery','unknown'),
    '/ucet#access_token=test&type=recovery', '/ucet?type=recovery&access_token=test&refresh_token=example']) {
    assert.equal(parse(url).failed, true)
  }
})
