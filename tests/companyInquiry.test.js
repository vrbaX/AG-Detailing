import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { companyNeeds, fleetLabel, fleetSizes, fleetTypes, inquiryRequest } from '../src/lib/companyInquiry.js'
import { contactError } from '../src/lib/guestBooking.js'
import { readReservation, reservationParams } from '../src/lib/reservation.js'

const read = query => readReservation(new URLSearchParams(query))

test('a company link keeps its choices and drops them for other bookings', () => {
  const plan = read('zpusob=firma&zajem=leasing&vozu=4-9&typ=oboji')
  const again = readReservation(reservationParams(plan))
  assert.deepEqual(again.inquiry, plan.inquiry)
  assert.equal(again.inquiry.need.id, 'leasing')
  assert.equal(fleetLabel(again.inquiry), '4–9 vozů, osobní i dodávky')
  assert.ok(!reservationParams({ ...plan, method: 'web' }).has('zajem'))
  // A plus sign must survive the URL.
  const large = reservationParams(read('zpusob=firma&vozu=10%2B'))
  assert.equal(readReservation(new URLSearchParams(large.toString())).inquiry.size.id, '10+')
})

test('the fleet stays optional and unknown values fall back', () => {
  const { inquiry } = read('zpusob=firma&zajem=x&vozu=x&typ=x')
  assert.equal(inquiry.need.id, 'pravidelna')
  assert.equal(fleetLabel(inquiry), 'Upřesníme')
  assert.deepEqual(inquiryRequest(inquiry, { company: ' Test s.r.o. ', name: ' Test ', phone: ' 000 000 000 ', email: ' ', message: '' }), {
    p_company: 'Test s.r.o.', p_contact_name: 'Test', p_phone: '000 000 000', p_need: 'pravidelna',
    p_fleet_size: null, p_fleet_type: null, p_email: null, p_message: null,
  })
})

test('the database accepts every choice on the form', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261230180000_company_inquiries.sql', import.meta.url), 'utf8')
  const allowed = column => sql.match(new RegExp(`${column} in \\(([^)]*)\\)`))[1].replaceAll("'", '').split(',')
  assert.deepEqual(companyNeeds.map(item => item.id), allowed('need'))
  assert.deepEqual(fleetSizes.map(item => item.id).filter(Boolean), allowed('fleet_size'))
  assert.deepEqual(fleetTypes.map(item => item.id).filter(Boolean), allowed('fleet_type'))
})

test('contact details are checked before sending', () => {
  assert.equal(contactError({ phone: '+420 (000) 000-000', email: '' }), null)
  assert.equal(contactError({ phone: '123' }).field, 'phone')
  assert.equal(contactError({ phone: '000000000', email: 'x@y' }).field, 'email')
})
