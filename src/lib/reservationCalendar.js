// Date keys represent a civil day in the workshop, not the browser's timezone.
// UTC is used only for arithmetic on keys, so a "day" is never 23 or 25 hours here.
const shopDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit',
})
const timeFormat = new Intl.DateTimeFormat('cs-CZ', {
  timeZone: 'Europe/Prague', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
const shortDateFormat = new Intl.DateTimeFormat('cs-CZ', {
  timeZone: 'Europe/Prague', day: 'numeric', month: 'numeric',
})
const monthFormat = new Intl.DateTimeFormat('cs-CZ', { timeZone: 'UTC', month: 'long', year: 'numeric' })
const dayFormat = new Intl.DateTimeFormat('cs-CZ', {
  timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
})

const shortDayFormat = new Intl.DateTimeFormat('cs-CZ', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'long' })

const parseKey = (key) => new Date(key + 'T12:00:00Z')
const keyOf = (date) => date.toISOString().slice(0, 10)
export const shopDay = (instant = new Date()) => shopDate.format(instant)
export const dayLabel = (key) => dayFormat.format(parseKey(key))
export const monthLabel = (key) => monthFormat.format(parseKey(key))
export const shortDayLabel = (key) => shortDayFormat.format(parseKey(key))
export const shortDate = (key) => `${Number(key.slice(8))}.\u00a0${Number(key.slice(5, 7))}.`
export const weekday = (key) => (parseKey(key).getUTCDay() + 6) % 7

export function shiftDay(key, amount) {
  const day = parseKey(key)
  day.setUTCDate(day.getUTCDate() + amount)
  return keyOf(day)
}

export function shiftMonth(key, amount) {
  const day = parseKey(key)
  const targetEnd = new Date(day)
  targetEnd.setUTCMonth(day.getUTCMonth() + amount + 1, 0)
  day.setUTCMonth(day.getUTCMonth() + amount, Math.min(day.getUTCDate(), targetEnd.getUTCDate()))
  return keyOf(day)
}

// Six full weeks, so the calendar keeps its height in every month.
export function calendarDays(first) {
  const start = shiftDay(first, -weekday(first))
  return Array.from({ length: 42 }, (_, index) => shiftDay(start, index))
}

// Count from the first visit, so 31 January continues with 28 February and 31 March.
export function nextVisits(day, months, count = 3) {
  if (!day || !months) return []
  return Array.from({ length: count }, (_, index) => shiftMonth(day, months * (index + 1)))
}

export function monthWeeks(first, until) {
  const days = Array(weekday(first)).fill(null)
  for (let day = first; day < until; day = shiftDay(day, 1)) days.push(day)
  while (days.length % 7) days.push(null)
  const weeks = []
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7))
  return weeks
}

// Treat reservations as [start,end): a car finishing at midnight does not
// occupy the following day. Only expand the intersection with the visible month.
export function groupCalendarRows(rows, first, until) {
  const days = new Map()
  for (const row of rows) {
    const start = Date.parse(row.start_at)
    if (!Number.isFinite(start)) continue
    const end = Date.parse(row.estimated_end_at)
    const startDay = shopDay(start)
    const lastDay = Number.isFinite(end) && end > start ? shopDay(end - 1) : startDay
    for (let day = startDay < first ? first : startDay; day < until && day <= lastDay; day = shiftDay(day, 1)) {
      if (!days.has(day)) days.set(day, [])
      days.get(day).push(row)
    }
  }
  for (const entries of days.values()) entries.sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at))
  return days
}

export function displayTime(instant, selectedDay) {
  const stamp = Date.parse(instant)
  if (!Number.isFinite(stamp)) return ''
  const time = timeFormat.format(stamp)
  return shopDay(stamp) === selectedDay ? time : shortDateFormat.format(stamp) + ' ' + time
}
