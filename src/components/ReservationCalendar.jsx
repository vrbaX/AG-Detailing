import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import DayPlan from './DayPlan'
import { statusLabels } from '../lib/bookingStatus'
import { dayStates } from '../lib/dayPlan'
import { dayLabel, groupCalendarRows, monthLabel, monthWeeks, shiftDay, shiftMonth, shopDay, weekday } from '../lib/reservationCalendar'
import { buildReservationTimeline } from '../lib/reservationTimeline'

const weekdays = ['Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota', 'Neděle']
const emptyEntries = []
const shortWeekdays = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne']

// Keep customers out of the fetch path, not just out of the rendered calendar.
// The database independently checks the role before returning any schedule.
export default function ReservationCalendar({ profile, ...props }) {
  if (profile?.role !== 'admin' && profile?.role !== 'employee') return null
  return <StaffCalendar key={profile.id + profile.role} profile={profile} {...props} />
}

function StaffCalendar({ profile, jobs, employees, loadMonth, refreshKey, onOpen }) {
  const [selected, setSelected] = useState(() => shopDay())
  const [retry, setRetry] = useState(0)
  const [result, setResult] = useState(null)
  const grid = useRef(null)
  const focusDay = useRef(false)
  const today = shopDay()
  const first = selected.slice(0, 7) + '-01'
  const until = shiftMonth(first, 1)
  const weeks = useMemo(() => monthWeeks(first, until), [first, until])
  const request = useMemo(() => ({ first, until, refreshKey, retry, loadMonth }), [first, until, refreshKey, retry, loadMonth])

  useEffect(() => {
    let current = true
    const controller = new AbortController()
    async function read() {
      try {
        const rows = await request.loadMonth(request.first, request.until, controller.signal)
        if (current) setResult({ request, days: groupCalendarRows(rows, request.first, request.until) })
      } catch {
        if (current) setResult({ request, failed: true })
      }
    }
    read()
    return () => { current = false; controller.abort() }
  }, [request])

  useLayoutEffect(() => {
    if (focusDay.current) {
      focusDay.current = false
      grid.current?.querySelector('[aria-pressed="true"]')?.focus()
    }
  }, [selected])

  // Quiet same-month refreshes keep the working agenda readable. Month/account
  // changes never borrow an old result, and a failed refresh replaces it.
  const sameMonth = result?.days && result.request.first === first && result.request.loadMonth === loadMonth
  const current = result?.request === request || sameMonth ? result : null
  const days = current?.days
  const entries = days?.get(selected) || emptyEntries
  const timeline = useMemo(() => days && buildReservationTimeline(selected, entries), [days, selected, entries])

  const states = dayStates(entries, Object.keys(statusLabels))

  function onDayKey(event, key) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const offsets = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7, Home: -weekday(key), End: 6 - weekday(key) }
    const next = Object.hasOwn(offsets, event.key) ? shiftDay(key, offsets[event.key])
      : event.key === 'PageUp' ? shiftMonth(key, -1) : event.key === 'PageDown' ? shiftMonth(key, 1) : null
    if (!next) return
    event.preventDefault()
    if (next !== selected) {
      focusDay.current = true
      setSelected(next)
    }
  }

  return (
    <section className="account-section reservation-calendar" id="kalendar-rezervaci" tabIndex={-1} aria-labelledby="reservation-calendar-title">
      <header className="reservation-calendar__header">
        <div className="reservation-calendar__intro">
          <span className="eyebrow portal-kicker">Plán dílny</span>
          <h2 id="reservation-calendar-title">Kalendář rezervací</h2>
          <p>Vyberte den a otevřete zakázku přímo z plánu.</p>
        </div>
      </header>
      <div className="reservation-calendar__layout">
        <section className="reservation-calendar__month" aria-labelledby="reservation-calendar-month">
          <div className="reservation-calendar__toolbar">
            <h3 id="reservation-calendar-month" aria-live="polite"><span key={first}>{monthLabel(first)}</span></h3>
            <div className="reservation-calendar__nav" role="group" aria-label="Navigace v kalendáři">
              <button type="button" aria-label="Předchozí měsíc" onClick={() => setSelected((key) => shiftMonth(key, -1))}>Zpět</button>
              <button type="button" onClick={() => setSelected(shopDay())}>Dnes</button>
              <button type="button" aria-label="Další měsíc" onClick={() => setSelected((key) => shiftMonth(key, 1))}>Dál</button>
            </div>
          </div>
          <table className="reservation-calendar__grid" aria-labelledby="reservation-calendar-month" ref={grid}>
            <thead><tr>{weekdays.map((label, i) => <th key={label} scope="col" abbr={label}>{shortWeekdays[i]}</th>)}</tr></thead>
            <tbody key={first}>{weeks.map((week, n) => (
              <tr key={n}>{week.map((key, i) => {
                if (!key) return <td key={i} />
                const count = days?.get(key)?.length || 0
                return <td key={i}><button type="button" className="reservation-calendar__day" data-booked={count > 0}
                  aria-pressed={key === selected} aria-current={key === today ? 'date' : undefined}
                  aria-label={dayLabel(key) + (days ? ', počet rezervací: ' + count : '')} tabIndex={key === selected ? 0 : -1}
                  onClick={() => setSelected(key)} onKeyDown={(event) => onDayKey(event, key)}>
                  <span>{Number(key.slice(-2))}</span>
                  {count > 0 && <span className="reservation-calendar__count" aria-hidden="true">{count}</span>}
                </button></td>
              })}</tr>
            ))}</tbody>
          </table>
          {states.length > 0 && <ul className="day-states" aria-label="Stavy rezervací ve vybraném dni">
            {states.map(([status, count]) => <li key={status} data-status={status}>{statusLabels[status]} <b>{count}</b></li>)}
          </ul>}
        </section>
        {timeline ? <DayPlan day={selected} timeline={timeline} rows={entries} jobs={jobs} profile={profile} employees={employees}
          onDay={offset => setSelected(key => shiftDay(key, offset))} onOpen={onOpen} /> : (
          <div className="reservation-calendar__notice">
            <h3>Plán dne</h3>
            {current?.failed ? <>
              <p className="reservation-calendar__feedback" role="status">Kalendář se nepodařilo načíst.</p>
              <button type="button" className="reservation-calendar__retry account-outline-button" onClick={() => setRetry((n) => n + 1)}>Zkusit znovu</button>
            </> : <p className="reservation-calendar__feedback" role="status">Načítám rezervace…</p>}
          </div>
        )}
      </div>
    </section>
  )
}
