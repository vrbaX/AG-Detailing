import test from 'node:test'
import assert from 'node:assert/strict'
import { guestRequest } from '../src/lib/guestBooking.js'
import { calculate, readQuote, quoteParams, services, vehicleFactors, conditionFactors } from '../src/lib/calculator.js'
import { planSummary, presets, readReservation, reservationParams } from '../src/lib/reservation.js'

test('all calculator combinations reach reservations with the same rounded estimate', () => {
  for (const service of services) for (const vehicle of vehicleFactors) for (const condition of conditionFactors) {
    const quote = calculate(service.id, vehicle.id, condition.id)
    assert.equal(quote.estimate, Math.round(service.base * vehicle.factor * condition.factor / 100) * 100)
    assert.deepEqual(readQuote(quoteParams(quote)), quote)
    assert.equal(readReservation(quoteParams(quote)).method, null)
  }
})

test('each preset supplies editable work for the matching catalog service', () => {
  for (const service of services) for (const preset of presets) {
    const params = new URLSearchParams({ sluzba: service.id, balicek: preset.id, zpusob: 'web' })
    const plan = readReservation(params)
    assert.equal(plan.indices.length, preset.count)
    assert.equal(plan.custom, false)
    const saved = reservationParams({ ...plan, indices: [1, 4] })
    const custom = readReservation(saved)
    assert.equal(custom.custom, true)
    assert.deepEqual(custom.indices, [1, 4])
    assert.ok(planSummary(custom).includes(plan.choices[4]))
    assert.ok(!planSummary(custom).includes(plan.choices[0]))
  }
})

test('empty selections are preserved and unknown IDs and supplied prices are ignored', () => {
  const plan = readReservation(new URLSearchParams('sluzba=exterior&volby=1,1,99,-1,text&cena=1&vuz=compact'))
  assert.deepEqual(plan.indices, [1])
  assert.equal(plan.estimate, 1500)
  assert.deepEqual(readReservation(new URLSearchParams('volby=')).indices, [])
})

test('guest booking needs no user or vehicle ID and keeps contact details out of the URL', () => {
  const plan = readReservation(new URLSearchParams('sluzba=interior&balicek=vip&zpusob=web'))
  const request = guestRequest(plan, {
    name: '  Jana Nová ', phone: '777 123 456', email: '', vehicle: '', note: '  Čištění  ',
    date: '2030-07-12', time: '10:00',
  })
  assert.deepEqual(request, {
    p_service: 'Čištění interiéru', p_local_start: '2030-07-12T10:00',
    p_name: 'Jana Nová', p_phone: '777 123 456', p_vehicle: null, p_email: null,
    p_note: planSummary(plan) + '\nČištění',
  })
  assert.deepEqual([...reservationParams(plan).keys()], ['sluzba', 'vuz', 'stav', 'balicek', 'volby', 'zpusob'])
})

test('extra work survives sharing and fits the guest note limit, including a full user note', () => {
  for (const service of services) {
    const plan = readReservation(new URLSearchParams({ sluzba: service.id, balicek: 'vip', vuz: 'van', stav: 'heavy' }))
    assert.equal(plan.choices.length, 10)
    assert.equal(new Set(plan.choices).size, plan.choices.length)
    assert.equal(plan.indices.length, plan.choices.length)
    const custom = readReservation(reservationParams({ ...plan, indices: [1, 7, 9] }))
    assert.deepEqual(custom.indices, [1, 7, 9])
    assert.ok(planSummary(custom).includes(plan.choices[9]))
    assert.ok(planSummary(plan).length + 1 + 700 <= 1200)
  }
})

test('old links with explicit work keep the original selections and estimate', () => {
  const plan = readReservation(new URLSearchParams('sluzba=interior&balicek=exclusive&volby=0,1,2,3'))
  assert.deepEqual(plan.indices.map(i => plan.choices[i]), [
    'Vysátí interiéru', 'Čištění plastů', 'Tepování koberců', 'Čištění sedadel',
  ])
  assert.equal(plan.estimate, 2900)
  assert.ok(plan.custom)
})
