import { useId, useState } from 'react'
import { statusLabels } from '../lib/bookingStatus'
import { dayLabel } from '../lib/reservationCalendar'
import { formatTimelineTime } from '../lib/reservationTimeline'

function countLabel(count) {
  if (count === 0) return 'Žádné rezervace'
  return count + (count < 5 ? ' rezervace' : ' rezervací')
}

// The calendar mounts a fresh navigator for each selected day. A data refresh
// can update the workshop schedule without moving the hour the user picked.
export default function ReservationTimeline({ day, timeline }) {
  const id = useId()
  const { slots, defaultIndex } = timeline
  const [picked, setPicked] = useState(null)
  const index = Math.min(picked ?? defaultIndex, slots.length - 1)
  const slot = slots[index]
  if (!slot) return null

  const range = slot.label + ' až ' + slot.endLabel
  const count = countLabel(slot.entries.length)
  return (
    <section className="reservation-timeline" aria-labelledby={id + '-title'}>
      <header className="reservation-timeline__header">
        <h3 id={id + '-title'}>Hodinový přehled</h3>
        <p className="reservation-timeline__date"><time dateTime={day}>{dayLabel(day)}</time></p>
        <p id={id + '-hint'}>Vyberte hodinu. Značky na ose ukazují rezervace mimo zrušené termíny.</p>
      </header>
      <div className="reservation-timeline__selection">
        <button type="button" className="reservation-timeline__step" aria-label="Předchozí hodina"
          disabled={index === 0} onClick={() => setPicked(index - 1)}>Zpět</button>
        <output htmlFor={id} className="reservation-timeline__readout" aria-label="Vybraná hodina" aria-live="off">
          <span>{slot.label}</span><span aria-hidden="true">–</span><span>{slot.endLabel}</span>
        </output>
        <button type="button" className="reservation-timeline__step" aria-label="Další hodina"
          disabled={index === slots.length - 1} onClick={() => setPicked(index + 1)}>Dál</button>
      </div>
      <div className="reservation-timeline__rail">
        <div className="reservation-timeline__marks" aria-hidden="true">
          {slots.map((item, i) => <i key={item.startMs} data-occupied={item.entries.some((row) => row.status !== 'cancelled')} data-selected={i === index} />)}
        </div>
        <input id={id} className="reservation-timeline__range" type="range" min={0} max={slots.length - 1}
          step={1} value={index} aria-label="Hodina rezervací" aria-valuetext={range + ', ' + count}
          aria-describedby={id + '-hint'} aria-controls={id + '-result'} onChange={(event) => setPicked(event.currentTarget.valueAsNumber)} />
        <div className="reservation-timeline__ticks" aria-hidden="true">
          <span>{slots[0].label}</span><span>{slots[Math.floor(slots.length / 2)].label}</span><span>{slots.at(-1).label}</span>
        </div>
      </div>
      <div id={id + '-result'} className="reservation-timeline__result">
        <p className="reservation-timeline__summary" role="status" aria-atomic="true">
          <span className="sr-only">{range}: </span>{count} v této hodině.
        </p>
        {slot.entries.length > 0 && <ul className="reservation-timeline__list" aria-label="Rezervace ve vybrané hodině">
          {slot.entries.map((row, i) => (
            <li className="reservation-timeline__entry" key={row.start_at + ':' + i}>
              <div><strong>{row.service_name || 'Servisní zakázka'}</strong>
                <span className={'staff-status status-' + row.status}>{statusLabels[row.status] || 'Neznámý stav'}</span></div>
              <small className="reservation-timeline__time"><time dateTime={row.start_at}>{formatTimelineTime(row.start_at, day, slots)}</time>
                {Date.parse(row.estimated_end_at) > Date.parse(row.start_at)
                  ? <> – <time dateTime={row.estimated_end_at}>{formatTimelineTime(row.estimated_end_at, day, slots)}</time></>
                  : ' · konec neurčen'}</small>
            </li>
          ))}
        </ul>}
      </div>
    </section>
  )
}
