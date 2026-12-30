import { useState } from 'react'
import { companyNeeds, fleetLabel, readInquiry } from '../lib/companyInquiry'
import { useGlide } from '../lib/motion'
import { animateChange } from '../lib/navigation'

const received = new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Prague' })

function fleet(item) {
  return fleetLabel(readInquiry(new URLSearchParams({ vozu: item.fleet_size || '', typ: item.fleet_type || '' })), 'neuvedeno')
}

// Inquiries stay out of the job queue. They have no car, service or time yet.
export default function CompanyInquiries({ inquiries, busy, onResolve }) {
  const [resolved, setResolved] = useState(false)
  const list = useGlide()
  const groups = [
    { label: 'Nové', resolved: false, items: (inquiries || []).filter(item => !item.resolved_at) },
    { label: 'Vyřízené', resolved: true, items: (inquiries || []).filter(item => item.resolved_at) },
  ]
  const { items } = groups[resolved ? 1 : 0]
  return (
    <section id="firemni-poptavky" tabIndex={-1} className="account-section">
      <div className="account-section-title"><h2>Firemní poptávky</h2></div>
      {inquiries ? <>
        <div className="staff-queue-tabs" role="group" aria-label="Zobrazit poptávky">
          {groups.map(group => (
            <button key={group.label} type="button" className={resolved === group.resolved ? 'is-active' : ''}
              aria-pressed={resolved === group.resolved} onClick={() => animateChange('swap', () => setResolved(group.resolved))}>
              {group.label} <b>{group.items.length}</b>
            </button>
          ))}
        </div>
        <div className="company-inquiries" ref={list}>
          {items.map(item => (
            <article key={item.id}>
              <div>
                <h3>{item.company}</h3>
                <p>{companyNeeds.find(need => need.id === item.need)?.label}</p>
                <p>Vozy: {fleet(item)}</p>
                {item.message && <p className="company-message">{item.message}</p>}
              </div>
              <div>
                <strong>{item.contact_name}</strong>
                <a className="contact-link" href={`tel:${item.phone}`}>{item.phone}</a>
                {item.email && <a className="contact-link" href={`mailto:${encodeURIComponent(item.email).replace('%40', '@')}`}>{item.email}</a>}
                <small>{received.format(new Date(item.created_at))}</small>
              </div>
              <button type="button" className="account-outline-button" disabled={busy} onClick={() => onResolve(item.id, !item.resolved_at)}
                aria-label={`${item.resolved_at ? 'Vrátit mezi nové' : 'Označit jako vyřízené'}: ${item.company}`}>
                {item.resolved_at ? 'Vrátit mezi nové' : 'Vyřízeno'}
              </button>
            </article>
          ))}
          {!items.length && <p className="account-empty">{resolved ? 'Zatím žádná vyřízená poptávka.' : 'Žádná nová poptávka.'}</p>}
        </div>
      </> : <p className="account-empty">Poptávky se nepodařilo načíst. Obnovte přehled.</p>}
    </section>
  )
}
