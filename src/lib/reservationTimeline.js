import { displayTime, shopDay } from './reservationCalendar.js'

const hour = 60 * 60 * 1000
const zonedTime = new Intl.DateTimeFormat('cs-CZ', {
  timeZone: 'Europe/Prague', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short',
})

export function buildReservationTimeline(day, entries = []) {
  // UTC midnight is inside the Prague booking day. Walk back to its first
  // actual hour, then forward in elapsed hours (23, 24 or 25 on this clock).
  let midnight = Date.parse(day + 'T00:00:00Z')
  if (!Number.isFinite(midnight) || shopDay(midnight) !== day) return { slots: [], defaultIndex: 0 }
  while (shopDay(midnight - hour) === day) midnight -= hour

  const slots = []
  for (let startMs = midnight; shopDay(startMs) === day; startMs += hour) {
    slots.push({ startMs, endMs: startMs + hour, label: displayTime(new Date(startMs).toISOString(), day), entries: [] })
  }
  for (let i = 1; i < slots.length; i++) {
    const previous = slots[i - 1], current = slots[i]
    if (previous.label === current.label) {
      previous.repeated = current.repeated = true
      previous.label = zonedTime.format(previous.startMs)
      current.label = zonedTime.format(current.startMs)
    }
  }
  slots.forEach((slot, i) => { slot.endLabel = slots[i + 1]?.label ?? '24:00' })

  // Match the month agenda: keep every status, and show a start without a
  // usable end only in its arrival hour. Never invent a service duration.
  const ranges = entries.map((row) => ({
    row, start: Date.parse(row.start_at), end: Date.parse(row.estimated_end_at),
  })).filter(({ start }) => Number.isFinite(start)).sort((a, b) => a.start - b.start)
  for (const { row, start, end } of ranges) {
    const from = Math.max(0, Math.floor((start - midnight) / hour))
    const until = Math.min(slots.length, Math.ceil(((end > start ? end : start + 1) - midnight) / hour))
    for (let i = from; i < until; i++) slots[i].entries.push(row)
  }

  let defaultIndex = slots.findIndex(({ entries }) => entries.some((row) => row.status !== 'cancelled'))
  if (defaultIndex === -1) defaultIndex = slots.findIndex(({ entries }) => entries.length)
  if (defaultIndex === -1) defaultIndex = slots.findIndex(({ label }) => label === '08:00')
  return { slots, defaultIndex: Math.max(defaultIndex, 0) }
}

// An appointment can run e.g. 02:50 SELČ → 02:10 SEČ. Keep its actual
// minutes and disambiguate both endpoints just like the selected slot.
export function formatTimelineTime(instant, day, slots) {
  const stamp = Date.parse(instant)
  const repeated = slots.some((slot) => slot.repeated && slot.startMs <= stamp && stamp < slot.endMs)
  return repeated ? zonedTime.format(stamp) : displayTime(instant, day)
}
