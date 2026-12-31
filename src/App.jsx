import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Navbar, { Brand } from './components/Navbar'
import Hero from './components/Hero'
import { RollingNumber } from './components/Motion'
import { loadAccount, useNavigation } from './lib/navigation'
import { ContactDetails } from './components/ContactDetails'
import ReservationPage from './components/ReservationPage'
import { calculate, readQuote, quoteParams, services, vehicleSizes, conditions } from './lib/calculator'

const AccountPage = lazy(loadAccount)

const faqs = [
  ['Jak funguje ukázková rezervace?', 'Vyberete službu a termín, zadáte smyšlené kontaktní údaje a odešlete testovací žádost. Uloží se do databáze ukázky. Nevzniká objednávka ani povinnost platit.'],
  ['Potřebuji účet?', 'Ne. Žádost si můžete vyzkoušet i bez registrace. S testovacím účtem můžete navíc ukládat vozidla a sledovat průběh ukázkové zakázky.'],
  ['Lze odstranit škrábance bez přelakování?', 'Leštění může zmírnit jemné povrchové škrábance. U hlubších vad záleží na stavu a tloušťce laku. Někdy je nutná oprava laku.'],
  ['Co zahrnuje odhad ceny?', 'Kalkulačka zohledňuje velikost a stav vozidla. U rezervace se k základu přičtou vybrané doplňky. Všechny částky jsou ukázkové.'],
]

