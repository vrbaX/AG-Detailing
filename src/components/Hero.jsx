import { useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react'

const slides = [
  { image: 'studio', title: ['Detailing', 'automobilů'], text: 'Hloubkové čištění interiéru, šetrné mytí, korekce a ochrana laku ve Stříbře.' },
  { image: 'interior', title: ['Čištění', 'interiéru'], text: 'Vyčistíme koberce, plasty i čalounění s ohledem na každý materiál.' },
  { image: 'polish', title: ['Korekce', 'laku'], text: 'Strojním leštěním odstraníme jemné škrábance a oživíme lesk laku.' },
]

export default function Hero() {
  const [index, setIndex] = useState(0)
  const { image, title, text } = slides[index]
  function move(step) {
    setIndex(value => (value + slides.length + step) % slides.length)
  }

  return (
    <section id="top" className="hero" aria-label="Detailing ve Stříbře">
      <div className="hero-art">
        <img key={image} src={'/images/' + image + '.webp'} alt="" fetchPriority="high" />
      </div>
      <div className="wrap hero-inner">
        <div className="hero-copy">
          <span className="eyebrow"><i />Stříbro, Plzeňský kraj</span>
          <div aria-live="polite" aria-atomic="true">
            <h1 key={image} className={image === 'interior' ? 'spaced' : undefined}>{title[0]}<br />{title[1]}<span>.</span></h1>
            <p key={text}>{text}</p>
          </div>
          <div className="hero-actions">
            <a href="/ucet?rezervace=1" className="button-primary">Rezervovat termín <ArrowUpRight size={18} /></a>
            <a href="#sluzby" className="button-secondary">Naše služby <ArrowDown size={16} /></a>
          </div>
        </div>
        <div className="hero-foot">
          <a href="#sluzby" className="scroll-link"><ArrowDown size={16} />Posunout níže</a>
          <div className="slide-controls">
            <div className="slide-number" aria-hidden="true">0{index + 1}
              <div><i style={{transform: 'translateX(' + index * 100 + '%)'}} /></div>
              <span>0{slides.length}</span>
            </div>
            <button aria-label="Předchozí snímek" onClick={() => move(-1)}><ArrowLeft size={19} /></button>
            <button aria-label="Další snímek" onClick={() => move(1)}><ArrowRight size={19} /></button>
          </div>
        </div>
      </div>
    </section>
  )
}
