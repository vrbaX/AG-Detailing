import { useEffect, useRef, useState } from 'react'

// One car, photographed clean and with an illustrated layer of dirt. The slider
// cuts between them at the angle of the logo's slashes.
export default function WashCompare({ onEstimate }) {
  const [cut, setCut] = useState(46)
  const [seen, setSeen] = useState(false)
  const stage = useRef(null)

  // The first wash plays once, when enough of the car is on screen to notice it.
  useEffect(() => {
    if (!('IntersectionObserver' in window)) {
      setSeen(true)
      return undefined
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      setSeen(true)
      observer.disconnect()
    }, { threshold: .55 })
    observer.observe(stage.current)
    return () => observer.disconnect()
  }, [])

  return (
    <section className="wash" aria-labelledby="wash-title">
      <div className="wash-copy">
        <div className="section-heading reveal"><h2 id="wash-title">Špína dolů<span>.</span></h2></div>
        <p>Táhněte přes karoserii a porovnejte zaprášený lak s umytým.</p>
        <a href="#kalkulacka" className="button-secondary" onClick={onEstimate}>Spočítat cenu mytí</a>
        <small>Ilustrace, ne snímek skutečné zakázky.</small>
      </div>
      <div className="wash-stage" ref={stage} data-seen={seen} style={{ '--to': cut }}>
        <img src="/images/wash-after.webp" width="1240" height="691" loading="lazy" alt="Šedé auto v garáži, část karoserie je zaprášená a část umytá" />
        <img className="wash-dirt" src="/images/wash-before.webp" width="1240" height="691" loading="lazy" alt="" />
        <span className="wash-label" aria-hidden="true">Před mytím</span>
        <span className="wash-label" aria-hidden="true">Po mytí</span>
        <input type="range" min="0" max="100" value={cut} aria-label="Porovnání před mytím a po něm"
          aria-valuetext={`Umyto ${100 - cut} %`}
          onChange={event => { setSeen(true); setCut(Number(event.target.value)) }} />
        <div className="wash-edge" aria-hidden="true" />
        <div className="wash-handle" aria-hidden="true" />
      </div>
    </section>
  )
}
