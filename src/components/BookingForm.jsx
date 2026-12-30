import { useId, useRef, useState } from 'react'
import BookingCalendar from './BookingCalendar'
import DemoNotice from './DemoNotice'
import { Appear, RollingNumber } from './Motion'
import { estimateLabel, formatPrice, frequencies, frequenciesFor, noteLimit, timeSlots } from '../lib/reservation'
import { guestRequest, submitGuestBooking } from '../lib/guestBooking'
import { displayTime, nextVisits, shopDay, shortDate, shortDayLabel } from '../lib/reservationCalendar'

const showTime = time => time.replace(/^0/, '')

function Ticket({ date, time }) {
  return (
    <dl className="booking-ticket" aria-live="polite">
      <div>
        <dt>Den</dt>
        <dd key={date} data-empty={!date || undefined}>{date ? shortDayLabel(date) : 'Vyberte v kalendáři'}</dd>
      </div>
      <div>
        <dt>Přistavení</dt>
        <dd key={time} data-empty={!time || undefined}>{time ? showTime(time) : 'Vyberte čas'}</dd>
      </div>
    </dl>
  )
}

function Frequency({ plan, update, busy, visits }) {
  return (
    <fieldset className="booking-part" disabled={busy}>
      <legend>Jak často</legend>
      <div className="booking-frequency">
        {frequenciesFor(plan.method).map(item => (
          <label key={item.id}>
            <input type="radio" name="frequency" value={item.id} checked={plan.frequency === item.id}
              onChange={() => update({ frequency: item.id })} />
            <span>{item.label}</span>
          </label>
        ))}
      </div>
      <Appear when={visits.length > 0}>
        <p className="booking-hint">Další návštěvy by vyšly na {visits.map(shortDate).join(', ')} Teď odesíláte jen první termín.</p>
      </Appear>
    </fieldset>
  )
}

function Company({ busy }) {
  return (
    <fieldset className="booking-part" disabled={busy}>
      <legend>Firma</legend>
      <div className="booking-fields">
        <label className="reserve-wide">Název firmy
          <input required name="company" autoComplete="off" placeholder="Testovací firma s.r.o." maxLength={100} pattern=".*\S.*" />
        </label>
        <label>Počet vozů
          <input required name="fleet" type="number" inputMode="numeric" min="1" max="999" defaultValue="2" />
        </label>
        <label><span>IČO <small>Volitelné</small></span>
          <input name="companyId" inputMode="numeric" autoComplete="off" placeholder="00000000" maxLength={8} pattern="[0-9]{8}" title="IČO má 8 číslic." />
        </label>
      </div>
    </fieldset>
  )
}

