import { useState } from 'react'
import DemoNotice from './DemoNotice'
import { Appear } from './Motion'
import { companyNeeds, fleetLabel, fleetSizes, fleetTypes, inquiryRequest, submitInquiry } from '../lib/companyInquiry'
import { contactError } from '../lib/guestBooking'

function FleetChoice({ legend, name, items, value, onChange }) {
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

// A company asks for an offer. It has no date, service or price until both sides agree.
export default function CompanyForm({ plan, update, busy, onBusy, onSent }) {
  const [error, setError] = useState('')
  const [company, setCompany] = useState('')
  const inquiry = plan.inquiry
  const change = values => update({ inquiry: { ...inquiry, ...values } })

  function next() {
    const target = document.getElementById('kontakt')
    target.focus({ preventScroll: true })
    target.scrollIntoView()
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    const invalid = contactError(fields)
    setError(invalid?.message || '')
    if (invalid) {
      event.currentTarget.elements[invalid.field].focus()
      return
    }
    onBusy(true)
    try {
      await submitInquiry(inquiryRequest(inquiry, fields))
      onSent({ company: fields.company.trim() })
    } catch (reason) {
      setError(reason.message)
    } finally {
      onBusy(false)
    }
  }

  return (
    <form method="post" className="reserve-grid" onSubmit={submit} aria-busy={busy}>
      <div className="reserve-main">
        <fieldset className="reserve-part" disabled={busy}>
          <legend className="sr-only">Co potřebujete</legend>
          <h2>Co potřebujete<span>?</span></h2>
          <div className="reserve-services company-needs" role="radiogroup" aria-label="Co potřebujete">
            {companyNeeds.map(need => (
              <label key={need.id}>
                <input type="radio" name="need" value={need.id} checked={inquiry.need.id === need.id} onChange={() => change({ need })} />
                <img src={`/images/service-${need.image}.webp`} alt="" />
                <span>{need.label}<small>{need.detail}</small></span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="reserve-part" disabled={busy}>
          <legend className="sr-only">Vaše vozy</legend>
          <h2>Vaše vozy<span>.</span></h2>
          <p className="booking-hint">Stačí přibližně. Pomůže nám to připravit nabídku.</p>
          <div className="company-fleet">
            <FleetChoice legend="Kolik jich je" name="size" items={fleetSizes} value={inquiry.size} onChange={size => change({ size })} />
            <FleetChoice legend="Jaké to jsou" name="type" items={fleetTypes} value={inquiry.type} onChange={type => change({ type })} />
          </div>
        </fieldset>
        <fieldset className="reserve-part" id="kontakt" tabIndex={-1} disabled={busy}>
          <legend className="sr-only">Kontakt</legend>
          <h2>Kontakt<span>.</span></h2>
          <DemoNotice inquiry />
          <div className="booking-fields">
            <label className="reserve-wide">Název firmy
              <input required name="company" autoComplete="off" placeholder="Testovací firma s.r.o." maxLength={100} pattern=".*\S.*"
                value={company} onChange={event => setCompany(event.target.value)} />
            </label>
            <label>Kontaktní osoba
              <input required name="name" autoComplete="off" placeholder="Testovací jméno" maxLength={100} pattern=".*\S.*" />
            </label>
            <label>Telefon
              <input required name="phone" type="tel" autoComplete="off" placeholder="000 000 000" maxLength={30} />
            </label>
            <label className="reserve-wide"><span>E-mail <small>Volitelné</small></span>
              <input name="email" type="email" autoComplete="off" placeholder="test@example.com" maxLength={254} />
            </label>
            <label className="reserve-wide"><span>Zpráva <small>Volitelné</small></span>
              <textarea name="message" rows="3" maxLength={1000} placeholder="Např. dvě dodávky po stavbě, ideálně jednou měsíčně" />
            </label>
          </div>
        </fieldset>
        <div className="reserve-bar">
          <p><span>Nezávazná poptávka</span></p>
          <button type="button" className="button-primary" onClick={next}>Vyplnit kontakt</button>
        </div>
      </div>
      <aside className="reserve-sheet company-sheet" aria-label="Souhrn poptávky">
        <h2>Nabídka pro<span>:</span></h2>
        <p className="company-name" data-empty={!company.trim() || undefined}>{company.trim() || 'vaši firmu'}</p>
        <dl>
          <div><dt>Zájem</dt><dd key={inquiry.need.id}>{inquiry.need.label}</dd></div>
          <div><dt>Vozy</dt><dd key={inquiry.size.id + inquiry.type.id}>{fleetLabel(inquiry)}</dd></div>
        </dl>
        <div className="company-next">
          <h3>Jak to půjde dál</h3>
          <ol>
            <li>Zavoláme vám a probereme, co potřebujete.</li>
            <li>Prohlédneme si vozy.</li>
            <li>Dostanete nabídku s rozsahem péče, intervalem a cenou.</li>
          </ol>
        </div>
        <Appear when={error}><p role="alert">{error}</p></Appear>
        <button className="button-primary" type="submit" disabled={busy}>{busy ? 'Odesílám…' : 'Odeslat testovací poptávku'}</button>
      </aside>
    </form>
  )
}
