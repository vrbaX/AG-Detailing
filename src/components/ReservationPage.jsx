import { useEffect, useState } from 'react'
import { Brand } from './Navbar'
import { ContactDetails } from './ContactDetails'
import GuestBookingForm from './GuestBookingForm'
import { quoteParams, services, vehicleFactors, conditionFactors } from '../lib/calculator'
import { presets, readReservation, reservationParams } from '../lib/reservation'
import '../reservation.css'

function currentPlan() {
  return readReservation(new URLSearchParams(location.search))
}

function Quote({ plan, update, busy }) {
  const fields = [
    { label: 'Služba', key: 'service', items: services },
    { label: 'Vozidlo', key: 'vehicle', items: vehicleFactors },
    { label: 'Stav vozu', key: 'condition', items: conditionFactors },
  ]
  return (
    <section className="reserve-quote" aria-label="Údaje z kalkulačky">
      {fields.map(({ label, key, items }) => (
        <div key={key}>
          <label>
            <span>{label}</span>
            <select disabled={busy} value={plan[key].id}
              onChange={event => update({ [key]: items.find(item => item.id === event.target.value) })}>
              {items.map(item => <option key={item.id} value={item.id}>{item.name || item.label}</option>)}
            </select>
          </label>
        </div>
      ))}
      <div>
        <span>Odhad ceny</span>
        <strong aria-live="polite" key={plan.estimate}>{plan.estimate.toLocaleString('cs-CZ')} Kč</strong>
      </div>
      {plan.method === 'web' && <button className="text-link reserve-jump" type="button" onClick={() => {
        const form = document.getElementById('termin')
        form?.focus({ preventScroll: true })
        form?.scrollIntoView()
      }}>Přejít na termín</button>}
    </section>
  )
}

function WebBooking({ plan, update, busy, onBusy, onSent }) {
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
    <div className="reserve-grid">
      <section className="reserve-options">
        <h2>Rozsah péče<span>.</span></h2>
        <p>Vyberte balíček a upravte si jednotlivé položky.</p>
        <div className="reserve-presets" role="group" aria-label="Balíček péče">
          {presets.map(preset => (
            <button type="button" disabled={busy} key={preset.id} aria-pressed={preset.id === plan.preset.id}
              onClick={() => choosePreset(preset)}>
              {preset.name}
            </button>
          ))}
        </div>
        <fieldset disabled={busy}>
          <legend className="sr-only">Požadované práce</legend>
          <div className="reserve-choices">
            {plan.choices.map((choice, index) => (
              <label key={choice}>
                <input type="checkbox" checked={plan.indices.includes(index)} onChange={() => toggle(index)} />
                <span>{choice}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="reserve-count" aria-live="polite">
          <strong>{plan.preset.name}{plan.custom && ' (upraveno)'}</strong>
          <span>Vybráno {plan.indices.length} z {plan.choices.length}</span>
        </div>
        <p>Odhad vychází z ukázkové ceny základní služby. Cenu vybraných prací vám potvrdíme předem.</p>
      </section>
      <GuestBookingForm plan={plan} busy={busy} onBusy={onBusy} onSent={onSent} />
      <ContactDetails />
    </div>
  )
}

export default function ReservationPage() {
  const [plan, setPlan] = useState(currentPlan)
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
    const params = reservationParams({ ...plan, ...changes })
    if (changes.service) params.delete('volby')
    // Keep only calculator and option IDs in the URL, never customer data.
    const action = plan.method || !changes.method ? 'replaceState' : 'pushState'
    history[action](history.state, '', '?' + params)
    setSent(null)
    setPlan(readReservation(params))
    if (changes.method) {
      requestAnimationFrame(() => {
        const content = document.getElementById('reserve-content')
        if (content && window.innerHeight - content.getBoundingClientRect().top < 540) {
          content.scrollIntoView({ block: 'start' })
        }
      })
    }
  }

  return (
    <main className="reserve-page">
      <header>
        <div className="wrap">
          <Brand href="/" />
          <a className="text-link" href={`/?${quoteParams(plan)}#kalkulacka`}>Zpět na kalkulaci</a>
        </div>
      </header>
      <section className="reserve-hero">
        <div className="reserve-photo" aria-hidden="true">
          <img src="/images/polish.webp" alt="" fetchPriority="high" />
        </div>
        <div className="wrap">
          <span className="eyebrow">Stříbro · Bez registrace</span>
          <h1>Rezervace<span>.</span></h1>
          <div className="reserve-methods" role="group" aria-label="Způsob rezervace">
            {[['telefon', 'Rezervovat po telefonu'], ['web', 'Rezervovat po webu']].map(([id, label]) => (
              <button key={id} type="button" disabled={busy} aria-pressed={plan.method === id} aria-controls="reserve-content"
                className={(plan.method || 'web') === id ? 'button-primary' : 'button-secondary'}
                onClick={() => update({ method: id })}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>
      <div className="reserve-content wrap" id="reserve-content">
        {plan.method === 'telefon' && (
          <section className="reserve-phone">
            <div>
              <h2>Zavolejte nám<span>.</span></h2>
              <p>Řekněte nám, jaký máte vůz, o kterou službu máte zájem a kdy se vám to hodí. Společně vybereme termín.</p>
            </div>
            <ContactDetails />
          </section>
        )}
        {sent ? (
          <section className="reserve-phone" role="status">
            <div>
              <h2>Žádost přijata<span>.</span></h2>
              <p>{plan.service.name} · {sent.date.split('-').reverse().join('. ')} v {sent.time}</p>
              <p>Termín zatím není potvrzený. Zavoláme vám a domluvíme podrobnosti.</p>
              <a className="text-link" href="/">Zpět na úvod</a>
            </div>
            <ContactDetails />
          </section>
        ) : <>
          <Quote plan={plan} update={update} busy={busy} />
          <div hidden={plan.method !== 'web'}>
            <WebBooking plan={plan} update={update} busy={busy} onBusy={setBusy}
              onSent={result => {
                setSent(result)
                requestAnimationFrame(() => document.getElementById('reserve-content')?.scrollIntoView())
              }} />
          </div>
        </>}
      </div>
    </main>
  )
}
