import { useId, useRef, useState } from 'react'
import BookingCalendar from './BookingCalendar'
import DemoNotice from './DemoNotice'
import { Appear, RollingNumber } from './Motion'
import { estimateLabel, formatPrice, frequencies, frequenciesFor, itemCount, noteLimit, timeSlots } from '../lib/reservation'
import { guestRequest, submitGuestBooking } from '../lib/guestBooking'
import { displayTime, nextVisits, shopDay, shortDate, shortDayLabel } from '../lib/reservationCalendar'

const showTime = time => time.replace(/^0/, '')

// The job sheet repeats every choice in one place, next to the only submit button.
function JobSheet({ plan, date, time, busy, error, byPhone, onSubmitClick }) {
  const frequency = frequencies.find(item => item.id === plan.frequency)
  return (
    <aside className="reserve-sheet" aria-label="Souhrn zakázky">
      <h2>Vaše zakázka<span>.</span></h2>
      <dl>
        <div><dt>Služba</dt><dd key={plan.service.id}>{plan.service.name}</dd></div>
        <div><dt>Vůz</dt><dd key={plan.vehicle.id + plan.condition.id}>{plan.vehicle.label}, {plan.condition.label.toLowerCase()}</dd></div>
        <div><dt>Rozsah</dt><dd key={plan.preset.id + plan.indices.length}>{plan.custom ? 'Vlastní výběr' : plan.preset.name}, {itemCount(plan.indices.length)}</dd></div>
        {frequency && <div><dt>Jak často</dt><dd key={frequency.id}>{frequency.label}</dd></div>}
      </dl>
      {!byPhone && <p className="reserve-sheet-date" aria-live="polite" data-empty={!date && !time || undefined}>
        <span key={date}>{date ? shortDayLabel(date) : time ? 'Vyberte den' : 'Den a čas zatím nevybrány'}</span>
        {(date || time) && <b key={time}>{time ? showTime(time) : 'Vyberte čas'}</b>}
      </p>}
      <div className="reserve-sheet-price">
        <dl>
          <div><dt>Základ</dt><dd><RollingNumber value={plan.estimate} format={formatPrice} /></dd></div>
          <div><dt>Doplňky</dt><dd><RollingNumber value={plan.extras} format={formatPrice} /></dd></div>
        </dl>
        <p aria-live="polite"><span>{estimateLabel(plan)}</span>
          <strong><RollingNumber value={plan.total} format={formatPrice} /></strong></p>
        <small>Všechny ceny jsou ukázkové.</small>
      </div>
      <Appear when={!byPhone && !plan.indices.length}><p role="status">Vyberte alespoň jednu položku péče.</p></Appear>
      <Appear when={error}><p role="alert">{error}</p></Appear>
      {!byPhone && <button className="button-primary" type="submit" disabled={busy || !plan.indices.length} onClick={onSubmitClick}>
        {busy ? 'Odesílám…' : 'Odeslat testovací žádost'}
      </button>}
    </aside>
  )
}

function Frequency({ plan, update, visits }) {
  return (
    <fieldset className="reserve-choice">
      <legend>Jak často</legend>
      <div className="reserve-chips">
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

function Company() {
  return (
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
  )
}

export default function BookingForm({ plan, update, busy, onBusy, onSent, account, onSubmit, children }) {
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
  const byPhone = plan.method === 'telefon'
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

  function next() {
    const target = document.getElementById(date && time ? 'kontakt' : 'termin')
    target.focus({ preventScroll: true })
    target.scrollIntoView()
  }

  async function submit(event) {
    event.preventDefault()
    if (busy || byPhone || !date || !time || !plan.indices.length) return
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
    <form method="post" className="reserve-grid" ref={form} onSubmit={submit} aria-busy={busy}>
      <div className="reserve-main">
        {children}
        <div className="reserve-steps" hidden={byPhone}>
          <fieldset className="reserve-part" id="termin" tabIndex={-1} disabled={busy}>
            <legend className="sr-only">Termín</legend>
            <h2>{partnership ? 'První termín' : 'Termín'}<span>.</span></h2>
            <Appear when={partnership}><Frequency plan={plan} update={update} visits={visits} /></Appear>
            <div className="booking-when">
              <div>
                <BookingCalendar value={date} today={today} onChange={chooseDate} repeats={visits}
                  describedBy={dateMissing ? id + '-date' : undefined} />
                <Appear when={dateMissing}><p role="alert" id={id + '-date'}>Vyberte den v kalendáři.</p></Appear>
              </div>
              <fieldset className="reserve-choice">
                <legend>Čas přistavení</legend>
                <div className="reserve-chips booking-times">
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
            </div>
          </fieldset>
          <fieldset className="reserve-part" id="kontakt" tabIndex={-1} disabled={busy}>
            <legend className="sr-only">Kontakt</legend>
            <h2>{plan.method === 'firma' ? 'Firma a kontakt' : 'Kontakt'}<span>.</span></h2>
            <DemoNotice />
            <Appear when={plan.method === 'firma'}><Company /></Appear>
            <div className="booking-fields">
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
        </div>
        {!byPhone && <div className="reserve-bar">
          <p><span>{estimateLabel(plan)}</span><strong><RollingNumber value={plan.total} format={formatPrice} /></strong></p>
          <button type="button" className="button-primary" onClick={next}>{date && time ? 'Vyplnit kontakt' : 'Vybrat termín'}</button>
        </div>}
      </div>
      <JobSheet plan={plan} date={date} time={time} busy={busy} error={error} byPhone={byPhone} onSubmitClick={checkDate} />
    </form>
  )
}
