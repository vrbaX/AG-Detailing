import test from 'node:test'
import assert from 'node:assert/strict'
import { guestRequest } from '../src/lib/guestBooking.js'
import { calculate, readQuote, quoteParams, services, vehicleSizes, conditions } from '../src/lib/calculator.js'
import { accountRequest } from '../src/lib/accountBooking.js'
import { bookingMethods, frequenciesFor, itemCount, noteLimit, partnershipSummary, planSummary, presets, readReservation, reservationParams } from '../src/lib/reservation.js'

test('all services use the same size and condition prices in the calculator and reservations', () => {
  const prices = {
    normal: { compact: 1800, sedan: 2200, suv: 2600, van: 2800 },
    dirty: { compact: 2200, sedan: 2600, suv: 3000, van: 3200 },
    heavy: { compact: 2500, sedan: 3000, suv: 3500, van: 3800 },
  }
  for (const service of services) for (const vehicle of vehicleSizes) for (const condition of conditions) {
    const quote = calculate(service.id, vehicle.id, condition.id)
    assert.equal(quote.estimate, prices[condition.id][vehicle.id])
    assert.deepEqual(readQuote(quoteParams(quote)), quote)
    const plan = readReservation(quoteParams(quote))
    assert.equal(plan.method, null)
    assert.equal(plan.total, quote.estimate)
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
    assert.ok(planSummary(custom).includes(plan.choices[4].name))
    assert.ok(!planSummary(custom).includes(plan.choices[0].name))
  }
})

test('empty selections are preserved and unknown IDs and supplied prices are ignored', () => {
  const plan = readReservation(new URLSearchParams('sluzba=exterior&volby=1,1,99,-1,text&cena=1&vuz=compact'))
  assert.deepEqual(plan.indices, [1])
  assert.equal(plan.estimate, 1800)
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
    assert.equal(plan.choices.length, 14)
    assert.equal(new Set(plan.choices.map(choice => choice.name)).size, plan.choices.length)
    assert.equal(plan.indices.length, plan.choices.length)
    const custom = readReservation(reservationParams({ ...plan, indices: [1, 7, 13] }))
    assert.deepEqual(custom.indices, [1, 7, 13])
    assert.ok(planSummary(custom).includes(plan.choices[13].name))
    assert.ok(planSummary(plan).length + 1 + 700 <= 1200)
  }
})

test('old links with explicit work keep the original selections and use current prices', () => {
  const plan = readReservation(new URLSearchParams('sluzba=interior&balicek=exclusive&volby=0,1,2,3'))
  assert.deepEqual(plan.indices.map(i => plan.choices[i].name), [
    'Vysátí interiéru', 'Čištění plastů', 'Tepování koberců', 'Čištění sedadel',
  ])
  assert.equal(plan.estimate, 2200)
  assert.equal(plan.total, 3050)
  assert.ok(plan.custom)
})

test('extra fees are counted once and only the base scales with vehicle and condition', () => {
  const params = new URLSearchParams('sluzba=interior&volby=0,1,2,2,3,99&cena=1&extras=1&total=1')
  const plan = readReservation(params)
  assert.equal(plan.extras, 850)
  assert.equal(plan.total, 3050)
  assert.ok(planSummary(plan).includes('3\u00a0050 Kč'))
  params.set('vuz', 'van')
  params.set('stav', 'heavy')
  const van = readReservation(params)
  assert.equal(van.extras, 850)
  assert.equal(van.total, 3800 + 850)
  params.set('volby', '')
  assert.equal(readReservation(params).total, 3800)
})

test('package prices match the sum of their items and stay consistent across booking methods', () => {
  for (const service of services) for (const preset of presets) {
    const plan = readReservation(new URLSearchParams({ sluzba: service.id, balicek: preset.id }))
    const expected = plan.choices.slice(0, preset.count).reduce((sum, item) => sum + item.price, 0)
    assert.equal(plan.total, plan.estimate + expected)
    for (const [i, choice] of plan.choices.entries()) {
      assert.ok(i < 2 ? choice.price === 0 : choice.price > 0)
      const single = readReservation(reservationParams({ ...plan, indices: [i] }))
      assert.equal(single.total, plan.estimate + choice.price)
    }
    const phone = readReservation(reservationParams({ ...plan, method: 'telefon' }))
    assert.equal(phone.total, plan.total)
    const all = readReservation(reservationParams({ ...plan, indices: plan.choices.map((_, i) => i) }))
    assert.ok(planSummary(all).length + 1 + 700 <= 1200)
  }
})

test('long-term and company requests keep their frequency in the link and personal data out of it', () => {
  const care = readReservation(new URLSearchParams('zpusob=dlouhodobe&cetnost=ctvrtleti'))
  assert.equal(care.frequency, 'ctvrtleti')
  assert.equal(readReservation(reservationParams(care)).frequency, 'ctvrtleti')
  assert.equal(partnershipSummary(care, {}), 'Dlouhodobá péče · 1× za 3 měsíce')
  // One-off visits belong to companies only, and unknown values fall back.
  assert.equal(readReservation(new URLSearchParams('zpusob=dlouhodobe&cetnost=jednou')).frequency, 'mesic')
  assert.equal(readReservation(new URLSearchParams('zpusob=firma&cetnost=x')).frequency, 'jednou')
  assert.equal(readReservation(reservationParams({ ...care, method: 'web' })).frequency, null)
  assert.ok(!reservationParams({ ...care, method: 'web' }).has('cetnost'))
  assert.equal(readReservation(new URLSearchParams('zpusob=neznamy')).method, null)

  const company = readReservation(new URLSearchParams('zpusob=firma&cetnost=mesic'))
  const fields = { company: ' Test s.r.o. ', companyId: '12345678', fleet: '05' }
  assert.equal(partnershipSummary(company, fields), 'Firemní spolupráce · 1× za měsíc · Test s.r.o. · IČO 12345678 · počet vozů 5')
  assert.equal(partnershipSummary(company, { ...fields, companyId: '' }), 'Firemní spolupráce · 1× za měsíc · Test s.r.o. · počet vozů 5')
})

test('the longest request of every kind fits the database note limit', () => {
  for (const { id: method } of bookingMethods) for (const service of services) {
    for (const cetnost of [null, ...frequenciesFor(method).map(item => item.id)]) {
      const params = new URLSearchParams({ sluzba: service.id, balicek: 'vip', vuz: 'van', stav: 'heavy', zpusob: method })
      if (cetnost) params.set('cetnost', cetnost)
      const plan = readReservation(params)
      const fields = {
        name: 'Test', phone: '1'.repeat(30), email: '', vehicle: '', date: '2031-07-14', time: '10:30', vehicleId: 'car',
        company: 'x'.repeat(100), companyId: '12345678', fleet: '999', note: 'x'.repeat(noteLimit(plan)),
      }
      const account = { vehicles: [{ id: 'car' }], services: [{ id: 'service', name: service.title }] }
      assert.ok(guestRequest(plan, fields).p_note.length <= 1200)
      assert.ok(accountRequest(plan, fields, account).p_customer_note.length <= 1200)
    }
  }
})

test('item counts use the right Czech plural', () => {
  assert.deepEqual([0, 1, 2, 4, 5, 14].map(itemCount), ['0 položek', '1 položka', '2 položky', '4 položky', '5 položek', '14 položek'])
})
