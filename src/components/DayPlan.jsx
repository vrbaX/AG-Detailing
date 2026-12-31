import { statusLabels } from '../lib/bookingStatus'
import { buildDayPlan, relativeDay, reservationCount } from '../lib/dayPlan'

// One lane per person, one slanted bar per reservation. A bar opens its job only
// when this account may see that job; other work stays anonymous.
export default function DayPlan({ day, timeline, rows, jobs, profile, employees, onDay, onOpen }) {
  const plan = buildDayPlan({ day, timeline, rows, jobs, profile, employees })
  return (
    <section className="day-plan" aria-labelledby="day-plan-title">
      <header className="day-plan__header">
        <div>
          <h3 id="day-plan-title" aria-live="polite"><span key={day}>{relativeDay(day)}</span></h3>
          <p>{plan.count ? reservationCount(plan.count) : 'Žádné rezervace'}{plan.cancelled > 0 && `, zrušené: ${plan.cancelled}`}</p>
        </div>
        <div className="reservation-calendar__nav" role="group" aria-label="Den v plánu">
          <button type="button" aria-label="Předchozí den" onClick={() => onDay(-1)}>Zpět</button>
          <button type="button" aria-label="Další den" onClick={() => onDay(1)}>Dál</button>
        </div>
      </header>
      <div className="day-plan__board" key={day} style={{ '--hours': plan.hours.length }}>
        <div className="day-plan__hours" aria-hidden="true">
          {plan.hours.map(slot => <span key={slot.startMs}>{slot.label.replace(/^0/, '').replace(':00', '')}</span>)}
        </div>
        {plan.lanes.map(lane => (
          <section className="day-plan__lane" key={lane.id} aria-label={lane.label}>
            <h4>{lane.label}</h4>
            {lane.items.length ? <ul style={{ '--levels': lane.levels }}>
              {lane.items.map((item, index) => {
                const { row, job } = item
                const status = job?.waiting || statusLabels[row.status] || 'Neznámý stav'
                const content = <>
                  <strong>{job?.vehicleName || row.service_name || 'Servisní zakázka'}</strong>
                  <span className="day-plan__time">{item.time}</span>
                  <span className="day-plan__status">{status}</span>
                </>
                return (
                  <li key={job?.id || index} style={{ '--from': item.from, '--to': item.to, '--level': item.level }}>
                    {job ? <button type="button" className="day-plan__job" data-status={row.status} data-waiting={job.waiting ? '' : undefined}
                      title={`${job.vehicleName}, ${item.time}, ${status}`} onClick={() => onOpen(job.id)}>{content}</button>
                      : <div className="day-plan__job" data-status={row.status} title={`${row.service_name || 'Servisní zakázka'}, ${item.time}, ${status}`}>{content}</div>}
                  </li>
                )
              })}
            </ul> : <p>Volno</p>}
          </section>
        ))}
        {plan.now !== null && <i className="day-plan__now" style={{ '--from': plan.now }} aria-hidden="true" />}
      </div>
    </section>
  )
}
