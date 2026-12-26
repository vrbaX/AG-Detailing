import { contact } from '../contact'

export function PhoneLink() {
  return <a className="contact-link" href={`tel:${contact.phone.replace(/\s/g, '')}`}>{contact.phone}</a>
}

export function ContactDetails() {
  return (
    <address className="contact-details">
      <strong>{contact.isExample ? 'Ukázkové kontaktní údaje' : 'Kontakt'}</strong>
      <div>
        <PhoneLink />
        <a className="contact-link" href={`mailto:${contact.email}`}>{contact.email}</a>
      </div>
      {contact.address}
    </address>
  )
}
