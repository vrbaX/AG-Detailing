// Rules shared by the customer and staff views. The server checks them again.
const changeable = ['pending', 'confirmed', 'rescheduled']

export const requestLabels = {
  new_date: 'Čeká na souhlas zákazníka',
  change_date: 'Zákazník navrhuje jiný termín',
  cancel: 'Zákazník žádá o zrušení',
}

export const canChange = booking => changeable.includes(booking?.status)

// Newest request per booking, with the open one kept apart from the last answer.
export function requestsByBooking(rows) {
  const jobs = new Map()
  for (const row of [...rows].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))) {
    const entry = jobs.get(row.booking_id) || { open: null, last: row }
    if (row.state === 'open') entry.open = row
    jobs.set(row.booking_id, entry)
  }
  return jobs
}

export const customerAsks = entry => Boolean(entry?.open && entry.open.kind !== 'new_date')
export const needsConsent = entry => entry?.open?.kind === 'new_date'

const local = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  hourCycle: 'h23', timeZone: 'Europe/Prague',
})

// Workshop date and time for form fields, whatever the visitor's own time zone.
export function workshopInput(value) {
  const part = Object.fromEntries(local.formatToParts(new Date(value)).map(item => [item.type, item.value]))
  return { date: `${part.year}-${part.month}-${part.day}`, time: `${part.hour}:${part.minute}` }
}

// Groups of three, the way Czech numbers are read. Unusual lengths stay as they are.
export function formatPhone(value) {
  const phone = String(value || '')
  const match = phone.replace(/\s/g, '').match(/^(\+420)?(\d{3})(\d{3})(\d{3})$/)
  return match ? match.slice(1).filter(Boolean).join(' ') : phone
}

export function cleanPhone(value) {
  const phone = String(value || '').replace(/[\s()-]/g, '')
  return !phone || /^\+?\d{9,15}$/.test(phone) ? phone : null
}
