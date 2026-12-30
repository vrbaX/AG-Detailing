import { callGuestRpc } from './guestBooking.js'

// The IDs are stored in the database and in shared links. Do not rename them.
export const companyNeeds = [
  { id: 'pravidelna', label: 'Pravidelná péče', detail: 'Vozy čistíme opakovaně, v domluveném intervalu.', image: 1 },
  { id: 'jednorazova', label: 'Jednorázové čištění', detail: 'Jedno auto i celý vozový park najednou.', image: 0 },
  { id: 'leasing', label: 'Před vrácením z leasingu', detail: 'Interiér i lak připravíme na předání.', image: 2 },
  { id: 'prodej', label: 'Příprava k prodeji', detail: 'Pro autobazary a prodej firemních vozů.', image: 3 },
]

// Visitors who do not know yet can leave both of these open.
const open = { id: '', label: 'Upřesníme' }
export const fleetSizes = [
  { id: '1-3', label: '1–3', summary: '1–3 vozy' },
  { id: '4-9', label: '4–9', summary: '4–9 vozů' },
  { id: '10+', label: '10 a více', summary: '10 a více vozů' },
  open,
]
export const fleetTypes = [
  { id: 'osobni', label: 'Osobní', summary: 'osobní' },
  { id: 'dodavky', label: 'Dodávky', summary: 'dodávky' },
  { id: 'oboji', label: 'Obojí', summary: 'osobní i dodávky' },
  open,
]

const pick = (items, id, fallback) => items.find(item => item.id === id) || fallback

export function readInquiry(params) {
  return {
    need: pick(companyNeeds, params.get('zajem'), companyNeeds[0]),
    size: pick(fleetSizes, params.get('vozu'), open),
    type: pick(fleetTypes, params.get('typ'), open),
  }
}

export function writeInquiry(params, { need, size, type }) {
  params.set('zajem', need.id)
  if (size.id) params.set('vozu', size.id)
  if (type.id) params.set('typ', type.id)
}

export function fleetLabel({ size, type }, unknown = open.label) {
  return [size, type].filter(item => item.id).map(item => item.summary).join(', ') || unknown
}

export function inquiryRequest({ need, size, type }, fields) {
  return {
    p_company: fields.company.trim(),
    p_contact_name: fields.name.trim(),
    p_phone: fields.phone.trim(),
    p_need: need.id,
    p_fleet_size: size.id || null,
    p_fleet_type: type.id || null,
    p_email: fields.email.trim() || null,
    p_message: fields.message.trim() || null,
  }
}

export async function submitInquiry(request) {
  await callGuestRpc('request_company_inquiry', request, {
    'Invalid inquiry details': 'Zkontrolujte prosím název firmy a kontaktní údaje.',
    'Too many inquiries': 'Teď přichází příliš mnoho poptávek. Zkuste to prosím za hodinu.',
  }, 'Online poptávky jsou dočasně nedostupné. Zkuste to prosím později.')
}
