import { useState } from 'react'
import { formatPrice } from '../lib/reservation'
import { guestRequest, submitGuestBooking } from '../lib/guestBooking'

export default function GuestBookingForm({ plan, busy, onBusy, onSent }) {
  const [error, setError] = useState('')
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague' }).format(new Date())

  async function submit(event) {
    event.preventDefault()
    if (busy || !plan.indices.length) return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    const phone = fields.phone.replace(/[\s()-]/g, '')
    if (!/^\+?\d{9,15}$/.test(phone)) {
      setError('Zadejte telefon s 9 až 15 číslicemi, případně s předvolbou.')
      return
    }
    if (fields.email.trim() && !/^[^@\s]+@[^@\s]+[.][^@\s]+$/.test(fields.email.trim())) {
      event.currentTarget.elements.email.closest('details').open = true
      setError('Zadejte platný e-mail nebo toto pole ponechte prázdné.')
      return
    }
    setError('')
    onBusy(true)
    try {
      await submitGuestBooking(guestRequest(plan, fields))
      onSent({ date: fields.date, time: fields.time })
    } catch (reason) {
      setError(reason.message)
    } finally {
      onBusy(false)
    }
  }

  return (
    <form method="post" id="termin" tabIndex={-1} className="reserve-form" onSubmit={submit} aria-busy={busy}>
      <div className="reserve-form-heading">
        <img src="/images/studio.webp" alt="" loading="lazy" />
        <span className="eyebrow">Stříbro</span>
        <h2>Termín a kontakt<span>.</span></h2>
      </div>
      <p>Navrhněte čas přistavení. Termín potvrdíme telefonicky.</p>
      <fieldset disabled={busy}>
        <label>Datum<input required name="date" type="date" min={today} /></label>
        <label>Čas přistavení<input required name="time" type="time" /></label>
        <label>Jméno a příjmení
          <input required name="name" autoComplete="name" placeholder="Jan Novák" maxLength={100} pattern=".*\S.*" />
        </label>
        <label>Telefon
          <input required name="phone" type="tel" autoComplete="tel" placeholder="+420 123 456 789" maxLength={30} />
        </label>
        <details className="reserve-wide">
          <summary><span>E-mail, vůz a poznámka</span> <small>Volitelné</small></summary>
          <label>E-mail
            <input name="email" type="email" onInvalid={event => { event.target.closest('details').open = true }} autoComplete="email" maxLength={254} />
          </label>
          <label>Značka a model vozu
            <input name="vehicle" placeholder="Např. Škoda Octavia" maxLength={100} />
          </label>
          <label>Poznámka
            <textarea name="note" rows="2" maxLength={700} />
          </label>
        </details>
      </fieldset>
      {!plan.indices.length && <p role="status">Vyberte alespoň jednu položku péče.</p>}
      {error && <p role="alert">{error}</p>}
      <div className="reserve-form-footer">
        <div className="reserve-form-total">
          <span>Odhad celkem</span>
          <strong key={plan.total}>{formatPrice(plan.total)}</strong>
          <small>{plan.vehicle.label} · {plan.condition.label}</small>
        </div>
        <button className="button-primary" type="submit" disabled={busy || !plan.indices.length}>
          {busy ? 'Odesílám…' : 'Odeslat žádost'}
        </button>
      </div>
    </form>
  )
}
