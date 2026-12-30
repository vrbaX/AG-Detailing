import { useLayoutEffect, useRef, useState } from 'react'
import { calendarDays, dayLabel, monthLabel, shiftDay, shiftMonth, weekday } from '../lib/reservationCalendar'

const weekdays = [['Pondělí', 'Po'], ['Úterý', 'Út'], ['Středa', 'St'], ['Čtvrtek', 'Čt'], ['Pátek', 'Pá'], ['Sobota', 'So'], ['Neděle', 'Ne']]

export default function BookingCalendar({ value, today, onChange, repeats, describedBy }) {
  const [cursor, setCursor] = useState(value || today)
  const [direction, setDirection] = useState(1)
  const grid = useRef(null)
  const focusDay = useRef(false)
  const month = cursor.slice(0, 7)
  const days = calendarDays(month + '-01')

  useLayoutEffect(() => {
    if (!focusDay.current) return
    focusDay.current = false
    grid.current.querySelector('[tabindex="0"]').focus()
  }, [cursor])

  function move(next) {
    const day = next < today ? today : next
    if (day.slice(0, 7) !== month) setDirection(day > cursor ? 1 : -1)
    setCursor(day)
    return day !== cursor
  }

  function onKeyDown(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const offsets = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7, Home: -weekday(cursor), End: 6 - weekday(cursor) }
    const next = Object.hasOwn(offsets, event.key) ? shiftDay(cursor, offsets[event.key])
      : event.key === 'PageUp' ? shiftMonth(cursor, -1) : event.key === 'PageDown' ? shiftMonth(cursor, 1) : null
    if (!next) return
    event.preventDefault()
    focusDay.current = move(next)
  }

  return (
    <div className="booking-calendar">
      <div className="booking-calendar-bar">
        <strong id="booking-month" aria-live="polite"><span key={month}>{monthLabel(month + '-01')}</span></strong>
        <div role="group" aria-label="Měsíc">
          <button type="button" aria-label="Předchozí měsíc" disabled={month === today.slice(0, 7)}
            onClick={() => move(shiftMonth(cursor, -1))}>Zpět</button>
          <button type="button" aria-label="Další měsíc" onClick={() => move(shiftMonth(cursor, 1))}>Dál</button>
        </div>
      </div>
      <table aria-labelledby="booking-month" aria-describedby={describedBy} ref={grid} onKeyDown={onKeyDown}>
        <thead><tr>{weekdays.map(([name, short]) => <th key={name} scope="col" abbr={name}>{short}</th>)}</tr></thead>
        <tbody key={month} data-direction={direction}>
          {[0, 7, 14, 21, 28, 35].map(start => (
            <tr key={start}>{days.slice(start, start + 7).map(day => (
              <td key={day}>
                <button type="button" disabled={day < today} aria-pressed={day === value}
                  aria-current={day === today ? 'date' : undefined} tabIndex={day === cursor ? 0 : -1}
                  aria-label={dayLabel(day) + (repeats.includes(day) ? ', další návštěva' : '')}
                  data-outside={!day.startsWith(month) || undefined} data-repeat={repeats.includes(day) || undefined}
                  onClick={() => { move(day); onChange(day) }}>
                  {Number(day.slice(-2))}
                </button>
              </td>
            ))}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
