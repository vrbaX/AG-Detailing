import test from 'node:test'
import assert from 'node:assert/strict'
import { buildReservationTimeline, formatTimelineTime } from '../src/lib/reservationTimeline.js'

const booking = (start_at, estimated_end_at, status = 'confirmed') => ({ start_at, estimated_end_at, status })

test('empty day opens at a sensible morning hour; winter and summer start at Prague midnight', () => {
  for (const [day, midnight] of [['2026-01-02', '2026-01-01T23:00Z'], ['2026-07-02', '2026-07-01T22:00Z']]) {
    const { slots, defaultIndex } = buildReservationTimeline(day)
    assert.equal(slots.length, 24)
    assert.equal(slots[0].startMs, Date.parse(midnight))
    assert.equal(slots[defaultIndex].label, '08:00')
    assert.ok(slots.every((slot) => !slot.entries.length))
    assert.equal(slots.at(-1).endLabel, '24:00')
  }
})

test('partial, overlapping, exactly touching and cross-midnight reservations use half-open windows', () => {
  const overnight = booking('2026-12-31T21:15Z', '2026-12-31T23:30Z')
  const touchingBefore = booking('2026-12-31T22:00Z', '2026-12-31T23:00Z')
  const within = booking('2027-01-01T09:30Z', '2027-01-01T10:00Z')
  const overlap = booking('2027-01-01T09:45Z', '2027-01-01T11:15Z', 'in_progress')
  const intoTomorrow = booking('2027-01-01T22:30Z', '2027-01-03T11:00Z')
  const touchingAfter = booking('2027-01-01T23:00Z', '2027-01-02T00:30Z')
  const { slots } = buildReservationTimeline('2027-01-01', [overlap, within, overnight, intoTomorrow, touchingBefore, touchingAfter])
  assert.deepEqual(slots[0].entries, [overnight])
  assert.deepEqual(slots[10].entries, [within, overlap])
  assert.deepEqual(slots[11].entries, [overlap])
  assert.deepEqual(slots[12].entries, [overlap])
  assert.deepEqual(slots[23].entries, [intoTomorrow])
  assert.equal(slots.flatMap((s) => s.entries).length, 6)
})

test('spring clock change skips the missing hour and keeps an appointment crossing the change', () => {
  const appt = booking('2026-03-29T00:45Z', '2026-03-29T01:15Z')
  const { slots } = buildReservationTimeline('2026-03-29', [appt])
  assert.equal(slots.length, 23)
  assert.equal(slots[1].label, '01:00')
  assert.equal(slots[1].endLabel, '03:00')
  assert.equal(slots[2].label, '03:00')
  assert.equal(slots.at(-1).endMs, Date.parse('2026-03-29T22:00Z'))
  assert.deepEqual(slots.filter((s) => s.entries.length).map((s) => s.label), ['01:00', '03:00'])
})

test('autumn clock change has two distinct, ordered 02:00 slots; an exact UTC boundary does not overlap', () => {
  const first = booking('2026-10-25T02:25:00+02:00', '2026-10-25T02:00:00+01:00')
  const second = booking('2026-10-25T02:00:00+01:00', '2026-10-25T03:00:00+01:00')
  const { slots } = buildReservationTimeline('2026-10-25', [second, first])
  assert.equal(slots.length, 25)
  assert.match(slots[2].label, /^02:00\s+\S/)
  assert.match(slots[3].label, /^02:00\s+\S/)
  assert.notEqual(slots[2].label, slots[3].label)
  assert.equal(slots[2].endLabel, slots[3].label)
  assert.equal(slots[2].endMs, slots[3].startMs)
  assert.deepEqual(slots[2].entries, [first])
  assert.deepEqual(slots[3].entries, [second])
  assert.equal(slots.at(-1).endMs, Date.parse('2026-10-25T23:00Z'))
})

test('unknown durations only appear in the starting hour, all statuses remain visible, and defaults avoid cancellations', () => {
  const cancelled = booking('2026-07-02T04:15Z', '2026-07-02T05:30Z', 'cancelled')
  const point = booking('2026-07-02T10:00Z', null, 'pending')
  const malformedEnd = booking('2026-07-02T12:15Z', '2026-07-02T11:15Z', 'rescheduled')
  const invalid = booking('not a date', '2026-07-02T11:15Z')
  const { slots, defaultIndex } = buildReservationTimeline('2026-07-02', [cancelled, point, malformedEnd, invalid])
  assert.deepEqual(slots[6].entries, [cancelled])
  assert.deepEqual(slots[7].entries, [cancelled])
  assert.deepEqual(slots[12].entries, [point])
  assert.deepEqual(slots[14].entries, [malformedEnd])
  assert.equal(slots.flatMap((s) => s.entries).length, 4)
  assert.equal(defaultIndex, 12)
  assert.equal(buildReservationTimeline('2026-07-02', [cancelled]).defaultIndex, 6)
})

test('actual arrival and end labels distinguish a job that finishes in the repeated hour', () => {
  const day = '2026-10-25'
  const { slots } = buildReservationTimeline(day)
  const before = formatTimelineTime('2026-10-25T02:50:00+02:00', day, slots)
  const after = formatTimelineTime('2026-10-25T02:10:00+01:00', day, slots)
  assert.equal(before, slots[2].label.replace(':00', ':50'))
  assert.equal(after, slots[3].label.replace(':00', ':10'))
  assert.equal(formatTimelineTime('2026-10-25T05:10Z', day, slots), '06:10')
  assert.match(formatTimelineTime('2026-10-26T05:15Z', day, slots), /26\..*06:15/)
})
