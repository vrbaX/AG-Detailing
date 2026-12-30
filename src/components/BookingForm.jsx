import { useState } from 'react'
import DemoNotice from './DemoNotice'
import { Appear, RollingNumber } from './Motion'
import { formatPrice } from '../lib/reservation'
import { guestRequest, submitGuestBooking } from '../lib/guestBooking'

export default function BookingForm({ plan, busy, onBusy, onSent, account, onSubmit }) {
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
        <span className="eyebrow">Stříbro</span>
        <h2>Termín a kontakt<span>.</span></h2>
      </div>
      <DemoNotice />
      <fieldset disabled={busy} className={account ? 'reserve-account-fields' : undefined}>
        {account && <label className="reserve-wide">Vůz z garáže
          <select name="vehicleId" required defaultValue={history.state?.vehicleId || (account.vehicles.length === 1 ? account.vehicles[0].id : '')}
            onChange={event => history.replaceState({ ...history.state, vehicleId: event.target.value }, '')}>
            <option value="">Vyberte vůz</option>
            {account.vehicles.map(car => <option key={car.id} value={car.id}>
              {car.make} {car.model}{car.registration && ' · ' + car.registration}
            </option>)}
          </select>
        </label>}
        <label>Datum<input required name="date" type="date" min={today} /></label>
        <label>Čas přistavení<input required name="time" type="time" /></label>
        {!account && <label>Jméno a příjmení
          <input required name="name" autoComplete="off" placeholder="Testovací jméno" maxLength={100} pattern=".*\S.*" />
        </label>}
        <label className={account ? 'reserve-wide' : undefined}>Telefon
          <input required name="phone" defaultValue={account?.phone || ''} type="tel" autoComplete="off" placeholder="000 000 000" maxLength={30} />
        </label>
        {account ? <label className="reserve-wide">Poznámka (volitelné)
          <textarea name="note" rows="2" maxLength={700} />
        </label> : <details className="reserve-wide">
          <summary><span>E-mail, vůz a poznámka</span> <small>Volitelné</small></summary>
          <label>E-mail
            <input name="email" type="email" onInvalid={event => { event.target.closest('details').open = true }} autoComplete="off" placeholder="test@example.com" maxLength={254} />
          </label>
          <label>Značka a model vozu
            <input name="vehicle" placeholder="Např. Škoda Octavia" maxLength={100} />
          </label>
          <label>Poznámka
            <textarea name="note" rows="2" maxLength={700} />
          </label>
        </details>}
      </fieldset>
      <Appear when={!plan.indices.length}><p role="status">Vyberte alespoň jednu položku péče.</p></Appear>
      <Appear when={error}><p role="alert">{error}</p></Appear>
      <div className="reserve-form-footer">
        <div className="reserve-form-total">
          <span>Odhad celkem</span>
          <strong><RollingNumber value={plan.total} format={formatPrice} /></strong>
          <small>{plan.vehicle.label} · {plan.condition.label}</small>
        </div>
        <button className="button-primary" type="submit" disabled={busy || !plan.indices.length}>
          {busy ? 'Odesílám…' : 'Odeslat testovací žádost'}
        </button>
      </div>
    </form>
  )
}
