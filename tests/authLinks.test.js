import test from 'node:test'
import assert from 'node:assert/strict'
import { accountCallback, readAuthLink } from '../src/lib/authLinks.js'

const production = 'https://ag-detailing.vrba0009.workers.dev/ucet'

test('reset and signup emails have a public destination even during local development', () => {
  for (const site of [undefined, '', 'http://localhost:5173', 'https://localhost', 'https://127.0.0.1', 'https://[::1]']) {
    assert.equal(accountCallback(site), production)
  }
  assert.equal(accountCallback('https://example.test/preview?x=1'), 'https://example.test/ucet')
})

test('recovery intent survives SDK initialization without retaining credentials', () => {
  const url = new URL(production + '#access_token=example&refresh_token=example&type=recovery')
  const link = readAuthLink(url)
  url.hash = ''
  assert.deepEqual(link, { recovery: true, signup: false, hasToken: true, failed: false })
  assert.equal(readAuthLink(new URL(production + '#type=recovery')).hasToken, false)
})

test('auth errors work in both query and fragment, distinct from signup and booking', () => {
  for (const suffix of ['?error_code=otp_expired', '#error=access_denied', '#error_description=expired']) {
    assert.ok(readAuthLink(new URL(production + suffix)).failed)
  }
  const signup = readAuthLink(new URL(production + '#access_token=example&type=signup'))
  assert.ok(signup.signup && !signup.recovery)
  const booking = readAuthLink(new URL(production + '?rezervace=1#garaz'))
  assert.ok(!booking.failed && !booking.recovery && !booking.hasToken)
})
