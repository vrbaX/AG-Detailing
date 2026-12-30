import test from 'node:test'
import assert from 'node:assert/strict'
import { calendarDays, dayLabel, displayTime, groupCalendarRows, monthWeeks, nextVisits, shiftDay, shiftMonth, shopDay } from '../src/lib/reservationCalendar.js'

test('ranges are Monday-first, real and exclusive across years and leap days', () => {
  const leap = monthWeeks('2024-02-01', '2024-03-01')
  assert.deepEqual(leap[0], [null, null, null, '2024-02-01', '2024-02-02', '2024-02-03', '2024-02-04'])
  assert.equal(leap.flat().filter(Boolean).length, 29)
  assert.equal(shiftMonth('2024-01-31', 1), '2024-02-29')
  assert.equal(shiftMonth('2026-03-31', -1), '2026-02-28')
  assert.equal(shiftMonth('2026-12-01', 1), '2027-01-01')
  assert.equal(shiftDay('2027-01-01', -1), '2026-12-31')
  assert.match(dayLabel('2026-03-29'), /neděle/)
})

test('winter and summer arrivals follow the Prague clock, not the device timezone', () => {
  assert.equal(shopDay(Date.parse('2026-01-21T23:15Z')), '2026-01-22')
  assert.equal(shopDay(Date.parse('2026-07-21T22:15Z')), '2026-07-22')
  assert.equal(displayTime('2026-03-29T01:15Z', '2026-03-29'), '03:15')
  assert.equal(displayTime('2026-10-25T02:15Z', '2026-10-25'), '03:15')
  assert.match(displayTime('2026-12-31T23:15Z', '2026-12-31'), /1\..*00:15/)
})

test('overnights carry into a new month, including DST; a midnight end is exclusive', () => {
  const first = '2026-03-01', until = '2026-04-01'
  const overnight = { start_at: '2026-02-28T22:30Z', estimated_end_at: '2026-03-01T10:00Z' }
  const endsAtMidnight = { start_at: '2026-03-01T20:30Z', estimated_end_at: '2026-03-01T23:00Z' }
  const transition = { start_at: '2026-03-28T22:45Z', estimated_end_at: '2026-03-29T22:00Z' }
  const next = { start_at: '2026-03-31T22:00Z', estimated_end_at: '2026-04-01T03:00Z' }
  const result = groupCalendarRows([next, endsAtMidnight, transition, overnight, { start_at: null }], first, until)
  assert.deepEqual([...result.keys()].sort(), ['2026-03-01', '2026-03-28', '2026-03-29'])
  assert.deepEqual(result.get('2026-03-01'), [overnight, endsAtMidnight])
  assert.deepEqual(result.get('2026-03-29'), [transition])
})

test('the booking calendar always shows six Monday-first weeks and repeats keep the original day', () => {
  for (const first of ['2026-02-01', '2027-02-01', '2027-08-01']) {
    const days = calendarDays(first)
    assert.equal(days.length, 42)
    assert.equal(new Date(days[0]).getUTCDay(), 1)
    assert.ok(days.indexOf(first) >= 0 && days.indexOf(first) < 7)
    assert.ok(days.includes(shiftDay(shiftMonth(first, 1), -1)))
  }
  assert.deepEqual(nextVisits('2027-01-31', 1), ['2027-02-28', '2027-03-31', '2027-04-30'])
  assert.deepEqual(nextVisits('2027-01-31', 0), [])
  assert.deepEqual(nextVisits('', 1), [])
})
