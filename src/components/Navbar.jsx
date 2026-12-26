import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Menu, UserRound, X } from 'lucide-react'

const navigation = [
  ['top', 'Úvod'], ['sluzby', 'Služby'], ['cena', 'Ceník'], ['faq', 'FAQ'], ['kontakt', 'Kontakt'],
]

export function Brand({ href = '#top' }) {
  return (
    <a href={href} className="brand" aria-label="AG Detailing – úvod">
      <svg viewBox="0 0 89 32" width="82" aria-hidden="true">
        <path fill="currentColor" fillRule="evenodd" d="M0 31 23 1H36L39 31H29L28.7 26H15L11.3 31ZM20 19H28L27.4 9Z"/>
        <path fill="currentColor" d="M77 1H53Q46 1 44 8L40 23Q38 31 47 31H69L74 13H57L55 19.5H63L61.7 24H50L54.5 8H75Z"/>
        <path fill="var(--rosso)" d="M80 1H89L81 31H72Z"/>
      </svg>
      Detailing
    </a>
  )
}

export default function Navbar() {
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
        <button className="menu-toggle" ref={toggle} aria-label="Menu" aria-expanded={open} aria-controls="links" onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
        <div id="links" className={open ? 'links open' : 'links'}>
          {navigation.map(([id, label]) => (
            <a key={id} href={'#' + id} aria-current={active === id ? 'location' : undefined}>{label}</a>
          ))}
        </div>
        <div className="nav-actions">
          <a href="/ucet" className="account-link" aria-label="Zákaznický účet"><UserRound size={20} /></a>
          <a href="/ucet?rezervace=1" className="button-primary">Rezervovat <ArrowUpRight size={17} /></a>
        </div>
      </nav>
    </header>
  )
}
