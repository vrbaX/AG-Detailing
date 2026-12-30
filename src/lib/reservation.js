import { readQuote, quoteParams } from './calculator.js'

// The calculator supplies the base estimate. Extras are illustrative flat fees in Kč.
export const presets = [
  { id: 'normal', name: 'Normální', count: 2 },
  { id: 'exclusive', name: 'Exkluzivní', count: 6 },
  { id: 'vip', name: 'VIP', count: 14 },
]

export const bookingMethods = [
  { id: 'web', label: 'Přes web', description: 'Sestavte si péči a navrhněte termín.' },
  { id: 'telefon', label: 'Po telefonu', description: 'Spočítejte si odhad a domluvte se po telefonu.' },
  { id: 'dlouhodobe', label: 'Dlouhodobá péče', description: 'Zvolte, jak často se má vůz vracet, a vyberte první termín.' },
  { id: 'firma', label: 'Firemní spolupráce', description: 'Domluvte péči o firemní vozy a vyberte první termín.' },
]

export const frequencies = [
  { id: 'jednou', label: 'Jednorázově', months: 0 },
  { id: 'mesic', label: '1× za měsíc', months: 1 },
  { id: 'dva-mesice', label: '1× za 2 měsíce', months: 2 },
  { id: 'ctvrtleti', label: '1× za 3 měsíce', months: 3 },
  { id: 'pololeti', label: '1× za půl roku', months: 6 },
]

// Suggested arrival times. Visitors can still enter any other time.
export const timeSlots = Array.from({ length: 9 }, (_, index) => String(index + 8).padStart(2, '0') + ':00')

export function frequenciesFor(method) {
  if (method === 'firma') return frequencies
  return method === 'dlouhodobe' ? frequencies.filter(item => item.months) : []
}

export function estimateLabel({ method }) {
  if (method === 'dlouhodobe') return 'Odhad za návštěvu'
  return method === 'firma' ? 'Odhad za vůz' : 'Odhad celkem'
}

// The database accepts notes up to 1200 characters, including the summary lines.
export function noteLimit({ method }) {
  return method === 'dlouhodobe' || method === 'firma' ? 450 : 700
}

// Saved volby URLs use array indices. Append new choices without reordering old ones.
const options = {
  interior: [
    { name: 'Vysátí interiéru', price: 0 },
    { name: 'Čištění plastů', price: 0 },
    { name: 'Tepování koberců', price: 350 },
    { name: 'Čištění sedadel', price: 500 },
    { name: 'Ošetření kůže', price: 450 },
    { name: 'Čištění zavazadlového prostoru', price: 200 },
    { name: 'Mytí skel zevnitř', price: 150 },
    { name: 'Čištění stropnice', price: 400 },
    { name: 'Čištění pásů', price: 150 },
    { name: 'Odstranění zvířecích chlupů', price: 450 },
    { name: 'Čištění ventilace', price: 150 },
    { name: 'Čištění volantu', price: 200 },
    { name: 'Impregnace textilu', price: 250 },
    { name: 'Neutralizace pachů', price: 350 },
  ],
  exterior: [
    { name: 'Ruční mytí karoserie', price: 0 },
    { name: 'Mytí kol', price: 0 },
    { name: 'Odstranění asfaltu', price: 250 },
    { name: 'Odstranění polétavé rzi', price: 350 },
    { name: 'Ošetření pneumatik', price: 150 },
    { name: 'Ochrana skel', price: 400 },
    { name: 'Mytí podběhů', price: 200 },
    { name: 'Čištění rámů dveří', price: 200 },
    { name: 'Odstranění hmyzu', price: 150 },
    { name: 'Čištění koncovek výfuku', price: 150 },
    { name: 'Čištění mřížky chladiče', price: 200 },
    { name: 'Oživení plastů', price: 300 },
    { name: 'Voskování karoserie', price: 300 },
    { name: 'Mytí střechy kabrioletu', price: 250 },
  ],
  correction: [
    { name: 'Příprava laku', price: 0 },
    { name: 'Jednokrokové leštění', price: 0 },
    { name: 'Rozleštění jemných škrábanců', price: 600 },
    { name: 'Leštění lesklých lišt', price: 350 },
    { name: 'Leštění prahů dveří', price: 300 },
    { name: 'Leštění světlometů', price: 800 },
    { name: 'Leštění zadních světel', price: 400 },
    { name: 'Leštění klik dveří', price: 200 },
    { name: 'Leštění sloupků dveří', price: 350 },
    { name: 'Odstranění vodních skvrn', price: 450 },
    { name: 'Leštění krytů zrcátek', price: 300 },
    { name: 'Leštění emblémů', price: 250 },
    { name: 'Leštění spoileru', price: 350 },
    { name: 'Leštění chromu', price: 500 },
  ],
  protection: [
    { name: 'Odmaštění povrchu', price: 0 },
    { name: 'Keramická ochrana laku', price: 0 },
    { name: 'Ochrana vnějších plastů', price: 550 },
    { name: 'Ochrana skel', price: 600 },
    { name: 'Ochrana disků kol', price: 900 },
    { name: 'Ochrana světlometů', price: 450 },
    { name: 'Ochrana zadních světel', price: 350 },
    { name: 'Ošetření těsnění dveří', price: 200 },
    { name: 'Ochrana zrcátek', price: 250 },
    { name: 'Ochrana lesklých lišt', price: 300 },
    { name: 'Ochrana chromu', price: 300 },
    { name: 'Ochrana prahů dveří', price: 400 },
    { name: 'Ochrana klik dveří', price: 350 },
    { name: 'Ochrana výfukových koncovek', price: 450 },
  ],
}

