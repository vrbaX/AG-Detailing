import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Navbar, { Brand } from './components/Navbar'
import Hero from './components/Hero'
import { loadAccount, useNavigation } from './lib/navigation'
import { contact } from './contact'
import { PhoneLink, ContactDetails } from './components/ContactDetails'
import ReservationPage from './components/ReservationPage'
import { calculate, readQuote, quoteParams, services, vehicleSizes, conditions } from './lib/calculator'

const AccountPage = lazy(loadAccount)

const faqs = [
  ['Zvládneme detailing vašeho vozu na počkání?', 'O exteriér se často postaráme už za dvě hodiny. Rádi vám vyčistíme i interiér, od koberců až po čalounění. Při objednání nám řekněte, kdy vůz potřebujete zpět. Podle jeho velikosti a stavu odhadneme potřebný čas a společně najdeme termín, který bude vyhovovat vám i nám.'],
  ['Domluvíme si termín i bez registrace?', <>
    Ano. Na webu jednoduše vyberete službu, zadáte jméno a telefon a navrhnete, kdy se vám hodí přijet. Zavoláme vám, společně doladíme péči o váš vůz a potvrdíme vám termín.
    Chcete k nám přijet co nejdřív? Zavolejte nám na <PhoneLink />{contact.isExample && ' (testovací číslo)'} a rádi vám nabídneme nejbližší volný termín.
  </>],
  ['Odstraníme škrábance i bez přelakování?', 'Jemné škrábance často odstraníme strojním leštěním a vrátíme laku hluboký lesk. Ošetříme i hlubší škrábance. Přijeďte za námi do Stříbra. Společně si váš vůz prohlédneme a ukážeme vám, které škrábance můžeme bezpečně rozleštit, které zmírnit a kde už je potřeba oprava laku.'],
  ['Kdy vám potvrdíme konečnou cenu detailingu?', 'Ještě než se pustíme do práce, potvrdíme vám cenu po telefonu nebo při prohlídce vozu u nás. Orientační cenu si můžete už teď spočítat v naší kalkulačce. Rádi s vámi vybereme péči, která vašemu vozu prospěje a vejde se do vašeho rozpočtu. Zaplatíte jen za to, na čem se spolu domluvíme.'],
]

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
        <label>Velikost vozidla
          <select value={vehicle.id} onChange={event => onChange({ vehicleId: event.target.value })}>
            {vehicleSizes.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        <label>Stav vozidla
          <select value={condition.id} onChange={event => onChange({ conditionId: event.target.value })}>
            {conditions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
      </div>
      <div className="price-calculator-result" aria-live="polite">
        <div><span>ODHAD CENY</span><strong key={estimate}>{estimate.toLocaleString('cs-CZ')} Kč</strong></div>
        <a href={reservationUrl} className="button-primary">Rezervovat</a>
      </div>
      <p className="price-calculator-footnote">Přesnou cenu vám potvrdíme po telefonu nebo při prohlídce vozu.</p>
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
    }, { rootMargin: '70px 0px' })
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
                <span>0{index + 1}</span>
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
                <div key={id} className="price-row reveal">
                  <span>{label}
                    <small>+{perSize} Kč za každou další velikost až po SUV</small>
                    <small>Dodávka / velký vůz {vanPrice.toLocaleString('cs-CZ')}&nbsp;Kč</small>
                  </span>
                  <strong>od {base.toLocaleString('cs-CZ')} Kč</strong>
                </div>
              ))}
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
            <SectionHeading eyebrow="Stříbro a okolí" title="Domluvte si termín" />
            <p>Zavolejte nám nebo pošlete žádost přes web. Stačí jméno, telefon a návrh termínu.</p>
            <a href={reservationUrl} className="button-primary">Rezervovat termín</a>
            <small>Rezervace je možná i bez registrace.</small>
            <ContactDetails />
          </div>
        </div>
      </section>

      <footer className="wrap site-footer">
        <Brand />
        <small>© {new Date().getFullYear()} AG Detailing · Stříbro</small>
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
