import { useEffect, useId, useRef, useState } from 'react'
import { canChange, cleanPhone, customerAsks, formatPhone, needsConsent, requestLabels, workshopInput } from '../lib/bookingRequests'
import { Appear } from './Motion'

const format = new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Prague' })
const when = value => format.format(new Date(value))

const clock = new Intl.DateTimeFormat('cs-CZ', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Prague' })
const day = new Intl.DateTimeFormat('cs-CZ', { weekday: 'short', day: 'numeric', month: 'numeric', timeZone: 'Europe/Prague' })

// The date that holds and the one in question, parted by the slashes from the logo.
function DateSwap({ from, to }) {
  return (
    <dl className="date-swap">
      {[from, to].map(([label, value]) => value && <div key={label}>
        <dt>{label}</dt>
        <dd><time dateTime={value}><strong>{clock.format(new Date(value))}</strong> {day.format(new Date(value))}</time></dd>
      </div>)}
    </dl>
  )
}

function describe(booking, { open, last }) {
  if (open?.kind === 'new_date') return { title: 'Vyhovuje vám nový termín?',
    from: ['Původně', open.previous_start_at], to: ['Nově', open.proposed_start_at] }
  if (open?.kind === 'change_date') return { title: 'Váš návrh čeká na dílnu',
    from: ['Zatím platí', booking.start_at], to: ['Navrhujete', open.proposed_start_at] }
  if (open) return { title: 'Požádali jste o zrušení', text: 'Dokud dílna nerozhodne, rezervace platí.' }
  if (last.state !== 'declined') return null
  return { title: last.kind === 'cancel' ? 'Dílna žádost o zrušení zamítla' : 'Navržený termín dílně nevyhovuje',
    text: last.reply || `Rezervace dál platí na ${when(booking.start_at)}.` }
}

// What is waiting for the customer, or for the workshop, on one booking.
export function CustomerRequest({ booking, request, busy, onAccept, onPropose, onWithdraw }) {
  const text = request && canChange(booking) ? describe(booking, request) : null
  const key = request?.open ? request.open.id : request?.last.id
  return (
    <Appear when={text}>{text && <div className="booking-request" role="status" key={key}>
      <div>
        <strong className="booking-request__title">{text.title}</strong>
        {text.to && <DateSwap from={text.from} to={text.to} />}
        {text.text && <p>{text.text}</p>}
      </div>
      {request.open && <div className="booking-request__actions">
        {needsConsent(request) ? <>
          <button type="button" className="account-submit" disabled={busy} onClick={() => onAccept(booking, request.open)}>Přijmout termín</button>
          {onPropose && <button type="button" className="account-outline-button" disabled={busy} onClick={() => onPropose(booking.id)}>Navrhnout jiný</button>}
        </> : <button type="button" className="account-outline-button" disabled={busy} onClick={() => onWithdraw(request.open)}>Vzít žádost zpět</button>}
      </div>}
    </div>}</Appear>
  )
}

const forms = [['date', 'Navrhnout jiný termín'], ['cancel', 'Požádat o zrušení'], ['note', 'Upravit poznámku']]


// Each submit returns an error text, or nothing once the change is saved.
export function BookingControls({ booking, request, initial, busy, onRequest, onNote, onAccept, onWithdraw }) {
  const id = useId()
  const heading = useRef(null)
  const start = workshopInput(booking.start_at)
  const [form, setForm] = useState(initial || null)
  const [error, setError] = useState('')
  const waiting = customerAsks(request)
  const date = useRef(null)
  // Runs after the dialog has opened and focused its first button.
  useEffect(() => { if (initial === 'date') date.current?.focus() }, [initial])
  if (!canChange(booking)) return null

  async function submit(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const message = String(data.get('message') || '').trim()
    setError('')
    const failed = form === 'note' ? await onNote(booking, message)
      : await onRequest(booking, form, form === 'date' ? `${data.get('date')}T${data.get('time')}:00` : null, message)
    if (failed) setError(failed)
    else {
      setForm(null)
      heading.current?.focus({ preventScroll: true })
    }
  }

  return (
    <section className="booking-controls">
      <h4 ref={heading} tabIndex={-1}>Upravit rezervaci</h4>
      <CustomerRequest booking={booking} request={request} busy={busy} onAccept={onAccept} onWithdraw={onWithdraw} />
      {forms.map(([name, label]) => (
        <Appear key={name} when={name === 'note' || !waiting}><div className="booking-choice" data-open={form === name}>
          <button type="button" aria-expanded={form === name} aria-controls={id + name}
            disabled={busy} onClick={() => { setError(''); setForm(form === name ? null : name) }}>
            <strong>{label}</strong>
            <span>{form === name ? 'Zavřít' : name === 'date' ? when(booking.start_at) : name === 'cancel' ? 'Rozhodne dílna' : booking.customer_note || 'Zatím žádná'}</span>
          </button>
          <Appear when={form === name}><form id={id + name} className="booking-controls__form" onSubmit={submit}>
          {name === 'date' && <div className="booking-controls__date">
            <label>Datum<input ref={date} type="date" name="date" min={workshopInput(Date.now()).date} defaultValue={start.date} required /></label>
            <label>Čas přistavení<input type="time" name="time" defaultValue={start.time} required /></label>
          </div>}
          <label>{name === 'note' ? 'Poznámka pro dílnu' : name === 'cancel' ? 'Důvod (volitelné)' : 'Zpráva pro dílnu (volitelné)'}
            <textarea name="message" rows={3} maxLength={name === 'note' ? 1200 : 600}
              defaultValue={name === 'note' ? booking.customer_note || '' : ''} />
          </label>
          <Appear when={form === name && error}><p role="alert" className="account-alert account-error">{error}</p></Appear>
          <button className={name === 'cancel' ? 'account-outline-button' : 'account-submit'} disabled={busy}>
            {busy ? 'Ukládám…' : name === 'date' ? 'Odeslat návrh termínu' : name === 'cancel' ? 'Odeslat žádost o zrušení' : 'Uložit poznámku'}
          </button>
          </form></Appear>
        </div></Appear>
      ))}
    </section>
  )
}

// The customer's request inside a staff job row. Only administrators decide.
export function StaffRequest({ request, admin, busy, onCancel, onAnswer }) {
  const [declining, setDeclining] = useState(false)
  const open = customerAsks(request) ? request.open : null
  return (
    <Appear when={open}>{open && <div className="booking-request staff-request" key={open.id}>
      <div>
        <strong className="booking-request__title">{requestLabels[open.kind]}</strong>
        {open.kind === 'change_date' && <DateSwap from={['Zatím platí', open.previous_start_at]} to={['Navrhuje', open.proposed_start_at]} />}
        {(open.message || open.kind === 'cancel') && <p>{open.message ? `„${open.message}“` : 'Důvod neuvádí.'}</p>}
        {!admin && <p>Rozhodne administrátor.</p>}
      </div>
      {admin && <div className="booking-request__actions">
        <button type="button" className="account-submit" disabled={busy} aria-haspopup={open.kind === 'cancel' ? 'dialog' : undefined}
          onClick={event => open.kind === 'cancel' ? onCancel(open, event.currentTarget) : onAnswer(open, true)}>
          {open.kind === 'cancel' ? 'Zrušit rezervaci' : 'Přijmout termín'}
        </button>
        <button type="button" className="account-outline-button" disabled={busy} aria-expanded={declining}
          onClick={() => setDeclining(!declining)}>{declining ? 'Zpět' : 'Zamítnout'}</button>
      </div>}
      <Appear when={admin && declining}><form className="booking-controls__form" onSubmit={async event => {
        event.preventDefault()
        if (await onAnswer(open, false, String(new FormData(event.currentTarget).get('reply')).trim())) setDeclining(false)
      }}>
        <label>Odpověď zákazníkovi (volitelné)<textarea name="reply" rows={2} maxLength={600} /></label>
        <button className="account-outline-button" disabled={busy}>Odeslat zamítnutí</button>
      </form></Appear>
    </div>}</Appear>
  )
}

export function StaffMessage({ busy, onSend }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="staff-message">
      <button type="button" className="account-outline-button" aria-expanded={open} disabled={busy} onClick={() => setOpen(!open)}>
        {open ? 'Zavřít zprávu' : 'Napsat zákazníkovi'}
      </button>
      <Appear when={open}><form className="booking-controls__form" onSubmit={async event => {
        event.preventDefault()
        if (await onSend(String(new FormData(event.currentTarget).get('message')).trim())) setOpen(false)
      }}>
        <label>Zpráva zákazníkovi<textarea name="message" rows={3} maxLength={600} required /></label>
        <small>Zobrazí se v průběhu zakázky v účtu zákazníka.</small>
        <button className="account-outline-button" disabled={busy}>Odeslat zprávu</button>
      </form></Appear>
    </div>
  )
}

