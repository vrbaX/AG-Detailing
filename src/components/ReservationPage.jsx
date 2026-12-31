import { lazy, Suspense, useEffect, useState } from 'react'
import { Brand } from './Navbar'
import { ContactDetails, PhoneLink } from './ContactDetails'
import BookingForm from './BookingForm'
import CompanyForm from './CompanyForm'
import { contact } from '../contact'
import { animateChange } from '../lib/navigation'
import { quoteParams, services, vehicleSizes, conditions } from '../lib/calculator'
import { bookingMethods, estimateLabel, extraCost, formatPrice, itemCount, presets, readReservation, reservationParams } from '../lib/reservation'
import { fleetLabel } from '../lib/companyInquiry'
import { shortDayLabel } from '../lib/reservationCalendar'
import '../reservation.css'

const AccountBookingForm = lazy(() => import('./AccountBookingForm'))

function currentPlan() {
  return readReservation(new URLSearchParams(location.search))
}

function BookingMethods({ method, update, busy }) {
  return (
    <div className="reserve-methods" role="group" aria-label="Způsob rezervace">
      {bookingMethods.map(({ id, label }) => (
        <button key={id} type="button" disabled={busy} aria-pressed={method === id}
          aria-controls="reserve-content" onClick={() => update({ method: id })}>{label}</button>
      ))}
    </div>
  )
}

