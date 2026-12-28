import test from 'node:test'
import assert from 'node:assert/strict'
import { accountRequest, reservationLink } from '../src/lib/accountBooking.js'
import { services } from '../src/lib/calculator.js'
import { readReservation, planSummary } from '../src/lib/reservation.js'

const account = {
  vehicles: [{ id: 'my-car' }],
  services: services.map(({ title, id }) => ({ name: title, id: 'catalog-' + id })),
}
const fields = { vehicleId: 'my-car', date: '2031-07-14', time: '10:30', phone: '777 123 456', note: ' Test ' }

test('rebooking opens the shared web flow and resolves each catalog service without personal data in the link', () => {
  for (const service of services) {
    const url = new URL(reservationLink(service.title), 'https://example.test')
    assert.equal(url.pathname, '/rezervace')
    assert.deepEqual(Object.fromEntries(url.searchParams), { ucet: '1', zpusob: 'web', sluzba: service.id })
    const plan = readReservation(url.searchParams)
    assert.equal(accountRequest(plan, fields, account).p_service_id, 'catalog-' + service.id)
  }
})

test('account requests keep the garage vehicle, Prague time, current price, selected extras and callback number', () => {
  const plan = readReservation(new URLSearchParams('vuz=van&stav=heavy&volby=0,1,2'))
  assert.equal(plan.total, 4150)
  assert.deepEqual(accountRequest(plan, fields, account), {
    p_vehicle_id: 'my-car', p_service_id: 'catalog-interior',
    p_start_at: '2031-07-14 10:30 Europe/Prague',
    p_customer_note: planSummary(plan) + '\nTelefon 777 123 456\nTest',
  })
})

test('a missing car or inactive service cannot silently select another one', () => {
  const plan = readReservation(new URLSearchParams())
  assert.throws(() => accountRequest(plan, { ...fields, vehicleId: 'missing' }, account), /garáže/)
  assert.throws(() => accountRequest(plan, fields, { ...account, services: [] }), /služba/)
})
