import { useId, useRef, useState } from 'react'
import BookingCalendar from './BookingCalendar'
import DemoNotice from './DemoNotice'
import { Appear, RollingNumber } from './Motion'
import { estimateLabel, formatPrice, frequencies, frequenciesFor, hasEstimate, itemCount, noteLimit, timeSlots } from '../lib/reservation'
import { initialVehicle } from '../lib/accountBooking'
import { guestRequest, submitGuestBooking } from '../lib/guestBooking'
import { displayTime, nextVisits, shopDay, shortDate, shortDayLabel } from '../lib/reservationCalendar'

function openDetails(field) {
  const details = field.closest('details')
  if (details) details.open = true
}

const showTime = time => time.replace(/^0/, '')

// The job sheet repeats every choice in one place, next to the only submit button.
function JobSheet({ plan, date, time, busy, error, byPhone, onSubmitClick }) {
  const frequency = frequencies.find(item => item.id === plan.frequency)
  const priced = hasEstimate(plan)
  const empty = priced && !plan.indices.length
  return (
    <aside className="reserve-sheet" aria-label="Souhrn zakázky">
      <h2>Vaše zakázka<span>.</span></h2>
      <dl>
        <div><dt>Služba</dt><dd key={plan.service.id}>{plan.service.name}</dd></div>
        {priced && <div><dt>Vůz</dt><dd key={plan.vehicle.id + plan.condition.id}>{plan.vehicle.label}, {plan.condition.label.toLowerCase()}</dd></div>}
        {priced && <div><dt>Rozsah</dt><dd key={plan.preset.id + plan.indices.length}>{plan.custom ? 'Vlastní výběr' : plan.preset.name}, {itemCount(plan.indices.length)}</dd></div>}
        {frequency && <div><dt>Jak často</dt><dd key={frequency.id}>{frequency.label}</dd></div>}
      </dl>
      {!byPhone && <p className="reserve-sheet-date" aria-live="polite" data-empty={!date && !time || undefined}>
        <span key={date}>{date ? shortDayLabel(date) : time ? 'Vyberte den' : 'Den a čas zatím nevybrány'}</span>
        {(date || time) && <b key={time}>{time ? showTime(time) : 'Vyberte čas'}</b>}
      </p>}
      {priced ? <div className="reserve-sheet-price">
        <dl>
          <div><dt>Základ</dt><dd><RollingNumber value={plan.estimate} format={formatPrice} /></dd></div>
          <div><dt>Doplňky</dt><dd><RollingNumber value={plan.extras} format={formatPrice} /></dd></div>
        </dl>
        <p aria-live="polite"><span>{estimateLabel(plan)}</span>
          <strong><RollingNumber value={plan.total} format={formatPrice} /></strong></p>
        <small>Všechny ceny jsou ukázkové.</small>
      </div> : <div className="reserve-sheet-price">
        <p>Rozsah a cenu domluvíme podle vašich vozů.</p>
      </div>}
      <Appear when={!byPhone && empty}><p role="status">Vyberte alespoň jednu položku péče.</p></Appear>
      <Appear when={error}><p role="alert">{error}</p></Appear>
      {!byPhone && <button className="button-primary" type="submit" disabled={busy || empty} onClick={onSubmitClick}>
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

function CarPicker({ vehicles, value, onChange }) {
  return (
    <>
      {vehicles.length > 0 && <fieldset className="reserve-choice">
        <legend>Vůz</legend>
        <div className="reserve-chips booking-cars">
          {vehicles.map(car => (
            <label key={car.id}>
              <input type="radio" name="vehicleId" value={car.id} required checked={value === car.id} onChange={() => onChange(car.id)} />
              <span>{car.make} {car.model}{car.registration && <small>{car.registration}</small>}</span>
            </label>
          ))}
          <label>
            <input type="radio" name="vehicleId" value="new" required checked={value === 'new'} onChange={() => onChange('new')} />
            <span>Jiný vůz</span>
          </label>
        </div>
      </fieldset>}
      <Appear when={value === 'new'}>
        <div className="booking-fields">
          <label>Značka
            <input required name="make" autoComplete="off" placeholder="Škoda" maxLength={60} pattern=".*\S.*" />
          </label>
          <label>Model
            <input required name="model" autoComplete="off" placeholder="Octavia" maxLength={60} pattern=".*\S.*" />
          </label>
          <label className="reserve-wide"><span>SPZ <small>Volitelné</small></span>
            <input name="registration" autoComplete="off" placeholder="DEMO" maxLength={16} />
          </label>
          <p className="booking-hint reserve-wide">Vůz se uloží i do vaší garáže.</p>
        </div>
      </Appear>
    </>
  )
}

export default function BookingForm({ plan, update, busy, onBusy, onSent, account, onSubmit, children }) {
  const [error, setError] = useState('')
  const [date, setDate] = useState('')
  const [slot, setSlot] = useState('')
  const [otherTime, setOtherTime] = useState('')
  const [dateMissing, setDateMissing] = useState(false)
  const [vehicleId, setVehicleId] = useState(() => account && initialVehicle(account.vehicles, history.state?.vehicleId))
  const form = useRef(null)
  const id = useId()
  const now = new Date()
  const today = shopDay(now)
  const currentTime = displayTime(now, today)
  const time = slot === 'other' ? otherTime : slot
  const byPhone = plan.method === 'telefon'
  const company = plan.method === 'firma'
  const repeated = plan.method === 'dlouhodobe'
  const months = repeated ? frequencies.find(item => item.id === plan.frequency).months : 0
  const visits = nextVisits(date, months)
  const passed = value => date === today && value <= currentTime

  function chooseDate(day) {
    setDate(day)
    setDateMissing(false)
    if (day === today && slot && slot !== 'other' && slot <= currentTime) setSlot('')
  }

  function chooseVehicle(value) {
    setVehicleId(value)
    // Survives a refresh in this tab, out of the shared URL.
    history.replaceState({ ...history.state, vehicleId: value }, '')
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
    if (busy || byPhone || !date || !time || (hasEstimate(plan) && !plan.indices.length)) return
    const fields = { ...Object.fromEntries(new FormData(event.currentTarget)), date, time, vehicleId }
    const phone = fields.phone.replace(/[\s()-]/g, '')
    if (!/^\+?\d{9,15}$/.test(phone)) {
      setError('Zadejte telefon s 9 až 15 číslicemi, případně s předvolbou.')
      return
    }
    if (fields.email?.trim() && !/^[^@\s]+@[^@\s]+[.][^@\s]+$/.test(fields.email.trim())) {
      openDetails(event.currentTarget.elements.email)
      setError('Zadejte platný e-mail nebo toto pole ponechte prázdné.')
      return
    }
    setError('')
    onBusy(true)
    try {
      if (account) await onSubmit(plan, fields, chooseVehicle)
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
            <h2>{repeated || company ? 'První termín' : 'Termín'}<span>.</span></h2>
            <Appear when={repeated}><Frequency plan={plan} update={update} visits={visits} /></Appear>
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
            <h2>{company ? 'Firma a kontakt' : 'Kontakt'}<span>.</span></h2>
            <DemoNotice />
            <Appear when={company}>
              <div className="booking-fields">
                <label className="reserve-wide">Název firmy
                  <input required name="company" autoComplete="off" placeholder="Testovací firma s.r.o." maxLength={100} pattern=".*\S.*" />
                </label>
              </div>
            </Appear>
            {account && <CarPicker vehicles={account.vehicles} value={vehicleId} onChange={chooseVehicle} />}
            <div className="booking-fields">
              {!account && <label>{company ? 'Kontaktní osoba' : 'Jméno a příjmení'}
                <input required name="name" autoComplete="off" placeholder="Testovací jméno" maxLength={100} pattern=".*\S.*" />
              </label>}
              <label className={account ? 'reserve-wide' : undefined}>Telefon
                <input required name="phone" defaultValue={account?.phone || ''} type="tel" autoComplete="off" placeholder="000 000 000" maxLength={30} />
              </label>
              {account ? <label className="reserve-wide">Poznámka (volitelné)
                <textarea name="note" rows="2" maxLength={noteLimit(plan)} />
              </label> : <details className="reserve-wide">
                <summary><span>{company ? 'E-mail a zpráva' : 'E-mail, vůz a poznámka'}</span> <small>Volitelné</small></summary>
                <label>E-mail
                  <input name="email" type="email" onInvalid={event => openDetails(event.target)} autoComplete="off" placeholder="test@example.com" maxLength={254} />
                </label>
                {!company && <label>Značka a model vozu
                  <input name="vehicle" placeholder="Např. Škoda Octavia" maxLength={100} />
                </label>}
                <label>{company ? 'Zpráva' : 'Poznámka'}
                  <textarea name="note" rows="2" placeholder={company ? 'Např. pět dodávek, čištění jednou měsíčně' : undefined} maxLength={noteLimit(plan)} />
                </label>
              </details>}
            </div>
          </fieldset>
        </div>
        {!byPhone && <div className="reserve-bar">
          {hasEstimate(plan) ? <p><span>{estimateLabel(plan)}</span><strong><RollingNumber value={plan.total} format={formatPrice} /></strong></p>
            : <p><span>Cena podle domluvy</span></p>}
          <button type="button" className="button-primary" onClick={next}>{date && time ? 'Vyplnit kontakt' : 'Vybrat termín'}</button>
        </div>}
      </div>
      <JobSheet plan={plan} date={date} time={time} busy={busy} error={error} byPhone={byPhone} onSubmitClick={checkDate} />
    </form>
  )
}
