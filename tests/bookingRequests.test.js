import test from 'node:test'
import assert from 'node:assert/strict'
import { canChange, cleanPhone, customerAsks, formatPhone, needsConsent, requestsByBooking, workshopInput } from '../src/lib/bookingRequests.js'

const row = (id, booking_id, kind, state, created_at) => ({ id, booking_id, kind, state, created_at })

test('each booking keeps its open request and its newest answer', () => {
  const jobs = requestsByBooking([
    row(1, 'a', 'new_date', 'open', '2026-12-30T08:00:00Z'),
    row(2, 'a', 'cancel', 'declined', '2026-12-31T08:00:00+00:00'),
    row(3, 'b', 'change_date', 'open', '2026-12-31T08:00:00Z'),
  ])
  assert.deepEqual([jobs.get('a').open.id, jobs.get('a').last.id], [1, 2])
  assert.deepEqual([needsConsent(jobs.get('a')), customerAsks(jobs.get('a'))], [true, false])
  assert.deepEqual([needsConsent(jobs.get('b')), customerAsks(jobs.get('b'))], [false, true])
  assert.deepEqual([needsConsent(undefined), customerAsks(undefined)], [false, false])
})

test('customers can change a booking only before work starts', () => {
  assert.deepEqual(['pending', 'confirmed', 'rescheduled'].map(status => canChange({ status })), [true, true, true])
  assert.ok(!['in_progress', 'quality_check', 'ready_for_pickup', 'completed', 'cancelled'].some(status => canChange({ status })))
})

test('form fields use workshop time across the daylight saving change', () => {
  assert.deepEqual(workshopInput('2027-01-04T23:30:00Z'), { date: '2027-01-05', time: '00:30' })
  assert.deepEqual(workshopInput('2027-07-04T07:00:00Z'), { date: '2027-07-04', time: '09:00' })
})

test('phone numbers are cleaned or refused', () => {
  assert.deepEqual(['+420700000010', '700000010', '+49301234567', null].map(formatPhone), ['+420 700 000 010', '700 000 010', '+49301234567', ''])
  assert.deepEqual(['+420 700 000 010', '', '12345', 'abc'].map(cleanPhone), ['+420700000010', '', null, null])
})
