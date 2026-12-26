import { lazy, Suspense, useEffect, useState } from 'react'
import Navbar, { Brand } from './components/Navbar'
import Hero from './components/Hero'

const AccountPage = lazy(() => import('./components/AccountPage'))

const services = [
  {
    id: 'interior', name: 'Hloubkové čištění interiéru', base: 2500,
    title: 'Čištění interiéru',
    description: 'Vyčistíme čalounění, koberce i plasty podle typu materiálu.',
  },
  {
    id: 'exterior', name: 'Mytí a dekontaminace laku', base: 1500,
    title: 'Péče o exteriér',
    description: 'Ručně umyjeme karoserii a kola a odstraníme usazeniny z laku.',
  },
  {
    id: 'correction', name: 'Jednokrokové leštění laku', base: 5000,
    title: 'Korekce laku',
    description: 'Strojním leštěním zmírníme jemné škrábance a obnovíme lesk.',
  },
  {
    id: 'protection', name: 'Keramická ochrana laku', base: 7000,
    title: 'Ochrana laku',
    description: 'Vosk nebo keramický povlak chrání lak a usnadňuje mytí.',
  },
]

const faqs = [
  ['Jak dlouho trvá detailing?', 'Záleží na službě, velikosti a stavu vozu. Čas odhadneme při domluvě termínu.'],
  ['Je nutné objednat se předem?', 'Ano. V účtu vyberte službu a navrhněte termín. Rezervace platí po našem potvrzení.'],
  ['Lze odstranit všechny škrábance?', 'Leštěním lze zmírnit jemné škrábance v čiré vrstvě laku. Hlubší poškození vyžaduje jinou opravu.'],
  ['Kdy se dozvím konečnou cenu?', 'Cenu potvrdíme po prohlídce vozu. S prací začneme až po vašem souhlasu.'],
]


const vehicleFactors = [
  { id: 'compact', label: 'Malý vůz', factor: 1 },
  { id: 'sedan', label: 'Sedan / kombi', factor: 1.15 },
  { id: 'suv', label: 'SUV / crossover', factor: 1.3 },
  { id: 'van', label: 'Dodávka / velký vůz', factor: 1.5 },
]
const conditionFactors = [
  { id: 'normal', label: 'Běžný stav', factor: 1 },
  { id: 'dirty', label: 'Silnější znečištění', factor: 1.2 },
  { id: 'heavy', label: 'Velmi zanedbaný stav', factor: 1.4 },
]

function PriceCalculator({ serviceId, setServiceId }) {
  const [vehicleId, setVehicleId] = useState('sedan')
  const [conditionId, setConditionId] = useState('normal')
  const service = services.find(item => item.id === serviceId) || services[0]
  const vehicle = vehicleFactors.find(item => item.id === vehicleId) || vehicleFactors[1]
  const condition = conditionFactors.find(item => item.id === conditionId) || conditionFactors[0]
  const estimate = Math.round(service.base * vehicle.factor * condition.factor / 100) * 100

  return (
    <section id="kalkulacka" className="price-calculator reveal" aria-labelledby="price-calculator-title">
      <h3 id="price-calculator-title">Kalkulace ceny<span>.</span></h3>
      <div className="price-calculator-controls">
        <label>Služba
          <select value={serviceId} onChange={event => setServiceId(event.target.value)}>
            {services.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label>Velikost vozidla
          <select value={vehicleId} onChange={event => setVehicleId(event.target.value)}>
            {vehicleFactors.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
        <label>Stav vozidla
          <select value={conditionId} onChange={event => setConditionId(event.target.value)}>
            {conditionFactors.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
      </div>
      <div className="price-calculator-result" aria-live="polite">
        <div><span>ODHAD CENY</span><strong key={estimate}>{estimate.toLocaleString('cs-CZ')} Kč</strong></div>
        <a href="#kontakt" className="button-primary">Jak rezervovat</a>
      </div>
      <p className="price-calculator-footnote">Odhad vychází z ukázkových cen pro osobní vozy.</p>
    </section>
  )
}

function SectionHeading({ eyebrow, title }) {
  return (
    <div className="section-heading reveal">
      {eyebrow && <span className="eyebrow"><i />{eyebrow}</span>}
      <h2>{title}<span>.</span></h2>
    </div>
  )
}

function LandingPage() {
  const [serviceId, setServiceId] = useState('interior')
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
    }, { threshold: 0 })
    elements.forEach(element => observer.observe(element))
    return () => observer.disconnect()
  }, [])


  return (
    <main>
      <Navbar />
      <Hero />

      <section id="sluzby" className="wrap block-section">
        <div className="section-top">
          <SectionHeading title="Naše služby" />
          <a href="#kalkulacka" className="text-link">Spočítat cenu</a>
        </div>
        <div className="services-grid">
          {services.map(({ id, title, description }, index) => (
            <a href="#kalkulacka" onClick={() => setServiceId(id)} className="service reveal" key={id}>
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
            <p>Přesnou cenu potvrdíme po prohlídce vozu.</p>
            <div className="prices">
              {services.map(({ id, name, base }) => (
                <div key={id} className="price-row reveal">
                  <span>{name}</span><strong>od {base.toLocaleString('cs-CZ')} Kč</strong>
                </div>
              ))}
            </div>
          </div>
          <PriceCalculator serviceId={serviceId} setServiceId={setServiceId} />
        </div>
      </section>

      <section id="faq" className="wrap block-section faq-layout">
        <SectionHeading title="Časté dotazy" />
        <div className="faq-list reveal">
          {faqs.map(([question, answer], index) => (
            <div className={'faq-item ' + (openFaq === index ? 'is-open' : '')} key={question}>
              <button type="button" onClick={() => setOpenFaq(openFaq === index ? -1 : index)} aria-expanded={openFaq === index}>
                <span>{question}</span><span aria-hidden="true">{openFaq === index ? '−' : '+'}</span>
              </button>
              {openFaq === index && <p>{answer}</p>}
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
            <p>V účtu vyberte vůz, službu a čas přistavení. Termín vám potvrdíme po ověření dostupnosti.</p>
            <a href="/ucet?rezervace=1" className="button-primary">Rezervovat termín</a>
            <small>Registrace je zdarma.</small>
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
  if (window.location.pathname !== '/ucet') return <LandingPage />
  return (
    <Suspense fallback={<main className="account-shell">Načítání účtu…</main>}>
      <AccountPage />
    </Suspense>
  )
}

export default App