export function ContactDetails({ profile, busy, onSave }) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  async function submit(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const phone = cleanPhone(data.get('phone'))
    if (phone === null) return setError('Zadejte telefon s 9 až 15 číslicemi.')
    const failed = await onSave(String(data.get('full_name')).trim(), phone)
    setError(failed || '')
    if (!failed) setOpen(false)
  }
  return (
    <section className="account-section" id="kontaktni-udaje" tabIndex={-1}>
      <div className="account-section-title">
        <h2>Kontakt</h2>
        <button type="button" className="account-outline-button" aria-expanded={open} disabled={busy}
          onClick={() => { setError(''); setOpen(!open) }}>{open ? 'Zavřít formulář' : 'Upravit'}</button>
      </div>
      <p className="account-contact"><strong>{profile.full_name || 'Jméno neuvedeno'}</strong><span>{formatPhone(profile.phone) || 'Telefon neuveden'}</span></p>
      <Appear when={open}><form className="booking-controls__form" onSubmit={submit}>
        <p>Použijte pouze smyšlené údaje.</p>
        <label>Jméno a příjmení<input name="full_name" maxLength={100} pattern=".*\S.*" autoComplete="off" defaultValue={profile.full_name || ''} required /></label>
        <label>Telefon (volitelné)<input type="tel" name="phone" maxLength={30} autoComplete="off" defaultValue={formatPhone(profile.phone)} /></label>
        <Appear when={error}><p role="alert" className="account-alert account-error">{error}</p></Appear>
        <button className="account-submit" disabled={busy}>Uložit kontakt</button>
      </form></Appear>
    </section>
  )
}
