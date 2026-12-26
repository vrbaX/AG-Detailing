import { useState } from 'react'

const slides = [
  { image: 'studio', title: ['Detailing', 'automobilů'], text: 'Čištění interiéru, ruční mytí, leštění a ochrana laku.' },
  { image: 'interior', title: ['Čištění', 'interiéru'], text: 'Vyčistíme koberce, plasty i čalounění s ohledem na každý materiál.' },
  { image: 'polish', title: ['Korekce', 'laku'], text: 'Strojním leštěním odstraníme jemné škrábance a oživíme lesk laku.' },
]

export default function Hero() {
  const [index, setIndex] = useState(0)
  const { image, title, text } = slides[index]

  return (
    <section id="top" className="hero" aria-label="Detailing ve Stříbře">
      <div className="hero-art">
        <img key={image} src={'/images/' + image + '.webp'} alt="" fetchPriority="high" />
      </div>
      <div className="wrap hero-inner">
        <div className="hero-copy">
          <span className="eyebrow"><i />Stříbro, Plzeňský kraj</span>
          <div aria-live="polite" aria-atomic="true">
            <h1 key={image}>{title[0]}<br />{title[1]}<span>.</span></h1>
            <p key={text}>{text}</p>
          </div>
          <div className="hero-actions">
            <a href="/ucet?rezervace=1" className="button-primary">Rezervovat termín</a>
            <a href="#sluzby" className="button-secondary">Naše služby</a>
          </div>
        </div>
        <div className="slide-controls" role="group" aria-label="Snímky služeb">
          {slides.map((slide, position) => (
            <button key={slide.image} aria-label={slide.title.join(' ')}
              aria-pressed={position === index} onClick={() => setIndex(position)}>
              0{position + 1}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
