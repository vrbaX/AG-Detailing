import { useRef, useState } from 'react'

const slides = [
  { image: 'studio', label: 'Celý vůz', title: ['Detailing', 'automobilů'], text: 'Čištění interiéru, ruční mytí, leštění a ochrana laku.' },
  { image: 'interior', label: 'Interiér', title: ['Čištění', 'interiéru'], text: 'Vyčistíme koberce, plasty i čalounění s ohledem na každý materiál.' },
  { image: 'polish', label: 'Lak', title: ['Korekce', 'laku'], text: 'Strojní leštění může zmírnit jemné škrábance a obnovit lesk laku.' },
]

export default function Hero({ reservationUrl }) {
  const [index, setIndex] = useState(0)
  const [visible, setVisible] = useState(0)
  const [lit, setLit] = useState(false)
  const images = useRef([])
  const { image, title } = slides[index]
  function selectSlide(position) {
    setIndex(position)
    if (images.current[position]?.naturalWidth) setVisible(position)
  }

  return (
    <section id="top" className="hero" aria-label="Detailing ve Stříbře">
      <div className="hero-art" data-lit={lit}>
        {slides.map((slide, position) => (
          <img key={slide.image} ref={node => { images.current[position] = node }}
            className={`photo-${slide.image} ${visible === position ? 'active' : ''}`}
            src={'/images/' + slide.image + '.webp'} alt=""
            fetchPriority={position === index ? 'high' : 'low'}
            onLoad={() => {
              if (index === position) setVisible(position)
              if (position === 0) setLit(true)
            }} />
        ))}
        {/* Headlights on the same canvas as the first photo. They come on before the room does. */}
        <img className="photo-studio hero-lights" src="/images/studio-lights.webp" alt="" />
      </div>
      <div className="wrap hero-inner">
        <div className="hero-copy">
          <span className="eyebrow">Demo · Stříbro</span>
          <div aria-live="polite" aria-atomic="true">
            <h1 key={image}><b>{title[0]}</b> <b>{title[1]}<span>.</span></b></h1>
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
            <button type="button" key={slide.image}
              aria-pressed={position === index} onClick={() => selectSlide(position)}>
              {slide.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
