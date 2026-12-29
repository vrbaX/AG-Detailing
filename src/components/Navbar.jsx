import { useEffect, useRef, useState } from 'react'
import { UserRound } from 'lucide-react'

const navigation = [
  ['top', 'Úvod'], ['sluzby', 'Služby'], ['cena', 'Ceník'], ['faq', 'FAQ'], ['kontakt', 'Kontakt'],
]

export function Brand({ href = '#top' }) {
  return (
    <a href={href} className="brand" aria-label="AG Detailing – úvod">
      <svg viewBox="0 0 78 32" width="74" aria-hidden="true">
        <text x="1" y="28" fill="currentColor" fontFamily="Anton,sans-serif" fontSize="31" letterSpacing="1.5">AG</text>
        <path fill="var(--rosso)" d="M47 29 59 3h7L54 29zm11 0L70 3h4L62 29z"/>
      </svg>
      Detailing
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
