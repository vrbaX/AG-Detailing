import { formatTimelineTime } from './reservationTimeline.js'
import { dayLabel, shiftDay, shopDay } from './reservationCalendar.js'

const waiting = ['pending', 'confirmed', 'rescheduled']

export function reservationCount(count) {
  return `${count} ${count >= 1 && count <= 4 ? 'rezervace' : 'rezervací'}`
}

// How many reservations are in each state, in working order, without cancelled ones.
export function dayStates(rows, order) {
  return order.filter(status => status !== 'cancelled')
    .map(status => [status, rows.filter(row => row.status === status).length]).filter(([, count]) => count)
}

export function relativeDay(day, today = shopDay()) {
  const name = day === today ? 'Dnes, ' : day === shiftDay(today, 1) ? 'Zítra, ' : day === shiftDay(today, -1) ? 'Včera, ' : ''
  return name + dayLabel(day)
}

export function groupJobsByDay(jobs, newestFirst = false) {
  const days = new Map()
  for (const job of jobs) {
    const stamp = Date.parse(job.start_at)
    const day = Number.isFinite(stamp) ? shopDay(stamp) : ''
    if (!days.has(day)) days.set(day, [])
    days.get(day).push(job)
  }
  const groups = [...days].map(([day, items]) => ({ day, jobs: items }))
  return newestFirst ? groups.reverse().map(group => ({ ...group, jobs: [...group.jobs].reverse() })) : groups
}

// The calendar carries no IDs or contacts. Tie a slot to a job only when this
// account already received that job, and leave everything else anonymous.
export function matchJobs(rows, jobs) {
  const free = new Set(jobs)
  return rows.map(row => {
    for (const job of free) {
      if (Date.parse(job.start_at) !== Date.parse(row.start_at) || job.status !== row.status ||
        (Date.parse(job.estimated_end_at) || 0) !== (Date.parse(row.estimated_end_at) || 0) ||
        (job.serviceName && row.service_name && job.serviceName !== row.service_name)) continue
      free.delete(job)
      return { row, job }
    }
    return { row, job: null }
  })
}

function stack(items) {
  const ends = []
  for (const item of items) {
    let level = ends.findIndex(end => end <= item.start)
    if (level < 0) level = ends.length
    ends[level] = item.end
    item.level = level
  }
  return Math.max(1, ends.length)
}

// Opening hours by default, wider only when a reservation starts or ends outside them.
// Work left over from another day fills the row from its edge instead of adding the night.
export function buildDayPlan({ day, timeline, rows, jobs, profile, employees = [], now = Date.now() }) {
  const { slots } = timeline
  const active = matchJobs(rows, jobs).filter(({ row }) => row.status !== 'cancelled')
  const cancelled = rows.length - active.length
  const at = label => slots.findIndex(slot => slot.label === label)
  const dayStart = slots[0].startMs
  const dayEnd = slots.at(-1).endMs
  const hourOf = stamp => slots.findIndex(slot => slot.startMs <= stamp && stamp < slot.endMs)
  let from = at('07:00')
  let until = at('17:00')
  for (const { row } of active) {
    const start = Date.parse(row.start_at)
    const end = Date.parse(row.estimated_end_at)
    if (start >= dayStart) from = Math.min(from, hourOf(start))
    if (start >= dayStart) until = Math.max(until, hourOf(start))
    if (end > start && end <= dayEnd) {
      from = Math.min(from, hourOf(end - 1))
      until = Math.max(until, hourOf(end - 1))
    }
  }
  const hours = slots.slice(from, until + 1)
  const windowStart = hours[0].startMs
  const span = hours.at(-1).endMs - windowStart
  const percent = stamp => Math.min(100, Math.max(0, (stamp - windowStart) / span * 100))

  const admin = profile.role === 'admin'
  const lanes = admin ? [
    { id: 'free', label: 'Bez přiřazení' },
    { id: 'office', label: 'Administrátor' },
    ...employees.map(person => ({ id: person.id, label: person.full_name || 'Zaměstnanec', always: true })),
  ] : [
    { id: profile.id, label: 'Moje práce', always: true },
    { id: 'free', label: 'K převzetí' },
    { id: 'others', label: 'Zbytek dílny' },
  ]
  const byLane = new Map(lanes.map(lane => [lane.id, []]))
  for (const { row, job } of active) {
    const id = !job ? (admin ? 'free' : 'others') : job.assigned_employee_id || (waiting.includes(job.status) ? 'free' : 'office')
    const start = Date.parse(row.start_at)
    const end = Date.parse(row.estimated_end_at)
    const known = end > start
    // Without a usable end, show the arrival hour only. Never invent a duration.
    const shownEnd = known ? end : start + 60 * 60 * 1000
    if (!byLane.has(id)) {
      lanes.push({ id, label: 'Bývalý zaměstnanec' })
      byLane.set(id, [])
    }
    byLane.get(id).push({
      row, job, start, end: shownEnd, from: percent(start), to: percent(shownEnd),
      time: formatTimelineTime(row.start_at, day, slots) + (known ? ' – ' + formatTimelineTime(row.estimated_end_at, day, slots) : ''),
    })
  }
  return {
    hours, cancelled, count: active.length,
    now: now >= windowStart && now < windowStart + span ? percent(now) : null,
    lanes: lanes.filter(lane => lane.always || byLane.get(lane.id).length).map(lane => {
      const items = byLane.get(lane.id).sort((a, b) => a.start - b.start)
      return { id: lane.id, label: lane.label, items, levels: stack(items) }
    }),
  }
}