export default function BookingForm({ plan, update, busy, onBusy, onSent, account, onSubmit }) {
  const [error, setError] = useState('')
  const [date, setDate] = useState('')
  const [slot, setSlot] = useState('')
  const [otherTime, setOtherTime] = useState('')
  const [dateMissing, setDateMissing] = useState(false)
  const form = useRef(null)
  const id = useId()
  const now = new Date()
  const today = shopDay(now)
  const currentTime = displayTime(now, today)
  const time = slot === 'other' ? otherTime : slot
  const partnership = plan.method === 'dlouhodobe' || plan.method === 'firma'
  const months = partnership ? frequencies.find(item => item.id === plan.frequency).months : 0
  const visits = nextVisits(date, months)
  const passed = value => date === today && value <= currentTime

  function chooseDate(day) {
    setDate(day)
    setDateMissing(false)
    if (day === today && slot && slot !== 'other' && slot <= currentTime) setSlot('')
  }

  // The calendar has no native field to validate. Check it before the browser
  // moves on to the fields below it.
  function checkDate(event) {
    if (date) return
    event.preventDefault()
    setDateMissing(true)
    form.current.querySelector('.booking-calendar td button[tabindex="0"]')?.focus()
  }

  async function submit(event) {
    event.preventDefault()
    if (busy || !date || !time || !plan.indices.length) return
    const fields = { ...Object.fromEntries(new FormData(event.currentTarget)), date, time }
    const phone = fields.phone.replace(/[\s()-]/g, '')
    if (!/^\+?\d{9,15}$/.test(phone)) {
      setError('Zadejte telefon s 9 až 15 číslicemi, případně s předvolbou.')
      return
    }
    if (fields.email?.trim() && !/^[^@\s]+@[^@\s]+[.][^@\s]+$/.test(fields.email.trim())) {
      event.currentTarget.elements.email.closest('details').open = true
      setError('Zadejte platný e-mail nebo toto pole ponechte prázdné.')
      return
    }
    setError('')
    onBusy(true)
    try {
      if (account) await onSubmit(plan, fields)
      else await submitGuestBooking(guestRequest(plan, fields))
      onSent({ date, time })
    } catch (reason) {
      setError(reason.message)
    } finally {
      onBusy(false)
    }
  }

  return (
    <form method="post" id="termin" tabIndex={-1} className="reserve-form" ref={form} onSubmit={submit} aria-busy={busy}>
      <div className="reserve-form-heading">
        <h2>{partnership ? 'První termín' : 'Termín'} a kontakt<span>.</span></h2>
        <Ticket date={date} time={time} />
      </div>

      <Appear when={partnership}><Frequency plan={plan} update={update} busy={busy} visits={visits} /></Appear>

      <fieldset className="booking-part" disabled={busy}>
        <legend className="sr-only">Den</legend>
        <BookingCalendar value={date} today={today} onChange={chooseDate} repeats={visits}
          describedBy={dateMissing ? id + '-date' : undefined} />
        <Appear when={dateMissing}><p role="alert" id={id + '-date'}>Vyberte den v kalendáři.</p></Appear>
      </fieldset>

      <fieldset className="booking-part" disabled={busy}>
        <legend>Čas přistavení</legend>
        <div className="booking-times">
          {timeSlots.map(value => (
            <label key={value}>
              <input type="radio" name="slot" value={value} required checked={slot === value} disabled={passed(value)}
                onChange={() => setSlot(value)} />
              <span>{showTime(value)}</span>
            </label>
          ))}
          <label>
            <input type="radio" name="slot" value="other" required checked={slot === 'other'} onChange={() => setSlot('other')} />
            <span>Jiný<span className="sr-only"> čas</span></span>
          </label>
        </div>
        <Appear when={slot === 'other'}>
          <label className="booking-other">Vlastní čas
            <input required type="time" value={otherTime} onChange={event => setOtherTime(event.target.value)} />
          </label>
        </Appear>
        <p className="booking-hint">Volný termín se ověří při odeslání.</p>
      </fieldset>

      <Appear when={plan.method === 'firma'}><Company busy={busy} /></Appear>

      <fieldset className="booking-part" disabled={busy}>
        <legend>{plan.method === 'firma' ? 'Kontaktní osoba' : 'Kontakt'}</legend>
        <div className="booking-fields">
          <DemoNotice />
          {account && <label className="reserve-wide">Vůz z garáže
            <select name="vehicleId" required defaultValue={history.state?.vehicleId || (account.vehicles.length === 1 ? account.vehicles[0].id : '')}
              onChange={event => history.replaceState({ ...history.state, vehicleId: event.target.value }, '')}>
              <option value="">Vyberte vůz</option>
              {account.vehicles.map(car => <option key={car.id} value={car.id}>
                {car.make} {car.model}{car.registration && ' · ' + car.registration}
              </option>)}
            </select>
          </label>}
          {!account && <label>Jméno a příjmení
            <input required name="name" autoComplete="off" placeholder="Testovací jméno" maxLength={100} pattern=".*\S.*" />
          </label>}
          <label className={account ? 'reserve-wide' : undefined}>Telefon
            <input required name="phone" defaultValue={account?.phone || ''} type="tel" autoComplete="off" placeholder="000 000 000" maxLength={30} />
          </label>
          {account ? <label className="reserve-wide">Poznámka (volitelné)
            <textarea name="note" rows="2" maxLength={noteLimit(plan)} />
          </label> : <details className="reserve-wide">
            <summary><span>E-mail, vůz a poznámka</span> <small>Volitelné</small></summary>
            <label>E-mail
              <input name="email" type="email" onInvalid={event => { event.target.closest('details').open = true }} autoComplete="off" placeholder="test@example.com" maxLength={254} />
            </label>
            <label>Značka a model vozu
              <input name="vehicle" placeholder="Např. Škoda Octavia" maxLength={100} />
            </label>
            <label>Poznámka
              <textarea name="note" rows="2" maxLength={noteLimit(plan)} />
            </label>
          </details>}
        </div>
      </fieldset>

      <div className="reserve-form-footer">
        <Appear when={!plan.indices.length}><p role="status">Vyberte alespoň jednu položku péče.</p></Appear>
        <Appear when={error}><p role="alert">{error}</p></Appear>
        <div className="reserve-form-send">
          <div className="reserve-form-total">
            <span>{estimateLabel(plan)}</span>
            <strong><RollingNumber value={plan.total} format={formatPrice} /></strong>
            <small>{plan.vehicle.label} · {plan.condition.label}</small>
          </div>
          <button className="button-primary" type="submit" disabled={busy || !plan.indices.length} onClick={checkDate}>
            {busy ? 'Odesílám…' : 'Odeslat testovací žádost'}
          </button>
        </div>
      </div>
    </form>
  )
}
