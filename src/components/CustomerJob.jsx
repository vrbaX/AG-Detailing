import { useLayoutEffect, useRef } from 'react'
import { reservationLink } from '../lib/accountBooking'
import { statusLabels } from '../lib/bookingStatus'
import { BookingControls, CustomerRequest } from './BookingRequest'
import { canChange, needsConsent } from '../lib/bookingRequests'

const day = new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'medium', timeZone: 'Europe/Prague' })
const clock = new Intl.DateTimeFormat('cs-CZ', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Prague' })
const steps = ['pending', 'confirmed', 'in_progress', 'quality_check', 'ready_for_pickup', 'completed']
const labels = ['Přijato', 'Potvrzeno', 'V realizaci', 'Kontrola', 'Připraveno', 'Dokončeno']

function JobDate({ label, value }) {
  const date = value && new Date(value)
  return (
    <div>
      <dt>{label}</dt>
      <dd>{date ? <time dateTime={value}>
        <strong>{clock.format(date)}</strong>
        <span>{day.format(date)}</span>
      </time> : 'Upřesníme'}</dd>
    </div>
  )
}

function JobSummary({ booking, vehicle, service, request }) {
  // A date the customer has not agreed to yet is not a confirmed one.
  const status = needsConsent(request) && canChange(booking) ? 'rescheduled' : booking.status
  return (
    <>
      <div className="customer-booking-head">
        <div>
          <h3>{vehicle ? `${vehicle.make} ${vehicle.model}` : 'Vozidlo'}</h3>
          {service && <p>{service.name}</p>}
        </div>
        <span key={status} className={`staff-status status-${status}`}>{statusLabels[status]}</span>
      </div>
      <dl className="job-dates">
        <JobDate label="Přistavení" value={booking.start_at} />
        <JobDate label="Odhad dokončení" value={booking.estimated_end_at} />
      </dl>
    </>
  )
}

function JobProgress({ status, updates }) {
  const rescheduled = status === 'rescheduled'
  const stage = rescheduled ? updates.find(item => steps.includes(item.status))?.status || 'confirmed' : status
  const current = Math.max(0, steps.indexOf(stage))
  const percent = current / (steps.length - 1) * 100
  return (
    <div className="booking-progress-visual">
      {rescheduled && <p className="booking-exception">Při změně termínu zobrazujeme poslední potvrzený krok.</p>}
      <div className="booking-track" role="progressbar" aria-label="Průběh zakázky"
        aria-valuenow={Math.round(percent)} aria-valuetext={labels[current]}>
        <div className="booking-progress">
          <div className="booking-progress-fill" style={{ width: percent + '%' }} />
        </div>
        <div className="booking-progress-steps">
          {steps.map((step, index) => (
            <div className={`booking-progress-step ${index < current ? 'is-done' : index === current ? 'is-current' : ''}`} key={step}>
              <span className="booking-progress-node">{index + 1}</span>
              <span className="booking-progress-label">{labels[index]}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="booking-step-summary">Krok {current + 1} z {steps.length} · {labels[current]}</p>
    </div>
  )
}

export function CustomerJob({ booking, vehicle, service, past, updates, request, busy, onDetails, onAccept, onWithdraw }) {
  const message = updates[0]?.message
  return (
    <article className="customer-booking" id={`zakazka-${booking.id}`} tabIndex={-1}>
      <JobSummary booking={booking} vehicle={vehicle} service={service} request={request} />
      <CustomerRequest booking={booking} request={request} busy={busy} onAccept={onAccept} onWithdraw={onWithdraw}
        onPropose={id => onDetails(id, 'date')} />
      {!past && <JobProgress status={booking.status} updates={updates} />}
      <div className="job-actions">
        {message && message !== statusLabels[booking.status] && <p className="booking-update">{message}</p>}
        {past && vehicle && service &&
          <a className="account-text-button" href={reservationLink(service.name)} data-vehicle={vehicle.id}>
            Rezervovat znovu
          </a>}
        <button type="button" className="account-outline-button" aria-haspopup="dialog"
          onClick={() => onDetails(booking.id)}>Detail zakázky</button>
      </div>
    </article>
  )
}

export function JobDetails({ booking, vehicle, service, updates, request, form, controls, busy, open, onDismiss, ...actions }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    if (!open) return undefined
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [open])

  return (
    <dialog ref={ref} className="job-details" aria-labelledby="job-details-title"
      onCancel={event => { event.preventDefault(); onDismiss() }}>
      <div className="account-section-title">
        <h2 id="job-details-title">Detail zakázky</h2>
        <button type="button" className="account-outline-button" onClick={onDismiss}>Zavřít</button>
      </div>
      <JobSummary booking={booking} vehicle={vehicle} service={service} request={request} />
      {vehicle?.registration && <p className="job-registration">SPZ · {vehicle.registration}</p>}
      {booking.customer_note && <section>
        <h4>Vaše zadání</h4>
        <p>{booking.customer_note}</p>
      </section>}
      {controls && <BookingControls booking={booking} request={request} initial={form} busy={busy} {...actions} />}
      {updates.length > 0 && <section>
        <h4>Průběh zakázky</h4>
        <ol>
          {updates.map(item => (
            <li key={item.id}>
              <time dateTime={item.created_at}>{day.format(new Date(item.created_at))} · {clock.format(new Date(item.created_at))}</time>
              <p>{item.message || statusLabels[item.status]}</p>
            </li>
          ))}
        </ol>
      </section>}
    </dialog>
  )
}