function QuoteChoice({ legend, name, options, value, onChange }) {
  return (
    <fieldset className="reserve-choice">
      <legend>{legend}</legend>
      <div className="reserve-chips">
        {options.map(item => (
          <label key={item.id}>
            <input type="radio" name={name} value={item.id} checked={value === item.id} onChange={() => onChange(item.id)} />
            <span>{item.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function PriceCalculator({ quote, onChange, reservationUrl }) {
  const { service, vehicle, condition, estimate } = quote

  return (
    <section id="kalkulacka" className="price-calculator reveal" aria-labelledby="price-calculator-title">
      <h3 id="price-calculator-title">Kalkulace ceny<span>.</span></h3>
      <div className="price-calculator-controls">
        <label>Služba
          <select value={service.id} onChange={event => onChange({ serviceId: event.target.value })}>
            {services.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <QuoteChoice legend="Velikost vozidla" name="vehicle" options={vehicleSizes} value={vehicle.id}
          onChange={vehicleId => onChange({ vehicleId })} />
        <QuoteChoice legend="Stav vozidla" name="condition" options={conditions} value={condition.id}
          onChange={conditionId => onChange({ conditionId })} />
      </div>
      <div className="price-calculator-result" aria-live="polite">
        <div><span>Odhad ceny</span><strong><RollingNumber value={estimate} /> Kč</strong></div>
        <a href={reservationUrl} className="button-primary">Rezervovat</a>
      </div>
      <p className="price-calculator-footnote">Ukázkový výpočet. Výsledná částka je pouze orientační.</p>
    </section>
  )
}

function SectionHeading({ eyebrow, title }) {
  return (
    <div className="section-heading reveal">
      {eyebrow && <span className="eyebrow">{eyebrow}</span>}
      <h2>{title}<span>.</span></h2>
    </div>
  )
}

function LandingPage() {
  const [quote, setQuote] = useState(() => readQuote(new URLSearchParams(history.state?.calculator || location.search)))
  const params = quoteParams(quote).toString()
  const reservationUrl = `/rezervace?${params}`
  function changeQuote({ serviceId = quote.service.id, vehicleId = quote.vehicle.id, conditionId = quote.condition.id }) {
    setQuote(calculate(serviceId, vehicleId, conditionId))
  }

  useEffect(() => {
    history.replaceState({ ...history.state, calculator: params }, '')
  }, [params])

  const [openFaq, setOpenFaq] = useState(0)

  useEffect(() => {
    const elements = document.querySelectorAll('.reveal')
    if (!('IntersectionObserver' in window)) {
      elements.forEach(element => element.classList.add('is-visible'))
      return
    }
    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible')
          currentObserver.unobserve(entry.target)
        }
      })
    }, { rootMargin: '0px 0px -8%' })
    elements.forEach(element => observer.observe(element))
    return () => observer.disconnect()
  }, [])

  return (
    <main>
      <Navbar reservationUrl={reservationUrl} />
      <Hero reservationUrl={reservationUrl} />

      <section id="sluzby" className="wrap block-section">
        <div className="section-top">
          <SectionHeading title="Naše služby" />
          <a href="#kalkulacka" className="text-link">Spočítat cenu</a>
        </div>
        <div className="services-grid">
          {services.map(({ id, title, description }, index) => (
            <a href="#kalkulacka" onClick={() => changeQuote({ serviceId: id })} className="service reveal" key={id}>
              <div className="service-photo">
                <img src={'/images/service-' + index + '.webp'} loading="lazy" alt="" />
              </div>
              <h3>{title}</h3>
              <p>{description}</p>
              <span className="text-link">Odhad ceny</span>
            </a>
          ))}
        </div>
      </section>

      <section id="cena" className="block-section contrast">
        <div className="wrap pricing-layout">
          <div>
            <SectionHeading title="Orientační ceník" />
            <p>Základní cena platí pro malý vůz a jednu službu bez doplňků.</p>
            <div className="prices">
              {conditions.map(({ id, label, base, perSize, vanPrice }) => (
                <div key={id} className="price-row reveal" data-active={quote.condition.id === id}>
                  <span>{label}
                    <small>+{perSize} Kč za každou další velikost až po SUV</small>
                    <small>Dodávka / velký vůz {vanPrice.toLocaleString('cs-CZ')}&nbsp;Kč</small>
                  </span>
                  <strong>od {base.toLocaleString('cs-CZ')} Kč</strong>
                </div>
              ))}
              <div className="price-mark reveal" aria-hidden="true" style={{ '--rows': conditions.length, '--row': conditions.findIndex(({ id }) => id === quote.condition.id) }} />
            </div>
          </div>
          <PriceCalculator quote={quote} onChange={changeQuote} reservationUrl={reservationUrl} />
        </div>
      </section>

      <section id="faq" className="wrap block-section faq-layout">
        <SectionHeading title="Časté dotazy" />
        <div className="faq-list reveal">
          {faqs.map(([question, answer], index) => (
            <div className={'faq-item ' + (openFaq === index ? 'is-open' : '')} key={question}>
              <button type="button" onClick={() => setOpenFaq(openFaq === index ? -1 : index)} aria-expanded={openFaq === index} aria-controls={'answer-' + index}>
                <span>{question}</span><span aria-hidden="true" />
              </button>
              <div id={'answer-' + index} className="faq-answer" aria-hidden={openFaq !== index} inert={openFaq !== index}>
                <div><p>{answer}</p></div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="kontakt" className="reservation">
        <div className="reservation-photo" aria-hidden="true">
          <img className="reveal" src="/images/polish.webp" loading="lazy" alt="" />
        </div>
        <div className="wrap contact-layout">
          <div className="contact-copy reveal">
            <SectionHeading eyebrow="Stříbro a okolí" title="Vyzkoušejte rezervaci" />
            <p>Jde o ukázkový web. Použijte smyšlené údaje, skutečný termín nevznikne.</p>
            <a href={reservationUrl} className="button-primary">Rezervovat termín</a>
            <small>Rezervace je možná i bez registrace.</small>
            <ContactDetails />
          </div>
        </div>
      </section>

      <footer className="wrap site-footer">
        <Brand />
        <small>Ukázkový web · Ilustrační snímky vytvořené pomocí AI<br /><a href="/third-party-notices.txt">Licence písem a softwaru</a></small>
        <a href="#top" className="text-link">Zpět nahoru</a>
      </footer>
    </main>
  )
}

function App() {
  const { route, pending } = useNavigation()
  const previous = useRef(route.path)
  useLayoutEffect(() => {
    if (previous.current === route.path) return
    previous.current = route.path
    const main = document.querySelector('main')
    main.tabIndex = -1
    main.focus({ preventScroll: true })
    const anchor = document.getElementById(location.hash.slice(1))
    if (history.state?.scrollY != null || !anchor) {
      window.scrollTo({ top: history.state?.scrollY ?? 0, behavior: 'instant' })
    } else {
      anchor.scrollIntoView({ behavior: 'instant' })
    }
  }, [route.path])

  const Page = route.Page || AccountPage
  return (
    <>
      {pending && <div role="status" aria-label="Načítání stránky" className="route-progress" />}
      {route.path === '/ucet' ? (
        <Suspense fallback={<main className="account-shell"><div className="route-progress" role="status" aria-label="Načítání účtu" /></main>}>
          <Page />
        </Suspense>
      ) : route.path === '/rezervace' ? <ReservationPage /> : <LandingPage />}
    </>
  )
}

export default App
