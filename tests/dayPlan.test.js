import test from 'node:test'
import assert from 'node:assert/strict'
import { buildDayPlan, dayStates, groupJobsByDay, matchJobs, relativeDay, reservationCount } from '../src/lib/dayPlan.js'
import { buildReservationTimeline } from '../src/lib/reservationTimeline.js'

const day = '2026-12-31'
const row = (start_at, estimated_end_at, status = 'confirmed', service_name = 'Mytí') => ({ start_at, estimated_end_at, status, service_name })
const job = (id, source, assigned_employee_id = null) => ({ id, ...source, start_at: source.start_at.replace('Z', '+00:00'), serviceName: source.service_name, assigned_employee_id })
const plan = (rows, jobs, profile, employees, now = 0) =>
  buildDayPlan({ day, timeline: buildReservationTimeline(day, rows), rows, jobs, profile, employees, now })
const admin = { id: 'boss', role: 'admin' }
const people = [{ id: 'marek', full_name: 'Marek' }, { id: 'tereza', full_name: 'Tereza' }]

test('admins see waiting work, their own work and every employee, even a free one', () => {
  const rows = [row('2026-12-31T08:00Z', '2026-12-31T10:00Z'), row('2026-12-31T09:00Z', '2026-12-31T11:00Z', 'in_progress'), row('2026-12-31T12:00Z', '2026-12-31T13:00Z')]
  const result = plan(rows, [job('a', rows[0], 'marek'), job('b', rows[1]), job('c', rows[2])], admin, people)
  assert.deepEqual(result.lanes.map(lane => [lane.label, lane.items.map(item => item.job.id)]),
    [['Bez přiřazení', ['c']], ['Administrátor', ['b']], ['Marek', ['a']], ['Tereza', []]])
})

test('employees never get an identity for work they cannot open', () => {
  const rows = [row('2026-12-31T08:00Z', '2026-12-31T10:00Z'), row('2026-12-31T08:00Z', '2026-12-31T10:00Z', 'pending'), row('2026-12-31T12:00Z', '2026-12-31T13:00Z')]
  const result = plan(rows, [job('a', rows[0], 'marek'), job('c', rows[2])], { id: 'marek', role: 'employee' })
  assert.deepEqual(result.lanes.map(lane => [lane.label, lane.items.map(item => item.job?.id)]),
    [['Moje práce', ['a']], ['K převzetí', ['c']], ['Zbytek dílny', [undefined]]])
})

test('identical slots each take a different job', () => {
  const same = row('2026-12-31T08:00Z', '2026-12-31T10:00Z')
  const jobs = [job('a', same), job('b', same)]
  assert.deepEqual(matchJobs([same, same, same], jobs).map(item => item.job?.id), ['a', 'b', undefined])
  assert.equal(matchJobs([{ ...same, service_name: 'Leštění' }], jobs)[0].job, null)
})

test('the plan keeps opening hours, widens for early work and clips work from other days', () => {
  assert.deepEqual([plan([], [], admin).hours[0].label, plan([], [], admin).hours.at(-1).endLabel], ['07:00', '18:00'])
  const early = plan([row('2026-12-31T04:30Z', '2026-12-31T07:00Z')], [], admin)
  assert.equal(early.hours[0].label, '05:00')
  const carried = plan([row('2026-12-30T12:00Z', '2026-12-31T09:00Z')], [], admin)
  assert.equal(carried.hours[0].label, '07:00')
  assert.equal(carried.lanes[0].items[0].from, 0)
  assert.ok(Math.abs(carried.lanes[0].items[0].to - 3 / 11 * 100) < .001)
})

test('overlaps stack, touching work shares a line and cancelled work only counts', () => {
  const rows = [row('2026-12-31T08:00Z', '2026-12-31T10:00Z'), row('2026-12-31T09:00Z', '2026-12-31T11:00Z'), row('2026-12-31T10:00Z', '2026-12-31T12:00Z'), row('2026-12-31T08:00Z', '2026-12-31T10:00Z', 'cancelled')]
  const result = plan(rows, [], admin, [], Date.parse('2026-12-31T11:30Z'))
  assert.deepEqual(result.lanes[0].items.map(item => item.level), [0, 1, 0])
  assert.deepEqual([result.lanes[0].levels, result.count, result.cancelled, result.now], [2, 3, 1, 50])
})

test('the day summary names only states in use and leaves out cancelled work', () => {
  const rows = ['confirmed', 'cancelled', 'pending', 'confirmed'].map(status => ({ status }))
  assert.deepEqual(dayStates(rows, ['pending', 'confirmed', 'completed', 'cancelled']), [['pending', 1], ['confirmed', 2]])
})

test('job lists group by workshop day and history starts with the newest', () => {
  const jobs = [{ id: 1, start_at: '2026-12-30T22:30Z' }, { id: 2, start_at: '2026-12-30T23:30Z' }, { id: 3, start_at: '2026-12-31T08:00Z' }]
  assert.deepEqual(groupJobsByDay(jobs).map(group => [group.day, group.jobs.map(item => item.id)]), [['2026-12-30', [1]], [day, [2, 3]]])
  assert.deepEqual(groupJobsByDay(jobs, true).map(group => group.jobs.map(item => item.id)), [[3, 2], [1]])
  assert.match(relativeDay(day, day), /^Dnes, /)
  assert.match(relativeDay('2027-01-01', day), /^Zítra, /)
  assert.deepEqual([0, 1, 4, 5].map(reservationCount), ['0 rezervací', '1 rezervace', '4 rezervace', '5 rezervací'])
})
