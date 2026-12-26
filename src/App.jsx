import { lazy, Suspense, useEffect, useState } from 'react'
import {
  ArrowUpRight, ChevronDown, ArrowUp, Calculator,
  MapPin, Clock3, ShieldCheck,
} from 'lucide-react'
import Navbar, { Brand } from './components/Navbar'
import Hero from './components/Hero'

const AccountPage = lazy(() => import('./components/AccountPage'))

const services = [
  {
    id: 'interior', name: 'Hloubkové čištění interiéru', base: 2500,
    title: 'Čištění interiéru',
    description: 'Hloubkové vyčištění čalounění, koberců, plastů i hůře dostupných míst. Rozsah volíme podle materiálů a míry znečištění.',
  },
  {
    id: 'exterior', name: 'Mytí a dekontaminace laku', base: 1500,
    title: 'Péče o exteriér',
    description: 'Bezpečné mytí a dekontaminace povrchu. Cílem je čistý vůz bez zbytečného namáhání laku.',
  },
  {
    id: 'correction', name: 'Jednokrokové leštění laku', base: 5000,
    title: 'Korekce laku',
    description: 'Leštění zaměřené na odstranění vybraných defektů a sjednocení vzhledu laku. Postup určuje jeho skutečný stav.',
  },
  {
    id: 'protection', name: 'Keramická ochrana laku', base: 7000,
    title: 'Ochrana laku',
    description: 'Ochranné přípravky a keramické povlaky pro snazší údržbu a dlouhodobější ochranu povrchu.',
  },
]

const faqs = [
  ['Jak dlouho trvá detailing?', 'Doba práce se liší podle zvolené služby, velikosti vozu a jeho stavu. Přesný čas proto nelze určit obecně. Odhad vám sdělíme po domluvě o rozsahu práce, ještě před předáním vozu.'],
  ['Je nutné objednat se předem?', 'Ano. Pracujeme na předem domluvené termíny, abychom měli na každý vůz dostatek času. Nejprve nám popište, co potřebujete, a společně domluvíme další postup.'],
  ['Lze odstranit všechny škrábance?', 'Ne. Leštěním lze upravit především škrábance a vady v čiré vrstvě laku. Pokud poškození zasahuje hlouběji, samotné leštění ho neodstraní. Možnosti korekce vždy závisí na stavu laku.'],
  ['Kdy se dozvím konečnou cenu?', 'Cenu stanovíme podle velikosti a stavu vozu a podle rozsahu požadované práce. Konkrétní částku vám sdělíme před zahájením; bez vašeho souhlasu žádné práce nezačneme.'],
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
      <div className="price-calculator-heading">
        <span className="eyebrow"><i /> RYCHLÝ ODHAD</span>
        <h3 id="price-calculator-title">Kalkulace ceny<span>.</span></h3>
        <p>Vyberte službu, velikost vozu a jeho aktuální stav. Výsledek se přepočítá automaticky.</p>
      </div>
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
        <div><span>VÁŠ ORIENTAČNÍ ODHAD</span><strong key={estimate}>{estimate.toLocaleString('cs-CZ')} Kč</strong><small>{service.name} · {vehicle.label.toLowerCase()} · {condition.label.toLowerCase()}</small></div>
        <a href="#kontakt" className="button-primary">Další postup <ArrowUpRight size={15} /></a>
      </div>
      <p className="price-calculator-footnote">Kalkulace vychází z ukázkových startovacích cen a orientačních koeficientů. Nejde o závaznou nabídku.</p>
    </section>
  )
}

function SectionHeading({ eyebrow, title }) {
  return (
    <div className="section-heading reveal">
      <span className="eyebrow"><i />{eyebrow}</span>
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
          <SectionHeading eyebrow="Co nabízíme" title="Naše služby" />
          <a href="#kalkulacka" className="text-link"><Calculator size={18} /> Spočítat cenu <ArrowUpRight size={16} /></a>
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
              <span className="text-link">Odhad ceny <ArrowUpRight size={16} /></span>
            </a>
          ))}
        </div>
      </section>

      <section id="cena" className="block-section contrast">
        <div className="wrap pricing-layout">
          <div>
            <SectionHeading eyebrow="Orientační ceny" title="Ceník služeb" />
            <p>Ukázkové ceny pro běžný osobní automobil. Konečnou cenu potvrdíme po kontrole vozu, vždy před zahájením práce.</p>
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
        <SectionHeading eyebrow="Před návštěvou" title="Časté dotazy" />
        <div className="faq-list reveal">
          {faqs.map(([question, answer], index) => (
            <div className={'faq-item ' + (openFaq === index ? 'is-open' : '')} key={question}>
              <button type="button" onClick={() => setOpenFaq(openFaq === index ? -1 : index)} aria-expanded={openFaq === index}>
                <span>{question}</span><ChevronDown size={18} />
              </button>
              {openFaq === index && <p>{answer}</p>}
            </div>
          ))}
        </div>
      </section>

      <section id="kontakt" className="block-section contrast">
        <div className="wrap contact-layout">
          <div className="contact-copy reveal">
            <SectionHeading eyebrow="Kontakt" title="Domluvte si termín" />
            <p>V účtu vyberte vozidlo, službu a čas přistavení. Ověříme dostupnost termínu a rezervaci vám potvrdíme.</p>
            <div className="contact-detail"><MapPin size={18} />Stříbro a okolí</div>
            <div className="contact-detail"><Clock3 size={18} />Po předchozí domluvě</div>
            <div className="contact-detail"><ShieldCheck size={18} />Průběh zakázky najdete ve svém účtu</div>
            <a href="/ucet?rezervace=1" className="button-primary">Rezervovat termín <ArrowUpRight size={17} /></a>
            <small>Pro rezervaci potřebujete účet. Registrace je zdarma.</small>
          </div>
          <img className="reveal" src="/images/polish.webp" loading="lazy" alt="Strojní leštění černého laku" />
        </div>
      </section>

      <footer className="wrap site-footer">
        <Brand />
        <small>© {new Date().getFullYear()} AG Detailing · Stříbro</small>
        <a href="#top" className="text-link">Zpět nahoru <ArrowUp size={16} /></a>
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
