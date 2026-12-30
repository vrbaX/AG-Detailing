import { useEffect, useId, useRef, useState } from 'react'
import { UserRound } from 'lucide-react'

const navigation = [
  ['top', 'Úvod'], ['sluzby', 'Služby'], ['cena', 'Ceník'], ['faq', 'FAQ'], ['kontakt', 'Kontakt'],
]

const slashes = ['M47 29 59 3h7L54 29z', 'M58 29 70 3h4L62 29z']
let entered = false

// On hover the slashes run through the letters like a reflection and land back
// in place. Each one has a twin waiting below, so leaving plays it in reverse.
export function Brand({ href = '#top' }) {
  const id = useId()
  const [entrance] = useState(() => !entered)
  useEffect(() => { entered = true }, [])
  const letters = <text x="1" y="28" fontFamily="Anton,sans-serif" fontSize="31" letterSpacing="1.5">AG</text>
  return (
    <a href={href} className="brand" data-entrance={entrance || undefined} aria-label="AG Detailing – úvod">
      <svg viewBox="0 0 78 32" width="74" aria-hidden="true">
        <clipPath id={id + 'letters'}>{letters}</clipPath>
        <clipPath id={id + 'slashes'}><path d="M40 3h38v26H40z" /></clipPath>
        <g className="brand-letters" fill="currentColor">{letters}</g>
        <g clipPath={`url(#${id}letters)`}><path className="brand-shine" d={slashes.join('')} /></g>
        <g clipPath={`url(#${id}slashes)`}>
          {slashes.map(d => <g className="brand-slash" key={d}><path d={d} /><path d={d} /></g>)}
        </g>
      </svg>
      <span>Detailing</span>
    </a>
  )
}

export default function Navbar({ reservationUrl }) {
  const [active, setActive] = useState('top')
  const [open, setOpen] = useState(false)
  const toggle = useRef(null)

  useEffect(() => {
    const sections = navigation.map(([id]) => document.getElementById(id))
    function trackSection() {
      const bottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
      setActive(bottom ? 'kontakt' : sections.findLast(section => section.getBoundingClientRect().top <= 130)?.id || 'top')
    }
    trackSection()
    window.addEventListener('scroll', trackSection, { passive: true })
    return () => window.removeEventListener('scroll', trackSection)
  }, [])

  return (
    <header className="site-header" onKeyDown={event => {
      if (open && event.key === 'Escape') {
        setOpen(false)
        toggle.current.focus()
      }
    }} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }}>
      <nav className="wrap" aria-label="Hlavní navigace" onClick={event => {
        if (event.target.closest('a')) setOpen(false)
      }}>
        <Brand />
        <button className="menu-toggle" ref={toggle} aria-label={open ? 'Zavřít menu' : 'Menu'} aria-expanded={open} aria-controls="links" onClick={() => setOpen(!open)}>
          {open ? 'Zavřít' : 'Menu'}
        </button>
        <div id="links" className={open ? 'links open' : 'links'}>
          {navigation.map(([id, label]) => (
            <a key={id} href={'#' + id} aria-current={active === id ? 'location' : undefined}>{label}</a>
          ))}
        </div>
        <div className="nav-actions">
          <a href="/ucet" className="account-link" aria-label="Zákaznický účet"><UserRound size={20} /></a>
          <a href={reservationUrl} className="button-primary">Rezervovat</a>
        </div>
      </nav>
    </header>
  )
}
