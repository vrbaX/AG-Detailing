import { useRef, useState } from 'react'

const slides = [
  { image: 'studio', title: ['Detailing', 'automobilů'], text: 'Čištění interiéru, ruční mytí, leštění a ochrana laku.' },
  { image: 'interior', title: ['Čištění', 'interiéru'], text: 'Vyčistíme koberce, plasty i čalounění s ohledem na každý materiál.' },
  { image: 'polish', title: ['Korekce', 'laku'], text: 'Strojním leštěním odstraníme jemné škrábance a oživíme lesk laku.' },
]

export default function Hero({ reservationUrl }) {
  const [index, setIndex] = useState(0)
  const [visible, setVisible] = useState(0)
  const images = useRef([])
  const { image, title } = slides[index]
  function selectSlide(position) {
    setIndex(position)
    if (images.current[position]?.naturalWidth) setVisible(position)
  }

  return (
    <section id="top" className="hero" aria-label="Detailing ve Stříbře">
      <div className="hero-art">
        {slides.map((slide, position) => (
          <img key={slide.image} ref={node => { images.current[position] = node }}
            className={visible === position ? 'active' : ''}
            src={'/images/' + slide.image + '.webp'} alt=""
            fetchPriority={position === index ? 'high' : 'low'}
            onLoad={() => { if (index === position) setVisible(position) }} />
        ))}
      </div>
      <div className="wrap hero-inner">
        <div className="hero-copy">
          <span className="eyebrow">Stříbro, Plzeňský kraj</span>
          <div aria-live="polite" aria-atomic="true">
            <h1 key={image}>{title[0]}<br />{title[1]}<span>.</span></h1>
            <div className="hero-descriptions">
              {slides.map((slide, position) => (
                <p key={slide.image} aria-hidden={position !== index}>{slide.text}</p>
              ))}
            </div>
          </div>
          <div className="hero-actions">
            <a href={reservationUrl} className="button-primary">Rezervovat termín</a>
            <a href="#sluzby" className="button-secondary">Naše služby</a>
          </div>
        </div>
        <div className="slide-controls" role="group" aria-label="Snímky služeb">
          {slides.map((slide, position) => (
            <button key={slide.image} aria-label={slide.title.join(' ')}
              aria-pressed={position === index} onClick={() => selectSlide(position)}>
              0{position + 1}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
