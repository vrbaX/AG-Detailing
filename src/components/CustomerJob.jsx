import { useLayoutEffect, useRef } from 'react'
import { reservationLink } from '../lib/accountBooking'
import { statusLabels } from '../lib/bookingStatus'
import { BookingControls, CustomerRequest } from './BookingRequest'
import { canChange, needsConsent } from '../lib/bookingRequests'
import { currentStep, jobSteps, jobStory, latestNote, servicePhoto } from '../lib/jobStory'

const day = new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'medium', timeZone: 'Europe/Prague' })
const clock = new Intl.DateTimeFormat('cs-CZ', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Prague' })
const longDay = new Intl.DateTimeFormat('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Prague' })
const shortDay = new Intl.DateTimeFormat('cs-CZ', { day: 'numeric', month: 'numeric', timeZone: 'Europe/Prague' })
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

// A date the customer has not agreed to yet is not a confirmed one.
const shownStatus = (booking, request) => needsConsent(request) && canChange(booking) ? 'rescheduled' : booking.status
const carName = vehicle => vehicle ? `${vehicle.make} ${vehicle.model}` : 'Vozidlo'

function JobSummary({ booking, vehicle, service, request }) {
  const status = shownStatus(booking, request)
  return (
    <>
      <div className="customer-booking-head">
        <div>
          <h3>{carName(vehicle)}</h3>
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
  const current = currentStep(status, updates)
  const percent = current / (jobSteps.length - 1) * 100
  return (
    <div className="booking-progress-visual">
      {rescheduled && <p className="booking-exception">Při změně termínu zobrazujeme poslední potvrzený krok.</p>}
      <div className="booking-track" role="progressbar" aria-label="Průběh zakázky"
        aria-valuenow={Math.round(percent)} aria-valuetext={labels[current]}>
        <div className="booking-progress">
          <div className="booking-progress-fill" style={{ width: percent + '%' }} />
        </div>
        <div className="booking-progress-steps">
          {jobSteps.map((step, index) => (
            <div className={`booking-progress-step ${index < current ? 'is-done' : index === current ? 'is-current' : ''}`} key={step}>
              <span className="booking-progress-node">{index + 1}</span>
              <span className="booking-progress-label">{labels[index]}</span>
            </div>
          ))}
        </div>
      </div>
      <p className="booking-step-summary">Krok {current + 1} z {jobSteps.length} · {labels[current]}</p>
    </div>
  )
}

export function CustomerJob({ booking, vehicle, service, past, updates, request, busy, onDetails, onAccept, onWithdraw }) {
  const message = latestNote(updates)
  return (
    <article className="customer-booking" id={`zakazka-${booking.id}`} tabIndex={-1}>
      <JobSummary booking={booking} vehicle={vehicle} service={service} request={request} />
      <CustomerRequest booking={booking} request={request} busy={busy} onAccept={onAccept} onWithdraw={onWithdraw}
        onPropose={id => onDetails(id, 'date')} />
      {!past && <JobProgress status={booking.status} updates={updates} />}
      <div className="job-actions">
        {message && <p className="booking-update">{message}</p>}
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

function JobStory({ booking, updates }) {
  return (
    <ol className="job-story">
      {jobStory(booking.status, updates).map(({ step, at, notes, state }, index) => (
        <li key={step} data-state={state} aria-current={state === 'current' ? 'step' : undefined} style={{ '--step': index }}>
          <div className="job-story__step">
            <strong>{step === 'cancelled' ? 'Zrušeno' : labels[index]}</strong>
            {at && <time dateTime={at}>{shortDay.format(new Date(at))} {clock.format(new Date(at))}</time>}
          </div>
          {notes.map(note => <p key={note.id}>{note.text}</p>)}
        </li>
      ))}
    </ol>
  )
}

function SheetDate({ label, value }) {
  const date = value && new Date(value)
  return (
    <div>
      <dt>{label}</dt>
      <dd>{date ? <time dateTime={value} key={value}>
        <strong>{clock.format(date)}</strong>
        <span>{longDay.format(date)}</span>
      </time> : 'Upřesníme'}</dd>
    </div>
  )
}

export function JobDetails({ booking, vehicle, service, updates, request, form, controls, busy, open, onDismiss, onAccept, onWithdraw, onRequest, onNote }) {
  const ref = useRef(null)
  const status = shownStatus(booking, request)
  const editable = controls && canChange(booking)
  useLayoutEffect(() => {
    if (!open) return undefined
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [open])

  return (
    <dialog ref={ref} className="job-details" aria-labelledby="job-details-title"
      onCancel={event => { event.preventDefault(); onDismiss() }}>
      <div className="job-sheet__bar">
        <strong>Detail zakázky</strong>
        <button type="button" className="account-outline-button job-sheet__close" onClick={onDismiss}>Zavřít</button>
      </div>
      <header className="job-sheet__head">
        <div className="job-sheet__photo" aria-hidden="true"><img src={servicePhoto(service?.name)} alt="" /></div>
        <div className="job-sheet__title">
          <h2 id="job-details-title">{carName(vehicle)}</h2>
          {service && <p>{service.name}</p>}
          <span key={status} className={`staff-status status-${status}`}>{statusLabels[status]}</span>
        </div>
      </header>
      <dl className="job-sheet__dates">
        <SheetDate label="Přistavení" value={booking.start_at} />
        <SheetDate label="Odhad dokončení" value={booking.estimated_end_at} />
      </dl>
      {controls && <CustomerRequest booking={booking} request={request} busy={busy} onAccept={onAccept} onWithdraw={onWithdraw} />}
      <div className="job-sheet__body">
        <section>
          <h3>Průběh zakázky</h3>
          <JobStory booking={booking} updates={updates} />
        </section>
        <div className="job-sheet__side">
          {editable && <BookingControls booking={booking} request={request} initial={form} busy={busy}
            onRequest={onRequest} onNote={onNote} />}
          {!editable && booking.customer_note && <section>
            <h3>Vaše poznámka</h3>
            <p>{booking.customer_note}</p>
          </section>}
          <section>
            <h3>Údaje</h3>
            <dl className="job-sheet__facts">
              {vehicle?.registration && <div><dt>SPZ</dt><dd>{vehicle.registration}</dd></div>}
              {vehicle?.year && <div><dt>Rok výroby</dt><dd>{vehicle.year}</dd></div>}
              <div><dt>Číslo zakázky</dt><dd>{booking.id.slice(0, 8).toUpperCase()}</dd></div>
            </dl>
          </section>
          {['completed', 'cancelled'].includes(booking.status) && vehicle && service &&
            <a className="button-primary" href={reservationLink(service.name)} data-vehicle={vehicle.id}>Rezervovat znovu</a>}
        </div>
      </div>
    </dialog>
  )
}