function Choice({ legend, name, items, value, onChange }) {
  return (
    <fieldset className="reserve-choice">
      <legend>{legend}</legend>
      <div className="reserve-chips">
        {items.map(item => (
          <label key={item.id}>
            <input type="radio" name={name} value={item.id} checked={value.id === item.id} onChange={() => onChange(item)} />
            <span>{item.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function CarAndService({ plan, update, busy }) {
  return (
    <fieldset className="reserve-part" disabled={busy}>
      <legend className="sr-only">Služba a vůz</legend>
      <h2>Služba a vůz<span>.</span></h2>
      <div className="reserve-services" role="radiogroup" aria-label="Služba">
        {services.map((service, index) => (
          <label key={service.id}>
            <input type="radio" name="service" value={service.id} checked={plan.service.id === service.id}
              onChange={() => update({ service })} />
            <img src={'/images/service-' + index + '.webp'} alt="" />
            <span>{service.name}</span>
          </label>
        ))}
      </div>
      <div className="reserve-car">
        <Choice legend="Velikost vozu" name="size" items={vehicleSizes} value={plan.vehicle} onChange={vehicle => update({ vehicle })} />
        <Choice legend="Stav vozu" name="condition" items={conditions} value={plan.condition} onChange={condition => update({ condition })} />
      </div>
    </fieldset>
  )
}

function priceLabel(price) {
  return price ? '+' + formatPrice(price) : 'V ceně'
}

function CareOptions({ plan, update, busy }) {
  function choosePreset(preset) {
    update({ preset, indices: Array.from({ length: preset.count }, (_, index) => index) })
  }

  function toggle(index) {
    const indices = plan.indices.includes(index)
      ? plan.indices.filter(value => value !== index)
      : [...plan.indices, index]
    update({ indices })
  }

  return (
    <fieldset className="reserve-part" disabled={busy}>
      <legend className="sr-only">Rozsah péče</legend>
      <div className="reserve-part-title">
        <h2>Rozsah péče<span>.</span></h2>
        <span aria-live="polite" aria-atomic="true">
          Vybráno <b key={plan.indices.length}>{plan.indices.length}</b> z {plan.choices.length}
        </span>
      </div>
      <div className="reserve-presets" role="group" aria-label="Balíček péče">
        {presets.map(preset => (
          <button type="button" key={preset.id} aria-pressed={!plan.custom && preset.id === plan.preset.id}
            onClick={() => choosePreset(preset)}>
            <strong>{preset.name}</strong>
            <span>{itemCount(preset.count)}</span>
            <b>{priceLabel(extraCost(plan.choices.slice(0, preset.count)))}</b>
          </button>
        ))}
      </div>
      <div className="reserve-custom">
        <span>{plan.custom ? 'Vlastní výběr' : 'Balíček si můžete upravit.'}</span>
        {plan.custom && <button type="button" className="text-link"
          onClick={() => choosePreset(plan.preset)}>Obnovit {plan.preset.name}</button>}
      </div>
      <div className="reserve-choices">
        {plan.choices.map(({ name, price }, index) => (
          <label key={name}>
            <input type="checkbox" checked={plan.indices.includes(index)} onChange={() => toggle(index)} />
            <span>{name}</span>
            <small>{priceLabel(price)}</small>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function PhoneBooking() {
  return (
    <section className="reserve-part reserve-phone">
      <h2>Zavolejte nám<span>.</span></h2>
      <p className="reserve-phone-number"><PhoneLink /></p>
      <p>{contact.isExample
        ? 'Telefonní číslo je smyšlené. Rezervaci si můžete vyzkoušet přes web.'
        : 'Připravte si údaje o voze. Termín domluvíme po telefonu.'}</p>
    </section>
  )
}

function Sent({ sent, plan, method, fromAccount }) {
  return (
    <section className="reserve-sheet reserve-sent" role="status">
      <span className="reserve-sent-mark" aria-hidden="true" />
      <h2>Ukázka uložena<span>.</span></h2>
      <p className="reserve-sent-date">{shortDayLabel(sent.date)} v {sent.time.replace(/^0/, '')}</p>
      <dl>
        {plan.frequency && <div><dt>Spolupráce</dt><dd>{bookingMethods.find(item => item.id === method).label}</dd></div>}
        <div><dt>Služba</dt><dd>{plan.service.name}</dd></div>
        <div><dt>{estimateLabel(plan)}</dt><dd>{formatPrice(plan.total)}</dd></div>
      </dl>
      <p>Testovací žádost nevytváří skutečnou rezervaci.</p>
      {fromAccount ? <a className="text-link" href="/ucet#zakazky">Moje zakázky</a> :
        <a className="text-link" href="/">Zpět na úvod</a>}
    </section>
  )
}

function InquirySent({ sent, plan, fromAccount }) {
  return (
    <section className="reserve-sheet reserve-sent" role="status">
      <span className="reserve-sent-mark" aria-hidden="true" />
      <h2>Ukázka uložena<span>.</span></h2>
      <p className="company-name">{sent.company}</p>
      <dl>
        <div><dt>Zájem</dt><dd>{plan.inquiry.need.label}</dd></div>
        <div><dt>Vozy</dt><dd>{fleetLabel(plan.inquiry)}</dd></div>
      </dl>
      <p>Testovací poptávku nikdo nevyřizuje. Nabídka nepřijde.</p>
      <a className="text-link" href={fromAccount ? '/ucet' : '/'}>{fromAccount ? 'Zpět do účtu' : 'Zpět na úvod'}</a>
    </section>
  )
}

export default function ReservationPage() {
  const fromAccount = new URLSearchParams(location.search).get('ucet') === '1'
  const [plan, setPlan] = useState(currentPlan)
  const method = plan.method || 'web'
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(null)
  useEffect(() => {
    const title = document.title
    document.title = 'Rezervace | AG DETAILING'
    return () => { document.title = title }
  }, [])
  useEffect(() => {
    const restore = () => {
      if (location.pathname !== '/rezervace') return
      setPlan(currentPlan())
      setSent(null)
    }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])

  function update(changes) {
    if (busy) return
    // The URL is ahead of the page while a quick change waits for its crossfade.
    const current = currentPlan()
    const params = reservationParams({ ...current, ...changes })
    if (fromAccount) params.set('ucet', '1')
    if (changes.service) params.delete('volby')
    // Keep only calculator and option IDs in the URL, never customer data.
    const action = changes.method && changes.method !== (current.method || 'web') ? 'pushState' : 'replaceState'
    history[action](history.state, '', '?' + params)
    function apply() {
      setSent(null)
      if (location.pathname === '/rezervace') setPlan(currentPlan())
    }
    if (changes.method) animateChange('swap', apply)
    else apply()
  }

  const company = method === 'firma'
  const Form = company ? CompanyForm : fromAccount ? AccountBookingForm : BookingForm
  const Done = company ? InquirySent : Sent
  const options = <>
    <CarAndService plan={plan} update={update} busy={busy} />
    {method === 'telefon' ? <PhoneBooking /> : <CareOptions plan={plan} update={update} busy={busy} />}
  </>

  return (
    <main className="reserve-page">
      <header>
        <div className="wrap">
          <Brand href="/" />
          {fromAccount ? <a className="text-link" href="/ucet">Zpět do účtu</a> : <a className="text-link" href={`/?${quoteParams(plan)}#kalkulacka`}>Zpět na kalkulaci</a>}
        </div>
      </header>
      <section className="reserve-hero">
        <div className="reserve-photo" aria-hidden="true">
          <img src="/images/polish.webp" alt="" fetchPriority="high" />
        </div>
        <div className="wrap">
          <span className="eyebrow">Demo · {fromAccount ? 'Můj účet' : 'Bez registrace'}</span>
          <h1>Rezervace<span>.</span></h1>
          <p key={method}>{bookingMethods.find(item => item.id === method).description}</p>
          <BookingMethods method={method} update={update} busy={busy} />
        </div>
      </section>
      <div id="reserve-content" className="reserve-body wrap">
        {sent ? <Done sent={sent} plan={plan} method={method} fromAccount={fromAccount} /> : (
          <Suspense fallback={<div className="reserve-grid"><div className="reserve-main">{options}<p className="reserve-part" role="status">Načítám rezervaci…</p></div></div>}>
            <Form plan={plan} update={update} busy={busy} onBusy={setBusy}
              onSent={result => {
                animateChange('swap', () => setSent(result),
                  () => document.getElementById('reserve-content')?.scrollIntoView(), { entrances: true })
              }}>{options}</Form>
          </Suspense>
        )}
        <ContactDetails />
      </div>
    </main>
  )
}