export function extraCost(choices) {
  return choices.reduce((sum, choice) => sum + choice.price, 0)
}

export function itemCount(count) {
  return count + (count === 1 ? ' položka' : count > 1 && count < 5 ? ' položky' : ' položek')
}

export function formatPrice(amount) {
  return amount.toLocaleString('cs-CZ') + ' Kč'
}

export function readReservation(params) {
  const quote = readQuote(params)
  const choices = options[quote.service.id]
  const preset = presets.find(item => item.id === params.get('balicek')) || presets[0]
  const selected = params.has('volby')
    ? params.get('volby').split(',')
    : choices.slice(0, preset.count).map((_, index) => String(index))
  const indices = choices.map((_, index) => index).filter(index => selected.includes(String(index)))
  const custom = indices.length !== preset.count || indices.some((value, index) => value !== index)
  const extras = extraCost(indices.map(index => choices[index]))
  const method = bookingMethods.find(item => item.id === params.get('zpusob'))?.id || null
  const available = frequenciesFor(method)
  const frequency = available.find(item => item.id === params.get('cetnost')) || available[0]
  return {
    ...quote, choices, preset, indices, custom, extras, total: quote.estimate + extras,
    method, frequency: frequency?.id || null,
  }
}

export function reservationParams(plan) {
  const params = quoteParams(plan)
  params.set('balicek', plan.preset.id)
  params.set('volby', plan.indices.join(','))
  if (plan.method) params.set('zpusob', plan.method)
  if (frequenciesFor(plan.method).some(item => item.id === plan.frequency)) params.set('cetnost', plan.frequency)
  return params
}

export function planSummary(plan) {
  return [
    plan.service.name,
    plan.vehicle.label,
    plan.condition.label,
    `odhad ${formatPrice(plan.total)}`,
    plan.preset.name + (plan.custom ? ' (upraveno)' : ''),
    plan.indices.map(index => plan.choices[index].name).join(', '),
  ].join(' · ')
}

// First line of the note, so staff see the kind of cooperation right away.
export function partnershipSummary(plan, fields) {
  const frequency = frequenciesFor(plan.method).find(item => item.id === plan.frequency)
  if (!frequency) return ''
  return [
    bookingMethods.find(item => item.id === plan.method).label,
    frequency.label,
    ...(plan.method === 'firma' ? [
      fields.company.trim(),
      fields.companyId?.trim() && 'IČO ' + fields.companyId.trim(),
      'počet vozů ' + Number(fields.fleet),
    ] : []),
  ].filter(Boolean).join(' · ')
}
